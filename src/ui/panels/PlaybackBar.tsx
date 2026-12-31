import type { FrameSource } from '../../domain/feed/model'
import { timelineSegments } from '../../domain/insight/model'
import type { Clock, Speed } from '../../domain/playback/clock'
import { SPEEDS } from '../../domain/playback/clock'
import { Badge, Button, Segmented, Slider, Toggle } from '../components'
import { clockText } from '../format'
import { chooseSpeed, seekTo, togglePlaying } from '../state/appStore'
import type { CameraView } from '../stage/views'
import { CAMERA_VIEWS } from '../stage/views'

interface Props {
  readonly source: FrameSource
  readonly clock: Clock
  readonly view: CameraView
  readonly onView: (v: CameraView) => void
  readonly showGhost: boolean
  readonly onGhost: (on: boolean) => void
  /** 並べて再生（006）のとき。射の帯と結果は左右の舞台の下に出すので、ここでは出さない。 */
  readonly compare?: boolean
}

/** 再生・一時停止、速度、射ごとの帯つきの時間軸、視点。 */
export function PlaybackBar({ source, clock, view, onView, showGhost, onGhost, compare = false }: Props) {
  const segments = compare ? [] : timelineSegments(source)
  // 時間軸の長さは時計に合わせる（並べて再生では長い方の記録）。
  const duration = clock.duration
  const d = duration || 1
  return (
    <div className="playback">
      <div className="playback-row">
        <Button variant="primary" onClick={togglePlaying} label={clock.playing ? '一時停止' : '再生'}>
          {clock.playing ? <PauseIcon /> : <PlayIcon />}
        </Button>
        <div className="timeline">
          <div className="timeline-bands" aria-hidden="true">
            {segments.map((s) => (
              <span
                key={s.stepIndex}
                className={`band band-${s.morphism || 'other'}${s.failed ? ' band-failed' : ''}`}
                style={{ left: `${(s.tStart / d) * 100}%`, width: `${((s.tEnd - s.tStart) / d) * 100}%` }}
                title={s.label}
              >
                <span className="band-label">{s.label}</span>
              </span>
            ))}
          </div>
          <Slider
            className="timeline-range"
            label="再生位置"
            min={0}
            max={d}
            step={0.01}
            value={clock.t}
            valueText={`${clockText(clock.t)} / ${clockText(duration)}`}
            onChange={seekTo}
          />
        </div>
        <span className="time" aria-hidden="true">
          {clockText(clock.t)} / {clockText(duration)}
        </span>
        {!compare && source.outcome && (
          <Badge tone={source.outcome.success ? 'strong' : 'alert'}>{source.outcome.success ? '結果：成功' : '結果：失敗'}</Badge>
        )}
      </div>
      <div className="playback-row playback-options">
        <Segmented<Speed>
          label="速度"
          options={SPEEDS.map((s) => ({ value: s, label: `${s}倍` }))}
          value={clock.speed}
          onChange={chooseSpeed}
        />
        <Segmented<CameraView>
          label="視点"
          options={CAMERA_VIEWS.map((v) => ({ value: v.id, label: v.label }))}
          value={view}
          onChange={onView}
        />
        {source.ghostBodies.length > 0 ? (
          <Toggle checked={showGhost} onChange={onGhost}>
            ゴースト（指令した姿勢）
          </Toggle>
        ) : (
          <span className="help">この記録には指令した姿勢（ゴースト）がありません。</span>
        )}
      </div>
    </div>
  )
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M5 3.5v11l9-5.5z" fill="currentColor" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <rect x="4" y="3.5" width="3.5" height="11" rx="1" fill="currentColor" />
      <rect x="10.5" y="3.5" width="3.5" height="11" rx="1" fill="currentColor" />
    </svg>
  )
}
