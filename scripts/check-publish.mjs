// 公開用ビルドの見張り（憲法 I：公開するサイトに載せるのは morphjev で書き出した記録だけ）。
//   node scripts/check-publish.mjs before  … ビルドの前。public/episodes/ と public/scene/ に本物の記録がそろっているか
//   node scripts/check-publish.mjs after   … ビルドの後。dist/ から開発用の見本（samples/）を外し、仮データが残っていないか
// どちらも、問題があれば理由を出して止まる（終了コード 1）。Cloudflare ではビルドが失敗し、デプロイまで進まない。
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pairMetaProblems, variantOf } from './pair-meta.mjs'

const ROOT = join(import.meta.dirname, '..')
const mode = process.argv[2]
const problems = []

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    problems.push(`${relative(ROOT, path)} を JSON として読めません（${e.message}）`)
    return null
  }
}

function isPlaceholder(json) {
  return json?.placeholder === true || json?.meta?.placeholder === true
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

function before() {
  const episodes = join(ROOT, 'public/episodes')
  const scene = join(ROOT, 'public/scene')
  const index = join(episodes, 'index.json')
  const visual = join(scene, 'visual.json')
  for (const p of [index, visual]) {
    if (!existsSync(p)) problems.push(`${relative(ROOT, p)} がありません。morphjev で書き出した記録を置いてください`)
  }
  if (problems.length) return
  const catalog = readJson(index)
  if (isPlaceholder(catalog)) problems.push('public/episodes/index.json が仮データ（placeholder: true）です')
  if (isPlaceholder(readJson(visual))) problems.push('public/scene/visual.json が仮データ（placeholder: true）です')
  for (const preset of catalog?.presets ?? []) {
    for (const level of preset.levels ?? []) {
      const file = join(episodes, String(level.file))
      if (!existsSync(file)) {
        problems.push(`エピソード ${relative(ROOT, file)} がありません（${preset.id} の段階 ${level.level}）`)
        continue
      }
      if (isPlaceholder(readJson(file))) problems.push(`${relative(ROOT, file)} が仮データです`)
      checkPair(episodes, catalog, preset, level)
    }
  }
}

// 並べて再生（specs/006-side-by-side-compare FR-009）：左右の記録は、選び方のほかは同じ条件でなければならない。
function checkPair(episodes, catalog, preset, level) {
  const variants = catalog?.variants ?? []
  if (!level.files || variants.length === 0) return
  if (variants.length !== 2) {
    problems.push(`episodes/index.json の variants は 2 つにしてください（今は ${variants.length} つ）`)
    return
  }
  const metas = []
  for (const v of variants) {
    const rel = level.files[v.id]
    if (!rel) {
      problems.push(`${preset.id} の段階 ${level.level} に ${v.id} の記録の場所がありません`)
      return
    }
    const file = join(episodes, String(rel))
    if (!existsSync(file)) {
      problems.push(`エピソード ${relative(ROOT, file)} がありません（${preset.id} の段階 ${level.level}、${v.id}）`)
      return
    }
    const json = readJson(file)
    if (isPlaceholder(json)) problems.push(`${relative(ROOT, file)} が仮データです`)
    if (variantOf(json?.meta) !== v.id) problems.push(`${relative(ROOT, file)} は ${v.id} の記録ではありません（${variantOf(json?.meta)}）`)
    metas.push(json?.meta)
  }
  const diff = pairMetaProblems(metas[0], metas[1])
  if (diff.length) problems.push(`${preset.id} の段階 ${level.level} の左右の記録で、条件（${diff.join('、')}）が違います`)
}

function after() {
  const dist = join(ROOT, 'dist')
  if (!existsSync(dist)) {
    problems.push('dist/ がありません。先に vite build を実行してください')
    return
  }
  rmSync(join(dist, 'samples'), { recursive: true, force: true })
  for (const file of walk(dist)) {
    const rel = relative(dist, file)
    if (rel.endsWith('.json') && isPlaceholder(readJson(file))) problems.push(`dist/${rel} が仮データです`)
    if (rel.endsWith('.js') && readFileSync(file, 'utf8').includes('samples/')) {
      problems.push(`dist/${rel} が開発用の見本（samples/）を読もうとしています。VITE_DATA_ROOT を空にしてビルドしてください`)
    }
  }
}

if (mode === 'before') before()
else if (mode === 'after') after()
else problems.push('使い方：node scripts/check-publish.mjs before|after')

if (problems.length) {
  console.error('公開用ビルドを止めました：')
  for (const p of problems) console.error(`- ${p}`)
  process.exit(1)
}
console.log(mode === 'before' ? '公開する記録がそろっています。' : '公開用の dist/ に仮データはありません。')
