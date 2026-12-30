import type { GeomShape, SceneVisual, VisualGeom } from '../../domain/feed/scene'
import { geomQuatFromMujoco, positionFromMujoco } from './coords'
import { EpisodeFormatError } from './episode'

// 腐敗防止層：morphjev が書き出す scene/visual.json を、サイトの SceneVisual に変える。
// geom の type と size は MuJoCo の意味のまま（size は半分の寸法、円柱は局所 z 軸に沿う）。

type Obj = Record<string, unknown>

/** @param baseUrl visual.json を置いたフォルダの URL（メッシュの場所の起点）。 */
export function parseVisual(json: unknown, baseUrl: string): SceneVisual {
  if (!json || typeof json !== 'object') throw new EpisodeFormatError('visual.json がオブジェクトではありません')
  const root = json as Obj
  if (root.quat_order !== 'wxyz' || root.up_axis !== 'z') {
    throw new EpisodeFormatError('visual.json の quat_order は wxyz、up_axis は z だけに対応しています（書かれていなければ読みません）')
  }
  const bodies = new Map<string, VisualGeom[]>()
  if (root.bodies && typeof root.bodies === 'object') {
    for (const [name, geoms] of Object.entries(root.bodies as Obj)) {
      bodies.set(name, parseGeoms(geoms, `bodies.${name}`, baseUrl))
    }
  }
  return { bodies, world: parseGeoms(root.world ?? [], 'world', baseUrl) }
}

function parseGeoms(x: unknown, where: string, baseUrl: string): VisualGeom[] {
  if (!Array.isArray(x)) throw new EpisodeFormatError(`${where} が配列ではありません`)
  return x.flatMap((g, i) => {
    const shape = parseShape(g as Obj, `${where}[${i}]`, baseUrl)
    if (!shape) return []
    const o = g as Obj
    const rgba = nums(o.rgba, [0.7, 0.7, 0.7, 1])
    return [
      {
        shape,
        position: positionFromMujoco(nums(o.pos, [0, 0, 0])),
        quaternion: geomQuatFromMujoco(nums(o.quat, [1, 0, 0, 0])),
        rgba: [rgba[0] ?? 0.7, rgba[1] ?? 0.7, rgba[2] ?? 0.7, rgba[3] ?? 1],
        role: typeof o.role === 'string' ? o.role : null,
      },
    ]
  })
}

function parseShape(o: Obj, where: string, baseUrl: string): GeomShape | null {
  const size = nums(o.size, [])
  const s = (i: number) => {
    const v = size[i]
    if (v === undefined) throw new EpisodeFormatError(`${where}.size が足りません`)
    return v
  }
  switch (o.type) {
    case 'box':
      return { kind: 'box', halfExtents: [s(0), s(1), s(2)] }
    case 'sphere':
      return { kind: 'sphere', radius: s(0) }
    case 'cylinder':
      return { kind: 'cylinder', radius: s(0), halfLength: s(1) }
    case 'capsule':
      return { kind: 'capsule', radius: s(0), halfLength: s(1) }
    case 'mesh': {
      if (typeof o.mesh !== 'string' || o.mesh.includes('..') || o.mesh.startsWith('/')) {
        throw new EpisodeFormatError(`${where}.mesh の場所が正しくありません`)
      }
      const scale = nums(o.scale, [1, 1, 1])
      return { kind: 'mesh', url: joinUrl(baseUrl, o.mesh), scale: [scale[0] ?? 1, scale[1] ?? 1, scale[2] ?? 1] }
    }
    default:
      // 平面などサイトで描かない形は飛ばす。
      return null
  }
}

function joinUrl(base: string, path: string): string {
  return base.endsWith('/') ? base + path : `${base}/${path}`
}

function nums(x: unknown, fallback: number[]): number[] {
  return Array.isArray(x) && x.every((v) => typeof v === 'number') ? (x as number[]) : fallback
}
