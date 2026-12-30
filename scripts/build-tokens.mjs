#!/usr/bin/env node
// デザインシステム「morphjev Play」の tokens.json から CSS 変数（src/ui/theme/tokens.css）を作る。
// tokens.json はデザインシステムの project/tokens.json の写しで、値を変えるときはデザインシステムから先に直す。
//
// 使い方：node scripts/build-tokens.mjs        （tokens.css を書き直す）
//         node scripts/build-tokens.mjs --check（tokens.css が tokens.json とずれていたら失敗する）

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'src/ui/theme/tokens.json')
const OUT = join(ROOT, 'src/ui/theme/tokens.css')

export function buildTokensCss(tokens) {
  const themes = tokens.color.themes.map((t) => t.id)
  const [first, ...rest] = themes
  const colorLines = (theme) =>
    tokens.color.tokens.map((t) => {
      const v = typeof t.value === 'string' ? t.value : (t.value[theme] ?? t.value[first])
      return `  --${t.name}: ${v.toLowerCase()};`
    })

  const fam = Object.entries(tokens.type.families).map(([k, v]) => `  --font-${k}: ${v.replace(/"/g, "'")};`)
  const type = []
  const classes = []
  for (const group of tokens.type.groups) {
    for (const s of group.styles) {
      const lh = typeof s.lineHeight === 'number' ? String(s.lineHeight) : s.lineHeight
      type.push(
        `  --type-${s.name}-family: var(--font-${group.family});`,
        `  --type-${s.name}-size: ${s.fontSize};`,
        `  --type-${s.name}-line: ${lh};`,
        `  --type-${s.name}-weight: ${s.fontWeight};`,
      )
      classes.push(
        `.type-${s.name} {`,
        `  font-family: var(--type-${s.name}-family);`,
        `  font-size: var(--type-${s.name}-size);`,
        `  line-height: var(--type-${s.name}-line);`,
        `  font-weight: var(--type-${s.name}-weight);`,
        `}`,
      )
    }
  }
  const list = (fam) => (tokens[fam]?.tokens ?? []).map((t) => `  --${t.name}: ${t.value};`)

  return [
    `/* ${tokens.name} — generated from tokens.json */`,
    '/* scripts/build-tokens.mjs が作る。手で直さず、デザインシステムの tokens.json を写してから作り直す。 */',
    '',
    ':root {',
    '  color-scheme: light dark;',
    '',
    `  /* 色（${first}） */`,
    ...colorLines(first),
    '',
    '  /* 文字 */',
    ...fam,
    ...type,
    '',
    '  /* 余白 */',
    ...list('spacing'),
    '',
    '  /* 角の丸み */',
    ...list('radius'),
    '}',
    ...rest.flatMap((theme) => [
      '',
      `@media (prefers-color-scheme: ${theme}) {`,
      '  :root {',
      ...colorLines(theme).map((l) => `  ${l}`),
      '  }',
      '}',
    ]),
    '',
    '/* 文字スタイル */',
    ...classes,
    '',
  ].join('\n')
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const css = buildTokensCss(JSON.parse(readFileSync(SRC, 'utf8')))
  if (process.argv.includes('--check')) {
    const current = readFileSync(OUT, 'utf8')
    if (current !== css) {
      console.error('tokens.css が tokens.json とずれています。node scripts/build-tokens.mjs で作り直してください。')
      process.exit(1)
    }
    console.log('tokens.css は tokens.json と一致しています')
  } else {
    writeFileSync(OUT, css)
    console.log(`wrote ${OUT}`)
  }
}
