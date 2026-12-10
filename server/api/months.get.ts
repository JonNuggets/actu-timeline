import { FIRST_YEAR } from '../lib/constants'
import { fail } from '../lib/guard'
import { monthCounts } from '../lib/timeline'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const year = Number(getQuery(event).year)
  if (!Number.isInteger(year) || year < FIRST_YEAR || year > 2100) return fail(event, 400, 'year invalide')
  return { year, counts: await monthCounts(year) }
})
