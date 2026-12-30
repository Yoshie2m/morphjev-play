import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseEpisode, parseVisual } from '../src/adapters/morphjev-export'
import { OBJECT_STATES, candidateRows, predictionVsResult, vetoReasonText } from '../src/domain/insight/model'
import { episodeFile, parseCatalog } from '../src/domain/scenario/model'
import { failureText } from '../src/ui/format'

// 公開する記録（morphjev の書き出し demo-0.2.0）を、サイトがそのまま読めるかを確かめる。
const PUBLIC = join(__dirname, '..', 'public')
const readJson = (p: string) => JSON.parse(readFileSync(join(PUBLIC, p), 'utf8')) as unknown
const catalog = parseCatalog(readJson('episodes/index.json'))
const load = (file: string) => parseEpisode(readJson(`episodes/${file}`))

describe('公開する記録（morphjev の書き出し）', () => {
  it('一覧は通常と外乱テストの 8 N・10 N だけを指し、どのファイルもある', () => {
    expect(catalog.presets.map((p) => p.id)).toEqual(['normal', 'push'])
    const push = catalog.presets.find((p) => p.id === 'push')!
    expect(push.levels.map((l) => l.label)).toEqual(['8 N', '10 N'])
    expect(push.levels.some((l) => l.level === push.defaultLevel)).toBe(true)
    for (const p of catalog.presets) {
      for (const l of p.levels) {
        expect(existsSync(join(PUBLIC, 'episodes', episodeFile(catalog, { presetId: p.id, level: l.level })))).toBe(true)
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

  it('8 N は箱に入れられ、10 N は安全に止まる', () => {
    expect(load('push/2.json').outcome?.success).toBe(true)
    const stopped = load('push/3.json').outcome
    expect(stopped?.success).toBe(false)
    expect(failureText(stopped?.failureReason ?? null)).toBe('安全に動ける候補がなくなり、止まった')
  })

  it('知らない失敗の名前はそのまま出さない', () => {
    expect(failureText('something_new')).toBe('うまくいかなかった')
  })
})
