import type { FrameSource } from '../../domain/feed/model'
import { timelineSegments } from '../../domain/insight/model'
import type { Clock } from '../../domain/playback/clock'
import { SPEEDS } from '../../domain/playback/clock'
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
}

/** 再生・一時停止、速度、射ごとの帯つきの時間軸、視点。 */
export function PlaybackBar({ source, clock, view, onView, showGhost, onGhost }: Props) {
  const segments = timelineSegments(source)
  const d = source.duration || 1
  return (
    <div className="playback">
      <div className="playback-row">
        <button
          type="button"
          className="button button-primary"
          onClick={togglePlaying}
          aria-label={clock.playing ? '一時停止' : '再生'}
        >
          {clock.playing ? <PauseIcon /> : <PlayIcon />}
        </button>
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
          <input
            type="range"
            className="timeline-range"
            min={0}
            max={d}
            step={0.01}
            value={clock.t}
            aria-label="再生位置"
            aria-valuetext={`${clockText(clock.t)} / ${clockText(source.duration)}`}
            onChange={(e) => seekTo(Number(e.currentTarget.value))}
          />
        </div>
        <span className="time" aria-hidden="true">
          {clockText(clock.t)} / {clockText(source.duration)}
        </span>
        {source.outcome && (
          <span className={`result ${source.outcome.success ? 'is-success' : 'is-failure'}`}>
            {source.outcome.success ? '結果：成功' : '結果：失敗'}
          </span>
        )}
      </div>
      <div className="playback-row playback-options">
        <div className="segmented" role="radiogroup" aria-label="速度">
          {SPEEDS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={clock.speed === s} onClick={() => chooseSpeed(s)}>
              {s}倍
            </button>
          ))}
        </div>
        <div className="segmented" role="radiogroup" aria-label="視点">
          {CAMERA_VIEWS.map((v) => (
            <button key={v.id} type="button" role="radio" aria-checked={view === v.id} onClick={() => onView(v.id)}>
              {v.label}
            </button>
          ))}
        </div>
        {source.ghostBodies.length > 0 ? (
          <label className="toggle">
            <input type="checkbox" checked={showGhost} onChange={(e) => onGhost(e.currentTarget.checked)} />
            ゴースト（指令した姿勢）
          </label>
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
