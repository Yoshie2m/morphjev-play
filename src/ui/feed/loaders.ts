import type { FrameSource } from '../../domain/feed/model'
import type { SceneVisual } from '../../domain/feed/scene'
import type { Catalog } from '../../domain/scenario/model'
import { parseCatalog } from '../../domain/scenario/model'
import { parseEpisode, parseVisual } from '../../adapters/morphjev-export'

// 段階1（記録の再生）のデータの読み込み。読み込んだエピソードは覚えておき、2 回目からはすぐ返す。

const BASE = import.meta.env.BASE_URL
const EPISODES = `${BASE}episodes/`
const SCENE = `${BASE}scene/`

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} を読めませんでした（${res.status}）`)
  return res.json()
}

export function loadCatalog(): Promise<Catalog> {
  return getJson(`${EPISODES}index.json`).then(parseCatalog)
}

export function loadVisual(): Promise<SceneVisual> {
  return getJson(`${SCENE}visual.json`).then((j) => parseVisual(j, SCENE))
}

const episodeCache = new Map<string, Promise<FrameSource>>()

/** @param file episodes/ からの相対パス */
export function loadEpisode(file: string): Promise<FrameSource> {
  let p = episodeCache.get(file)
  if (!p) {
    p = getJson(`${EPISODES}${file}`).then(parseEpisode)
    p.catch(() => episodeCache.delete(file))
    episodeCache.set(file, p)
  }
  return p
}

/** 先に読んでおく。失敗しても何もしない。 */
export function prefetchEpisode(file: string): void {
  loadEpisode(file).catch(() => undefined)
}
