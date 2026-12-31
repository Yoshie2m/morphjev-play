import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseEpisode, parseVisual } from '../src/adapters/morphjev-export'
import { renderToString } from 'react-dom/server'
import { OBJECT_STATES, candidateRows, predictionVsResult, selectionKind, vetoReasonText } from '../src/domain/insight/model'
import { episodeFile, parseCatalog } from '../src/domain/scenario/model'
import { failureText } from '../src/ui/format'
import { InsightPanel } from '../src/ui/panels/InsightPanel'

// 公開する記録（morphjev の書き出し demo-0.2.0）を、サイトがそのまま読めるかを確かめる。
const PUBLIC = join(__dirname, '..', 'public')
const readJson = (p: string) => JSON.parse(readFileSync(join(PUBLIC, p), 'utf8')) as unknown
const catalog = parseCatalog(readJson('episodes/index.json'))
const load = (file: string) => parseEpisode(readJson(`episodes/${file}`))

describe('公開する記録（morphjev の書き出し）', () => {
  it('一覧は 4 つのプリセットの全段階、13 本を指し、どのファイルもある', () => {
    expect(catalog.presets.map((p) => p.id)).toEqual(['normal', 'ice', 'noise', 'push'])
    expect(catalog.presets.flatMap((p) => p.levels).length).toBe(13)
    const push = catalog.presets.find((p) => p.id === 'push')!
    expect(push.levels.map((l) => l.label)).toEqual(['0 N', '5 N', '8 N', '10 N', '12 N'])
    for (const p of catalog.presets) {
      expect(p.levels.some((l) => l.level === p.defaultLevel)).toBe(true)
      for (const l of p.levels) {
        expect(existsSync(join(PUBLIC, 'episodes', episodeFile(catalog, { presetId: p.id, level: l.level })))).toBe(true)
        const src = load(l.file)
        expect(src.meta.preset).toBe(p.id)
        expect(src.meta.level).toBe(l.level)
      }
    }
  })

  it('見た目の形とメッシュがそろっている', () => {
    const visual = parseVisual(readJson('scene/visual.json'), '/scene/')
    const src = load('normal/0.json')
    expect(src.bodies).toContain('camera_mount')
    for (const name of [...src.bodies, ...src.ghostBodies]) expect(visual.bodies.get(name)?.length).toBeGreaterThan(0)
    for (const geoms of visual.bodies.values()) {
      for (const g of geoms) {
        if (g.shape.kind === 'mesh') expect(existsSync(join(PUBLIC, g.shape.url))).toBe(true)
      }
    }
    expect(existsSync(join(PUBLIC, 'scene', 'LICENSE-robot.txt'))).toBe(true)
  })

  it('予測は高・中・低の目安のまま読み、数値を持たない', () => {
    for (const p of catalog.presets) {
      for (const l of p.levels) {
        const src = load(l.file)
        expect(src.meta.placeholder).toBe(false)
        for (const s of src.steps) {
          for (const r of candidateRows(s)) expect(['high', 'mid', 'low']).toContain(r.prediction)
          // どの候補も安全確認で外れたステップは、選んだ候補がないので見込みもない。
          const expected = s.selection ? ['high', 'mid', 'low'] : [null]
          expect(expected).toContain(predictionVsResult(s, s.tEnd)?.prediction)
        }
      }
    }
  })

  it('記録に出てくる veto の理由、失敗、キューブの状態は、どれも言葉にできる', () => {
    for (const p of catalog.presets) {
      for (const l of p.levels) {
        const src = load(l.file)
        for (const s of src.steps) {
          expect(OBJECT_STATES as readonly string[]).toContain(s.currentObject)
          for (const c of s.candidates) for (const r of c.vetoReasons) expect(vetoReasonText(r)).not.toBe('安全確認で外れた')
          if (s.stepFailure) expect(failureText(s.stepFailure)).not.toBe('うまくいかなかった')
        }
        if (src.outcome?.failureReason) expect(failureText(src.outcome.failureReason)).not.toBe('うまくいかなかった')
      }
    }
  })

  it('8 N までは箱に入れられ、10 N と 12 N は安全に止まる', () => {
    for (const f of ['push/0.json', 'push/1.json', 'push/2.json']) expect(load(f).outcome?.success).toBe(true)
    for (const f of ['push/3.json', 'push/4.json']) {
      const stopped = load(f).outcome
      expect(stopped?.success).toBe(false)
      expect(failureText(stopped?.failureReason ?? null)).toBe('安全に動ける候補がなくなり、止まった')
    }
  })

  it('ノイズ 4 倍は、決められた回数のうちに終わらなかったことを隠さない', () => {
    const outcome = load('noise/2.json').outcome
    expect(outcome?.success).toBe(false)
    expect(failureText(outcome?.failureReason ?? null)).toBe('決められた回数のうちに終わらなかった')
  })

  it('決まった手順のやり直しは、候補から選んだものとして出さない', () => {
    const src = load('noise/1.json')
    const recovery = src.steps.filter((s) => selectionKind(s) === 'recovery')
    expect(recovery.length).toBeGreaterThan(0)
    for (const s of recovery) {
      expect(s.executed).toBe('recover')
      expect(candidateRows(s).some((r) => r.selected)).toBe(false)
      const html = renderToString(<InsightPanel source={src} t={(s.tStart + s.tEnd) / 2} />)
      expect(html).toContain('決まった手順でやり直しました')
      expect(html).toContain('やり直しの見込み')
      expect(html).not.toContain('選んだ候補の見込み')
    }
  })

  it('評価役の名前や選んだ仕組みの名前は、画面に出さない', () => {
    for (const p of catalog.presets) {
      for (const l of p.levels) {
        const src = load(l.file)
        for (const t of [0, src.duration / 2, src.duration]) {
          const text = renderToString(<InsightPanel source={src} t={t} />).replace(/<[^>]*>/g, ' ')
          expect(text).not.toMatch(/evaluator|recovery|selector/i)
          expect(text).not.toMatch(/\d+%|\d+(\.\d+)?\s*(mm|°|rad)|しきい値/)
        }
      }
    }
  })

  it('知らない失敗の名前はそのまま出さない', () => {
    expect(failureText('something_new')).toBe('うまくいかなかった')
  })
})
