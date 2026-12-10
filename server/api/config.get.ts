import type { TimelineConfig } from '../../shared/types'
import { dbSources } from '../lib/db'
import { FIRST_YEAR, PALETTE_SIZE } from '../lib/constants'
import { canAdd } from '../lib/guard'
import { currentMonth } from '../lib/timeline'

export default defineEventHandler((event): TimelineConfig => {
  setHeader(event, 'Cache-Control', 'no-store')
  const now = currentMonth()
  const years: number[] = []
  for (let y = now.year; y >= FIRST_YEAR; y--) years.push(y)
  return {
    sources: dbSources().map(s => ({ id: s.id, name: s.name, site: s.site, color: s.color % PALETTE_SIZE, enabled: s.enabled })),
    years,
    now,
    canAdd: canAdd(event),
  }
})
