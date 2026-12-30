import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseEpisode } from '../src/adapters/morphjev-export'
import { candidateRows, predictionLevel, predictionVsResult, stepAt, timelineSegments, vetoReasonText } from '../src/domain/insight/model'

const load = (p: string) => parseEpisode(JSON.parse(readFileSync(join(__dirname, '..', 'public', 'samples', 'episodes', p), 'utf8')))

describe('判断の見える化', () => {
  it('予測は高・中・低の目安にする', () => {
    expect(predictionLevel(0.97)).toBe('high')
    expect(predictionLevel(0.6)).toBe('mid')
    expect(predictionLevel(0.2)).toBe('low')
    expect(predictionLevel(null)).toBeNull()
  })

  it('veto の理由は言葉にし、数値を出さない', () => {
    expect(vetoReasonText('min_collision_distance 7.2 mm < 10 mm')).toBe('机や箱にぶつかりそう')
    expect(vetoReasonText('something_new 0.0123')).toBe('安全確認で外れた')
  })

  it('候補の行に数値の予測やしきい値が入らない', () => {
    const src = load('normal/0.json')
    for (const s of src.steps) {
      for (const r of candidateRows(s)) {
        expect(JSON.stringify(r)).not.toMatch(/\d+\s*mm|0\.\d/)
      }
      expect(candidateRows(s).filter((r) => r.selected)).toHaveLength(1)
    }
  })

  it('実行が終わるまでは結果を出さない', () => {
    const src = load('normal/0.json')
    const s = src.steps[0]!
    expect(predictionVsResult(s, s.tStart)?.postconditionMet).toBeNull()
    expect(predictionVsResult(s, s.tEnd)?.postconditionMet).toBe(true)
  })

  it('やり直しのある回では、時間軸に失敗の印が付く', () => {
    const src = load('ice/3.json')
    const segs = timelineSegments(src)
    expect(segs.some((s) => s.failed)).toBe(true)
    expect(segs.some((s) => s.morphism === 'recover')).toBe(true)
    expect(stepAt(src.steps, src.duration)?.index).toBe(src.steps.length - 1)
  })
})
