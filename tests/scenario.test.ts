import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { episodeFile, initialSelection, parseCatalog, selectLevel, selectPreset } from '../src/domain/scenario/model'

const catalog = parseCatalog(JSON.parse(readFileSync(join(__dirname, '..', 'public', 'samples', 'episodes', 'index.json'), 'utf8')))

describe('プリセットと段階', () => {
  it('4 つのプリセットがあり、最初は「通常」', () => {
    expect(catalog.presets.map((p) => p.name)).toEqual(['通常', '氷の上', 'センサーノイズ大', '外乱テスト'])
    expect(initialSelection(catalog)).toEqual({ presetId: 'normal', level: 0 })
  })

  it('段階はいちばん近い段階に丸める', () => {
    const ice = selectPreset(catalog, 'ice')
    expect(selectLevel(catalog, ice, 2.4).level).toBe(2)
    expect(selectLevel(catalog, ice, 99).level).toBe(3)
    expect(episodeFile(catalog, selectLevel(catalog, ice, 2))).toBe('ice/2.json')
  })

  it('エピソードの場所に .. や絶対パスは使えない', () => {
    expect(() => parseCatalog({ presets: [{ id: 'a', levels: [{ level: 0, file: '../x.json' }] }] })).toThrow()
    expect(() => parseCatalog({ presets: [{ id: 'a', levels: [{ level: 0, file: 'https://e.example/x.json' }] }] })).toThrow()
  })
})
