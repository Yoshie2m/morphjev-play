import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ErrorBoundary } from '../src/ui/components/ErrorBoundary'

describe('3D の舞台が描けないとき', () => {
  it('失敗がなければ中身をそのまま描く', () => {
    const html = renderToString(
      <ErrorBoundary message="3D の表示を開けませんでした">
        <p>舞台</p>
      </ErrorBoundary>,
    )
    expect(html).toContain('舞台')
    expect(html).not.toContain('開けませんでした')
  })

  it('失敗を受け止めたら、ページを消さずに一言とエラー文を出す', () => {
    const state = ErrorBoundary.getDerivedStateFromError(new Error('WebGL を使えません'))
    const boundary = new ErrorBoundary({ message: '3D の表示を開けませんでした', children: null })
    boundary.state = state
    const html = renderToString(<>{boundary.render()}</>)
    expect(html).toContain('3D の表示を開けませんでした')
    expect(html).toContain('WebGL を使えません')
    expect(html).toContain('role="alert"')
  })

  it('Error でないものが投げられても文字にして出す', () => {
    expect(ErrorBoundary.getDerivedStateFromError('壊れた').error?.message).toBe('壊れた')
  })
})
