import type { EpisodeMeta } from '../../domain/feed/model'
import { conditionCues, cueLegends } from '../stage/conditionCues'
import { ICE_COLOR } from '../stage/stageColors'

/** 舞台の下の凡例。ゴーストと、記録の条件で出る氷と雲（007）を言葉で示す。数値は出さない。 */
export function StageLegend({ meta }: { meta: EpisodeMeta }) {
  const cues = cueLegends(conditionCues(meta))
  return (
    <>
      <span className="legend">
        <span className="legend-ghost" /> ゴースト＝指令した姿勢
      </span>
      {cues.map((c) => (
        <span key={c.kind} className="legend">
          {/* 氷の色はデザインシステムに無いので、舞台と同じ値をここで渡す。 */}
          <span className={`legend-${c.kind}`} style={c.kind === 'ice' ? { background: ICE_COLOR.light.strong } : undefined} /> {c.text}
        </span>
      ))}
    </>
  )
}
