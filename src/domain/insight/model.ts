import type { Candidate, Frame, FrameSource, PredictionLevel, Step } from '../feed/model'

export type { PredictionLevel } from '../feed/model'

// Insight（判断の見える化）コンテキスト：候補、選択、予測と結果の比べ方をパネル向けに整える。
// 射、先読み、veto、事後条件などの言葉は morphjev の用語集に合わせる。

/** 射（morphism）の表示名。知らない射は名前をそのまま出す。 */
export const MORPHISM_LABELS: Readonly<Record<string, string>> = {
  approach: '近づく',
  grasp: 'つかむ',
  transport: '運ぶ',
  place: '置く',
  recover: 'やり直す',
}

export function morphismLabel(m: string | null | undefined): string {
  if (!m) return '—'
  return MORPHISM_LABELS[m] ?? m
}

/** キューブの状態の並び（morphjev のオブジェクト）。 */
export const OBJECT_STATES = ['Scene', 'PreGrasp', 'Holding', 'AboveTarget', 'Placed'] as const

export const OBJECT_STATE_LABELS: Readonly<Record<string, string>> = {
  Scene: '置いてある',
  PreGrasp: 'つかむ直前',
  Holding: '持っている',
  AboveTarget: '箱の上',
  Placed: '箱の中',
}

/** 時刻 t のステップ。ステップの間なら直前のステップ。 */
export function stepAt(steps: readonly Step[], t: number): Step | null {
  let found: Step | null = null
  for (const s of steps) {
    if (s.tStart <= t) found = s
    else break
  }
  return found ?? steps[0] ?? null
}

// 公開する範囲（2026-12-30 に決定）：候補と選ばれた候補、veto の理由を言葉で出し、
// 予測は「高・中・低」の目安だけを見せる。予測成功率やしきい値などの数値は画面に出さない。

export const PREDICTION_LEVEL_LABELS: Readonly<Record<PredictionLevel, string>> = {
  high: '高',
  mid: '中',
  low: '低',
}

/** 予測成功率を「高・中・低」の目安にする（古い仮データ用。公開する記録は最初から目安で書かれる）。 */
export function predictionLevel(p: number | null): PredictionLevel | null {
  if (p === null || !Number.isFinite(p)) return null
  if (p >= 0.8) return 'high'
  if (p >= 0.5) return 'mid'
  return 'low'
}

/**
 * veto の理由を言葉にする。ログの文字列（数値を含むことがある）はそのまま出さず、
 * 知っている理由は言い換え、知らない理由は「安全確認で外れた」とだけ言う。
 */
export function vetoReasonText(reason: string): string {
  const code = reason.trim().split(/[\s:(]/)[0] ?? ''
  return VETO_TEXT[code] ?? '安全確認で外れた'
}

const VETO_TEXT: Readonly<Record<string, string>> = {
  min_collision_distance: '机や箱にぶつかりそう',
  min_distance: '机や箱にぶつかりそう',
  collision: '机や箱にぶつかりそう',
  finger_clearance: '指が机や箱に当たりそう',
  joint_limit: '関節の動ける範囲を超えそう',
  joint_speed: '関節を速く動かしすぎる',
  torque_limit: 'サーボの力が足りなそう',
  ik_error: 'その姿勢がとれない',
  workspace: '手が届かない',
  unreachable: '手が届かない',
  drop_risk: '落としそう',
  unstable: '動きが安定しない',
  type_mismatch: 'いまの状態では使えない動作',
  preview_failed: '先読みができなかった',
  horizon_truncated: '先読みの時間内に終わらない',
  duration_contract: '時間がかかりすぎる',
}

export interface CandidateRow {
  readonly id: string
  readonly morphism: string
  readonly label: string
  readonly prediction: PredictionLevel | null
  readonly vetoed: boolean
  /** veto の理由（言葉）。重なりは 1 つにまとめる。 */
  readonly vetoReasons: readonly string[]
  readonly selected: boolean
}

export function candidateRows(step: Step | null): CandidateRow[] {
  if (!step) return []
  const selectedId = step.selection?.candidateId
  return step.candidates.map((c: Candidate) => ({
    id: c.id,
    morphism: c.morphism,
    label: morphismLabel(c.morphism),
    prediction: c.preview.predictedLevel,
    vetoed: c.vetoed,
    vetoReasons: [...new Set(c.vetoReasons.map(vetoReasonText))],
    selected: c.id === selectedId,
  }))
}

/**
 * そのステップの動作を、何が決めたか。
 * candidate：候補から選んだ。recovery：どの候補も選べず、決まった手順のやり直しに切り替えた。
 * none：選んだものがない（どの候補も安全確認で外れ、止まった）。
 */
export type SelectionKind = 'candidate' | 'recovery' | 'none'

export function selectionKind(step: Step | null): SelectionKind {
  const sel = step?.selection
  if (!step || !sel) return 'none'
  if (sel.by === 'recovery') return 'recovery'
  return step.candidates.some((c) => c.id === sel.candidateId) ? 'candidate' : 'recovery'
}

export interface PredictionVsResult {
  readonly prediction: PredictionLevel | null
  /** 事後条件を満たしたか。実行が終わるまでは null。 */
  readonly postconditionMet: boolean | null
  /** 予測が外れたか（見込みが高・中なのに事後条件を満たさなかった、低なのにできた）。 */
  readonly surprised: boolean
}

export function predictionVsResult(step: Step | null, t: number): PredictionVsResult | null {
  if (!step) return null
  // 実行が終わるまでは結果を出さない。
  const done = t >= step.tEnd
  const met = done ? step.postconditionMet : null
  const level = step.predictedLevel
  return {
    prediction: level,
    postconditionMet: met,
    surprised: met !== null && level !== null && (met ? level === 'low' : level !== 'low'),
  }
}

export interface TimelineSegment {
  readonly stepIndex: number
  readonly tStart: number
  readonly tEnd: number
  readonly morphism: string
  readonly label: string
  readonly failed: boolean
}

export function timelineSegments(source: FrameSource): TimelineSegment[] {
  return source.steps.map((s) => ({
    stepIndex: s.index,
    tStart: s.tStart,
    tEnd: s.tEnd,
    morphism: s.executed ?? '',
    label: morphismLabel(s.executed),
    failed: s.postconditionMet === false || s.stepFailure !== null || s.executed === 'recover',
  }))
}

export type DeviationLevel = 'small' | 'mid' | 'large'

export const DEVIATION_LEVEL_LABELS: Readonly<Record<DeviationLevel, string>> = {
  small: '小',
  mid: '中',
  large: '大',
}

/** 指令と実際の関節角のずれの大きさの目安（画面には数値を出さない）。 */
export function deviationLevel(errorRad: number | null): DeviationLevel | null {
  if (errorRad === null) return null
  const deg = (Math.abs(errorRad) * 180) / Math.PI
  if (deg < 1) return 'small'
  if (deg < 4) return 'mid'
  return 'large'
}

/** ずれの棒の長さ（0〜1）。10° で振り切る。 */
export function deviationRatio(errorRad: number | null): number {
  if (errorRad === null) return 0
  return Math.min(1, (Math.abs(errorRad) * 180) / Math.PI / 10)
}

export interface JointRow {
  readonly name: string
  readonly command: number | null
  readonly actual: number | null
  /** 指令と実際の差（rad）。 */
  readonly error: number | null
  readonly deviation: DeviationLevel | null
}

export function jointRows(source: FrameSource, frame: Frame): JointRow[] {
  return source.joints.map((name, i) => {
    const cmd = finite(frame.jointCommand[i])
    const act = finite(frame.jointActual[i])
    const error = cmd !== null && act !== null ? act - cmd : null
    return { name, command: cmd, actual: act, error, deviation: deviationLevel(error) }
  })
}

function finite(x: number | undefined): number | null {
  return typeof x === 'number' && Number.isFinite(x) ? x : null
}
