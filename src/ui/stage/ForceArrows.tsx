import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { ArrowHelper, Color, Vector3 } from 'three'
import { rotateVec3 } from '../../domain/math'
import { useFrameRef } from './frameRef'

// 力の矢印。長さは N あたりの倍率を固定して、段階どうしで比べられるようにする。
const GRIP_M_PER_N = 0.006
const PUSH_M_PER_N = 0.05

interface Props {
  readonly bodies: readonly string[]
  readonly gripColor: string
  readonly pushColor: string
}

export function ForceArrows({ bodies, gripColor, pushColor }: Props) {
  const frame = useFrameRef()
  const gripperIndex = bodies.indexOf('gripper')
  const cubeIndex = bodies.indexOf('cube')
  const arrows = useMemo(() => {
    const mk = (color: string) => {
      const a = new ArrowHelper(new Vector3(1, 0, 0), new Vector3(), 0.05, new Color(color), 0.012, 0.008)
      a.visible = false
      return a
    }
    return { gripA: mk(gripColor), gripB: mk(gripColor), push: mk(pushColor) }
  }, [gripColor, pushColor])

  useFrame(() => {
    const f = frame.current
    if (!f) return
    // 把持力：つかみ手の閉じる向き（gripper 体の局所 x 軸）に沿って、両側から先端へ向ける。
    const grip = f.gripForceN ?? 0
    const g = gripperIndex >= 0 ? f.bodies[gripperIndex] : undefined
    const tool = f.toolPosition
    const showGrip = grip > 0.05 && !!g && !!tool
    arrows.gripA.visible = showGrip
    arrows.gripB.visible = showGrip
    if (showGrip && g && tool) {
      const axis = rotateVec3(g.quaternion, [1, 0, 0])
      const len = Math.max(0.015, grip * GRIP_M_PER_N)
      const dir = new Vector3(axis[0], axis[1], axis[2]).normalize()
      const tip = new Vector3(tool[0], tool[1], tool[2])
      arrows.gripA.position.copy(tip).addScaledVector(dir, -(len + 0.02))
      arrows.gripA.setDirection(dir)
      arrows.gripA.setLength(len, 0.008, 0.006)
      arrows.gripB.position.copy(tip).addScaledVector(dir, len + 0.02)
      arrows.gripB.setDirection(dir.clone().negate())
      arrows.gripB.setLength(len, 0.008, 0.006)
    }
    // 外乱：キューブに向かって、押した向きに描く。
    const push = f.pushForceN
    const c = cubeIndex >= 0 ? f.bodies[cubeIndex] : undefined
    const n = push ? Math.hypot(push[0], push[1], push[2]) : 0
    arrows.push.visible = n > 1e-6 && !!c
    if (push && c && n > 1e-6) {
      const dir = new Vector3(push[0], push[1], push[2]).divideScalar(n)
      const len = Math.max(0.02, n * PUSH_M_PER_N)
      arrows.push.position.set(c.position[0], c.position[1], c.position[2]).addScaledVector(dir, -(len + 0.02))
      arrows.push.setDirection(dir)
      arrows.push.setLength(len, 0.014, 0.01)
    }
  })

  return (
    <>
      <primitive object={arrows.gripA} />
      <primitive object={arrows.gripB} />
      <primitive object={arrows.push} />
    </>
  )
}
