import type { Article, Source } from '../../shared/types'
import { TZ_OFFSET, UA } from './constants'
import { decodeEntities, excerpt, plain, xmlTag } from './text'

/* ---------- HTTP ---------- */

export interface HttpResult { body: string | null, headers: Record<string, string> }

async function httpOne(url: string): Promise<HttpResult> {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': UA, 'accept': '*/*' },
      redirect: 'follow',
      signal: AbortSignal.timeout(25_000),
    })
    const headers = Object.fromEntries([...res.headers].map(([k, v]) => [k.toLowerCase(), v]))
    return { body: res.ok ? await res.text() : null, headers }
  } catch {
    return { body: null, headers: {} }
  }
}

/** Récupère plusieurs URLs en parallèle. */
export async function httpMulti(urls: string[]): Promise<Map<string, HttpResult>> {
  const unique = [...new Set(urls)]
  const results = await Promise.all(unique.map(httpOne))
  return new Map(unique.map((u, i) => [u, results[i]!]))
}

export async function httpGet(url: string): Promise<{ body: string, headers: Record<string, string> }> {
  const r = await httpOne(url)
  if (r.body === null) throw new Error(`Échec de la requête : ${url}`)
  return { body: r.body, headers: r.headers }
}

/* ---------- Articles ---------- */

export function localDay(ts: number): string {
  return new Date(ts + TZ_OFFSET * 1000).toISOString().slice(0, 10)
}

export function makeArticle(source: Pick<Source, 'id' | 'noExcerpt'>, link: string, title: string, text: string, date: string): Article | null {
  const ts = Date.parse(date)
  title = title.trim()
  if (!/^https?:\/\//i.test(link) || title === '' || Number.isNaN(ts)) return null
  const x = source.noExcerpt ? '' : excerpt(text)
  return { id: link, s: source.id, t: title, x: x === title ? '' : x, d: new Date(ts).toISOString(), ld: localDay(ts) }
}

/** Lien d'un <entry> Atom : celui marqué « alternate », sinon le premier. */
function atomLink(entry: string): string {
  let first = ''
  for (const tag of entry.match(/<link\b[^>]*>/gi) ?? []) {
    const h = /href=["']([^"']+)["']/i.exec(tag)
    if (!h) continue
    const href = decodeEntities(h[1]!)
    const r = /rel=["']([^"']+)["']/i.exec(tag)
    if (!r || r[1]!.toLowerCase() === 'alternate') return href
    first ||= href
  }
  return first
}

/** Articles d'un flux RSS 2.0 ou Atom. */
export function parseRss(source: Pick<Source, 'id' | 'noExcerpt'>, xml: string): Article[] {
  const isAtom = /<entry/i.test(xml) && !/<item/i.test(xml)
  const out: Article[] = []
  for (const item of xml.split(isAtom ? /<entry[\s>]/ : /<item[\s>]/).slice(1)) {
    const a = isAtom
      ? makeArticle(source, atomLink(item), plain(xmlTag(item, 'title')),
        plain(xmlTag(item, 'summary') ?? xmlTag(item, 'content')), xmlTag(item, 'published') ?? xmlTag(item, 'updated') ?? '')
      : makeArticle(source, plain(xmlTag(item, 'link')), plain(xmlTag(item, 'title')),
        plain(xmlTag(item, 'description')), xmlTag(item, 'pubDate') ?? '')
    if (a) out.push(a)
  }
  return out
}

/** Flux RSS de tous les médias, en parallèle. Renvoie [id média => articles | null si échec]. */
export async function fetchAllRss(sources: Source[]): Promise<Map<string, Article[] | null>> {
  const res = await httpMulti(sources.map(s => s.rss))
  return new Map(sources.map((s) => {
    const body = res.get(s.rss)!.body
    return [s.id, body === null ? null : parseRss(s, body)]
  }))
}

/* ---------- API WordPress ---------- */

const WP_FIELDS = 'date_gmt,link,title,excerpt'
const pad = (n: number) => String(n).padStart(2, '0')

function monthBounds(y: number, m: number): [string, string] {
  const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1]
  return [`${y}-${pad(m)}-01T00:00:00`, `${ny}-${pad(nm)}-01T00:00:00`]
}

interface WpPost { link?: string, date_gmt?: string, title?: { rendered?: string }, excerpt?: { rendered?: string } }

function wpArticle(source: Source, p: WpPost): Article | null {
  return makeArticle(source, p.link ?? '', plain(p.title?.rendered), plain(p.excerpt?.rendered), `${p.date_gmt ?? ''}Z`)
}

function wpArticles(source: Source, body: string): Article[] {
  let posts: unknown
  try { posts = JSON.parse(body) } catch { return [] }
  if (!Array.isArray(posts)) return []
  return posts.map(p => (p && typeof p === 'object' ? wpArticle(source, p as WpPost) : null)).filter((a): a is Article => a !== null)
}

function wpMonthUrl(source: Source, y: number, m: number, perPage: number, page = 1): string {
  const [after, before] = monthBounds(y, m)
  return `${source.wp}?per_page=${perPage}&page=${page}&after=${after}&before=${before}&_fields=${WP_FIELDS}`
}

/**
 * Les n articles les plus récents d'un mois pour plusieurs médias, en une seule vague de requêtes parallèles.
 * Renvoie [id média => { articles, total du mois } | null si échec].
 */
export async function fetchWpHeads(sources: Source[], y: number, m: number, n: number) {
  const urls = new Map(sources.map(s => [s.id, wpMonthUrl(s, y, m, n)]))
  const res = await httpMulti([...urls.values()])
  return new Map(sources.map((s) => {
    const r = res.get(urls.get(s.id)!)!
    return [s.id, r.body === null ? null : { articles: wpArticles(s, r.body), total: Number(r.headers['x-wp-total'] ?? 0) }]
  }))
}

/** Mois complet de plusieurs médias : page 1 de tous en parallèle, puis toutes les pages restantes en parallèle. */
export async function fetchWpMonths(sources: Source[], y: number, m: number): Promise<Map<string, Article[] | null>> {
  const first = await httpMulti(sources.map(s => wpMonthUrl(s, y, m, 100)))
  const out = new Map<string, Article[] | null>()
  const more: { id: string, source: Source, url: string }[] = []
  for (const s of sources) {
    const r = first.get(wpMonthUrl(s, y, m, 100))!
    if (r.body === null) { out.set(s.id, null); continue }
    out.set(s.id, wpArticles(s, r.body))
    const pages = Number(r.headers['x-wp-totalpages'] ?? 1) || 1
    for (let p = 2; p <= pages; p++) more.push({ id: s.id, source: s, url: wpMonthUrl(s, y, m, 100, p) })
  }
  if (more.length) {
    const res = await httpMulti(more.map(x => x.url))
    for (const { id, source, url } of more) {
      const cur = out.get(id)
      if (cur === null || cur === undefined) continue
      const body = res.get(url)!.body
      out.set(id, body === null ? null : cur.concat(wpArticles(source, body)))
    }
  }
  return out
}

/** Nombre d'articles de plusieurs mois, sans les télécharger (en-tête X-WP-Total). Renvoie [mois => total | null]. */
export async function wpMonthTotals(source: Source, y: number, months: number[]): Promise<Map<number, number | null>> {
  const urls = new Map(months.map((m) => {
    const [after, before] = monthBounds(y, m)
    return [m, `${source.wp}?per_page=1&after=${after}&before=${before}&_fields=id`]
  }))
  const res = await httpMulti([...urls.values()])
  return new Map(months.map((m) => {
    const r = res.get(urls.get(m)!)!
    return [m, r.body === null ? null : Number(r.headers['x-wp-total'] ?? 0)]
  }))
}

/** Recherche WordPress de plusieurs médias en parallèle (les échecs sont ignorés). */
export async function wpSearchMulti(sources: Source[], q: string): Promise<Article[]> {
  const wp = sources.filter(s => s.wp)
  const urls = new Map(wp.map(s => [s.id, `${s.wp}?per_page=50&search=${encodeURIComponent(q)}&_fields=${WP_FIELDS}`]))
  const res = await httpMulti([...urls.values()])
  return wp.flatMap((s) => {
    const body = res.get(urls.get(s.id)!)!.body
    return body === null ? [] : wpArticles(s, body)
  })
}

export async function detectWp(origin: string): Promise<string | null> {
  const api = `${origin}/wp-json/wp/v2/posts`
  try {
    const r = await httpGet(`${api}?per_page=1&_fields=id`)
    return r.headers['x-wp-total'] !== undefined && Array.isArray(JSON.parse(r.body)) ? api : null
  } catch { return null }
}
