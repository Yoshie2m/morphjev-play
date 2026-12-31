import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { pairMetaProblems, variantOf } from '../scripts/pair-meta.mjs'
import { parseEpisode } from '../src/adapters/morphjev-export'
import { differentChoices, pairProblems } from '../src/domain/insight/compare'
import { comparisonPair, parseCatalog } from '../src/domain/scenario/model'
import { CompareStrip, endingText } from '../src/ui/panels/CompareStrip'
import { ControlPanel } from '../src/ui/panels/ControlPanel'

// 並べて再生（specs/006-side-by-side-compare）。公開する記録で確かめる。
const EPISODES = join(__dirname, '..', 'public', 'episodes')
const readJson = (p: string) => JSON.parse(readFileSync(join(EPISODES, p), 'utf8')) as { meta: unknown }
const catalog = parseCatalog(readJson('index.json'))
const load = (file: string) => parseEpisode(readJson(file))
const visibleText = (html: string) => html.replace(/<[^>]*>/g, ' ')
// 数字の主張、割合、モデルの名前、全体の傾向を言う言葉（憲法 III・V・VI、SC-002）。
const FORBIDDEN = /\d+\s*(%|回|N|mm|秒)|しきい値|Jev|TypeSafe|強い|弱い|勝ち|負け|成功率/

describe('並べて再生の目録', () => {
  it('比べる 2 つは規則と評価役で、どの組にも左右の記録がある', () => {
    expect(catalog.variants.map((v) => v.id)).toEqual(['rule', 'evaluator'])
    for (const p of catalog.presets) {
      for (const l of p.levels) {
        const pair = comparisonPair(catalog, { presetId: p.id, level: l.level })
        expect(pair, `${p.id}/${l.level}`).not.toBeNull()
        // 評価役の側は、1 つの再生で見せている記録と同じ。
        expect(pair!.right.file).toBe(l.file)
      }
    }
  })

  it('比べる選び方の呼び名と説明に、数字やモデルの名前を入れない', () => {
    for (const v of catalog.variants) expect(`${v.name} ${v.description}`).not.toMatch(FORBIDDEN)
  })

  it('比べる 2 つがそろわない目録では、並べて再生を出さない', () => {
    const one = parseCatalog({ presets: [{ id: 'a', levels: [{ level: 0, file: 'a/0.json', files: { x: 'x/a/0.json' } }] }], variants: [{ id: 'x', name: 'X' }] })
    expect(one.variants).toEqual([])
    expect(comparisonPair(one, { presetId: 'a', level: 0 })).toBeNull()
    expect(() => parseCatalog({ presets: [{ id: 'a', levels: [{ level: 0, file: 'a/0.json', files: { x: '../x.json' } }] }] })).toThrow()
  })
})

describe('左右の記録は、選び方のほかは同じ条件', () => {
  it('どの組も条件がそろい、左は規則、右は評価役の記録', () => {
    for (const p of catalog.presets) {
      for (const l of p.levels) {
        const a = readJson(l.files.rule!)
        const b = readJson(l.files.evaluator!)
        expect(pairMetaProblems(a.meta, b.meta), `${p.id}/${l.level}`).toEqual([])
        expect(variantOf(a.meta)).toBe('rule')
        expect(variantOf(b.meta)).toBe('evaluator')
        expect(pairProblems(load(l.files.rule!).meta, load(l.files.evaluator!).meta)).toEqual([])
      }
    }
  })

  it('条件が違う組は見つけて止める（SC-003）', () => {
    const a = readJson('rule/push/2.json').meta as Record<string, unknown>
    const b = readJson('push/3.json').meta
    expect(pairMetaProblems(a, b)).toContain('level')
    expect(pairMetaProblems(a, b)).toContain('push')
    expect(pairProblems(load('rule/push/2.json').meta, load('push/3.json').meta)).toEqual(expect.arrayContaining(['段階', '押す力']))
  })
})

describe('違いの見せ方', () => {
  it('氷の上のいちばん滑る段階では、規則の側だけがつかみ直しを挟む', () => {
    const rule = load('rule/ice/3.json')
    const ev = load('ice/3.json')
    expect(rule.steps.some((s) => s.executed === 'recover')).toBe(true)
    expect(ev.steps.some((s) => s.executed === 'recover')).toBe(false)
    expect(endingText(rule)).toBe('箱に入れられた')
    expect(endingText(ev)).toBe('箱に入れられた')
    expect(rule.duration).toBeGreaterThan(ev.duration)
  })

  it('違う候補を選んだステップに印を付け、相手にないステップには付けない', () => {
    const rule = load('rule/ice/3.json')
    const ev = load('ice/3.json')
    const marks = differentChoices(rule.steps, ev.steps)
    expect(marks.has(0)).toBe(false) // どちらも同じ近づき方
    expect(marks.has(2)).toBe(true) // 運び方の候補が違う
    for (const i of marks) expect(i).toBeLessThan(ev.steps.length)
  })

  it('外乱で止まる段階は、左右とも安全に止まったと言葉で出す', () => {
    for (const f of ['rule/push/3.json', 'push/3.json']) expect(endingText(load(f))).toBe('安全に動ける候補がなくなり、止まった')
  })

  it('片側の帯は、終わるまでは「動いています」、終わったら終わり方を出す。数字や傾向の言葉は出さない', () => {
    const pair = comparisonPair(catalog, { presetId: 'ice', level: 3 })!
    const left = load(pair.left.file)
    const right = load(pair.right.file)
    const during = visibleText(renderToString(<CompareStrip variant={pair.right.variant} source={right} otherSteps={left.steps} t={1} />))
    expect(during).toContain('評価役が選ぶ')
    expect(during).toContain('動いています')
    // 右（短い方）が終わったあとも、左はまだ動いている。
    const t = right.duration + 0.5
    const rightDone = visibleText(renderToString(<CompareStrip variant={pair.right.variant} source={right} otherSteps={left.steps} t={t} />))
    const leftMoving = visibleText(renderToString(<CompareStrip variant={pair.left.variant} source={left} otherSteps={right.steps} t={t} />))
    expect(rightDone).toContain('ここで終わり：箱に入れられた')
    expect(leftMoving).toContain('動いています')
    expect(leftMoving).toContain('もう片方と違う候補')
    for (const text of [during, rightDone, leftMoving]) expect(text).not.toMatch(FORBIDDEN)
  })

  it('操作パネルに「並べて比べる」を出し、入れると呼び名と「この場面では」の断りを出す', () => {
    const sel = { presetId: 'noise', level: 1 }
    const off = visibleText(renderToString(<ControlPanel catalog={catalog} selection={sel} loading={false} />))
    expect(off).toContain('並べて比べる')
    expect(off).not.toContain('決まった規則で選ぶ')
    const on = visibleText(renderToString(<ControlPanel catalog={catalog} selection={sel} loading={false} compare />))
    expect(on).toContain('決まった規則で選ぶ')
    expect(on).toContain('評価役が選ぶ')
    expect(on).toContain('いつもこうなるとは限りません')
    expect(on).toContain('同じコードの決まり')
    expect(on).not.toMatch(FORBIDDEN)
  })
})
