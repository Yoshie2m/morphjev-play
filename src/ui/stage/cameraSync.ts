// 並べて再生（006）で、左右の舞台の視点をそろえる入れ物。
// どちらかの舞台で回したり近づいたりしたら、もう片方へ同じ位置と注視点を写す。

type Vec = readonly [number, number, number]
type Listener = (from: object, position: Vec, target: Vec) => void

export interface CameraSync {
  publish(from: object, position: Vec, target: Vec): void
  subscribe(l: Listener): () => void
}

export function createCameraSync(): CameraSync {
  const listeners = new Set<Listener>()
  return {
    publish(from, position, target) {
      listeners.forEach((l) => l(from, position, target))
    },
    subscribe(l) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}
