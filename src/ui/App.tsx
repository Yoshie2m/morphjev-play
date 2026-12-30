import { Suspense, lazy, useEffect, useState } from 'react'
import { Badge } from './components'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Explainer } from './explainer/Explainer'
import { ControlPanel } from './panels/ControlPanel'
import { InsightPanel } from './panels/InsightPanel'
import { PlaybackBar } from './panels/PlaybackBar'
import type { CameraView } from './stage/views'
import { init, useAppState } from './state/appStore'

// ロゴはデザインシステムの SVG をそのまま使う（暗いヘッダーには -dark 版）。
const WORDMARK_DARK = `${import.meta.env.BASE_URL}brand/morphjev-play-wordmark-dark.svg`

// 3D の部品（Three.js）は大きいので別に読み、パネルを先に出す。
// 読み始めはデータを待たずに今すぐ。描くのはデータが届いてからでも、取りに行くのは並行にする。
const sceneModule = import('./stage/SceneCanvas')
// 失敗は描くとき（lazy）に表に出る。ここでは「処理されていない失敗」の警告だけを止める。
sceneModule.catch(() => undefined)
const SceneCanvas = lazy(() => sceneModule)

export function App() {
  const state = useAppState()
  const [view, setView] = useState<CameraView>('oblique')
  const [showGhost, setShowGhost] = useState(true)

  useEffect(() => {
    void init()
  }, [])

  const { catalog, selection, source, visual, clock, loading, error } = state

  return (
    <div className="app">
      <header className="site-header">
        <h1 className="site-title">
          <img src={WORDMARK_DARK} alt="morphjev Play" className="wordmark" width={144} height={24} />
        </h1>
        <p className="tagline">ロボットアームを揺さぶって、計画と実際のずれを見てみましょう。</p>
        {source?.meta.placeholder && (
          <span className="header-badge">
            <Badge tone="play" title="morphjev 本体の書き出しではなく、画面を作るための仮のデータです">
              仮データ
            </Badge>
          </span>
        )}
      </header>

      <main className="first-view">
        <div className="stage-column">
          <div className="stage ds-card">
            {source && visual ? (
              <ErrorBoundary message="3D の表示を開けませんでした。ブラウザが WebGL に対応しているか確かめてください。" className="stage-message stage-fallback">
                <Suspense fallback={<p className="stage-message">3D を準備しています…</p>}>
                  <SceneCanvas source={source} visual={visual} view={view} playing={clock.playing} showGhost={showGhost} />
                </Suspense>
              </ErrorBoundary>
            ) : (
              <p className="stage-message" role="status">
                {error ?? '読み込み中…'}
              </p>
            )}
            {source && error && (
              <p className="stage-error" role="alert">
                {error}
              </p>
            )}
            {source && (
              <p className="stage-caption">
                {source.meta.label}
                <span className="legend">
                  <span className="legend-ghost" /> ゴースト＝指令した姿勢
                </span>
              </p>
            )}
          </div>
          {source && (
            <PlaybackBar
              source={source}
              clock={clock}
              view={view}
              onView={setView}
              showGhost={showGhost}
              onGhost={setShowGhost}
            />
          )}
        </div>
        <aside className="side-column">
          {catalog && selection && <ControlPanel catalog={catalog} selection={selection} loading={loading} />}
          {source && <InsightPanel source={source} t={clock.t} />}
        </aside>
      </main>

      <Explainer />
    </div>
  )
}
