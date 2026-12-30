import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial } from 'three'
import type { TrailPoint } from '../../domain/feed/model'
import { useFrameRef } from './frameRef'

/** 道具先端の実際の軌跡。今の時刻までを線で描く。 */
export function ToolTrail({ points, color }: { points: readonly TrailPoint[]; color: string }) {
  const frame = useFrameRef()
  const line = useMemo(() => {
    const geom = new BufferGeometry()
    const arr = new Float32Array(points.length * 3)
    points.forEach((p, i) => arr.set(p.position, i * 3))
    geom.setAttribute('position', new BufferAttribute(arr, 3))
    geom.setDrawRange(0, 0)
    return new Line(geom, new LineBasicMaterial({ color, transparent: true, opacity: 0.8 }))
  }, [points, color])

  useFrame(() => {
    const t = frame.current?.t ?? 0
    let lo = 0
    let hi = points.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (points[mid]!.t <= t) lo = mid + 1
      else hi = mid
    }
    line.geometry.setDrawRange(0, lo)
  })

  return <primitive object={line} />
}
