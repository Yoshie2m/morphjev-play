import type { Quat, Vec3 } from '../math'

// Feed（データ供給）コンテキストのモデル。
// 段階1（記録の再生）でも段階2（ブラウザの MuJoCo）でも、描画と判断パネルはこの形だけを見る。
// React、Three.js、MuJoCo はここから import しない。

/** 1 つの体（body）の姿勢。サイトの座標系（y 軸が上、四元数 [x, y, z, w]）。 */
export interface Pose {
  readonly position: Vec3
  readonly quaternion: Quat
}

/** ある時刻の状態。単位は MuJoCo のまま（m、rad、s、N）。 */
export interface Frame {
  readonly t: number
  /** このフレームが属するステップの番号。 */
  readonly stepIndex: number
  /** bodies の順に並んだ実際の姿勢。 */
  readonly bodies: readonly Pose[]
  /** ghostBodies の順に並んだ指令姿勢。無いときは空。 */
  readonly ghostBodies: readonly Pose[]
  /** 実際の関節角（qpos）。 */
  readonly jointActual: readonly number[]
  /** 指令した関節角（ctrl）。 */
  readonly jointCommand: readonly number[]
  readonly actuatorForce: readonly number[]
  readonly toolPosition: Vec3 | null
  readonly minDistanceM: number | null
  readonly gripForceN: number | null
  readonly graspSlipM: number | null
  /** 外乱で加えた力のベクトル（サイトの座標系、N）。押していないときは null。 */
  readonly pushForceN: Vec3 | null
}

export interface TrailPoint {
  readonly t: number
  readonly position: Vec3
}

/** 先読みの見込みの目安。公開する記録には予測成功率の数値を入れず、この 3 段階だけを書く。 */
export type PredictionLevel = 'high' | 'mid' | 'low'

export interface Candidate {
  readonly id: string
  readonly morphism: string
  readonly params: Readonly<Record<string, number | string | boolean | null>>
  readonly preview: {
    readonly predictedLevel: PredictionLevel | null
    readonly minCollisionDistanceM: number | null
    readonly durationS: number | null
  }
  readonly vetoed: boolean
  readonly vetoReasons: readonly string[]
}

/** 判断の 1 ステップ（候補を出し、先読みし、veto し、選んで実行する単位）。 */
export interface Step {
  readonly index: number
  readonly tStart: number
  readonly tEnd: number
  readonly currentObject: string
  readonly candidates: readonly Candidate[]
  readonly selection: { readonly candidateId: string; readonly by: string } | null
  readonly executed: string | null
  readonly postconditionMet: boolean | null
  readonly predictedLevel: PredictionLevel | null
  readonly predictedDurationS: number | null
  readonly actualDurationS: number | null
  readonly stepFailure: string | null
}

export interface Outcome {
  readonly success: boolean
  readonly failureReason: string | null
  readonly simTimeS: number
  readonly nMorphisms: number
}

export interface EpisodeMeta {
  readonly schemaVersion: string
  readonly preset: string
  readonly level: number
  readonly label: string
  readonly selector: string
  readonly seed: number | null
  readonly dtS: number
  readonly task: string
  /** 仮データ（本体の書き出しではない）なら true。画面に印を出す。 */
  readonly placeholder: boolean
  readonly perturbation: Readonly<Record<string, number>>
  readonly obsNoiseScale: number | null
  readonly push: Readonly<Record<string, unknown>> | null
  readonly vetoDistanceM: number | null
  readonly actuatorForceLimit: readonly number[] | null
}

/**
 * フレームの受け口。段階1は JSON から、段階2はシミュレーションから作る。
 * Stage と Insight はこの型だけを使い、出どころを知らない。
 */
export interface FrameSource {
  readonly meta: EpisodeMeta
  readonly bodies: readonly string[]
  readonly ghostBodies: readonly string[]
  readonly joints: readonly string[]
  readonly steps: readonly Step[]
  readonly outcome: Outcome | null
  /** 再生できる長さ（秒）。段階2では Infinity もありうる。 */
  readonly duration: number
  /** 時刻 t の状態。範囲外は端に丸める。 */
  frameAt(t: number): Frame
  /** 道具先端の軌跡（実際）。描画用。時刻順。 */
  toolTrail(): readonly TrailPoint[]
}
