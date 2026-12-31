import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Group } from 'three'
import { AdditiveBlending, CanvasTexture, Color, NormalBlending, RepeatWrapping, ShaderMaterial, SRGBColorSpace } from 'three'
import type { SceneVisual } from '../../domain/feed/scene'
import type { ConditionCues as Cues } from './conditionCues'
import { useFrameRef } from './frameRef'
import type { StageColors } from './stageColors'

// 条件を舞台で見せる（specs/007-condition-cues）。記録の上に重ねる見た目だけで、動きは変えない（憲法 I）。

interface Props {
  readonly cues: Cues
  readonly visual: SceneVisual
  readonly bodies: readonly string[]
  readonly colors: StageColors
}

export function ConditionCues({ cues, visual, bodies, colors }: Props) {
  return (
    <>
      {cues.ice && <IceLayer strength={cues.ice.strength} visual={visual} colors={colors} />}
      {cues.noiseCloud && <NoiseCloud stdM={cues.noiseCloud.stdM} cubeIndex={bodies.indexOf('cube')} colors={colors} />}
    </>
  )
}

/**
 * 机を氷に替える。机の箱を少し大きい氷の箱で包み、机の色そのものを水色にする。滑りやすいほど濃い水色。
 * 上面は机の上面のすぐ上までで、キューブの底より下に収める。
 */
function IceLayer({ strength, visual, colors }: { strength: number; visual: SceneVisual; colors: StageColors }) {
  const table = visual.world.find((g) => g.role === 'table' && g.shape.kind === 'box')
  const texture = useMemo(() => iceTexture(), [])
  const color = useMemo(() => new Color(colors.ice.weak).lerp(new Color(colors.ice.strong), strength), [colors.ice.weak, colors.ice.strong, strength])
  if (!table || table.shape.kind !== 'box') return null
  const [hx, hy, hz] = table.shape.halfExtents
  // 机の箱の局所 z 軸が上（MuJoCo と同じ）。
  const pad = 0.001
  const top = hz + 0.0008
  const bottom = -hz - pad
  return (
    <group position={table.position as [number, number, number]} quaternion={table.quaternion as [number, number, number, number]}>
      <mesh position={[0, 0, (top + bottom) / 2]} renderOrder={1}>
        <boxGeometry args={[hx * 2 + pad * 2, hy * 2 + pad * 2, top - bottom]} />
        <meshPhysicalMaterial
          color={color}
          emissive={color}
          emissiveIntensity={colors.dark ? 0.45 : 0.25}
          map={texture}
          roughness={0.05}
          metalness={0}
          clearcoat={1}
          clearcoatRoughness={0.03}
          transparent
          opacity={0.92}
        />
      </mesh>
    </group>
  )
}

/** 氷の筋。白い線を斜めに引いた、くり返しの模様。 */
function iceTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // 下地は白（色はマテリアルの色で付く）。筋は色の上で白く光って見えるよう、下地を少し暗くしておく。
  ctx.fillStyle = '#e6e6e6'
  ctx.fillRect(0, 0, 256, 256)
  // 決まった並びの筋（毎回同じ模様にするため乱数は使わない）。
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.lineCap = 'round'
  const lines: [number, number, number, number, number][] = [
    [10, 40, 120, 10, 1.6], [60, 120, 200, 60, 1.2], [20, 200, 150, 140, 1.4], [140, 230, 250, 170, 1.0],
    [170, 30, 240, 0, 0.8], [90, 180, 130, 160, 0.8], [200, 120, 256, 95, 1.1], [0, 110, 50, 90, 0.9],
  ]
  for (const [x0, y0, x1, y1, w] of lines) {
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
  }
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(3, 3)
  return tex
}

// ふちがぼやけた球。視線と面の向きがそろう中ほどが濃く、ふちほど薄い（もやの見え方）。
const FOG_VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`
const FOG_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float facing = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
  gl_FragColor = vec4(uColor, uOpacity * pow(facing, 1.6));
}
`

function fogMaterial(color: string, opacity: number, additive: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) }, uOpacity: { value: opacity } },
    vertexShader: FOG_VERTEX,
    fragmentShader: FOG_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
  })
}

/**
 * キューブのまわりの、ロボットに見えている位置がばらつく範囲。中心はそのフレームのキューブの本当の位置。
 * 内側は標準偏差の 2 倍、外側は 3 倍の半径。動かないもやとして描き、見えた位置を作って点で出すことはしない（記録にないため）。
 */
function NoiseCloud({ stdM, cubeIndex, colors }: { stdM: number; cubeIndex: number; colors: StageColors }) {
  const frame = useFrameRef()
  const group = useRef<Group | null>(null)
  const inner = useMemo(() => fogMaterial(colors.noiseCloud, colors.dark ? 0.32 : 0.42, colors.dark), [colors.noiseCloud, colors.dark])
  const outer = useMemo(() => fogMaterial(colors.noiseCloud, colors.dark ? 0.16 : 0.22, colors.dark), [colors.noiseCloud, colors.dark])

  useFrame(() => {
    const g = group.current
    const p = cubeIndex >= 0 ? frame.current?.bodies[cubeIndex] : undefined
    if (!g) return
    g.visible = !!p
    if (p) g.position.set(p.position[0], p.position[1], p.position[2])
  })

  if (cubeIndex < 0) return null
  return (
    <group ref={group} name="noise-cloud">
      <mesh material={outer} renderOrder={2}>
        <sphereGeometry args={[stdM * 3, 32, 24]} />
      </mesh>
      <mesh material={inner} renderOrder={3}>
        <sphereGeometry args={[stdM * 2, 32, 24]} />
      </mesh>
    </group>
  )
}
