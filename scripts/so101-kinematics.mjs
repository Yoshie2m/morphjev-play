// SO-101 の体の木（MuJoCo Menagerie robotstudio_so101、コミット c78175e の so101.xml、Apache-2.0）から、
// 仮データを作るのに要る分だけを写したもの。座標と四元数は MuJoCo のまま（z 軸が上、[w, x, y, z]）。
// 本物の姿勢は morphjev 本体の書き出し（mj_kinematics）が出すので、これは仮データ専用。

export const JOINTS = ['shoulder_pan', 'shoulder_lift', 'elbow_flex', 'wrist_flex', 'wrist_roll', 'gripper']

export const JOINT_RANGES = [
  [-1.91986, 1.91986],
  [-1.7453293, 1.7453293],
  [-1.69, 1.69],
  [-1.658063, 1.658063],
  [-2.7438473, 2.8412063],
  [-0.174533, 1.7453292],
]

/** name, parent, pos, quat, joint（体の原点で局所 z 軸まわり）。 */
export const BODIES = [
  { name: 'base', parent: null, pos: [0, 0, 0], quat: [1, 0, 0, 0], joint: null },
  { name: 'shoulder', parent: 'base', pos: [0.0388353, 0, 0.0624], quat: [0, 0, -1, 0], joint: 0 },
  { name: 'upper_arm', parent: 'shoulder', pos: [-0.0303992, -0.0182778, -0.0542], quat: [1, -1, -1, -1], joint: 1 },
  { name: 'lower_arm', parent: 'upper_arm', pos: [-0.11257, -0.028, 0], quat: [1, 0, 0, 1], joint: 2 },
  { name: 'wrist', parent: 'lower_arm', pos: [-0.1349, 0.0052, 0], quat: [1, 0, 0, -1], joint: 3 },
  { name: 'gripper', parent: 'wrist', pos: [5.55112e-17, -0.0611, 0.0181], quat: [0.0172091, -0.0172091, 0.706897, 0.706897], joint: 4 },
  { name: 'moving_jaw_so101_v1', parent: 'gripper', pos: [0.0202, 0.0188, -0.0234], quat: [1, 1, 0, 0], joint: 5 },
]

/** 道具先端（gripperframe サイト）の gripper 体の中での位置。 */
export const TOOL_SITE = [0.012, -0.000218, -0.098127]

export function qnorm(q) {
  const n = Math.hypot(...q) || 1
  return q.map((x) => x / n)
}
export function qmul(a, b) {
  const [aw, ax, ay, az] = a
  const [bw, bx, by, bz] = b
  return [
    aw * bw - ax * bx - ay * by - az * bz,
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
  ]
}
export function qrot(q, v) {
  const [w, x, y, z] = q
  const cx = y * v[2] - z * v[1]
  const cy = z * v[0] - x * v[2]
  const cz = x * v[1] - y * v[0]
  const ccx = y * cz - z * cy
  const ccy = z * cx - x * cz
  const ccz = x * cy - y * cx
  return [v[0] + 2 * (w * cx + ccx), v[1] + 2 * (w * cy + ccy), v[2] + 2 * (w * cz + ccz)]
}
export function qaxis(axis, angle) {
  const s = Math.sin(angle / 2)
  return [Math.cos(angle / 2), axis[0] * s, axis[1] * s, axis[2] * s]
}
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k]

/** 関節角 q（6 個）から、各体のワールド姿勢を返す。 */
export function forwardKinematics(q) {
  const world = new Map()
  for (const b of BODIES) {
    const parent = b.parent ? world.get(b.parent) : { pos: [0, 0, 0], quat: [1, 0, 0, 0] }
    let quat = qmul(parent.quat, qnorm(b.quat))
    const pos = add(parent.pos, qrot(parent.quat, b.pos))
    if (b.joint !== null) quat = qmul(quat, qaxis([0, 0, 1], q[b.joint] ?? 0))
    world.set(b.name, { pos, quat: qnorm(quat) })
  }
  return world
}

export function toolPose(q) {
  const g = forwardKinematics(q).get('gripper')
  return { pos: add(g.pos, qrot(g.quat, TOOL_SITE)), quat: g.quat }
}

/** 道具先端が下を向くときの、先端からつかみ手への向き（gripper 体の局所 −z）。 */
export function toolDown(q) {
  const g = forwardKinematics(q).get('gripper')
  return qrot(g.quat, [0, 0, -1])
}

/**
 * 位置と「先端が真下を向く」を満たす関節角を、減衰最小二乗法で探す（仮データ用の簡単な IK）。
 * 動かすのは shoulder_pan、shoulder_lift、elbow_flex、wrist_flex の 4 つ。
 */
export function solveIk(target, seed, { iters = 200, wDown = 0.05 } = {}) {
  const q = [...seed]
  const idx = [0, 1, 2, 3]
  const residual = (qq) => {
    const p = toolPose(qq).pos
    const d = toolDown(qq)
    return [...sub(p, target), wDown * (d[2] + 1)]
  }
  for (let it = 0; it < iters; it++) {
    const r = residual(q)
    if (Math.hypot(...r) < 1e-6) break
    const J = r.map(() => idx.map(() => 0))
    const h = 1e-5
    idx.forEach((j, c) => {
      const qq = [...q]
      qq[j] += h
      const r2 = residual(qq)
      r2.forEach((v, rI) => (J[rI][c] = (v - r[rI]) / h))
    })
    // (JᵀJ + λI) dq = −Jᵀr
    const lambda = 1e-4
    const A = idx.map((_, a) => idx.map((_, b) => J.reduce((s, row) => s + row[a] * row[b], 0) + (a === b ? lambda : 0)))
    const g = idx.map((_, a) => -J.reduce((s, row, rI) => s + row[a] * r[rI], 0))
    const dq = solve(A, g)
    idx.forEach((j, c) => {
      const [lo, hi] = JOINT_RANGES[j]
      q[j] = Math.min(hi, Math.max(lo, q[j] + dq[c]))
    })
  }
  return q
}

function solve(A, b) {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((row, i) => row[n] / row[i])
}
