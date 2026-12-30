// サイト内の座標系：Three.js と同じく y 軸が上、四元数は [x, y, z, w]。
// MuJoCo（z 軸が上、四元数 [w, x, y, z]）からの変換は adapters/ だけで行う。

export type Vec3 = readonly [number, number, number]
export type Quat = readonly [number, number, number, number]

export const IDENTITY_QUAT: Quat = [0, 0, 0, 1]

export function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u
}

export function lerpVec3(a: Vec3, b: Vec3, u: number): Vec3 {
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]
}

/** 球面線形補間。短い方の弧を通る。 */
export function slerp(a: Quat, b: Quat, u: number): Quat {
  let [bx, by, bz, bw] = b
  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw
  if (dot < 0) {
    dot = -dot
    bx = -bx
    by = -by
    bz = -bz
    bw = -bw
  }
  if (dot > 0.9995) {
    return normalizeQuat([lerp(a[0], bx, u), lerp(a[1], by, u), lerp(a[2], bz, u), lerp(a[3], bw, u)])
  }
  const theta = Math.acos(dot)
  const s = Math.sin(theta)
  const wa = Math.sin((1 - u) * theta) / s
  const wb = Math.sin(u * theta) / s
  return [a[0] * wa + bx * wb, a[1] * wa + by * wb, a[2] * wa + bz * wb, a[3] * wa + bw * wb]
}

export function normalizeQuat(q: Quat): Quat {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]
}

export function mulQuat(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a
  const [bx, by, bz, bw] = b
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ]
}

export function rotateVec3(q: Quat, v: Vec3): Vec3 {
  const [x, y, z, w] = q
  // v' = v + 2w (q×v) + 2 q×(q×v)
  const cx = y * v[2] - z * v[1]
  const cy = z * v[0] - x * v[2]
  const cz = x * v[1] - y * v[0]
  const ccx = y * cz - z * cy
  const ccy = z * cx - x * cz
  const ccz = x * cy - y * cx
  return [v[0] + 2 * (w * cx + ccx), v[1] + 2 * (w * cy + ccy), v[2] + 2 * (w * cz + ccz)]
}

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x))
}
