import { clamp } from '../math'

// Playback（再生）コンテキスト：再生位置、速度、一時停止、好きな時刻への移動。
// 時計は純粋な値で、時間の進め方（requestAnimationFrame など）は UI が受け持つ。

export const SPEEDS = [0.5, 1] as const
export type Speed = (typeof SPEEDS)[number]

export interface Clock {
  readonly t: number
  readonly duration: number
  readonly playing: boolean
  readonly speed: Speed
  /** 終わりまで来たら最初に戻るか。 */
  readonly loop: boolean
  /** 最後まで再生してから止まったか。 */
  readonly ended: boolean
}

export function createClock(duration: number, opts: Partial<Pick<Clock, 'playing' | 'speed' | 'loop'>> = {}): Clock {
  return { t: 0, duration, playing: opts.playing ?? true, speed: opts.speed ?? 1, loop: opts.loop ?? false, ended: false }
}

/** 実時間 dt 秒ぶん進める。 */
export function advance(c: Clock, dt: number): Clock {
  if (!c.playing || dt <= 0) return c
  const next = c.t + dt * c.speed
  if (next < c.duration) return { ...c, t: next }
  if (c.loop && c.duration > 0) return { ...c, t: next % c.duration }
  return { ...c, t: c.duration, playing: false, ended: true }
}

export function seek(c: Clock, t: number): Clock {
  return { ...c, t: clamp(t, 0, c.duration), ended: false }
}

export function setPlaying(c: Clock, playing: boolean): Clock {
  // 終わりで止まっているときに再生を押したら、最初から流す。
  if (playing && c.ended) return { ...c, t: 0, playing: true, ended: false }
  return { ...c, playing }
}

export function setSpeed(c: Clock, speed: Speed): Clock {
  return { ...c, speed }
}

/**
 * 別のエピソードに切り替えたときの時計。
 * 同じ時刻から続けると、プリセットの違いが比べやすい。
 */
export function switchEpisode(c: Clock, duration: number): Clock {
  return { ...c, duration, t: clamp(c.t, 0, duration), ended: c.ended && c.t >= duration }
}
