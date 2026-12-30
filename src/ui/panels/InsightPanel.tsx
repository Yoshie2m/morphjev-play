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
  selectionKind,
  stepAt,
} from '../../domain/insight/model'
import type { PredictionLevel } from '../../domain/insight/model'
import { Badge, Card, Fact, Facts } from '../components'
import type { BadgeTone } from '../components'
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
  const kind = selectionKind(step)
  const joints = jointRows(source, frame)
  const atEnd = t >= source.duration - 1e-6
  const placed = atEnd && source.outcome?.success === true
  const objectState = placed ? 'Placed' : (step?.currentObject ?? 'Scene')
  const push = frame.pushForceN ? Math.hypot(...frame.pushForceN) : 0
  const gripping = (frame.gripForceN ?? 0) > 0.05

  return (
    <Card title="内部状態" className="insight">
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

      {kind === 'recovery' && (
        <p className="help">
          {rows.length > 0 && rows.every((r) => r.vetoed)
            ? 'どの候補も安全確認で外れたので、決まった手順でやり直しました。'
            : '候補からは選ばず、決まった手順でやり直しました。'}
        </p>
      )}

      {pvr && (
        <Facts>
          <Fact term={kind === 'recovery' ? 'やり直しの見込み' : '選んだ候補の見込み'}>
            <PredictionChip level={pvr.prediction} />
          </Fact>
          <Fact term="結果" alert={pvr.surprised}>
              {pvr.postconditionMet === null
                ? '実行中'
                : pvr.postconditionMet
                  ? 'できた'
                  : `できなかった（${failureText(step?.stepFailure ?? null)}）`}
          </Fact>
        </Facts>
      )}

      <h3 className="sub-title">力</h3>
      <Facts>
        <Fact term="つかむ力">{gripping ? 'つかんでいる' : '離している'}</Fact>
        <Fact term="外乱（横から押す力）" alert={push > 0}>
          {push > 0 ? '押されている' : 'なし'}
        </Fact>
      </Facts>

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
    </Card>
  )
}

const PREDICTION_TONES: Readonly<Record<PredictionLevel, BadgeTone>> = { high: 'strong', mid: 'muted', low: 'alert' }

/** 見込みの高・中・低。色だけでなく字と濃さでも見分けられる。 */
function PredictionChip({ level }: { level: PredictionLevel | null }) {
  if (!level) return <>—</>
  return <Badge tone={PREDICTION_TONES[level]}>{PREDICTION_LEVEL_LABELS[level]}</Badge>
}
