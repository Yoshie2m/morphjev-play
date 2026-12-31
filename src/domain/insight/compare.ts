import type { EpisodeMeta, Step } from '../feed/model'

// 並べて再生（006）のための読み取り。左右の記録が同じ条件か、どのステップで違う候補を選んだか。
// 数字は返さず、画面は言葉と印だけで違いを見せる（憲法 III・VI）。

/**
 * 左右の記録で、比べる点（選び方）以外の条件が違うところ。空なら並べて見せてよい。
 * 場面の違いは公開ビルドの見張り（scripts/check-publish.mjs）が生の meta で確かめる。
 */
export function pairProblems(a: EpisodeMeta, b: EpisodeMeta): string[] {
  const out: string[] = []
  const same = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null)
  if (a.preset !== b.preset) out.push('プリセット')
  if (a.level !== b.level) out.push('段階')
  if (!same(a.seed, b.seed)) out.push('種')
  if (!same(a.perturbation, b.perturbation)) out.push('摩擦と重さ')
  if (!same(a.obsNoiseScale, b.obsNoiseScale)) out.push('観測ノイズ')
  if (!same(a.push, b.push)) out.push('押す力')
  if (a.task !== b.task) out.push('作業')
  if (a.placeholder !== b.placeholder) out.push('仮データかどうか')
  return out
}

function choice(s: Step | undefined): string {
  if (!s) return ''
  return `${s.executed ?? ''}|${s.selection?.candidateId ?? ''}`
}

/**
 * steps のうち、もう片方の同じ順番のステップと違う候補を選んだものの番号（steps の添字）。
 * もう片方にその順番のステップがないときは印を付けない（終わり方の違いとして見せる）。
 */
export function differentChoices(steps: readonly Step[], other: readonly Step[]): Set<number> {
  const out = new Set<number>()
  steps.forEach((s, i) => {
    const o = other[i]
    if (o && choice(s) !== choice(o)) out.add(i)
  })
  return out
}
