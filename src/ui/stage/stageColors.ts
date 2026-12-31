import { useEffect, useState } from 'react'

// 舞台の色。デザインシステムの CSS 変数から読み、明るい・暗いテーマの切り替えに付いていく。
// 舞台専用の色（ゴースト、力の矢印など）はデザインシステムにまだ無いので、既存の色から選んでいる。

export interface StageColors {
  readonly dark: boolean
  readonly background: string
  readonly arm: string
  readonly servo: string
  readonly jaw: string
  readonly table: string
  readonly ghost: string
  readonly trail: string
  readonly gripArrow: string
  readonly pushArrow: string
  /** 氷の上（007）の机に重ねる氷の色。 */
  readonly ice: string
  /** センサーノイズ大（007）のぶれの雲の色。 */
  readonly noiseCloud: string
}

/** 氷の青白さ（007）。デザインシステムに無い色なので、舞台と凡例で同じ値を使うためにここに置く。 */
export const ICE_COLOR = { light: '#cbe6f5', dark: '#9cc9e4' } as const

function cssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

function read(): StageColors {
  const dark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  return {
    dark,
    background: cssVar('--surface-muted', '#f4f3f0'),
    arm: dark ? cssVar('--ink', '#f4f3f0') : cssVar('--surface', '#ffffff'),
    servo: dark ? cssVar('--border', '#353841') : cssVar('--surface-inverse', '#16181d'),
    jaw: cssVar('--ink-muted', '#5b5e66'),
    table: dark ? cssVar('--surface', '#1c1e24') : cssVar('--border', '#dcdad4'),
    ghost: cssVar('--ink-muted', '#5b5e66'),
    trail: cssVar('--ink-muted', '#5b5e66'),
    gripArrow: cssVar('--ink', '#16181d'),
    pushArrow: cssVar('--play-strong', '#b03808'),
    // 氷の青白さはデザインシステムに無い色。机の色に重ねたとき氷と分かる、うすい青にしている。
    ice: dark ? ICE_COLOR.dark : ICE_COLOR.light,
    // ぶれの雲は青いキューブと見分けられるよう、デザインシステムのアクセント色にする。
    noiseCloud: cssVar('--play', '#ff5a1f'),
  }
}

export function useStageColors(): StageColors {
  const [colors, setColors] = useState(read)
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const onChange = () => setColors(read())
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return colors
}

export function roleColor(role: string | null, rgba: readonly number[], c: StageColors): string | null {
  switch (role) {
    case 'arm':
      return c.arm
    case 'servo':
      return c.servo
    case 'jaw':
      return c.jaw
    case 'table':
      return c.table
    default:
      // キューブや箱は、書き出しの色（青いキューブ、緑の箱）をそのまま使う。
      return rgba.length >= 3 ? null : c.arm
  }
}
