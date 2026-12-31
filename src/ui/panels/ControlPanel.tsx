import type { Catalog, Selection } from '../../domain/scenario/model'
import { comparisonPair, findPreset } from '../../domain/scenario/model'
import { Card, ChipGroup, Slider, Toggle } from '../components'
import { chooseLevel, choosePreset, setCompare } from '../state/appStore'

interface Props {
  readonly catalog: Catalog
  readonly selection: Selection
  readonly loading: boolean
  /** 並べて再生（006）をしているか。 */
  readonly compare?: boolean
}

/** プリセットと外乱の強さ。強さは書き出した段階ごとに止まる。 */
export function ControlPanel({ catalog, selection, loading, compare = false }: Props) {
  const preset = findPreset(catalog, selection.presetId)
  const levels = preset?.levels ?? []
  const idx = Math.max(0, levels.findIndex((l) => l.level === selection.level))
  const current = levels[idx]
  const pair = comparisonPair(catalog, selection)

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

      {catalog.variants.length === 2 && (
        <div className="field compare-field">
          {pair ? (
            <Toggle checked={compare} onChange={setCompare}>
              並べて比べる
            </Toggle>
          ) : (
            <p className="help">この組には比べる側の記録がないので、並べて比べられません。</p>
          )}
          {compare && pair && (
            <>
              <dl className="compare-variants">
                {[pair.left.variant, pair.right.variant].map((v) => (
                  <div key={v.id}>
                    <dt>{v.name}</dt>
                    <dd>{v.description}</dd>
                  </div>
                ))}
              </dl>
              <p className="help">
                同じ場面、同じ強さで、選び方だけを変えた記録です。この場面で起きたことで、いつもこうなるとは限りません。
                安全確認はどちらも同じコードの決まりで行います。
              </p>
            </>
          )}
        </div>
      )}
    </Card>
  )
}
