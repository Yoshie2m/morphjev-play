import type { EpisodeMeta } from '../../domain/feed/model'

// 条件を舞台で見せる（specs/007-condition-cues）。記録の meta だけから、氷の机とぶれの雲の描き方を決める。
// ロボットとキューブの動きは変えず、記録の上に重ねる見た目だけを決める（憲法 I）。

/**
 * キューブの見え方のぶれの基準（標準偏差、m）。morphjev 本体（main 2ab000c）の値を写したもの。
 * 本体はステップごとに、本当の位置へ 3 軸それぞれこの値 × obs_noise_scale の正規分布のぶれを足す。
 * 画面には出さず、雲の大きさにだけ使う。本体の値が変わったらここも直す。
 */
export const CUBE_OBS_NOISE_STD_M = 0.005

/** 氷の層がいちばん濃くなる摩擦の倍率（公開する記録でいちばん滑る段階）。 */
const ICE_FULL_FRICTION = 0.03
/** 少しでも滑りやすければ、氷だと分かるくらいの濃さは出す。 */
const ICE_MIN_STRENGTH = 0.3

export interface IceCue {
  /** 0〜1。滑りやすいほど大きい。 */
  readonly strength: number
}

export interface NoiseCloudCue {
  /** ぶれの標準偏差（m）。雲の内側はこの 2 倍、外側は 3 倍の半径で描く。 */
  readonly stdM: number
}

export interface ConditionCues {
  readonly ice: IceCue | null
  readonly noiseCloud: NoiseCloudCue | null
}

export function conditionCues(meta: Pick<EpisodeMeta, 'preset' | 'perturbation' | 'obsNoiseScale'>): ConditionCues {
  return { ice: iceCue(meta.perturbation['friction_scale']), noiseCloud: noiseCloudCue(meta.preset, meta.obsNoiseScale) }
}

function iceCue(friction: number | undefined): IceCue | null {
  if (friction === undefined || !Number.isFinite(friction) || friction <= 0 || friction >= 1) return null
  // 倍率は 1、0.3、0.1、0.03 のように桁で下がるので、対数で濃さを決める。
  const t = Math.log(friction) / Math.log(ICE_FULL_FRICTION)
  return { strength: Math.min(1, Math.max(ICE_MIN_STRENGTH, t)) }
}

function noiseCloudCue(preset: string, scale: number | null): NoiseCloudCue | null {
  // 観測ノイズはどの記録にもある。比べる場面を散らかさないよう、「センサーノイズ大」だけに出す。
  if (preset !== 'noise') return null
  const s = scale ?? 1
  if (!Number.isFinite(s) || s <= 0) return null
  return { stdM: CUBE_OBS_NOISE_STD_M * s }
}

/** 舞台の下の凡例に出す言葉。数値や倍率は入れない（憲法 III）。 */
export function cueLegends(cues: ConditionCues): readonly { readonly kind: 'ice' | 'noise'; readonly text: string }[] {
  const out: { kind: 'ice' | 'noise'; text: string }[] = []
  if (cues.ice) out.push({ kind: 'ice', text: '水色の机＝氷のように滑りやすい机' })
  if (cues.noiseCloud) out.push({ kind: 'noise', text: 'もや＝ロボットに見えるキューブの位置のばらつき' })
  return out
}
