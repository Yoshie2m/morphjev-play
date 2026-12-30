import { Component, type ReactNode } from 'react'

interface Props {
  /** 失敗したときに出す一言（例：「3D の表示を開けませんでした」）。 */
  readonly message: string
  readonly className?: string
  readonly children: ReactNode
}

interface State {
  readonly error: Error | null
}

/**
 * 画面の一部（3D の舞台など）が描けなかったときに、ページ全体を消さずにその場所に理由を出す。
 * React は描画中の例外を受け止める場所がないと、ページ全体を外してしまうため。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className={this.props.className ?? 'stage-message'} role="alert">
        <p>{this.props.message}</p>
        <p className="error-detail">{error.message}</p>
      </div>
    )
  }
}
