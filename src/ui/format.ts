// 数字は単位つきで書く（デザインシステムの声のトーン）。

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
  // morphjev の書き出し（demo-0.2.0）の名前
  postcondition_failed: 'ねらった状態にならなかった',
  grasp_failed: 'つかみ損ねた',
  grasp_slipped: 'キューブが手から滑った',
  all_vetoed: '安全に動ける候補がなくなり、止まった',
  collision: 'ぶつかった',
  safety_violation: '安全の決まりを守れなかった',
  step_limit: '決められた回数のうちに終わらなかった',
  time_limit: '決められた時間のうちに終わらなかった',
  unknown_state: 'いまの状態がわからなくなった',
}

export function failureText(code: string | null): string {
  if (!code) return ''
  // 知らない名前はそのまま出さず、うまくいかなかったことだけを言う。
  return FAILURE_TEXT[code] ?? 'うまくいかなかった'
}

