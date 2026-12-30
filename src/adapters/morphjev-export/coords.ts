import type { Quat, Vec3 } from '../../domain/math'
import { mulQuat } from '../../domain/math'

// MuJoCo（z 軸が上、四元数 [w, x, y, z]）→ サイト（y 軸が上、四元数 [x, y, z, w]）。
// 座標の向きの変換 C は x 軸まわりに −90°：(x, y, z) → (x, z, −y)。

const S = Math.SQRT1_2
/** C を表す四元数（[x, y, z, w]）。 */
const C: Quat = [-S, 0, 0, S]
const C_INV: Quat = [S, 0, 0, S]

export function positionFromMujoco(p: readonly number[]): Vec3 {
  return [num(p[0]), num(p[2]), -num(p[1])]
}

/** MuJoCo の [w, x, y, z] を [x, y, z, w] に並べ替える（座標の向きはそのまま）。 */
export function reorderWxyz(q: readonly number[]): Quat {
  return [num(q[1]), num(q[2]), num(q[3]), num(q[0], 1)]
}

/**
 * ワールドに対する体の向き：q' = C q C⁻¹。
 * 体の局所座標もサイトの向きに合わせて回したものとして扱う。
 */
export function bodyQuatFromMujoco(qWxyz: readonly number[]): Quat {
  return mulQuat(mulQuat(C, reorderWxyz(qWxyz)), C_INV)
}

/**
 * 体の中でのジオムの向き：q' = C q。
 * ジオムの形（箱の寸法など）は MuJoCo の局所座標のまま使えるようにする。
 */
export function geomQuatFromMujoco(qWxyz: readonly number[]): Quat {
  return mulQuat(C, reorderWxyz(qWxyz))
}

function num(x: number | undefined, fallback = 0): number {
  return typeof x === 'number' && Number.isFinite(x) ? x : fallback
}
