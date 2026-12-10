import { FIRST_YEAR } from '../lib/constants'
import { fail } from '../lib/guard'
import { listArticles, PAGE_SIZE, refreshRss } from '../lib/timeline'

/** Entier dans [min, max] ou null. */
function intParam(v: unknown, min: number, max: number): number | null {
  if (typeof v !== 'string' || !/^\d+$/.test(v)) return null
  const n = Number(v)
  return n >= min && n <= max ? n : null
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const query = getQuery(event)
  const q = String(query.q ?? '').slice(0, 80).trim()
  if (q !== '' && [...q].length < 2) return fail(event, 400, 'Saisissez au moins 2 caractères.')
  const year = intParam(query.year, FIRST_YEAR, 2100)
  const month = query.month ? intParam(query.month, 1, 12) : null
  if (q === '' && !year) return fail(event, 400, 'year ou q requis')
  const media = query.media ? String(query.media) : null
  const offset = intParam(query.offset, 0, 1_000_000) ?? 0
  if (offset === 0) await refreshRss()
  return listArticles({ year, month, q, media, offset, limit: PAGE_SIZE })
})
