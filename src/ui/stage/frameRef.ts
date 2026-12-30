import { createContext, useContext } from 'react'
import type { Frame } from '../../domain/feed/model'

/** 毎フレーム 1 回だけ求めた「今のフレーム」を、舞台の部品で分け合う入れ物。 */
export interface FrameRef {
  current: Frame | null
}

export const FrameRefContext = createContext<FrameRef>({ current: null })

export function useFrameRef(): FrameRef {
  return useContext(FrameRefContext)
}
