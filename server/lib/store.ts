import type { Article, Source } from '../../shared/types'
import { db } from './db'
import { norm } from './text'

/** Erreur à afficher telle quelle à l'utilisateur. */
export class UserError extends Error {}

const COLS = 'id, source AS s, title AS t, excerpt AS x, published AS d, day AS ld'
type Arg = string | number | null

/** Condition SQL limitant aux médias donnés (null = tous). */
function sourceFilter(sources: string[] | null): [string, string[]] {
  if (sources === null) return ['', []]
  return [`AND source IN (${sources.map(() => '?').join(',')})`, sources]
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, '\\$&')

/** Ajoute les articles inconnus ; renvoie le nombre d'ajouts. */
export function addArticles(list: Article[]): number {
  const d = db()
  const now = Date.now()
  const st = d.prepare('INSERT OR IGNORE INTO articles (id, source, title, excerpt, published, day, search, added_at) VALUES (?,?,?,?,?,?,?,?)')
  let added = 0
  d.exec('BEGIN')
  try {
    for (const a of list) {
      added += Number(st.run(a.id, a.s, a.t, a.x ?? '', a.d, a.ld, norm(`${a.t} ${a.x ?? ''}`), now).changes)
    }
    d.exec('COMMIT')
  } catch (e) {
    d.exec('ROLLBACK')
    throw e
  }
  return added
}

export function getSynced(key: string): number | null {
  const r = db().prepare('SELECT at FROM synced WHERE key = ?').get(key) as { at: number } | undefined
  return r ? Number(r.at) : null
}

export function markSynced(key: string): void {
  db().prepare('INSERT INTO synced (key, at) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET at = excluded.at').run(key, Date.now())
}

/** Articles dont le jour local commence par $prefix (ex. "2026-04"), du plus récent au plus ancien. */
export function byPrefix(prefix: string, limit: number, sources: string[] | null, offset = 0): Article[] {
  if (sources?.length === 0) return []
  const [cond, args] = sourceFilter(sources)
  return db().prepare(`SELECT ${COLS} FROM articles WHERE day LIKE ? ${cond} ORDER BY published DESC LIMIT ? OFFSET ?`)
    .all(`${prefix}%`, ...args, limit, offset) as unknown as Article[]
}

/** Recherche sans accents ni casse dans titre et résumé. */
export function search(q: string, limit: number, sources: string[] | null, offset = 0): Article[] {
  if (sources?.length === 0) return []
  const [cond, args] = sourceFilter(sources)
  return db().prepare(`SELECT ${COLS} FROM articles WHERE search LIKE ? ESCAPE '\\' ${cond} ORDER BY published DESC LIMIT ? OFFSET ?`)
    .all(`%${likeEscape(norm(q))}%`, ...args, limit, offset) as unknown as Article[]
}

/** Nombre d'articles par média sur un jour/mois/année ($prefix) ou une recherche ($q). */
export function sourceCounts(prefix: string | null, q: string | null, sources: string[]): Record<string, number> {
  if (!sources.length) return {}
  const [cond, args] = sourceFilter(sources)
  const where = prefix !== null ? 'day LIKE ?' : "search LIKE ? ESCAPE '\\'"
  const arg = prefix !== null ? `${prefix}%` : `%${likeEscape(norm(q ?? ''))}%`
  const rows = db().prepare(`SELECT source, COUNT(*) AS n FROM articles WHERE ${where} ${cond} GROUP BY source`)
    .all(arg, ...args) as unknown as { source: string, n: number }[]
  return Object.fromEntries(rows.map(r => [r.source, Number(r.n)]))
}

export function countBy(prefix: string, source: string): number {
  const r = db().prepare('SELECT COUNT(*) AS n FROM articles WHERE day LIKE ? AND source = ?').get(`${prefix}%`, source) as { n: number }
  return Number(r.n)
}

/** Compteur mis en cache (nombre d'articles d'un mois). */
export function getCount(key: string, ttlMs: number): number | null {
  const r = db().prepare('SELECT n, at FROM counts WHERE key = ?').get(key) as { n: number, at: number } | undefined
  return r && Date.now() - Number(r.at) < ttlMs ? Number(r.n) : null
}

export function putCount(key: string, n: number): void {
  db().prepare('INSERT INTO counts (key, n, at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET n = excluded.n, at = excluded.at').run(key, n, Date.now())
}

/** Efface les compteurs en cache (à faire quand la liste des médias change). */
export function clearCounts(): void {
  db().exec('DELETE FROM counts')
}

/** Enregistre un nouveau média. */
export function addSource(s: Source): void {
  const d = db()
  const pos = Number((d.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM sources').get() as { p: number }).p)
  const args: Arg[] = [s.id, s.name, s.site, s.rss, s.wp ?? null, s.noExcerpt ? 1 : 0, s.color, pos]
  d.prepare('INSERT INTO sources (id, name, site, rss, wp, no_excerpt, color, position) VALUES (?,?,?,?,?,?,?,?)').run(...args)
  clearCounts()
}

/** Choisit les médias affichés (au moins un). Les autres restent en base mais sont masqués et non comptés. */
export function setEnabled(ids: unknown[]): void {
  const d = db()
  const known = (d.prepare('SELECT id FROM sources').all() as unknown as { id: string }[]).map(r => r.id)
  const wanted = new Set(ids.map(String))
  const keep = known.filter(id => wanted.has(id))
  if (!keep.length) throw new UserError('Gardez au moins un média affiché.')
  d.exec('BEGIN')
  try {
    d.exec('UPDATE sources SET enabled = 0')
    const st = d.prepare('UPDATE sources SET enabled = 1 WHERE id = ?')
    for (const id of keep) st.run(id)
    d.exec('COMMIT')
  } catch (e) {
    d.exec('ROLLBACK')
    throw e
  }
  clearCounts()
}

/** Retire un média ; supprime aussi ses articles sauf si keepArticles. Renvoie le nombre d'articles supprimés. */
export function removeSource(id: string, keepArticles = false): number {
  const d = db()
  d.prepare('DELETE FROM sources WHERE id = ?').run(id)
  let n = 0
  if (!keepArticles) {
    n = Number(d.prepare('DELETE FROM articles WHERE source = ?').run(id).changes)
    d.prepare("DELETE FROM synced WHERE key LIKE ? ESCAPE '\\'").run(`${likeEscape(id)}:%`)
  }
  clearCounts()
  return n
}
