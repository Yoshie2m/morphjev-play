import { Suspense, lazy, useEffect, useState } from 'react'
import wordmarkDark from '../assets/morphjev-play-wordmark-dark.svg'
import { ControlPanel } from './panels/ControlPanel'
import { InsightPanel } from './panels/InsightPanel'
import { PlaybackBar } from './panels/PlaybackBar'
import type { CameraView } from './stage/views'
import { init, useAppState } from './state/appStore'

// 3D の部品（Three.js）は大きいので別に読み、パネルを先に出す。
const SceneCanvas = lazy(() => import('./stage/SceneCanvas'))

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
        <img src={wordmarkDark} alt="morphjev Play" className="wordmark" height={24} />
        <p className="tagline">ロボットアームを揺さぶって、計画と実際のずれを見てみましょう。</p>
        {source?.meta.placeholder && (
          <span className="badge" title="morphjev 本体の書き出しではなく、画面を作るための仮のデータです">
            仮データ
          </span>
        )}
      </header>

      <main className="first-view">
        <div className="stage-column">
          <div className="stage card">
            {source && visual ? (
              <Suspense fallback={<p className="stage-message">3D を準備しています…</p>}>
                <SceneCanvas source={source} visual={visual} view={view} playing={clock.playing} showGhost={showGhost} />
              </Suspense>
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
    </div>
  )
}
