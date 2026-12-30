import type { Catalog, Selection } from '../../domain/scenario/model'
import { findPreset } from '../../domain/scenario/model'
import { chooseLevel, choosePreset } from '../state/appStore'

interface Props {
  readonly catalog: Catalog
  readonly selection: Selection
  readonly loading: boolean
}

/** プリセットと外乱の強さ。強さは書き出した段階ごとに止まる。 */
export function ControlPanel({ catalog, selection, loading }: Props) {
  const preset = findPreset(catalog, selection.presetId)
  const levels = preset?.levels ?? []
  const idx = Math.max(0, levels.findIndex((l) => l.level === selection.level))
  const current = levels[idx]

  return (
    <section className="card controls" aria-labelledby="controls-title">
      <h2 id="controls-title" className="card-title">
        プリセット
      </h2>
      <div className="chips" role="radiogroup" aria-label="プリセット">
        {catalog.presets.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.id === selection.presetId}
            className="chip"
            onClick={() => choosePreset(p.id)}
          >
            {p.name}
          </button>
        ))}
      </div>
      {preset && <p className="help">{preset.description}</p>}

      <div className="field">
        <label htmlFor="level" className="field-label">
          {preset?.knob ?? '強さ'}
          <span className="field-value" aria-live="polite">
            {current?.label}
            {loading && <span className="loading-dot" aria-label="読み込み中" />}
          </span>
        </label>
        <input
          id="level"
          type="range"
          min={0}
          max={Math.max(0, levels.length - 1)}
          step={1}
          value={idx}
          disabled={levels.length <= 1}
          aria-valuetext={current?.label}
          onChange={(e) => {
            const l = levels[Number(e.currentTarget.value)]
            if (l) chooseLevel(l.level)
          }}
        />
        {levels.length > 1 && (
          <div className="ticks" aria-hidden="true">
            {levels.map((l) => (
              <span key={l.level}>{l.label}</span>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
