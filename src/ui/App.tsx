import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import type { FrameSource } from '../domain/feed/model'
import type { SceneVisual } from '../domain/feed/scene'
import type { ComparisonPair } from '../domain/scenario/model'
import { comparisonPair } from '../domain/scenario/model'
import { Badge, Segmented } from './components'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Explainer } from './explainer/Explainer'
import { CompareStrip } from './panels/CompareStrip'
import { ControlPanel } from './panels/ControlPanel'
import { InsightPanel } from './panels/InsightPanel'
import { PlaybackBar } from './panels/PlaybackBar'
import { createCameraSync } from './stage/cameraSync'
import type { CameraSync } from './stage/cameraSync'
import type { CameraView } from './stage/views'
import type { Side } from './state/appStore'
import { chooseInsightSide, init, useAppState } from './state/appStore'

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

  const { catalog, selection, source, compareSource, visual, clock, loading, error, insightSide } = state
  const pair: ComparisonPair | null = catalog && selection && compareSource ? comparisonPair(catalog, selection) : null
  const cameraSync = useMemo(() => createCameraSync(), [])
  const insightSource = pair && insightSide === 'right' ? compareSource : source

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
          {pair && source && compareSource && visual ? (
            // 並べて再生（006）：左右の舞台は時計、視点、ゴーストの表示を共有する。時計を進めるのは左だけ。
            <div className="stage-pair">
              <div className="compare-side">
                <StageCard source={source} visual={visual} view={view} playing={clock.playing} showGhost={showGhost} error={error} cameraSync={cameraSync} label={pair.left.variant.name} />
                <CompareStrip variant={pair.left.variant} source={source} otherSteps={compareSource.steps} t={clock.t} />
              </div>
              <div className="compare-side">
                <StageCard source={compareSource} visual={visual} view={view} playing={clock.playing} showGhost={showGhost} error={null} cameraSync={cameraSync} label={pair.right.variant.name} drivesClock={false} />
                <CompareStrip variant={pair.right.variant} source={compareSource} otherSteps={source.steps} t={clock.t} />
              </div>
            </div>
          ) : source && visual ? (
            <StageCard source={source} visual={visual} view={view} playing={clock.playing} showGhost={showGhost} error={error} />
          ) : (
            <div className="stage ds-card">
              <p className="stage-message" role="status">
                {error ?? '読み込み中…'}
              </p>
            </div>
          )}
          {source && (
            <PlaybackBar
              source={source}
              clock={clock}
              view={view}
              onView={setView}
              showGhost={showGhost}
              onGhost={setShowGhost}
              compare={pair !== null}
            />
          )}
        </div>
        <aside className="side-column">
          {catalog && selection && <ControlPanel catalog={catalog} selection={selection} loading={loading} compare={state.compare} />}
          {pair && (
            <Segmented<Side>
              label="判断パネルに出す側"
              options={[
                { value: 'left', label: pair.left.variant.name },
                { value: 'right', label: pair.right.variant.name },
              ]}
              value={insightSide}
              onChange={chooseInsightSide}
            />
          )}
          {insightSource && <InsightPanel source={insightSource} t={clock.t} />}
        </aside>
      </main>

      <Explainer />
    </div>
  )
}

interface StageCardProps {
  readonly source: FrameSource
  readonly visual: SceneVisual
  readonly view: CameraView
  readonly playing: boolean
  readonly showGhost: boolean
  readonly error: string | null
  readonly cameraSync?: CameraSync
  /** 並べて再生のときの、その側の呼び名。 */
  readonly label?: string
  readonly drivesClock?: boolean
}

/** 3D の舞台 1 つ分。並べて再生では左右に 1 つずつ置く。 */
function StageCard({ source, visual, view, playing, showGhost, error, cameraSync, label, drivesClock }: StageCardProps) {
  return (
    <div className="stage ds-card">
      <ErrorBoundary message="3D の表示を開けませんでした。ブラウザが WebGL に対応しているか確かめてください。" className="stage-message stage-fallback">
        <Suspense fallback={<p className="stage-message">3D を準備しています…</p>}>
          <SceneCanvas
            source={source}
            visual={visual}
            view={view}
            playing={playing}
            showGhost={showGhost}
            cameraSync={cameraSync}
            drivesClock={drivesClock}
            label={label ? `${label}の舞台` : undefined}
          />
        </Suspense>
      </ErrorBoundary>
      {error && (
        <p className="stage-error" role="alert">
          {error}
        </p>
      )}
      <p className="stage-caption">
        {label ? <strong className="stage-variant">{label}</strong> : source.meta.label}
        <span className="legend">
          <span className="legend-ghost" /> ゴースト＝指令した姿勢
        </span>
      </p>
    </div>
  )
}
