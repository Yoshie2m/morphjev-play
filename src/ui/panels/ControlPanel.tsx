import type { Catalog, Selection } from '../../domain/scenario/model'
import { findPreset } from '../../domain/scenario/model'
import { Card, ChipGroup, Slider } from '../components'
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
    <Card title="プリセット" className="controls">
      <ChipGroup
        label="プリセット"
        options={catalog.presets.map((p) => ({ value: p.id, label: p.name }))}
        value={selection.presetId}
        onChange={choosePreset}
      />
      {preset && <p className="help">{preset.description}</p>}

      <div className="field">
        <label htmlFor="level" className="field-label">
          {preset?.knob ?? '強さ'}
          <span className="field-value" aria-live="polite">
            {current?.label}
            {loading && <span className="loading-dot" aria-label="読み込み中" />}
          </span>
        </label>
        <Slider
          id="level"
          min={0}
          max={Math.max(0, levels.length - 1)}
          step={1}
          value={idx}
          disabled={levels.length <= 1}
          valueText={current?.label}
          ticks={levels.map((l) => l.label)}
          onChange={(i) => {
            const l = levels[i]
            if (l) chooseLevel(l.level)
          }}
        />
      </div>
    </Card>
  )
}
