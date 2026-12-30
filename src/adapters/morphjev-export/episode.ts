import type {
  Candidate,
  PredictionLevel,
  EpisodeMeta,
  Frame,
  FrameSource,
  Outcome,
  Pose,
  Step,
  TrailPoint,
} from '../../domain/feed/model'
import type { Vec3 } from '../../domain/math'
import { clamp, lerp, lerpVec3, slerp } from '../../domain/math'
import { predictionLevel } from '../../domain/insight/model'
import { bodyQuatFromMujoco, positionFromMujoco } from './coords'

// 腐敗防止層：morphjev が書き出すエピソード JSON（設計メモの「JSONスキーマ案」、
// schema_version demo-0.x）を、サイトの FrameSource に変える。
// 項目名は MuJoCo の MjData に合わせた snake_case、フレームは項目ごとの配列（列形式）。

type Json = unknown
type Obj = Record<string, Json>

export class EpisodeFormatError extends Error {
  constructor(message: string) {
    super(`エピソードの形式が違います：${message}`)
    this.name = 'EpisodeFormatError'
  }
}

export const SUPPORTED_SCHEMA_PREFIX = 'demo-0.'

export function parseEpisode(json: Json): FrameSource {
  const root = asObj(json, 'ルート')
  const schemaVersion = asString(root.schema_version, 'schema_version')
  if (!schemaVersion.startsWith(SUPPORTED_SCHEMA_PREFIX)) {
    throw new EpisodeFormatError(`schema_version ${schemaVersion} には対応していません`)
  }
  const rawMeta = asObj(root.meta, 'meta')
  // 座標の向きと四元数の並びは、書かれたとおりに解釈する。書かれていなければ再生しない。
  if (rawMeta.quat_order !== 'wxyz') {
    throw new EpisodeFormatError(rawMeta.quat_order === undefined ? 'meta.quat_order がありません' : 'quat_order は wxyz だけに対応しています')
  }
  if (rawMeta.up_axis !== 'z') {
    throw new EpisodeFormatError(rawMeta.up_axis === undefined ? 'meta.up_axis がありません' : 'up_axis は z だけに対応しています')
  }

  const bodies = asStringArray(root.bodies, 'bodies')
  const ghostBodies = root.ghost_bodies === undefined ? [] : asStringArray(root.ghost_bodies, 'ghost_bodies')
  const joints = asStringArray(root.joints, 'joints')
  const meta = parseMeta(rawMeta, schemaVersion)
  const frames = parseFrames(asObj(root.frames, 'frames'), bodies.length, ghostBodies.length)
  const steps = Array.isArray(root.steps) ? root.steps.map((s, i) => parseStep(s, i)) : []
  const outcome = root.outcome == null ? null : parseOutcome(asObj(root.outcome, 'outcome'))

  return new JsonFrameSource(meta, bodies, ghostBodies, joints, steps, outcome, frames)
}

class JsonFrameSource implements FrameSource {
  readonly duration: number
  private readonly trail: readonly TrailPoint[]

  constructor(
    readonly meta: EpisodeMeta,
    readonly bodies: readonly string[],
    readonly ghostBodies: readonly string[],
    readonly joints: readonly string[],
    readonly steps: readonly Step[],
    readonly outcome: Outcome | null,
    private readonly frames: readonly Frame[],
  ) {
    const first = frames[0]
    const last = frames[frames.length - 1]
    this.duration = first && last ? last.t : 0
    this.trail = frames.flatMap((f) => (f.toolPosition ? [{ t: f.t, position: f.toolPosition }] : []))
  }

  frameAt(t: number): Frame {
    const frames = this.frames
    const n = frames.length
    const first = frames[0]!
    if (n === 1 || t <= first.t) return first
    const last = frames[n - 1]!
    if (t >= last.t) return last
    // 二分探索で t をはさむ 2 フレームを探す。
    let lo = 0
    let hi = n - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (frames[mid]!.t <= t) lo = mid
      else hi = mid
    }
    const a = frames[lo]!
    const b = frames[hi]!
    const u = clamp((t - a.t) / (b.t - a.t || 1), 0, 1)
    return interpolateFrame(a, b, u, t)
  }

  toolTrail(): readonly TrailPoint[] {
    return this.trail
  }
}

function interpolateFrame(a: Frame, b: Frame, u: number, t: number): Frame {
  const poses = (pa: readonly Pose[], pb: readonly Pose[]): Pose[] =>
    pa.map((p, i) => {
      const q = pb[i]
      return q ? { position: lerpVec3(p.position, q.position, u), quaternion: slerp(p.quaternion, q.quaternion, u) } : p
    })
  const nums = (xa: readonly number[], xb: readonly number[]) => xa.map((x, i) => lerp(x, xb[i] ?? x, u))
  const opt = (x: number | null, y: number | null) => (x === null || y === null ? x : lerp(x, y, u))
  const optVec = (x: Vec3 | null, y: Vec3 | null) => (x === null || y === null ? (u < 0.5 ? x : y) : lerpVec3(x, y, u))
  const near = u < 0.5 ? a : b
  return {
    t,
    stepIndex: near.stepIndex,
    bodies: poses(a.bodies, b.bodies),
    ghostBodies: poses(a.ghostBodies, b.ghostBodies),
    jointActual: nums(a.jointActual, b.jointActual),
    jointCommand: nums(a.jointCommand, b.jointCommand),
    actuatorForce: nums(a.actuatorForce, b.actuatorForce),
    toolPosition: optVec(a.toolPosition, b.toolPosition),
    minDistanceM: opt(a.minDistanceM, b.minDistanceM),
    gripForceN: opt(a.gripForceN, b.gripForceN),
    graspSlipM: opt(a.graspSlipM, b.graspSlipM),
    pushForceN: optVec(a.pushForceN, b.pushForceN),
  }
}

function parseFrames(f: Obj, nBodies: number, nGhost: number): Frame[] {
  const t = asNumberArray(f.t, 'frames.t')
  const n = t.length
  if (n === 0) throw new EpisodeFormatError('frames.t が空です')
  for (let i = 1; i < n; i++) {
    if (t[i]! < t[i - 1]!) throw new EpisodeFormatError('frames.t が時刻順に並んでいません')
  }
  const step = column(f.step, n, 'frames.step', true)
  const xpos = column(f.xpos, n, 'frames.xpos')
  const xquat = column(f.xquat, n, 'frames.xquat')
  const gpos = column(f.ghost_xpos, n, 'frames.ghost_xpos', true)
  const gquat = column(f.ghost_xquat, n, 'frames.ghost_xquat', true)
  const qpos = column(f.qpos, n, 'frames.qpos', true)
  const ctrl = column(f.ctrl, n, 'frames.ctrl', true)
  const force = column(f.actuator_force, n, 'frames.actuator_force', true)
  const tool = column(f.tool_pos, n, 'frames.tool_pos', true)
  const dist = column(f.min_distance_m, n, 'frames.min_distance_m', true)
  const grip = column(f.grip_force_n, n, 'frames.grip_force_n', true)
  const slip = column(f.grasp_slip_m, n, 'frames.grasp_slip_m', true)
  const push = column(f.push_force_n, n, 'frames.push_force_n', true)

  const frames: Frame[] = []
  for (let i = 0; i < n; i++) {
    frames.push({
      t: t[i]!,
      stepIndex: optNumber(step[i]) ?? 0,
      bodies: poseList(xpos[i], xquat[i], nBodies, `frames の ${i} 番目`),
      ghostBodies: nGhost > 0 && gpos[i] != null ? poseList(gpos[i], gquat[i], nGhost, `ghost の ${i} 番目`) : [],
      jointActual: optNumberArray(qpos[i]),
      jointCommand: optNumberArray(ctrl[i]),
      actuatorForce: optNumberArray(force[i]),
      toolPosition: tool[i] == null ? null : positionFromMujoco(asNumberArray(tool[i], 'tool_pos')),
      minDistanceM: optNumber(dist[i]),
      gripForceN: optNumber(grip[i]),
      graspSlipM: optNumber(slip[i]),
      pushForceN: push[i] == null ? null : positionFromMujoco(asNumberArray(push[i], 'push_force_n')),
    })
  }
  return frames
}

/** 体ごとの [x, y, z] の並び、または 3 個ずつ平らに並べた配列のどちらも受け取る。 */
function poseList(pos: Json, quat: Json, count: number, where: string): Pose[] {
  const p = groups(pos, 3, count, `${where}の xpos`)
  const q = groups(quat, 4, count, `${where}の xquat`)
  return p.map((v, i) => ({ position: positionFromMujoco(v), quaternion: bodyQuatFromMujoco(q[i]!) }))
}

function groups(x: Json, size: number, count: number, where: string): number[][] {
  if (!Array.isArray(x)) throw new EpisodeFormatError(`${where} が配列ではありません`)
  if (x.length === count && x.every(Array.isArray)) {
    return x.map((g) => asNumberArray(g, where))
  }
  const flat = asNumberArray(x, where)
  if (flat.length !== size * count) {
    throw new EpisodeFormatError(`${where} の数が合いません（${count} 個 × ${size} のはず）`)
  }
  const out: number[][] = []
  for (let i = 0; i < count; i++) out.push(flat.slice(i * size, i * size + size))
  return out
}

/** 列を n 行に合わせる。1 行だけのときは全フレームで使い回す。 */
function column(x: Json, n: number, where: string, optional = false): Json[] {
  if (x === undefined || x === null || (Array.isArray(x) && x.length === 0)) {
    if (optional) return new Array<Json>(n).fill(null)
    throw new EpisodeFormatError(`${where} がありません`)
  }
  if (!Array.isArray(x)) throw new EpisodeFormatError(`${where} が配列ではありません`)
  if (x.length === n) return x
  if (x.length === 1) return new Array<Json>(n).fill(x[0])
  throw new EpisodeFormatError(`${where} の長さ ${x.length} が frames.t の ${n} と合いません`)
}

function parseMeta(m: Obj, schemaVersion: string): EpisodeMeta {
  const perturbation: Record<string, number> = {}
  if (m.perturbation && typeof m.perturbation === 'object') {
    for (const [k, v] of Object.entries(m.perturbation as Obj)) {
      if (typeof v === 'number') perturbation[k] = v
    }
  }
  return {
    schemaVersion,
    preset: asString(m.preset, 'meta.preset'),
    level: optNumber(m.level) ?? 0,
    label: typeof m.label === 'string' ? m.label : '',
    selector: typeof m.selector === 'string' ? m.selector : 'rule',
    seed: optNumber(m.seed),
    dtS: optNumber(m.dt_s) ?? 0.035,
    task: typeof m.task === 'string' ? m.task : '',
    placeholder: m.placeholder === true,
    perturbation,
    obsNoiseScale: optNumber(m.obs_noise_scale),
    push: m.push && typeof m.push === 'object' ? (m.push as Record<string, unknown>) : null,
    vetoDistanceM: optNumber(m.veto_distance_m),
    actuatorForceLimit: Array.isArray(m.actuator_force_limit) ? optNumberArray(m.actuator_force_limit) : null,
  }
}

function parseStep(s: Json, i: number): Step {
  const o = asObj(s, `steps[${i}]`)
  const sel = o.selection && typeof o.selection === 'object' ? (o.selection as Obj) : null
  return {
    index: optNumber(o.index) ?? i,
    tStart: optNumber(o.t_start) ?? 0,
    tEnd: optNumber(o.t_end) ?? 0,
    currentObject: typeof o.current_object === 'string' ? o.current_object : '',
    candidates: Array.isArray(o.candidates) ? o.candidates.map((c, j) => parseCandidate(c, `steps[${i}].candidates[${j}]`)) : [],
    selection: sel ? { candidateId: String(sel.candidate_id ?? ''), by: String(sel.by ?? '') } : null,
    executed: typeof o.executed === 'string' ? o.executed : null,
    postconditionMet: typeof o.postcondition_met === 'boolean' ? o.postcondition_met : null,
    predictedLevel: readPredictionLevel(o),
    predictedDurationS: optNumber(o.predicted_duration_s),
    actualDurationS: optNumber(o.actual_duration_s),
    stepFailure: typeof o.step_failure === 'string' ? o.step_failure : null,
  }
}

function parseCandidate(c: Json, where: string): Candidate {
  const o = asObj(c, where)
  const preview = o.preview && typeof o.preview === 'object' ? (o.preview as Obj) : {}
  const params: Record<string, number | string | boolean | null> = {}
  if (o.params && typeof o.params === 'object') {
    for (const [k, v] of Object.entries(o.params as Obj)) {
      if (v === null || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') params[k] = v
    }
  }
  return {
    id: asString(o.id, `${where}.id`),
    morphism: typeof o.morphism === 'string' ? o.morphism : '',
    params,
    preview: {
      predictedLevel: readPredictionLevel(preview),
      minCollisionDistanceM: optNumber(preview.min_collision_distance_m),
      durationS: optNumber(preview.duration_s),
    },
    vetoed: o.vetoed === true,
    vetoReasons: Array.isArray(o.veto_reasons) ? o.veto_reasons.map(String) : [],
  }
}

/**
 * 先読みの見込み。demo-0.2.0 からは predicted_level（high / mid / low）だけが書かれる。
 * 古い仮データ（demo-0.1.0）の predicted_success は、ここで目安に変えてから先へ渡す。
 */
function readPredictionLevel(o: Obj): PredictionLevel | null {
  const level = o.predicted_level
  if (level === 'high' || level === 'mid' || level === 'low') return level
  return predictionLevel(optNumber(o.predicted_success))
}

function parseOutcome(o: Obj): Outcome {
  return {
    success: o.success === true,
    failureReason: typeof o.failure_reason === 'string' ? o.failure_reason : null,
    simTimeS: optNumber(o.sim_time_s) ?? 0,
    nMorphisms: optNumber(o.n_morphisms) ?? 0,
  }
}

function asObj(x: Json, where: string): Obj {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw new EpisodeFormatError(`${where} がオブジェクトではありません`)
  return x as Obj
}
function asString(x: Json, where: string): string {
  if (typeof x !== 'string') throw new EpisodeFormatError(`${where} が文字列ではありません`)
  return x
}
function asStringArray(x: Json, where: string): string[] {
  if (!Array.isArray(x) || !x.every((v) => typeof v === 'string')) {
    throw new EpisodeFormatError(`${where} が文字列の配列ではありません`)
  }
  return x as string[]
}
function asNumberArray(x: Json, where: string): number[] {
  if (!Array.isArray(x) || !x.every((v) => typeof v === 'number')) {
    throw new EpisodeFormatError(`${where} が数の配列ではありません`)
  }
  return x as number[]
}
function optNumber(x: Json): number | null {
  return typeof x === 'number' && Number.isFinite(x) ? x : null
}
function optNumberArray(x: Json): number[] {
  return Array.isArray(x) ? x.map((v) => (typeof v === 'number' ? v : Number.NaN)) : []
}
