import { describe, expect, it } from 'vitest'
import { advance, createClock, seek, setPlaying, setSpeed, switchEpisode } from '../src/domain/playback/clock'

describe('再生の時計', () => {
  it('速度に合わせて進み、終わりで止まる', () => {
    let c = setSpeed(createClock(2), 0.5)
    c = advance(c, 1)
    expect(c.t).toBeCloseTo(0.5)
    c = advance(c, 10)
    expect(c.t).toBe(2)
    expect(c.playing).toBe(false)
    expect(c.ended).toBe(true)
  })

  it('終わりで再生を押すと最初から流す', () => {
    const c = setPlaying(advance(createClock(1), 5), true)
    expect(c.t).toBe(0)
    expect(c.playing).toBe(true)
  })

  it('止まっているあいだは進まない', () => {
    const c = advance(createClock(3, { playing: false }), 1)
    expect(c.t).toBe(0)
  })

  it('好きな時刻へ移動でき、範囲外は丸める', () => {
    expect(seek(createClock(3), 9).t).toBe(3)
    expect(seek(createClock(3), -1).t).toBe(0)
  })

  it('エピソードを替えても同じ時刻から続ける', () => {
    const c = switchEpisode(seek(createClock(8), 5), 10)
    expect(c.t).toBe(5)
    expect(switchEpisode(seek(createClock(8), 7), 6).t).toBe(6)
  })
})
