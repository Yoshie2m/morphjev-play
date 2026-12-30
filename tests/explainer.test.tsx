import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Explainer, PAPER_URL } from '../src/ui/explainer/Explainer'

// 下部の解説は、考え方と工夫までを言葉で書く（憲法 III・V・VI、specs/005-site-explainer）。
describe('下部の解説', () => {
  const html = renderToString(<Explainer />)
  const text = html.replace(/<[^>]*>/g, ' ') // 見える文字だけを調べる

  it('3つの節と構成図がある', () => {
    for (const heading of ['制御手法を選んだ理由', '計画と実行のずれのモデル化', '特異点回避とパラメータ設計の工夫']) {
      expect(text).toContain(heading)
    }
    expect(html).toContain('<figure')
    expect(text).toContain('計画側（先読みの世界）')
    expect(text).toContain('実行側（乱れのある世界）')
  })

  it('数値、単位つきの値、割合を出さない', () => {
    expect(text).not.toMatch(/\d+(\.\d+)?\s*(%|％|mm|cm|N|°|rad|秒|回|本|倍)/)
    expect(text).not.toMatch(/しきい値|閾値/)
  })

  it('評価に使うモデルの名前を出さない', () => {
    // morphjev の名前に含まれる小文字の jev は数えない
    expect(text).not.toMatch(/Jev|TypeSafe/)
  })

  it('安全はコードの決まった規則が受け持つと書く', () => {
    expect(text).toContain('安全はコードが受け持つ')
    expect(text).toContain('決まった規則で外します')
  })

  it('外へのリンクは先行研究の論文だけで、本体のリポジトリへはつながない', () => {
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1])
    expect(hrefs).toEqual([PAPER_URL])
    expect(html).not.toMatch(/github\.com\/Yoshie2m\/morphjev(?!-play)/i)
  })
})

describe('用語集', () => {
  it('評価に使うモデルの名前を出さない', () => {
    const glossary = readFileSync(join(__dirname, '..', 'docs', 'glossary.md'), 'utf8')
    expect(glossary).not.toMatch(/Jev|TypeSafe/)
  })
})
