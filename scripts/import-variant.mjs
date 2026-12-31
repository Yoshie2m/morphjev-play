// 比べる側（並べて再生の 2 つ目）の記録を取り込む（specs/006-side-by-side-compare）。
//   node scripts/import-variant.mjs <書き出しの episodes/ フォルダ> <variant id>
// 書き出しのファイルは中身を変えずに public/episodes/<variant id>/ へ写し、
// public/episodes/index.json の各段階の files に場所を足す。記録そのものには手を加えない（憲法 I）。
// 呼び名と説明（variants）は index.json に手で書く。
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const [from, variant] = process.argv.slice(2)
if (!from || !variant || !/^[a-z][a-z0-9_-]*$/.test(variant)) {
  console.error('使い方：node scripts/import-variant.mjs <書き出しの episodes/ フォルダ> <variant id（英小文字）>')
  process.exit(1)
}
const indexPath = join(ROOT, 'public/episodes/index.json')
const index = JSON.parse(readFileSync(indexPath, 'utf8'))
const theirs = JSON.parse(readFileSync(join(from, 'index.json'), 'utf8'))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const shape = (ix) => ix.presets.map((p) => [p.id, p.levels.map((l) => [l.level, l.label, l.file])])
if (!same(shape(index), shape(theirs))) {
  console.error('プリセットと段階の並びが、今の index.json と合いません')
  process.exit(1)
}
for (const p of index.presets) {
  for (const l of p.levels) {
    const src = join(from, l.file)
    if (!existsSync(src)) {
      console.error(`${src} がありません`)
      process.exit(1)
    }
    const rel = `${variant}/${l.file}`
    const dst = join(ROOT, 'public/episodes', rel)
    mkdirSync(dirname(dst), { recursive: true })
    copyFileSync(src, dst)
    l.files = { ...(l.files ?? {}), [variant]: rel }
  }
}
writeFileSync(indexPath, `${JSON.stringify(index, null, 1)}\n`)
console.log(`${variant} の記録を取り込みました。variants の呼び名を index.json に書いてください。`)
