import type { Source } from '../../shared/types'
import { PALETTE_SIZE } from './constants'
import { dbSources } from './db'
import { detectWp, httpGet, parseRss } from './feeds'
import { addArticles, addSource as storeAddSource, UserError } from './store'
import { decodeEntities, plain, xmlTag } from './text'

function origin(url: string): string {
  const u = new URL(url)
  return `${u.protocol}//${u.host}`
}

function absoluteUrl(base: string, href: string): string {
  if (/^https?:\/\//i.test(href)) return href
  if (href.startsWith('//')) return `${new URL(base).protocol}${href}`
  return `${origin(base)}/${href.replace(/^\/+/, '')}`
}

const looksLikeFeed = (body: string) => /<(rss|feed|rdf:RDF)\b/i.test(body.slice(0, 2000))

/** Adresse saisie → URL http(s) valide, ou UserError. */
export function normalizeUrl(input: string): string {
  input = input.trim()
  if (input === '') throw new UserError('Indiquez l’adresse du site.')
  if (input.includes('://') && !/^https?:\/\//i.test(input)) throw new UserError('L’adresse doit commencer par http:// ou https://.')
  const url = /^https?:\/\//i.test(input) ? input : `https://${input}`
  let host = ''
  try { host = new URL(url).hostname } catch { /* adresse invalide */ }
  if (!host || !/^([a-z0-9-]+\.)*[a-z0-9-]+$/i.test(host)) throw new UserError('Adresse invalide.')
  return url
}

/** Trouve le flux à partir de l'adresse d'un site (ou du flux lui-même). Renvoie [url du flux, corps]. */
async function findFeed(url: string): Promise<[string, string]> {
  let page: string
  try { page = (await httpGet(url)).body } catch { throw new UserError('Ce site ne répond pas. Vérifiez l’adresse.') }
  if (looksLikeFeed(page)) return [url, page]

  const candidates: string[] = []
  for (const tag of page.match(/<link\b[^>]*>/gi) ?? []) {
    const h = /href=["']([^"']+)["']/i.exec(tag)
    if (/type=["']application\/(rss|atom)\+xml["']/i.test(tag) && h) {
      const href = decodeEntities(h[1]!)
      if (!/comment/i.test(href)) candidates.push(absoluteUrl(url, href))
    }
  }
  for (const path of ['/feed/', '/rss.xml', '/rss', '/feed', '/atom.xml', '/index.xml']) candidates.push(origin(url) + path)

  for (const c of new Set(candidates)) {
    try {
      const body = (await httpGet(c)).body
      if (looksLikeFeed(body)) return [c, body]
    } catch { /* candidat suivant */ }
  }
  throw new UserError('Aucun flux RSS ou Atom trouvé sur ce site. Collez directement l’adresse du flux.')
}

/** Nom du média d'après le titre du flux (« Média | slogan » devient « Média »). */
function feedTitle(xml: string): string {
  const head = xml.split(/<(?:item|entry)[\s>]/i)[0]!
  return (plain(xmlTag(head, 'title')).split(/\s+[|–—-]\s+/)[0] ?? '').trim()
}

function makeId(host: string, taken: string[]): string {
  const base = host.toLowerCase().replace(/^www\./, '').split('.')[0]!.replace(/[^a-z0-9]+/g, '') || 'media'
  let id = base
  for (let i = 2; taken.includes(id); i++) id = base + i
  return id
}

/** Ajoute un média à partir de l'adresse de son site ou de son flux, et importe les articles du flux. */
export async function addSource(input: string, name?: string): Promise<{ source: Source, imported: number }> {
  const url = normalizeUrl(input)
  const [feedUrl, xml] = await findFeed(url)
  const org = origin(feedUrl)

  const sources = dbSources()
  for (const s of sources) {
    if (s.rss.replace(/\/$/, '') === feedUrl.replace(/\/$/, '') || origin(s.site) === org) {
      throw new UserError(`« ${s.name} » est déjà dans la liste.`)
    }
  }
  const articles = parseRss({ id: 'tmp' }, xml)
  if (!articles.length) throw new UserError('Le flux de ce site ne contient aucun article lisible.')

  const host = new URL(org).hostname || 'media'
  const cleaned = (name ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
  const finalName = (cleaned || feedTitle(xml) || host).slice(0, 60)
  const id = makeId(host, sources.map(s => s.id))

  const used = sources.map(s => s.color)
  let color = 0
  while (used.includes(color) && color < PALETTE_SIZE) color++
  if (color >= PALETTE_SIZE) color = sources.length % PALETTE_SIZE

  const entry: Source = { id, name: finalName, site: org, rss: feedUrl, color, enabled: true }
  const wp = await detectWp(org)
  if (wp) entry.wp = wp
  if (!articles.some(a => a.x !== '')) entry.noExcerpt = true

  storeAddSource(entry)
  const imported = addArticles(articles.map(a => ({ ...a, s: id })))
  return { source: entry, imported }
}
