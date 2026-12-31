import { useSyncExternalStore } from 'react'
import type { FrameSource } from '../../domain/feed/model'
import type { SceneVisual } from '../../domain/feed/scene'
import type { Clock, Speed } from '../../domain/playback/clock'
import { advance, createClock, seek, setPlaying, setSpeed, switchEpisode } from '../../domain/playback/clock'
import type { Catalog, Selection } from '../../domain/scenario/model'
import { pairProblems } from '../../domain/insight/compare'
import { comparisonPair, episodeFile, findPreset, initialSelection, selectLevel, selectPreset } from '../../domain/scenario/model'
import { loadCatalog, loadEpisode, loadVisual, prefetchEpisode } from '../feed/loaders'

// 画面全体の状態。ドメインの純粋な関数（clock、scenario）を呼んで状態を進めるだけにする。
// 3D の描画は getState() を毎フレーム読み、React の再描画は再生中なら 1 秒に数回に抑える。

export interface AppState {
  readonly catalog: Catalog | null
  readonly visual: SceneVisual | null
  readonly selection: Selection | null
  /** 1 つの再生では今の記録。並べて再生（006）では左の記録。 */
  readonly source: FrameSource | null
  /** 並べて再生のときの右の記録。1 つの再生では null。 */
  readonly compareSource: FrameSource | null
  /** 並べて比べるを選んでいるか。 */
  readonly compare: boolean
  /** 判断パネルに出す側。 */
  readonly insightSide: Side
  readonly clock: Clock
  readonly loading: boolean
  readonly error: string | null
}

export type Side = 'left' | 'right'

type Listener = () => void

const PANEL_HZ = 12
const prefersReducedMotion =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

let state: AppState = {
  catalog: null,
  visual: null,
  selection: null,
  source: null,
  compareSource: null,
  compare: false,
  insightSide: 'left',
  // 動きを減らす設定のときは、自分で再生を押すまで止めておく。
  clock: createClock(0, { playing: !prefersReducedMotion }),
  loading: true,
  error: null,
}
const listeners = new Set<Listener>()
let lastNotify = 0
let loadToken = 0

function set(patch: Partial<AppState>, opts: { throttle?: boolean } = {}): void {
  state = { ...state, ...patch }
  const now = performance.now()
  if (opts.throttle && now - lastNotify < 1000 / PANEL_HZ) return
  lastNotify = now
  listeners.forEach((l) => l())
}

export const appStore = {
  getState: (): AppState => state,
  subscribe(l: Listener): () => void {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

export function useAppState(): AppState {
  return useSyncExternalStore(appStore.subscribe, appStore.getState, appStore.getState)
}

// ---------- 操作 ----------

let started = false

export async function init(): Promise<void> {
  // 開発時の StrictMode で 2 回呼ばれても、読み込みは 1 回にする。
  if (started) return
  started = true
  // タブが隠れたら一時停止する。戻っても勝手に先へは進めない。
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.clock.playing) set({ clock: setPlaying(state.clock, false) })
  })
  try {
    const [catalog, visual] = await Promise.all([loadCatalog(), loadVisual()])
    const selection = initialSelection(catalog)
    set({ catalog, visual, selection })
    await showSelection(selection)
    // 他のプリセットの既定の段階も先に読んでおく。最初の表示（3D の部品）と取り合わないよう、
    // 手が空いてから。データ節約の設定をしている人には先読みしない。
    whenIdle(() => {
      if (saveDataOn()) return
      for (const p of catalog.presets) {
        const lvl = p.levels.find((l) => l.level === p.defaultLevel)
        if (lvl) prefetchEpisode(lvl.file)
      }
    })
  } catch (e) {
    set({ loading: false, error: errorText(e) })
  }
}

function whenIdle(fn: () => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 3000 })
  else setTimeout(fn, 1000)
}

function saveDataOn(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return c?.saveData === true
}

async function showSelection(selection: Selection): Promise<void> {
  const { catalog } = state
  if (!catalog) return
  const token = ++loadToken
  set({ selection, loading: true, error: null })
  const pair = state.compare ? comparisonPair(catalog, selection) : null
  try {
    if (pair) {
      const [left, right] = await Promise.all([loadEpisode(pair.left.file), loadEpisode(pair.right.file)])
      if (token !== loadToken) return
      const problems = pairProblems(left.meta, right.meta)
      if (problems.length > 0) {
        // 比べる点以外が違う組は並べない（006 の Edge Cases）。1 つの再生に戻す。
        const source = await loadEpisode(episodeFile(catalog, selection))
        if (token !== loadToken) return
        set({
          source,
          compareSource: null,
          compare: false,
          clock: switchClock(source.duration),
          loading: false,
          error: `この組は条件（${problems.join('、')}）が左右で違うので、並べて比べられません。`,
        })
        return
      }
      set({ source: left, compareSource: right, clock: switchClock(Math.max(left.duration, right.duration)), loading: false })
    } else {
      const source = await loadEpisode(episodeFile(catalog, selection))
      if (token !== loadToken) return // もっと新しい選択がある
      set({ source, compareSource: null, clock: switchClock(source.duration), loading: false })
    }
    // 同じプリセットの他の段階を先に読み、スライダーを動かしたらすぐ切り替わるようにする。
    findPreset(catalog, selection.presetId)?.levels.forEach((l) => {
      if (pair) Object.values(l.files).forEach(prefetchEpisode)
      else prefetchEpisode(l.file)
    })
  } catch (e) {
    if (token === loadToken) set({ loading: false, error: errorText(e) })
  }
}

/** 記録を替えたときの時計。同じ時刻から続ける。 */
function switchClock(duration: number): Clock {
  return state.source ? switchEpisode(state.clock, duration) : { ...state.clock, duration }
}

/** 並べて比べる（006）を入れる・切る。今の組と時刻はそのまま。 */
export function setCompare(on: boolean): void {
  if (!state.catalog || !state.selection || state.compare === on) return
  if (on && !comparisonPair(state.catalog, state.selection)) return
  set({ compare: on, insightSide: 'left' })
  void showSelection(state.selection)
}

/** 判断パネルに出す側を選ぶ。 */
export function chooseInsightSide(side: Side): void {
  set({ insightSide: side })
}

export function choosePreset(presetId: string): void {
  if (!state.catalog || state.selection?.presetId === presetId) return
  void showSelection(selectPreset(state.catalog, presetId))
}

export function chooseLevel(level: number): void {
  if (!state.catalog || !state.selection) return
  const next = selectLevel(state.catalog, state.selection, level)
  if (next.level === state.selection.level) return
  void showSelection(next)
}

export function togglePlaying(): void {
  set({ clock: setPlaying(state.clock, !state.clock.playing) })
}

export function seekTo(t: number): void {
  set({ clock: seek(state.clock, t) })
}

export function chooseSpeed(speed: Speed): void {
  set({ clock: setSpeed(state.clock, speed) })
}

/** 実時間 dt 秒ぶん時計を進める。描画のループから呼ぶ。 */
export function tick(dt: number): void {
  if (!state.clock.playing || !state.source) return
  const clock = advance(state.clock, Math.min(dt, 0.1))
  // 終わりに着いたときは、すぐに知らせる（再生ボタンの表示を変えるため）。
  set({ clock }, { throttle: clock.playing })
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
