import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import type { Pose } from '../../domain/feed/model'
import type { SceneVisual } from '../../domain/feed/scene'
import { useFrameRef } from './frameRef'
import { GeomMesh } from './GeomMesh'
import type { StageColors } from './stageColors'

interface Props {
  readonly names: readonly string[]
  readonly visual: SceneVisual
  readonly colors: StageColors
  /** true なら指令姿勢（ゴースト）、false なら実際の姿勢。 */
  readonly ghost?: boolean
}

/**
 * 体ごとのグループを作り、毎フレーム位置と向きを直接書き換える（React の再描画はしない）。
 * RobotModel（実体）と GhostArm（ゴースト）の両方をこれで描く。
 */
export function Bodies({ names, visual, colors, ghost = false }: Props) {
  const frame = useFrameRef()
  const groups = useRef<(Group | null)[]>([])

  useFrame(() => {
    const f = frame.current
    if (!f) return
    const poses: readonly Pose[] = ghost ? f.ghostBodies : f.bodies
    for (let i = 0; i < names.length; i++) {
      const g = groups.current[i]
      const p = poses[i]
      if (!g) continue
      g.visible = !!p
      if (!p) continue
      g.position.set(p.position[0], p.position[1], p.position[2])
      g.quaternion.set(p.quaternion[0], p.quaternion[1], p.quaternion[2], p.quaternion[3])
    }
  })

  return (
    <>
      {names.map((name, i) => (
        <group key={name} ref={(g) => (groups.current[i] = g)} name={ghost ? `ghost:${name}` : name}>
          {(visual.bodies.get(name) ?? []).map((geom, j) => (
            <GeomMesh key={j} geom={geom} colors={colors} ghost={ghost} />
          ))}
        </group>
      ))}
    </>
  )
}
