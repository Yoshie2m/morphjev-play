import { describe, expect, it } from 'vitest'
import { bodyQuatFromMujoco, geomQuatFromMujoco, positionFromMujoco } from '../src/adapters/morphjev-export/coords'
import type { Quat, Vec3 } from '../src/domain/math'
import { rotateVec3 } from '../src/domain/math'

// MuJoCo の [w, x, y, z] で点を回す（テスト用）。
function rotWxyz(q: readonly number[], v: Vec3): Vec3 {
  const [w, x, y, z] = q as [number, number, number, number]
  return rotateVec3([x, y, z, w] as Quat, v)
}
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const close = (a: Vec3, b: Vec3) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i]!, 9))

describe('MuJoCo からサイトの座標への変換', () => {
  it('z 軸の上向きを y 軸の上向きにする', () => {
    close(positionFromMujoco([0, 0, 1]), [0, 1, 0])
    close(positionFromMujoco([1, 0, 0]), [1, 0, 0])
    close(positionFromMujoco([0, 1, 0]), [0, 0, -1])
  })

  it('体とジオムの姿勢を変換しても、ワールドの点の位置は変わらない', () => {
    const s = Math.SQRT1_2
    const bodyPos: Vec3 = [0.1, -0.2, 0.3]
    const bodyQuat = [Math.cos(0.4), 0, Math.sin(0.4), 0] // y 軸まわり
    const geomPos: Vec3 = [0.01, 0.02, -0.03]
    const geomQuat = [s, s, 0, 0] // x 軸まわり 90°
    const local: Vec3 = [0.005, -0.004, 0.012]

    // MuJoCo でのワールドの点
    const world = add(bodyPos, rotWxyz(bodyQuat, add(geomPos, rotWxyz(geomQuat, local))))

    // サイトの座標での描き方：体（q' = C q C⁻¹）の中にジオム（q' = C q）を置く
    const bq = bodyQuatFromMujoco(bodyQuat)
    const gq = geomQuatFromMujoco(geomQuat)
    const site = add(positionFromMujoco(bodyPos), rotateVec3(bq, add(positionFromMujoco(geomPos), rotateVec3(gq, local))))

    close(site, positionFromMujoco(world))
  })
})
