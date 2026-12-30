import type { CSSProperties, ReactNode } from 'react'
import { useId } from 'react'

// 画面の部品。見た目は components.css（デザインシステムのトークンだけを使う）。

export function Card({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  const id = useId()
  return (
    <section className={`ds-card ds-card-padded${className ? ` ${className}` : ''}`} aria-labelledby={title ? id : undefined}>
      {title && (
        <h2 id={id} className="ds-card-title">
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}

interface ButtonProps {
  readonly children: ReactNode
  readonly onClick: () => void
  readonly variant?: 'primary' | 'secondary'
  /** 文字のないアイコンだけのボタンのときの名前。 */
  readonly label?: string
  readonly disabled?: boolean
}

/** ボタン。play の塗り（primary）はメインの操作ひとつだけに使う。 */
export function Button({ children, onClick, variant = 'secondary', label, disabled }: ButtonProps) {
  const cls = ['ds-button', variant === 'primary' && 'ds-button-primary', label && 'ds-button-icon'].filter(Boolean).join(' ')
  return (
    <button type="button" className={cls} onClick={onClick} aria-label={label} disabled={disabled}>
      {children}
    </button>
  )
}

interface Option<T extends string | number> {
  readonly value: T
  readonly label: string
}

interface ChoiceProps<T extends string | number> {
  readonly label: string
  readonly options: readonly Option<T>[]
  readonly value: T
  readonly onChange: (value: T) => void
}

/** ひとつを選ぶチップの並び（プリセットなど）。 */
export function ChipGroup<T extends string | number>({ label, options, value, onChange }: ChoiceProps<T>) {
  return (
    <div className="ds-chips" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className="ds-chip" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 区切りボタン（速度、視点など、少ない選択肢）。 */
export function Segmented<T extends string | number>({ label, options, value, onChange }: ChoiceProps<T>) {
  return (
    <div className="ds-segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

interface SliderProps {
  readonly id?: string
  readonly label?: string
  readonly min: number
  readonly max: number
  readonly step: number
  readonly value: number
  readonly onChange: (value: number) => void
  readonly valueText?: string
  readonly disabled?: boolean
  /** 目盛りの言葉（段階ごとに止まるスライダー）。 */
  readonly ticks?: readonly string[]
  readonly className?: string
}

export function Slider({ id, label, min, max, step, value, onChange, valueText, disabled, ticks, className }: SliderProps) {
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0
  return (
    <>
      <input
        id={id}
        type="range"
        className={`ds-slider${className ? ` ${className}` : ''}`}
        style={{ '--fill': `${fill}%` } as CSSProperties}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={valueText}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      />
      {ticks && ticks.length > 1 && (
        <div className="ds-ticks" aria-hidden="true">
          {ticks.map((t, i) => (
            <span key={i} aria-current={i === value - min ? 'true' : undefined}>
              {t}
            </span>
          ))}
        </div>
      )}
    </>
  )
}

export function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="ds-toggle">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span className="ds-toggle-track" aria-hidden="true" />
      {children}
    </label>
  )
}

export type BadgeTone = 'play' | 'strong' | 'muted' | 'alert' | 'quiet'

export function Badge({ tone, children, title }: { tone: BadgeTone; children: ReactNode; title?: string }) {
  return (
    <span className={`ds-badge ds-badge-${tone}`} title={title}>
      {children}
    </span>
  )
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="ds-facts">{children}</dl>
}

export function Fact({ term, children, alert = false }: { term: string; children: ReactNode; alert?: boolean }) {
  return (
    <div className={`ds-fact${alert ? ' ds-fact-alert' : ''}`}>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  )
}
