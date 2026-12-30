// Scenario（シナリオ）コンテキスト：プリセットと段階の組み合わせから、どのエピソードを見せるかを決める。

export interface ScenarioLevel {
  readonly level: number
  /** スライダーの目盛りに出す短い言葉。例：「0.3倍」 */
  readonly label: string
  /** episodes/ からの相対パス。例：「ice/2.json」 */
  readonly file: string
}

export interface Preset {
  readonly id: string
  readonly name: string
  /** プリセットで何を変えるかの一言。 */
  readonly description: string
  /** スライダーの名前。例：「摩擦」 */
  readonly knob: string
  readonly levels: readonly ScenarioLevel[]
  /** 最初に選ぶ段階。 */
  readonly defaultLevel: number
}

export interface Catalog {
  readonly presets: readonly Preset[]
  readonly defaultPreset: string
}

export interface Selection {
  readonly presetId: string
  readonly level: number
}

export function initialSelection(catalog: Catalog): Selection {
  const preset = findPreset(catalog, catalog.defaultPreset) ?? catalog.presets[0]
  if (!preset) throw new Error('プリセットが 1 つもありません')
  return { presetId: preset.id, level: preset.defaultLevel }
}

export function findPreset(catalog: Catalog, id: string): Preset | undefined {
  return catalog.presets.find((p) => p.id === id)
}

/** プリセットを変えたときの選択。段階はそのプリセットの既定に戻す。 */
export function selectPreset(catalog: Catalog, presetId: string): Selection {
  const preset = findPreset(catalog, presetId)
  if (!preset) throw new Error(`プリセット ${presetId} はありません`)
  return { presetId, level: preset.defaultLevel }
}

/** 段階を変えたときの選択。範囲外なら一番近い段階に丸める。 */
export function selectLevel(catalog: Catalog, current: Selection, level: number): Selection {
  const preset = findPreset(catalog, current.presetId)
  if (!preset || preset.levels.length === 0) return current
  const nearest = preset.levels.reduce((best, l) =>
    Math.abs(l.level - level) < Math.abs(best.level - level) ? l : best,
  )
  return { presetId: current.presetId, level: nearest.level }
}

export function episodeFile(catalog: Catalog, sel: Selection): string {
  const preset = findPreset(catalog, sel.presetId)
  const lvl = preset?.levels.find((l) => l.level === sel.level)
  if (!lvl) throw new Error(`${sel.presetId} の段階 ${sel.level} はありません`)
  return lvl.file
}

/** episodes/index.json を読む。 */
export function parseCatalog(json: unknown): Catalog {
  if (!json || typeof json !== 'object') throw new Error('episodes/index.json がオブジェクトではありません')
  const root = json as { presets?: unknown; default_preset?: unknown }
  if (!Array.isArray(root.presets)) throw new Error('episodes/index.json に presets がありません')
  const presets: Preset[] = root.presets.map((p: Record<string, unknown>) => {
    const levels = Array.isArray(p.levels)
      ? p.levels.map((l: Record<string, unknown>) => {
          const file = String(l.file ?? '')
          if (file.includes('..') || file.startsWith('/') || /^[a-z]+:/i.test(file)) {
            throw new Error(`エピソードの場所 ${file} は使えません`)
          }
          return { level: Number(l.level ?? 0), label: String(l.label ?? ''), file }
        })
      : []
    return {
      id: String(p.id ?? ''),
      name: String(p.name ?? ''),
      description: String(p.description ?? ''),
      knob: String(p.knob ?? ''),
      levels,
      defaultLevel: Number(p.default_level ?? levels[0]?.level ?? 0),
    }
  })
  return { presets, defaultPreset: String(root.default_preset ?? presets[0]?.id ?? '') }
}
