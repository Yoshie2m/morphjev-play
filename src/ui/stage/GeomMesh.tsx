import { useLoader } from '@react-three/fiber'
import { Suspense } from 'react'
import { Color, SRGBColorSpace } from 'three'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import type { VisualGeom } from '../../domain/feed/scene'
import type { StageColors } from './stageColors'
import { roleColor } from './stageColors'

interface Props {
  readonly geom: VisualGeom
  readonly colors: StageColors
  /** ゴースト（半透明）で描くとき。 */
  readonly ghost?: boolean
}

/** visual.json の geom 1 つ。円柱とカプセルは局所 z 軸に沿わせる（MuJoCo と同じ）。 */
export function GeomMesh({ geom, colors, ghost = false }: Props) {
  const { shape } = geom
  const color = ghost ? colors.ghost : (roleColor(geom.role, geom.rgba, colors) ?? rgbaToHex(geom.rgba))
  const opacity = ghost ? 0.28 : (geom.rgba[3] ?? 1)
  const material = (
    <meshStandardMaterial
      color={color}
      roughness={0.65}
      metalness={0.05}
      transparent={opacity < 1}
      opacity={opacity}
      depthWrite={!ghost}
    />
  )
  const alongZ: [number, number, number] = [Math.PI / 2, 0, 0]
  let body: JSX.Element
  switch (shape.kind) {
    case 'box':
      body = (
        <mesh castShadow={!ghost} receiveShadow={!ghost}>
          <boxGeometry args={[shape.halfExtents[0] * 2, shape.halfExtents[1] * 2, shape.halfExtents[2] * 2]} />
          {material}
        </mesh>
      )
      break
    case 'sphere':
      body = (
        <mesh>
          <sphereGeometry args={[shape.radius, 24, 16]} />
          {material}
        </mesh>
      )
      break
    case 'cylinder':
      body = (
        <mesh rotation={alongZ}>
          <cylinderGeometry args={[shape.radius, shape.radius, shape.halfLength * 2, 32]} />
          {material}
        </mesh>
      )
      break
    case 'capsule':
      body = (
        <mesh rotation={alongZ}>
          <capsuleGeometry args={[shape.radius, shape.halfLength * 2, 8, 16]} />
          {material}
        </mesh>
      )
      break
    case 'mesh':
      body = (
        <Suspense fallback={null}>
          <StlMesh url={shape.url} scale={shape.scale}>
            {material}
          </StlMesh>
        </Suspense>
      )
      break
  }
  return (
    <group position={geom.position as [number, number, number]} quaternion={geom.quaternion as [number, number, number, number]}>
      {body}
    </group>
  )
}

function StlMesh({ url, scale, children }: { url: string; scale: readonly number[]; children: JSX.Element }) {
  const geometry = useLoader(STLLoader, url)
  return (
    <mesh geometry={geometry} scale={scale as [number, number, number]}>
      {children}
    </mesh>
  )
}

function rgbaToHex(rgba: readonly number[]): string {
  return `#${new Color().setRGB(rgba[0] ?? 0.7, rgba[1] ?? 0.7, rgba[2] ?? 0.7, SRGBColorSpace).getHexString()}`
}
