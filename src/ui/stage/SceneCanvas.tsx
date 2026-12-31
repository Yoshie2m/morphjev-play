import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { ElementRef } from 'react'
import { useEffect, useMemo, useRef } from 'react'
import type { FrameSource } from '../../domain/feed/model'
import type { SceneVisual } from '../../domain/feed/scene'
import { appStore, tick } from '../state/appStore'
import { Bodies } from './Bodies'
import { ConditionCues } from './ConditionCues'
import { conditionCues } from './conditionCues'
import { ForceArrows } from './ForceArrows'
import type { CameraSync } from './cameraSync'
import type { FrameRef } from './frameRef'
import { FrameRefContext } from './frameRef'
import { GeomMesh } from './GeomMesh'
import { useStageColors } from './stageColors'
import { ToolTrail } from './ToolTrail'
import type { CameraView } from './views'


// 視点（サイトの座標系、y 軸が上）。斜めは morphjev の動画記録と同じ向き
// （方位 140°、仰角 −28°）で、腕の上まで入るよう注視点を上げ、距離を 0.62 m から 0.85 m に広げた。
const LOOK_AT: [number, number, number] = [0.15, 0.12, 0]
const OBLIQUE: [number, number, number] = [0.724, 0.519, 0.483]
const TOP: [number, number, number] = [0.15, 0.8, 0.001]
const HAND_OFFSET: [number, number, number] = [0.14, 0.09, 0.12]

interface Props {
  readonly source: FrameSource
  readonly visual: SceneVisual
  readonly view: CameraView
  readonly playing: boolean
  readonly showGhost: boolean
  /** 時計を進めるのはこの舞台か。並べて再生（006）では左だけが進め、右は読むだけ。 */
  readonly drivesClock?: boolean
  /** 並べて再生で、もう片方の舞台と視点をそろえる。 */
  readonly cameraSync?: CameraSync
  /** 画面の読み上げ向けの説明。並べて再生では左右どちらの舞台かを言う。 */
  readonly label?: string
}

export default function SceneCanvas({ source, visual, view, playing, showGhost, drivesClock = true, cameraSync, label }: Props) {
  const colors = useStageColors()
  const frameRef = useMemo<FrameRef>(() => ({ current: source.frameAt(appStore.getState().clock.t) }), [source])
  const armGhostNames = source.ghostBodies
  const cues = useMemo(() => conditionCues(source.meta), [source])

  return (
    <Canvas
      className="stage-canvas"
      // 止まっているときは、操作や時刻の移動があったときだけ描く。
      frameloop={playing || view === 'hand' ? 'always' : 'demand'}
      dpr={[1, 2]}
      camera={{ position: OBLIQUE, fov: 40, near: 0.01, far: 20 }}
      gl={{ antialias: true }}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    >
      <color attach="background" args={[colors.background]} />
      <hemisphereLight args={[colors.dark ? '#c9ccd4' : '#ffffff', colors.dark ? '#16181d' : '#bdb9b0', colors.dark ? 1.2 : 1.6]} />
      <directionalLight position={[0.6, 1.2, 0.8]} intensity={colors.dark ? 1.2 : 1.8} />
      <FrameRefContext.Provider value={frameRef}>
        <Ticker source={source} frameRef={frameRef} drivesClock={drivesClock} />
        <group name="world">
          {visual.world.map((g, i) => (
            <GeomMesh key={i} geom={g} colors={colors} />
          ))}
        </group>
        <ConditionCues cues={cues} visual={visual} bodies={source.bodies} colors={colors} />
        <Bodies names={source.bodies} visual={visual} colors={colors} />
        {showGhost && armGhostNames.length > 0 && <Bodies names={armGhostNames} visual={visual} colors={colors} ghost />}
        <ForceArrows bodies={source.bodies} gripColor={colors.gripArrow} pushColor={colors.pushArrow} />
        <ToolTrail points={source.toolTrail()} color={colors.trail} />
        <CameraRig view={view} frameRef={frameRef} sync={cameraSync} />
      </FrameRefContext.Provider>
    </Canvas>
  )
}

/** 時計を進め、今のフレームを 1 回だけ求める。 */
function Ticker({ source, frameRef, drivesClock }: { source: FrameSource; frameRef: FrameRef; drivesClock: boolean }) {
  const invalidate = useThree((s) => s.invalidate)
  useFrame((_, delta) => {
    if (drivesClock) tick(delta)
    frameRef.current = source.frameAt(appStore.getState().clock.t)
  }, -1)
  // 止まっているときに時刻やエピソードが変わったら描き直す。
  useEffect(() => appStore.subscribe(() => invalidate()), [invalidate])
  return null
}

function CameraRig({ view, frameRef, sync }: { view: CameraView; frameRef: FrameRef; sync?: CameraSync }) {
  const controls = useRef<ElementRef<typeof OrbitControls> | null>(null)
  const camera = useThree((s) => s.camera)
  const invalidate = useThree((s) => s.invalidate)
  const self = useMemo(() => ({}), [])
  const applying = useRef(false)

  // 並べて再生：もう片方の舞台で動かした視点を写す。手先の視点はそれぞれの手を追う。
  useEffect(() => {
    if (!sync) return
    return sync.subscribe((from, position, target) => {
      if (from === self || view === 'hand') return
      applying.current = true
      camera.position.set(...position)
      controls.current?.target.set(...target)
      controls.current?.update()
      applying.current = false
      invalidate()
    })
  }, [sync, self, view, camera, invalidate])

  const onChange = () => {
    if (!sync || applying.current || view === 'hand') return
    const t = controls.current?.target
    if (!t) return
    sync.publish(self, [camera.position.x, camera.position.y, camera.position.z], [t.x, t.y, t.z])
  }

  useEffect(() => {
    const c = controls.current
    if (view === 'oblique') {
      camera.position.set(...OBLIQUE)
      c?.target.set(...LOOK_AT)
    } else if (view === 'top') {
      camera.position.set(...TOP)
      c?.target.set(LOOK_AT[0], 0, LOOK_AT[2] - 0.02)
    }
    c?.update()
    invalidate()
  }, [view, camera, invalidate])

  useFrame(() => {
    if (view !== 'hand') return
    const tool = frameRef.current?.toolPosition
    if (!tool) return
    camera.position.set(tool[0] + HAND_OFFSET[0], tool[1] + HAND_OFFSET[1], tool[2] + HAND_OFFSET[2])
    controls.current?.target.set(tool[0], tool[1], tool[2])
    controls.current?.update()
  })

  return (
    <OrbitControls
      ref={controls}
      target={LOOK_AT}
      enabled={view !== 'hand'}
      enableDamping={false}
      minDistance={0.15}
      maxDistance={2}
      maxPolarAngle={Math.PI * 0.49}
      onChange={onChange}
    />
  )
}
