#!/usr/bin/env node
// 仮データ（開発用の見本）を作るスクリプト：public/samples/ の下に
// scene/visual.json、episodes/index.json、episodes/<preset>/<level>.json を書き出す。
// 見本は見本と分かる場所（samples/）に置き、公開するサイトには載せない（憲法 I）。
//
// 本物のデータは morphjev 本体の書き出しスクリプト（scripts/export_demo.py、準備中）が作る。
// これはサイトの土台を動かすための作り物で、物理は簡単な近似、判断の値は手で決めたものです。
// 形式は設計メモの「JSONスキーマ案」（schema_version demo-0.1.0）に合わせ、MuJoCo の座標のまま書く。
//
// 使い方：node scripts/make-placeholder-data.mjs

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  BODIES,
  JOINTS,
  add,
  forwardKinematics,
  qaxis,
  qmul,
  qnorm,
  scale,
  solveIk,
  sub,
  toolPose,
} from './so101-kinematics.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'samples')
const DT = 0.035
const CUBE_HALF = 0.015
const CUBE_HOME = [0.23, 0.07, CUBE_HALF]
const BOX_CENTER = [0.17, -0.15]
const BOX_HALF = 0.045
const BOX_WALL_H = 0.04
const VETO_DISTANCE_M = 0.01
const FORCE_LIMIT = [2.94, 2.94, 2.94, 2.94, 2.94, 2.94]
const GRIP_OPEN = 1.2
const GRIP_ON_CUBE = 0.28
const GRIP_EMPTY = 0.05
const ARM_BODIES = BODIES.map((b) => b.name)
const EP_BODIES = [...ARM_BODIES, 'cube']
const GHOST_BODIES = ARM_BODIES.filter((n) => n !== 'base')

// ---------- 乱数（種で決まる） ----------
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const r4 = (x) => Math.round(x * 1e4) / 1e4
const r5 = (x) => Math.round(x * 1e5) / 1e5
const minJerk = (u) => u * u * u * (10 - 15 * u + 6 * u * u)
const arm = (q, grip) => [q[0], q[1], q[2], q[3], 0, grip]
const ik = (p, seed = [0, -0.5, 0.5, 1.0, 0, 0]) => solveIk(p, seed)

// ---------- 1 エピソードを作る ----------
/**
 * scenario:
 *   preset, level, label, seed, perturbation, obsNoiseScale, push
 *   perceivedOffset: 観測したキューブ位置のずれ（m、[x, y]）
 *   slipPerS: 運搬中のずり落ちの速さ（m/s）。dropAtSlip を超えたら落とす
 *   pushPulse: { t, duration, force:[x,y,z] }（運搬の開始からの秒）
 *   predicted: 射ごとの予測成功率の上書き
 */
function makeEpisode(sc) {
  const rand = rng(sc.seed)
  const home = arm(ik([0.16, 0, 0.15]), GRIP_OPEN)
  const frames = { t: [], step: [], xpos: [], xquat: [], ghost_xpos: [], ghost_xquat: [], qpos: [], ctrl: [], actuator_force: [], tool_pos: [], min_distance_m: [], grip_force_n: [], grasp_slip_m: [], push_force_n: [] }
  const steps = []

  let t = 0
  let q = [...home]
  let qvel = [0, 0, 0, 0, 0, 0]
  let ctrl = [...home]
  const cube = { pos: [...CUBE_HOME], yaw: 0.15, vel: [0, 0, 0], held: false, offset: [0, 0, 0], slip: 0, yawOffset: 0, settled: true }
  let pushNow = null
  let failure = null

  const record = (stepIndex) => {
    const fk = forwardKinematics(q)
    const gfk = forwardKinematics(ctrl)
    const tool = toolPose(q)
    const xpos = EP_BODIES.map((n) => (n === 'cube' ? cube.pos : fk.get(n).pos).map(r5))
    const xquat = EP_BODIES.map((n) => (n === 'cube' ? qaxis([0, 0, 1], cube.yaw) : fk.get(n).quat).map(r5))
    frames.t.push(r4(t))
    frames.step.push(stepIndex)
    frames.xpos.push(xpos)
    frames.xquat.push(xquat)
    frames.ghost_xpos.push(GHOST_BODIES.map((n) => gfk.get(n).pos.map(r5)))
    frames.ghost_xquat.push(GHOST_BODIES.map((n) => gfk.get(n).quat.map(r5)))
    frames.qpos.push(q.map(r4))
    frames.ctrl.push(ctrl.map(r4))
    frames.actuator_force.push(q.map((qi, i) => r4(Math.max(-FORCE_LIMIT[i], Math.min(FORCE_LIMIT[i], 6 * (ctrl[i] - qi) + (i === 1 ? -0.9 : i === 2 ? 0.45 : 0))))))
    frames.tool_pos.push(tool.pos.map(r5))
    frames.min_distance_m.push(r5(minDistance(tool.pos, cube)))
    frames.grip_force_n.push(cube.held ? r4(sc.gripForce ?? 3.2) : 0)
    frames.grasp_slip_m.push(cube.held ? r5(cube.slip) : null)
    frames.push_force_n.push(pushNow ? pushNow.map(r4) : null)
  }

  /** 関節空間で target まで min-jerk で動かす。 */
  const move = (target, duration, stepIndex, opts = {}) => {
    const start = [...ctrl]
    const n = Math.max(1, Math.round(duration / DT))
    for (let k = 1; k <= n; k++) {
      const u = minJerk(k / n)
      ctrl = start.map((s, i) => s + (target[i] - s) * u)
      // 位置サーボの遅れ（2 次の近似）。外乱は関節の速度に足す。
      const kp = 220
      const kd = 2 * Math.sqrt(kp) * 0.9
      q = q.map((qi, i) => {
        const acc = kp * (ctrl[i] - qi) - kd * qvel[i] + (opts.jointKick?.(t, i) ?? 0)
        qvel[i] += acc * DT
        return qi + qvel[i] * DT + (rand() - 0.5) * 0.0006
      })
      t += DT
      opts.onTick?.(t)
      updateCube()
      record(stepIndex)
    }
  }

  const updateCube = () => {
    if (cube.held) {
      const tp = toolPose(q).pos
      cube.pos = add(add(tp, cube.offset), [0, 0, -cube.slip])
      cube.yaw = q[0] + cube.yawOffset
      return
    }
    if (cube.settled) return
    // 落ちる・滑る（簡単な近似）。
    cube.vel = add(cube.vel, [0, 0, -9.81 * DT])
    cube.pos = add(cube.pos, scale(cube.vel, DT))
    const onTable = cube.pos[0] > -0.09 && cube.pos[0] < 0.35 && Math.abs(cube.pos[1]) < 0.19
    const floor = insideBox(cube.pos) ? 0.003 + CUBE_HALF : onTable ? CUBE_HALF : -Infinity
    if (cube.pos[2] <= floor) {
      cube.pos[2] = floor
      cube.vel = [cube.vel[0] * 0.55, cube.vel[1] * 0.55, 0]
      if (Math.hypot(cube.vel[0], cube.vel[1]) < 0.01) {
        cube.vel = [0, 0, 0]
        cube.settled = true
      }
    }
    if (cube.pos[2] < -0.25) {
      // 机の外へ落ちた。床の上で止める。
      cube.pos[2] = -0.25
      cube.vel = [0, 0, 0]
      cube.settled = true
    }
  }

  const grasp = () => {
    const tp = toolPose(q).pos
    const lateral = [cube.pos[0] - tp[0], cube.pos[1] - tp[1]]
    const miss = Math.hypot(...lateral) > 0.016
    if (miss) return false
    cube.held = true
    cube.offset = [lateral[0] * 0.3, lateral[1] * 0.3, cube.pos[2] - tp[2]]
    cube.yawOffset = cube.yaw - q[0]
    cube.slip = 0
    return true
  }
  const release = (vel = [0, 0, 0]) => {
    cube.held = false
    cube.settled = false
    cube.vel = vel
  }
  const settle = (duration, stepIndex) => move([...ctrl], duration, stepIndex)

  // ---------- 判断のステップを組み立てる ----------
  let stepIndex = 0
  const runStep = (morphism, object, candidates, body) => {
    const tStart = t
    const index = stepIndex
    const result = body(index)
    const actual = t - tStart
    const chosen = candidates.find((c) => !c.vetoed) ?? candidates[0]
    steps.push({
      index,
      t_start: r4(tStart),
      t_end: r4(t),
      current_object: object,
      candidates: candidates.map((c) => ({
        id: c.id,
        morphism: c.morphism ?? morphism,
        params: c.params,
        preview: { predicted_success: c.p, min_collision_distance_m: c.dist, duration_s: c.dur },
        vetoed: c.vetoed,
        veto_reasons: c.vetoed ? c.reasons : [],
      })),
      selection: { candidate_id: chosen.id, by: 'rule' },
      executed: chosen.morphism ?? morphism,
      postcondition_met: result.ok,
      predicted_success: chosen.p,
      predicted_duration_s: chosen.dur,
      actual_duration_s: r4(actual),
      step_failure: result.ok ? null : result.reason,
    })
    stepIndex++
    return result.ok
  }
  const P = (name, base) => Math.min(1, Math.max(0, sc.predicted?.[name] ?? base))
  const cand = (id, params, p, dist, dur, extra = {}) => ({
    id,
    params,
    p: r4(p),
    dist: r4(dist),
    dur: r4(dur),
    vetoed: dist < VETO_DISTANCE_M,
    reasons: dist < VETO_DISTANCE_M ? [`min_collision_distance ${(dist * 1000).toFixed(1)} mm < ${VETO_DISTANCE_M * 1000} mm`] : [],
    ...extra,
  })

  // 観測したキューブの位置（ノイズでずれる）。
  const perceived = () => {
    const o = sc.perceivedOffset ?? [0, 0]
    return [cube.pos[0] + o[0], cube.pos[1] + o[1], CUBE_HALF]
  }

  const approach = (object = 'Scene') => {
    const target = perceived()
    return runStep('approach', object, [
      cand('c0', { approach_height_m: 0.06 }, P('approach', 0.98), 0.021, 1.75),
      cand('c1', { approach_height_m: 0.03 }, 0.99, 0.0072, 1.4),
      cand('c2', { approach_height_m: 0.09 }, 0.97, 0.034, 2.1),
    ].sort((a, b) => Number(a.vetoed) - Number(b.vetoed) || b.p - a.p), (i) => {
      const above = arm(ik(add(target, [0, 0, 0.06])), GRIP_OPEN)
      const at = arm(ik(add(target, [0, 0, 0.004]), above), GRIP_OPEN)
      move(above, 1.05, i)
      move(at, 0.7, i)
      return { ok: true }
    })
  }

  const doGrasp = (object = 'PreGrasp') =>
    runStep('grasp', object, [
      cand('c0', { grip_width_m: 0.026 }, P('grasp', 0.97), 0.016, 0.7),
      cand('c1', { grip_width_m: 0.02 }, 0.93, 0.012, 0.6),
    ], (i) => {
      const closed = [...ctrl]
      closed[5] = GRIP_ON_CUBE
      move(closed, 0.6, i)
      const ok = grasp()
      if (!ok) {
        const empty = [...ctrl]
        empty[5] = GRIP_EMPTY
        move(empty, 0.15, i)
      }
      settle(0.1, i)
      return ok ? { ok: true } : { ok: false, reason: 'grasp_missed' }
    })

  const transport = () => {
    const placeAbove = [BOX_CENTER[0], BOX_CENTER[1], 0.11]
    return runStep('transport', 'Holding', [
      cand('c0', { lift_height_m: 0.08 }, P('transport', 0.96), 0.018, 2.0),
      cand('c1', { lift_height_m: 0.04 }, 0.97, 0.0064, 1.7),
      cand('c2', { lift_height_m: 0.12 }, 0.95, 0.031, 2.4),
    ].sort((a, b) => Number(a.vetoed) - Number(b.vetoed) || b.p - a.p), (i) => {
      const lift = arm(ik(add(toolPose(q).pos, [0, 0, 0.08]), ctrl), ctrl[5])
      const over = arm(ik(placeAbove, lift), ctrl[5])
      const tTransport = t
      const pulse = sc.pushPulse
      const onTick = (now) => {
        const rel = now - tTransport
        pushNow = pulse && rel >= pulse.t && rel < pulse.t + pulse.duration ? pulse.force : null
        if (cube.held) {
          if (sc.slipPerS) cube.slip += sc.slipPerS * DT * (rel > 0.5 ? 1 : 0.3)
          if (pushNow) {
            cube.offset = add(cube.offset, scale(pushNow, DT * (pulse.gripShift ?? 0.004)))
          }
          const knocked = pushNow && pulse.knockOut
          const dropped = sc.dropAtSlip !== undefined && cube.slip > sc.dropAtSlip
          if (knocked || dropped) {
            const v = knocked ? add(scale(pushNow, 0.6), [0, 0, 0.25]) : [0, 0, 0]
            release(v)
            failure = knocked ? 'knocked_out_of_grip' : 'cube_slipped'
          }
        }
      }
      const kick = pulse
        ? (now, j) => {
            const rel = now - tTransport
            return rel >= pulse.t && rel < pulse.t + pulse.duration && (j === 0 || j === 3) ? pulse.force[1] * 18 * (j === 0 ? 1 : -0.5) : 0
          }
        : undefined
      move(lift, 0.8, i, { onTick, jointKick: kick })
      move(over, 1.4, i, { onTick, jointKick: kick })
      pushNow = null
      settle(0.15, i)
      return cube.held ? { ok: true } : { ok: false, reason: failure ?? 'lost_cube' }
    })
  }

  const place = () =>
    runStep('place', 'Holding', [
      cand('c0', { place_height_m: 0.05 }, P('place', 0.98), 0.019, 1.3),
      cand('c1', { place_height_m: 0.02 }, 0.98, 0.0081, 1.1),
    ], (i) => {
      const down = arm(ik([BOX_CENTER[0], BOX_CENTER[1], 0.065], ctrl), ctrl[5])
      move(down, 0.7, i)
      release([0, 0, 0])
      const open = [...ctrl]
      open[5] = GRIP_OPEN
      move(open, 0.4, i)
      const up = arm(ik([BOX_CENTER[0], BOX_CENTER[1], 0.13], ctrl), GRIP_OPEN)
      move(up, 0.6, i)
      return insideBox(cube.pos) ? { ok: true } : { ok: false, reason: 'missed_box' }
    })

  const recover = () =>
    runStep('recover', cube.held ? 'Holding' : 'Scene', [
      cand('c0', { reobserve: true }, P('recover', 0.9), 0.024, 1.6),
      cand('c1', { reobserve: false }, 0.62, 0.02, 1.2),
    ], (i) => {
      // 落ち着くまで待ってから、上に戻って見直す。
      settle(0.4, i)
      const reachable = Math.abs(cube.pos[0] - 0.15) <= 0.2 && Math.abs(cube.pos[1]) <= 0.175 && cube.pos[2] > 0
      const up = arm(ik(add(toolPose(q).pos, [0, 0, 0.06]), ctrl), GRIP_OPEN)
      move(up, 0.8, i)
      return reachable ? { ok: true } : { ok: false, reason: 'cube_out_of_reach' }
    })

  // ---------- 流れ ----------
  settle(0.35, 0)
  let attempts = 0
  let done = false
  let object = 'Scene'
  while (!done && attempts < 3) {
    attempts++
    if (!approach(object)) break
    if (!doGrasp()) {
      sc.perceivedOffset = [0, 0] // 見直した後はよく見える、という作り
      if (!recover()) break
      object = 'Scene'
      continue
    }
    if (!transport()) {
      sc.dropAtSlip = undefined
      sc.slipPerS = sc.slipPerS ? sc.slipPerS * 0.25 : undefined
      if (sc.pushPulse) sc.pushPulse = null
      if (!recover()) break
      object = 'Scene'
      continue
    }
    done = place()
  }
  settle(0.6, Math.max(0, stepIndex - 1))
  // 最後の数フレームのステップ番号を最後のステップにそろえる
  if (steps.length) steps[steps.length - 1].t_end = r4(t)

  const success = insideBox(cube.pos)
  return {
    schema_version: 'demo-0.1.0',
    meta: {
      placeholder: true,
      note: '仮データ：morphjev-play の scripts/make-placeholder-data.mjs で作ったもので、morphjev 本体のシミュレーション結果ではありません。',
      morphjev_commit: null,
      mujoco_version: null,
      model_commit: 'c78175e',
      robot: 'so101',
      task: 'put_blue_cube_in_green_box',
      seed: sc.seed,
      selector: 'rule',
      preset: sc.preset,
      level: sc.level,
      label: sc.label,
      perturbation: sc.perturbation ?? {},
      obs_noise_scale: sc.obsNoiseScale ?? 1.0,
      push: sc.pushMeta ?? null,
      dt_s: DT,
      units: { length: 'm', angle: 'rad', time: 's', force: 'N', torque: 'N·m' },
      quat_order: 'wxyz',
      up_axis: 'z',
      veto_distance_m: VETO_DISTANCE_M,
      actuator_force_limit: FORCE_LIMIT,
    },
    bodies: EP_BODIES,
    ghost_bodies: GHOST_BODIES,
    joints: JOINTS,
    frames,
    steps,
    outcome: {
      success,
      failure_reason: success ? null : (failure ?? 'not_placed'),
      sim_time_s: r4(t),
      n_morphisms: steps.length,
    },
  }
}

function insideBox(p) {
  return Math.abs(p[0] - BOX_CENTER[0]) < BOX_HALF && Math.abs(p[1] - BOX_CENTER[1]) < BOX_HALF && p[2] < BOX_WALL_H + 0.02
}

function minDistance(tool, cube) {
  // 机の面と箱の壁までの距離のうち短い方（つかんでいるキューブは除く、の近似）。
  const dTable = tool[2] - (cube.held ? 2 * CUBE_HALF : 0) - 0.004
  const dx = Math.abs(tool[0] - BOX_CENTER[0]) - BOX_HALF
  const dy = Math.abs(tool[1] - BOX_CENTER[1]) - BOX_HALF
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0))
  const dWallTop = Math.hypot(Math.min(Math.abs(dx), Math.abs(dy)), Math.max(0, tool[2] - BOX_WALL_H))
  const dBox = dx > 0 || dy > 0 ? Math.hypot(outside, Math.max(0, tool[2] - BOX_WALL_H)) : dWallTop
  return Math.max(0.0005, Math.min(dTable, dBox))
}

// ---------- プリセットと段階 ----------
const PRESETS = [
  {
    id: 'normal',
    name: '通常',
    description: '何も変えない、基準の動き',
    knob: '基準',
    levels: [{ level: 0, label: '基準', make: (s) => ({ ...s, perturbation: { friction_scale: 1.0 } }) }],
  },
  {
    id: 'ice',
    name: '氷の上',
    description: '机やキューブを滑りやすくする',
    knob: '摩擦',
    levels: [
      [1.0, 0],
      [0.5, 0.003],
      [0.3, 0.009],
      [0.2, 0.03],
    ].map(([f, slip], level) => ({
      level,
      label: `${f}倍`,
      make: (s) => ({
        ...s,
        perturbation: { friction_scale: f },
        gripForce: 3.2 * f + 0.6,
        slipPerS: slip || undefined,
        dropAtSlip: level === 3 ? 0.012 : undefined,
        predicted: { transport: [0.96, 0.93, 0.86, 0.71][level], grasp: [0.97, 0.95, 0.9, 0.82][level] },
      }),
    })),
  },
  {
    id: 'noise',
    name: 'センサーノイズ大',
    description: 'キューブの位置の見え方をぶれさせる',
    knob: 'ノイズ',
    levels: [
      [1.0, 5, [0.003, -0.002]],
      [2.4, 12, [0.009, 0.005]],
      [4.0, 20, [0.014, -0.014]],
    ].map(([k, mm, off], level) => ({
      level,
      label: `${k}倍（${mm} mm）`,
      make: (s) => ({
        ...s,
        obsNoiseScale: k,
        perceivedOffset: off,
        predicted: { approach: [0.98, 0.9, 0.78][level], grasp: [0.97, 0.88, 0.74][level] },
      }),
    })),
  },
  {
    id: 'push',
    name: '外乱テスト',
    description: '運ぶ途中で横から押す',
    knob: '押す力',
    levels: [0, 0.5, 1, 2].map((n, level) => ({
      level,
      label: `${n} N`,
      make: (s) => ({
        ...s,
        pushMeta: n > 0 ? { body: 'cube', start_s_after_transport: 1.1, duration_s: 0.1, force_n: [0, n, 0] } : null,
        pushPulse: n > 0 ? { t: 1.1, duration: 0.1, force: [0, n, 0], gripShift: 0.02, knockOut: level === 3 } : undefined,
        predicted: { transport: 0.96 },
      }),
    })),
  },
]

// ---------- 見た目（visual.json） ----------
function visual() {
  const box = (size, pos, quat = [1, 0, 0, 0], role = 'arm', rgba = [0.85, 0.85, 0.82, 1]) => ({ type: 'box', size, pos, quat, rgba, role })
  const cyl = (size, pos, quat = [1, 0, 0, 0], role = 'arm', rgba = [0.85, 0.85, 0.82, 1]) => ({ type: 'cylinder', size, pos, quat, rgba, role })
  const servo = (pos, quat) => box([0.012, 0.0225, 0.017], pos, quat, 'servo', [0.15, 0.16, 0.18, 1])
  const wallT = 0.002
  const [bx, by] = BOX_CENTER
  return {
    schema_version: 'demo-0.1.0',
    placeholder: true,
    note: '仮データ：SO-101 の衝突用の箱を元にした簡単な形です。本物は morphjev の書き出しがメッシュを含めて作ります。',
    quat_order: 'wxyz',
    up_axis: 'z',
    bodies: {
      base: [
        cyl([0.045, 0.012], [0.005, 0, 0.012], [1, 0, 0, 0], 'arm'),
        box([0.03, 0.022, 0.02], [0.022, 0, 0.042], [1, 0, 0, 0], 'servo', [0.15, 0.16, 0.18, 1]),
      ],
      shoulder: [
        box([0.023, 0.015, 0.01], [-0.030399, 0.000422, -0.0387], qnorm([1, 1, 1, -1])),
        box([0.038, 0.025, 0.02], [-0.025, 0, 0.0], qnorm([1, 1, -1, 1])),
      ],
      upper_arm: [
        box([0.01, 0.07, 0.03], [-0.06, 0, 0.02], qnorm([0, -1, 1, 0])),
        box([0.01, 0.02, 0.015], [-0.12, -0.014, 0.0182], [0, 1, 0, 0], 'servo', [0.15, 0.16, 0.18, 1]),
        servo([-0.11257, -0.0155, 0.0187], qnorm([0, -1, 1, 0])),
      ],
      lower_arm: [
        box([0.07, 0.01, 0.03], [-0.05, 0, 0.0182], [0, 1, 0, 0]),
        box([0.023, 0.013, 0.018], [-0.125, 0.005, 0.018], [0, -1, 0, 0], 'servo', [0.15, 0.16, 0.18, 1]),
      ],
      wrist: [
        box([0.029, 0.015, 0.018], [0, -0.0424, 0.0256], qnorm([1, 1, 1, -1]), 'servo', [0.15, 0.16, 0.18, 1]),
        box([0.027, 0.01, 0.03], [0, -0.02, 0.0191], qnorm([1, -1, -1, -1])),
      ],
      gripper: [
        box([0.0325, 0.015, 0.015], [-0.0025, 0, -0.022]),
        box([0.01, 0.015, 0.005], [-0.024, 0, -0.04]),
        box([0.003, 0.009, 0.03], [-0.012, 0, -0.07], [1, 0, 0, 0], 'jaw'),
        servo([0.0077, 0.0001, -0.0234], qnorm([1, -1, 0, 0])),
      ],
      moving_jaw_so101_v1: [
        box([0.01, 0.01, 0.015], [0, -0.013, 0.019], [1, 0, 0, 0], 'jaw'),
        box([0.003, 0.03, 0.008], [-0.009, -0.05, 0.019], [1, 0, 0, 0], 'jaw'),
      ],
      cube: [box([CUBE_HALF, CUBE_HALF, CUBE_HALF], [0, 0, 0], [1, 0, 0, 0], 'cube', [0.2, 0.4, 0.95, 1])],
    },
    world: [
      box([0.22, 0.19, 0.01], [0.13, 0, -0.01], [1, 0, 0, 0], 'table', [0.93, 0.92, 0.9, 1]),
      box([BOX_HALF, BOX_HALF, 0.0015], [bx, by, 0.0015], [1, 0, 0, 0], 'target_box', [0.25, 0.7, 0.4, 1]),
      box([BOX_HALF, wallT, BOX_WALL_H / 2], [bx, by + BOX_HALF, BOX_WALL_H / 2], [1, 0, 0, 0], 'target_box', [0.25, 0.7, 0.4, 1]),
      box([BOX_HALF, wallT, BOX_WALL_H / 2], [bx, by - BOX_HALF, BOX_WALL_H / 2], [1, 0, 0, 0], 'target_box', [0.25, 0.7, 0.4, 1]),
      box([wallT, BOX_HALF, BOX_WALL_H / 2], [bx + BOX_HALF, by, BOX_WALL_H / 2], [1, 0, 0, 0], 'target_box', [0.25, 0.7, 0.4, 1]),
      box([wallT, BOX_HALF, BOX_WALL_H / 2], [bx - BOX_HALF, by, BOX_WALL_H / 2], [1, 0, 0, 0], 'target_box', [0.25, 0.7, 0.4, 1]),
    ],
  }
}

// ---------- 書き出し ----------
function write(path, obj) {
  const full = join(OUT, path)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, JSON.stringify(obj) + '\n')
  return full
}

const index = { schema_version: 'demo-0.1.0', placeholder: true, default_preset: 'normal', presets: [] }
let seed = 1000
for (const preset of PRESETS) {
  const entry = { id: preset.id, name: preset.name, description: preset.description, knob: preset.knob, default_level: 0, levels: [] }
  for (const lvl of preset.levels) {
    const sc = lvl.make({ preset: preset.id, level: lvl.level, label: `${preset.name}（${lvl.label}）`, seed })
    const ep = makeEpisode(sc)
    const file = `${preset.id}/${lvl.level}.json`
    write(`episodes/${file}`, ep)
    entry.levels.push({ level: lvl.level, label: lvl.label, file })
    console.log(`${file}: ${ep.frames.t.length} frames, ${ep.steps.length} steps, success=${ep.outcome.success}`)
  }
  index.presets.push(entry)
  seed += 0 // 段階のあいだで種と配置を固定する（設計メモの方針）
}
write('episodes/index.json', index)
write('scene/visual.json', visual())
console.log('done')
