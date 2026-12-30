import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')
const html = readFileSync(join(ROOT, 'index.html'), 'utf8')

/** PNG の幅と高さ（IHDR）。 */
function pngSize(path: string): [number, number] {
  const b = readFileSync(join(ROOT, path))
  expect(b.subarray(1, 4).toString('latin1'), path).toBe('PNG')
  return [b.readUInt32BE(16), b.readUInt32BE(20)]
}

function meta(attr: 'property' | 'name', key: string): string | undefined {
  const m = html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))
  return m?.[1]
}

describe('共有用の画像とメタ情報', () => {
  it('OGP の画像は 1200×630 の PNG で、絶対 URL で指す', () => {
    expect(pngSize('public/og-image.png')).toEqual([1200, 630])
    expect(meta('property', 'og:image')).toBe('%SITE_URL%og-image.png')
    expect(meta('property', 'og:image:width')).toBe('1200')
    expect(meta('property', 'og:image:height')).toBe('630')
    expect(meta('name', 'twitter:card')).toBe('summary_large_image')
  })

  it('タイトル、説明、URL、画像の説明がそろっている', () => {
    for (const key of ['og:title', 'og:description', 'og:url', 'og:image:alt', 'og:site_name']) {
      expect(meta('property', key), key).toBeTruthy()
    }
  })

  it('共有の文には数値を入れない', () => {
    for (const key of ['og:title', 'og:description', 'og:image:alt']) {
      expect(meta('property', key), key).not.toMatch(/[0-9０-９]/)
    }
    expect(meta('name', 'description')).not.toMatch(/[0-9０-９]/)
  })

  it('ホーム画面用のアイコンは 180×180', () => {
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"')
    expect(pngSize('public/apple-touch-icon.png')).toEqual([180, 180])
  })
})
