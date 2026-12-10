import type { Article, ArticlePage } from '../../shared/types'
import { FIRST_YEAR, TZ_OFFSET } from './constants'
import { enabledSources } from './db'
import { fetchAllRss, fetchWpHeads, fetchWpMonths, wpMonthTotals, wpSearchMulti } from './feeds'
import * as store from './store'

const RSS_EVERY = 15 * 60 * 1000 // ms entre deux lectures des flux RSS
const FRESH_MS = 10 * 60 * 1000 // âge max d'un import du mois en cours
const COUNT_TTL = 60 * 60 * 1000
export const PAGE_SIZE = 20 // articles par page (défilement infini)

const pad = (n: number) => String(n).padStart(2, '0')
const monthKey = (y: number, m: number) => `${y}-${pad(m)}`

export function currentMonth(): { year: number, month: number } {
  const d = new Date(Date.now() + TZ_OFFSET * 1000)
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 }
}

/** Évite que deux requêtes simultanées refassent le même import. */
const inflight = new Map<string, Promise<unknown>>()
function once<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const running = inflight.get(key) as Promise<T> | undefined
  if (running) return running
  const p = fn().finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

/** Lit les flux RSS si le dernier import date de plus de 15 minutes (pas de tâche de fond). */
export function refreshRss(): Promise<void> {
  return once('rss', async () => {
    const last = store.getSynced('rss')
    if (last !== null && Date.now() - last < RSS_EVERY) return
    store.markSynced('rss') // évite que plusieurs requêtes relancent la lecture en même temps
    for (const articles of (await fetchAllRss(enabledSources())).values()) {
      if (articles) store.addArticles(articles)
    }
  })
}

/** Médias WordPress dont le mois n'est pas (ou plus) à jour en base. */
function pendingWp(y: number, m: number, refresh = true) {
  const cur = currentMonth()
  const isCurrent = y === cur.year && m === cur.month
  return enabledSources().filter((s) => {
    if (!s.wp) return false
    const last = store.getSynced(`${s.id}:${monthKey(y, m)}`)
    return last === null || (isCurrent && refresh && Date.now() - last > FRESH_MS)
  })
}

/** Importe un mois complet depuis l'API WordPress des médias qui en ont une (requêtes en parallèle). */
function ensureMonth(y: number, m: number, refresh = true): Promise<void> {
  return once(`month:${monthKey(y, m)}`, async () => {
    const todo = pendingWp(y, m, refresh)
    if (!todo.length) return
    const res = await fetchWpMonths(todo, y, m)
    for (const s of todo) {
      const articles = res.get(s.id)
      if (!articles) { console.error(`[wp] ${s.name} ${monthKey(y, m)} : échec`); continue }
      store.addArticles(articles)
      store.markSynced(`${s.id}:${monthKey(y, m)}`)
    }
  }).catch((e) => { console.error(`[wp] ${monthKey(y, m)} :`, e) })
}

/**
 * Début de mois rapide : les n articles les plus récents de chaque média non encore importé (sans marquer le mois comme
 * importé). Renvoie [id média => total du mois] pour ces médias.
 */
async function headMonth(y: number, m: number, n: number): Promise<Record<string, number>> {
  const todo = pendingWp(y, m)
  const totals: Record<string, number> = {}
  if (!todo.length) return totals
  try {
    for (const [id, r] of await fetchWpHeads(todo, y, m, n)) {
      if (!r) continue
      store.addArticles(r.articles)
      totals[id] = r.total
    }
  } catch (e) { console.error(`[wp] ${monthKey(y, m)} :`, e) }
  return totals
}

export async function monthCounts(y: number): Promise<Record<number, number>> {
  const cur = currentMonth()
  const last = y > cur.year ? 0 : y === cur.year ? cur.month : 12
  const counts: Record<number, number> = {}
  const missing: number[] = []
  for (let m = 1; m <= last; m++) {
    const n = store.getCount(monthKey(y, m), COUNT_TTL)
    if (n === null) missing.push(m); else counts[m] = n
  }
  if (missing.length) {
    const sources = enabledSources()
    const wp = await Promise.all(sources.map(s => s.wp ? wpMonthTotals(s, y, missing) : Promise.resolve(new Map<number, number | null>())))
    const totals = Object.fromEntries(missing.map(m => [m, 0]))
    sources.forEach((s, i) => {
      for (const m of missing) totals[m]! += wp[i]!.get(m) ?? store.countBy(monthKey(y, m), s.id)
    })
    for (const m of missing) {
      counts[m] = totals[m]!
      store.putCount(monthKey(y, m), totals[m]!)
    }
  }
  return counts
}

/**
 * Une page d'articles lue dans la base. Les imports réseau (flux RSS, mois WordPress, recherche)
 * n'ont lieu que pour la première page ; les suivantes lisent SQLite (et finissent l'import du mois si besoin).
 */
export async function listArticles(p: { year: number | null, month: number | null, q: string, media: string | null, offset: number, limit: number }): Promise<ArticlePage> {
  const { year, month, q, media, offset, limit } = p
  const all = enabledSources().map(s => s.id)
  const ids = media === null ? all : all.includes(media) ? [media] : []
  const first = offset === 0
  let rows: Article[]
  let counts: Record<string, number> | null = null

  if (q !== '') {
    if (first) {
      try { store.addArticles(await wpSearchMulti(enabledSources(), q)) } catch (e) { console.error('[search]', e) }
    }
    rows = store.search(q, limit + 1, ids, offset)
    counts = store.sourceCounts(null, q, all)
  } else if (month) {
    const totals = first ? await headMonth(year!, month, limit + 1) : (await ensureMonth(year!, month, false), {})
    const prefix = monthKey(year!, month)
    rows = store.byPrefix(prefix, limit + 1, ids, offset)
    // totaux exacts même si le mois n'est pas encore entièrement importé
    counts = { ...store.sourceCounts(prefix, null, all), ...totals }
    for (const id of all) counts[id] ??= 0
  } else {
    // Année entière : on importe les mois du plus récent au plus ancien, juste ce qu'il faut pour remplir la page.
    const cur = currentMonth()
    const need = offset + limit + 1
    let have = 0
    for (let m = year === cur.year ? cur.month : 12; m >= 1 && have < need; m--) {
      if (first) await headMonth(year!, m, limit + 1); else await ensureMonth(year!, m, false)
      have += Object.values(store.sourceCounts(monthKey(year!, m), null, ids)).reduce((a, b) => a + b, 0)
    }
    rows = store.byPrefix(String(year), limit + 1, ids, offset)
  }

  const total = counts ? ids.reduce((a, id) => a + (counts![id] ?? 0), 0) : null
  return { items: rows.slice(0, limit), hasMore: rows.length > limit, total, counts }
}

export { FIRST_YEAR }
