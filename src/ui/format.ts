// 数字は単位つきで書く（デザインシステムの声のトーン）。

export function deg(rad: number | null, digits = 1): string {
  return rad === null ? '—' : `${((rad * 180) / Math.PI).toFixed(digits)}°`
}

export function newton(n: number | null, digits = 1): string {
  return n === null ? '—' : `${n.toFixed(digits)} N`
}

export function seconds(s: number | null, digits = 2): string {
  return s === null ? '—' : `${s.toFixed(digits)} 秒`
}

/** 0:07.4 のような再生位置。 */
export function clockText(s: number): string {
  const m = Math.floor(s / 60)
  const rest = s - m * 60
  return `${m}:${rest.toFixed(1).padStart(4, '0')}`
}

const FAILURE_TEXT: Readonly<Record<string, string>> = {
  grasp_missed: 'つかみ損ねた',
  cube_slipped: 'キューブが滑り落ちた',
  knocked_out_of_grip: '押されて手から離れた',
  cube_out_of_reach: 'キューブが届かない所へ行った',
  missed_box: '箱に入らなかった',
  lost_cube: 'キューブを見失った',
  not_placed: '箱に入れられなかった',
}

export function failureText(code: string | null): string {
  if (!code) return ''
  return FAILURE_TEXT[code] ?? code
}

