import type { Quat, Vec3 } from '../math'

// 舞台に置く見た目の形。サイトの座標系（y 軸が上、四元数 [x, y, z, w]）。

export type GeomShape =
  | { readonly kind: 'box'; readonly halfExtents: Vec3 }
  | { readonly kind: 'sphere'; readonly radius: number }
  /** 円柱とカプセルは、ジオムの局所座標の z 軸に沿う（MuJoCo と同じ）。 */
  | { readonly kind: 'cylinder'; readonly radius: number; readonly halfLength: number }
  | { readonly kind: 'capsule'; readonly radius: number; readonly halfLength: number }
  | { readonly kind: 'mesh'; readonly url: string; readonly scale: Vec3 }

export interface VisualGeom {
  readonly shape: GeomShape
  /** 体の中での位置と向き（サイトの座標系に直したもの）。 */
  readonly position: Vec3
  readonly quaternion: Quat
  /** 0〜1 の RGBA。 */
  readonly rgba: readonly [number, number, number, number]
  /** 見た目の役割。色をデザインシステムの色に置き換えるときに使う。 */
  readonly role: string | null
}

export interface SceneVisual {
  /** 体の名前ごとの形。名前は FrameSource.bodies と同じ。 */
  readonly bodies: ReadonlyMap<string, readonly VisualGeom[]>
  /** 動かない形（机、箱など）。ワールド座標に置く。 */
  readonly world: readonly VisualGeom[]
}
