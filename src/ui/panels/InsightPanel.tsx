import type { FrameSource } from '../../domain/feed/model'
import {
  DEVIATION_LEVEL_LABELS,
  OBJECT_STATES,
  OBJECT_STATE_LABELS,
  PREDICTION_LEVEL_LABELS,
  candidateRows,
  deviationRatio,
  jointRows,
  morphismLabel,
  predictionVsResult,
  stepAt,
} from '../../domain/insight/model'
import type { PredictionLevel } from '../../domain/insight/model'
import { failureText } from '../format'

interface Props {
  readonly source: FrameSource
  readonly t: number
}

/**
 * 内部状態のリアルタイム表示：いまの射と状態、候補と選択、関節の指令と実際のずれ、力。
 * 判断は「候補と選択まで」を見せる。予測は高・中・低の目安だけで、予測成功率やしきい値の数値は出さない。
 * 関節角や力の数値も、出すかどうかが決まるまでは出さない（憲法 III：決まるまでは出さない側に倒す）。
 */
export function InsightPanel({ source, t }: Props) {
  const frame = source.frameAt(t)
  const step = stepAt(source.steps, t)
  const rows = candidateRows(step)
  const pvr = predictionVsResult(step, t)
  const joints = jointRows(source, frame)
  const atEnd = t >= source.duration - 1e-6
  const placed = atEnd && source.outcome?.success === true
  const objectState = placed ? 'Placed' : (step?.currentObject ?? 'Scene')
  const push = frame.pushForceN ? Math.hypot(...frame.pushForceN) : 0
  const gripping = (frame.gripForceN ?? 0) > 0.05

  return (
    <section className="card insight" aria-labelledby="insight-title">
      <h2 id="insight-title" className="card-title">
        内部状態
      </h2>

      <div className="now">
        <div>
          <span className="now-label">いまの射</span>
          <span className="now-value">{morphismLabel(step?.executed)}</span>
        </div>
        <ol className="states" aria-label="キューブの状態">
          {OBJECT_STATES.map((s) => (
            <li key={s} aria-current={s === objectState ? 'step' : undefined}>
              {OBJECT_STATE_LABELS[s]}
            </li>
          ))}
        </ol>
      </div>

      <h3 className="sub-title">候補と選択</h3>
      {rows.length === 0 ? (
        <p className="help">このステップの候補はありません。</p>
      ) : (
        <table className="candidates">
          <thead>
            <tr>
              <th scope="col">候補</th>
              <th scope="col">先読みの見込み</th>
              <th scope="col">判定</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.selected ? 'is-selected' : r.vetoed ? 'is-vetoed' : undefined}>
                <th scope="row">{r.label}</th>
                <td>
                  <PredictionChip level={r.prediction} />
                </td>
                <td>
                  {r.selected ? '選ばれた' : r.vetoed ? '安全確認で外れた' : '選ばれなかった'}
                  {r.vetoed && r.vetoReasons.length > 0 && <span className="params">{r.vetoReasons.join('、')}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {pvr && (
        <dl className="facts">
          <div>
            <dt>選んだ候補の見込み</dt>
            <dd>
              <PredictionChip level={pvr.prediction} />
            </dd>
          </div>
          <div className={pvr.surprised ? 'is-surprise' : undefined}>
            <dt>結果</dt>
            <dd>
              {pvr.postconditionMet === null
                ? '実行中'
                : pvr.postconditionMet
                  ? 'できた'
                  : `できなかった（${failureText(step?.stepFailure ?? null)}）`}
            </dd>
          </div>
        </dl>
      )}

      <h3 className="sub-title">力</h3>
      <dl className="facts">
        <div>
          <dt>つかむ力</dt>
          <dd>{gripping ? 'つかんでいる' : '離している'}</dd>
        </div>
        <div className={push > 0 ? 'is-surprise' : undefined}>
          <dt>外乱（横から押す力）</dt>
          <dd>{push > 0 ? '押されている' : 'なし'}</dd>
        </div>
      </dl>

      <h3 className="sub-title">関節（指令と実際のずれ）</h3>
      <ul className="joints">
        {joints.map((j) => (
          <li key={j.name}>
            <span className="joint-name">{j.name}</span>
            <span className="joint-bar" aria-hidden="true">
              <span className="joint-bar-fill" style={{ width: `${deviationRatio(j.error) * 100}%` }} />
            </span>
            <span className="joint-level">{j.deviation ? DEVIATION_LEVEL_LABELS[j.deviation] : '—'}</span>
          </li>
        ))}
      </ul>

      {atEnd && source.outcome && (
        <p className={`outcome ${source.outcome.success ? 'is-success' : 'is-failure'}`} role="status">
          {source.outcome.success
            ? '箱に入れられました。'
            : `${failureText(source.outcome.failureReason)}。プリセットを変えてもう一度。`}
        </p>
      )}
    </section>
  )
}

function PredictionChip({ level }: { level: PredictionLevel | null }) {
  if (!level) return <>—</>
  return <span className={`prediction prediction-${level}`}>{PREDICTION_LEVEL_LABELS[level]}</span>
}
