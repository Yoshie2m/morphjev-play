export type CameraView = 'oblique' | 'top' | 'hand'

export const CAMERA_VIEWS: readonly { id: CameraView; label: string }[] = [
  { id: 'oblique', label: '斜め' },
  { id: 'top', label: '上' },
  { id: 'hand', label: '手先' },
]
