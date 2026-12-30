import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseEpisode } from '../src/adapters/morphjev-export'
import { createClock, seek } from '../src/domain/playback/clock'
import { parseCatalog } from '../src/domain/scenario/model'
import { ControlPanel } from '../src/ui/panels/ControlPanel'
import { InsightPanel } from '../src/ui/panels/InsightPanel'
import { PlaybackBar } from '../src/ui/panels/PlaybackBar'

const PUBLIC = join(__dirname, '..', 'public', 'samples')
const read = (p: string) => JSON.parse(readFileSync(join(PUBLIC, p), 'utf8')) as unknown

describe('パネルが描ける', () => {
  const catalog = parseCatalog(read('episodes/index.json'))
  const src = parseEpisode(read('episodes/ice/3.json'))

  it('操作パネル', () => {
    const html = renderToString(<ControlPanel catalog={catalog} selection={{ presetId: 'ice', level: 2 }} loading={false} />)
    expect(html).toContain('氷の上')
    expect(html).toContain('0.3倍')
  })

  it('再生バー', () => {
    const html = renderToString(
      <PlaybackBar source={src} clock={createClock(src.duration)} view="oblique" onView={() => {}} showGhost onGhost={() => {}} />,
    )
    expect(html).toContain('やり直す')
  })

  it('内部状態のパネルは、数値の予測やしきい値を出さない', () => {
    for (const t of [0, 1, 2.5, 4, 6, 9, src.duration]) {
      const html = renderToString(<InsightPanel source={src} t={seek(createClock(src.duration), t).t} />)
      const text = html.replace(/<[^>]*>/g, ' ') // 見える文字だけを調べる
      expect(text).toContain('候補と選択')
      expect(text).not.toMatch(/\d+%|\d+(\.\d+)?\s*(mm|N|°|rad)|しきい値/)
    }
  })
})
