import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EpisodeFormatError, parseEpisode, parseVisual } from '../src/adapters/morphjev-export'

const PUBLIC = join(__dirname, '..', 'public', 'samples')
const readJson = (p: string) => JSON.parse(readFileSync(join(PUBLIC, p), 'utf8')) as unknown

function minimal(over: Record<string, unknown> = {}) {
  return {
    schema_version: 'demo-0.1.0',
    meta: { preset: 'normal', level: 0, quat_order: 'wxyz', up_axis: 'z' },
    bodies: ['cube'],
    joints: ['j'],
    frames: {
      t: [0, 1],
      step: [0, 0],
      xpos: [[[0, 0, 0]], [[1, 0, 1]]],
      xquat: [[[1, 0, 0, 0]], [[1, 0, 0, 0]]],
      qpos: [[0], [2]],
      ctrl: [[0], [2]],
    },
    steps: [],
    ...over,
  }
}

describe('エピソード JSON の読み込み', () => {
  it('仮データを読める', () => {
    const src = parseEpisode(readJson('episodes/normal/0.json'))
    expect(src.meta.placeholder).toBe(true)
    expect(src.bodies).toContain('cube')
    expect(src.steps.length).toBeGreaterThan(0)
    expect(src.duration).toBeGreaterThan(1)
    expect(src.frameAt(0).bodies).toHaveLength(src.bodies.length)
    expect(src.frameAt(1).ghostBodies).toHaveLength(src.ghostBodies.length)
    expect(src.toolTrail().length).toBeGreaterThan(10)
  })

  it('フレームの間は補間し、範囲外は端に丸める', () => {
    const src = parseEpisode(minimal())
    const mid = src.frameAt(0.5)
    expect(mid.bodies[0]!.position[0]).toBeCloseTo(0.5)
    expect(mid.bodies[0]!.position[1]).toBeCloseTo(0.5) // MuJoCo の z → サイトの y
    expect(mid.jointActual[0]).toBeCloseTo(1)
    expect(src.frameAt(-3).t).toBe(0)
    expect(src.frameAt(9).t).toBe(1)
  })

  it('体ごとに平らに並べた xpos も読める', () => {
    const src = parseEpisode(
      minimal({
        frames: { t: [0], xpos: [[0, 0, 2]], xquat: [[1, 0, 0, 0]] },
      }),
    )
    expect(src.frameAt(0).bodies[0]!.position).toEqual([0, 2, -0])
  })

  it('知らない形式ははっきり断る', () => {
    expect(() => parseEpisode(minimal({ schema_version: 'demo-1.0.0' }))).toThrow(EpisodeFormatError)
    expect(() => parseEpisode(minimal({ meta: { preset: 'x', quat_order: 'xyzw' } }))).toThrow(/quat_order/)
    expect(() => parseEpisode(minimal({ frames: { t: [0, 1], xpos: [[[0, 0, 0]]], xquat: [] } }))).toThrow(EpisodeFormatError)
  })

  it('visual.json を読み、メッシュの場所の .. は断る', () => {
    const v = parseVisual(readJson('scene/visual.json'), '/scene/')
    expect(v.bodies.get('cube')?.length).toBe(1)
    expect(v.world.length).toBeGreaterThan(0)
    expect(() => parseVisual({ quat_order: 'wxyz', up_axis: 'z', bodies: { a: [{ type: 'mesh', mesh: '../x.stl' }] } }, '/scene/')).toThrow()
    const m = parseVisual({ quat_order: 'wxyz', up_axis: 'z', bodies: { a: [{ type: 'mesh', mesh: 'assets/base.stl' }] } }, '/scene/')
    expect(m.bodies.get('a')?.[0]?.shape).toEqual({ kind: 'mesh', url: '/scene/assets/base.stl', scale: [1, 1, 1] })
  })
})
