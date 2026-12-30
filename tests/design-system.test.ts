import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildTokensCss } from '../scripts/build-tokens.mjs'

const ROOT = join(__dirname, '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

describe('デザインシステムの適用', () => {
  it('tokens.css は tokens.json から作ったものと一致する', () => {
    expect(read('src/ui/theme/tokens.css')).toBe(buildTokensCss(JSON.parse(read('src/ui/theme/tokens.json'))))
  })

  it('画面の CSS は色、文字の大きさ、角の丸みを直に書かず、トークンを使う', () => {
    for (const f of ['src/ui/app.css', 'src/ui/components/components.css', 'src/ui/theme/global.css']) {
      const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '')
      expect(css, f).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      expect(css, f).not.toMatch(/\brgba?\(|\bhsla?\(/i)
      expect(css, f).not.toMatch(/font-size:\s*\d/)
      expect(css, f).not.toMatch(/font-weight:\s*\d/)
      expect(css, f).not.toMatch(/border-radius:\s*\d/)
    }
  })

  it('ロゴはデザインシステムの SVG とバイト単位で同じ', () => {
    const expected: Record<string, string> = {
      'morphjev-play-wordmark-dark.svg': '278710a906392c7a40981c13a1222f3d7c8179669343c422b2df17fb9b2460da',
      'morphjev-play-symbol.svg': '746365469a33fa38800cce3a9390cb184c479091dd7ce37a8b88a7dc9321cc42',
      'morphjev-play-symbol-dark.svg': 'de5a276fdd68ba3b4d58eb480d30c07f57f77d7d186a72bc8e93af909cb893c2',
    }
    expect(readdirSync(join(ROOT, 'public/brand')).sort()).toEqual(Object.keys(expected).sort())
    for (const [name, sha] of Object.entries(expected)) {
      const hash = createHash('sha256').update(readFileSync(join(ROOT, 'public/brand', name))).digest('hex')
      expect(hash, name).toBe(sha)
    }
  })

  it('ファビコンにシンボルを使う', () => {
    const html = read('index.html')
    expect(html).toContain('brand/morphjev-play-symbol.svg')
    expect(html).toContain('brand/morphjev-play-symbol-dark.svg')
  })

  it('名前は morphjev Play と書く（書かない形を使わない）', () => {
    const files = ['index.html', 'src/ui/App.tsx', 'src/ui/panels/ControlPanel.tsx', 'src/ui/panels/InsightPanel.tsx', 'src/ui/panels/PlaybackBar.tsx', 'src/ui/explainer/Explainer.tsx', 'src/ui/explainer/GapDiagram.tsx']
    for (const f of files) {
      expect(read(f), f).not.toMatch(/MorphJev|MORPHJEV|morphjev play\b|Morphjev Play/)
    }
  })
})
