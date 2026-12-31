// Scenario（シナリオ）コンテキスト：プリセットと段階の組み合わせから、どのエピソードを見せるかを決める。

export interface ScenarioLevel {
  readonly level: number
  /** スライダーの目盛りに出す短い言葉。例：「0.3倍」 */
  readonly label: string
  /** episodes/ からの相対パス。例：「ice/2.json」 */
  readonly file: string
  /** 比べる選び方ごとの記録の場所（variant id → episodes/ からの相対パス）。並べて再生（006）だけが使う。 */
  readonly files: Readonly<Record<string, string>>
}

/** 並べて再生で比べる選び方（006）。呼び名はしくみの違いを表す言葉で、モデルの名前は入れない。 */
export interface Variant {
  readonly id: string
  readonly name: string
  readonly description: string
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
  /** 比べる 2 つ。並べて再生ができないときは空。 */
  readonly variants: readonly Variant[]
}

/** 並べて再生の左右。同じプリセットと段階の、選び方だけが違う 2 つの記録。 */
export interface ComparisonPair {
  readonly left: { readonly variant: Variant; readonly file: string }
  readonly right: { readonly variant: Variant; readonly file: string }
}

/** 今の組を並べて比べられるなら、その左右。比べる 2 つがそろっていないときは null。 */
export function comparisonPair(catalog: Catalog, sel: Selection): ComparisonPair | null {
  if (catalog.variants.length !== 2) return null
  const lvl = findPreset(catalog, sel.presetId)?.levels.find((l) => l.level === sel.level)
  if (!lvl) return null
  const [a, b] = catalog.variants as [Variant, Variant]
  const fa = lvl.files[a.id]
  const fb = lvl.files[b.id]
  if (!fa || !fb) return null
  return { left: { variant: a, file: fa }, right: { variant: b, file: fb } }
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
  const root = json as { presets?: unknown; default_preset?: unknown; variants?: unknown }
  if (!Array.isArray(root.presets)) throw new Error('episodes/index.json に presets がありません')
  const presets: Preset[] = root.presets.map((p: Record<string, unknown>) => {
    const levels = Array.isArray(p.levels)
      ? p.levels.map((l: Record<string, unknown>) => {
          const file = checkedPath(l.file)
          const files: Record<string, string> = {}
          if (l.files && typeof l.files === 'object') {
            for (const [k, v] of Object.entries(l.files as Record<string, unknown>)) files[k] = checkedPath(v)
          }
          return { level: Number(l.level ?? 0), label: String(l.label ?? ''), file, files }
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
  const variants: Variant[] = Array.isArray(root.variants)
    ? root.variants.map((v: Record<string, unknown>) => ({
        id: String(v.id ?? ''),
        name: String(v.name ?? ''),
        description: String(v.description ?? ''),
      }))
    : []
  // 比べるのは 2 つまで（006）。それ以外の数や呼び名の欠けは、並べて再生を出さない。
  const usable = variants.length === 2 && variants.every((v) => v.id && v.name) && variants[0]!.id !== variants[1]!.id
  return { presets, defaultPreset: String(root.default_preset ?? presets[0]?.id ?? ''), variants: usable ? variants : [] }
}

function checkedPath(v: unknown): string {
  const file = String(v ?? '')
  if (file.includes('..') || file.startsWith('/') || /^[a-z]+:/i.test(file)) {
    throw new Error(`エピソードの場所 ${file} は使えません`)
  }
  return file
}
