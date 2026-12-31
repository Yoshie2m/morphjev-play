import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseEpisode } from '../src/adapters/morphjev-export'
import { parseCatalog } from '../src/domain/scenario/model'
import { StageLegend } from '../src/ui/panels/StageLegend'
import { conditionCues, cueLegends } from '../src/ui/stage/conditionCues'

// 条件を舞台で見せる（specs/007-condition-cues）。公開する記録で確かめる。
const EPISODES = join(__dirname, '..', 'public', 'episodes')
const readJson = (p: string) => JSON.parse(readFileSync(join(EPISODES, p), 'utf8')) as { meta: unknown }
const catalog = parseCatalog(readJson('index.json'))
const cuesOf = (file: string) => conditionCues(parseEpisode(readJson(file)).meta)
const preset = (id: string) => catalog.presets.find((p) => p.id === id)!
const visibleText = (html: string) => html.replace(/<[^>]*>/g, ' ')

describe('氷の机', () => {
  it('氷の上の 1倍より滑りやすい段階だけに出て、滑りやすいほど濃い', () => {
    const levels = preset('ice').levels
    const strengths = levels.map((l) => cuesOf(l.file).ice?.strength ?? 0)
    expect(strengths[0]).toBe(0)
    for (let i = 1; i < strengths.length; i++) expect(strengths[i]!, `段階 ${i}`).toBeGreaterThan(strengths[i - 1]!)
    expect(strengths.at(-1)).toBe(1)
  })

  it('ほかのプリセットには出ない', () => {
    for (const id of ['normal', 'noise', 'push']) for (const l of preset(id).levels) expect(cuesOf(l.file).ice, l.file).toBeNull()
  })
})

describe('ぶれの雲', () => {
  it('センサーノイズ大のどの段階にも出て、段階が上がるほど大きい', () => {
    const sizes = preset('noise').levels.map((l) => cuesOf(l.file).noiseCloud?.stdM ?? 0)
    expect(sizes.every((s) => s > 0)).toBe(true)
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]!, `段階 ${i}`).toBeGreaterThan(sizes[i - 1]!)
  })

  it('雲の大きさは記録の観測ノイズの倍率に比例する', () => {
    const [a, b] = [preset('noise').levels[0]!, preset('noise').levels.at(-1)!]
    const ma = parseEpisode(readJson(a.file)).meta
    const mb = parseEpisode(readJson(b.file)).meta
    expect(cuesOf(b.file).noiseCloud!.stdM / cuesOf(a.file).noiseCloud!.stdM).toBeCloseTo(mb.obsNoiseScale! / ma.obsNoiseScale!)
  })

  it('ほかのプリセットには出ない', () => {
    for (const id of ['normal', 'ice', 'push']) for (const l of preset(id).levels) expect(cuesOf(l.file).noiseCloud, l.file).toBeNull()
  })

  it('並べて再生の左右で同じ雲と氷になる', () => {
    for (const p of catalog.presets) {
      for (const l of p.levels) {
        const files = Object.values(l.files)
        if (files.length < 2) continue
        expect(cuesOf(files[0]!), l.file).toEqual(cuesOf(files[1]!))
      }
    }
  })
})

describe('凡例', () => {
  it('記録に倍率がなければ何も足さない', () => {
    expect(conditionCues({ preset: 'normal', perturbation: {}, obsNoiseScale: null })).toEqual({ ice: null, noiseCloud: null })
  })

  it('見える文字に数字を入れず、氷と雲を言葉で示す', () => {
    const iceMeta = parseEpisode(readJson(preset('ice').levels.at(-1)!.file)).meta
    const noiseMeta = parseEpisode(readJson(preset('noise').levels.at(-1)!.file)).meta
    const iceText = visibleText(renderToString(<StageLegend meta={iceMeta} />))
    const noiseText = visibleText(renderToString(<StageLegend meta={noiseMeta} />))
    expect(iceText).toContain('滑りやすい机')
    expect(noiseText).toContain('ばらつき')
    for (const t of [iceText, noiseText]) {
      expect(t).not.toMatch(/\d/)
      expect(t).not.toMatch(/強い|弱い|しきい値/)
    }
    for (const c of [conditionCues(iceMeta), conditionCues(noiseMeta)]) for (const l of cueLegends(c)) expect(l.text).not.toMatch(/\d/)
  })
})
