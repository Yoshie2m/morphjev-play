import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// 公開 URL。SNS の共有画像（og:image）は絶対 URL でないと読まれないので、ビルド時に index.html へ入れる。
// 公開先は Cloudflare Workers（静的アセット）。URL が変わったら、ビルドの環境変数 SITE_URL で上書きする。
const SITE_URL = siteUrl(process.env.SITE_URL ?? 'https://morphjev-play.k-yossi1231.workers.dev/')

function siteUrl(raw: string): string {
  const url = new URL(raw)
  if (url.protocol !== 'https:') throw new Error(`SITE_URL は https にしてください：${raw}`)
  url.search = ''
  url.hash = ''
  return url.href.endsWith('/') ? url.href : `${url.href}/`
}

function siteUrlInHtml(): Plugin {
  return {
    name: 'morphjev-play:site-url',
    transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', SITE_URL),
  }
}

// base は相対パスにして、サブパスに置いてもそのまま動くようにする。
export default defineConfig({
  base: './',
  plugins: [react(), siteUrlInHtml()],
  build: {
    // 3D の部品（three.js が大半で約 720 kB、gzip で約 240 kB）は最初の画面とは別に読むので、
    // 500 kB の警告は出さず、1 MB を超えたら気づけるようにする。
    chunkSizeWarningLimit: 1000,
  },
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
  },
})
