import type { FrameSource, Step } from '../../domain/feed/model'
import { differentChoices } from '../../domain/insight/compare'
import { morphismLabel, stepAt } from '../../domain/insight/model'
import type { Variant } from '../../domain/scenario/model'
import { failureText } from '../format'

interface Props {
  readonly variant: Variant
  readonly source: FrameSource
  /** もう片方の側のステップ。違う候補を選んだステップに印を付けるのに使う。 */
  readonly otherSteps: readonly Step[]
  readonly t: number
}

/**
 * 並べて再生（006）の片側の見出しと、射の並び、終わり方。
 * 差は射の並びと言葉だけで見せ、回数や割合などの数字は出さない（憲法 III・VI）。
 */
export function CompareStrip({ variant, source, otherSteps, t }: Props) {
  const current = stepAt(source.steps, t)
  const different = differentChoices(source.steps, otherSteps)
  const ended = t >= source.duration - 1e-6
  return (
    <div className="compare-strip">
      <p className="compare-name">{variant.name}</p>
      <ol className="compare-steps" aria-label={`${variant.name}の射の並び`}>
        {source.steps.map((s, i) => (
          <li
            key={s.index}
            className={`compare-step band-${s.executed || 'other'}${different.has(i) ? ' is-different' : ''}`}
            aria-current={s === current && !ended ? 'step' : undefined}
          >
            {morphismLabel(s.executed)}
            {different.has(i) && <span className="visually-hidden">（もう片方と違う候補）</span>}
          </li>
        ))}
      </ol>
      <p className={`compare-ending${ended ? (source.outcome?.success ? ' is-success' : ' is-failure') : ''}`} role="status">
        {ended ? `ここで終わり：${endingText(source)}` : '動いています'}
      </p>
    </div>
  )
}

export function endingText(source: FrameSource): string {
  const o = source.outcome
  if (!o) return '終わり方の記録がありません'
  return o.success ? '箱に入れられた' : failureText(o.failureReason)
}
