// 並べて再生（specs/006-side-by-side-compare FR-009）の左右の記録の見比べ。check-publish.mjs とテストが使う。
// 左右は、選び方のほかは同じ条件で回した記録でなければならない。
// 本体の版（morphjev_commit）は、間の変更が動きに関わらないと確かめた組だけ違ってよいので、ここでは比べない。
export const SAME_META = ['preset', 'level', 'seed', 'scenario_id', 'task', 'robot', 'perturbation', 'obs_noise_scale', 'push', 'mujoco_version', 'model_commit', 'dt_s']

/** 生の meta 2 つで、値の違う項目の名前。 */
export function pairMetaProblems(a, b) {
  return SAME_META.filter((k) => JSON.stringify(a?.[k] ?? null) !== JSON.stringify(b?.[k] ?? null))
}

/** その記録の選び方。meta.variant があればそれ、なければ meta.selector。 */
export function variantOf(meta) {
  return meta?.variant ?? meta?.selector
}
