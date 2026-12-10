/** Média suivi. `wp` : API WordPress (archives par mois) ; `noExcerpt` : le flux n'a pas de résumé exploitable. */
export interface Source {
  id: string
  name: string
  site: string
  rss: string
  color: number
  enabled: boolean
  wp?: string
  noExcerpt?: boolean
}

/** Article tel que le front le reçoit (clés courtes pour alléger le JSON). */
export interface Article {
  id: string // lien de l'article
  s: string // id du média
  t: string // titre
  x: string // résumé
  d: string // date de publication (ISO, UTC)
  ld: string // jour local (YYYY-MM-DD)
}

export interface ArticlePage {
  items: Article[]
  hasMore: boolean
  total: number | null
  counts: Record<string, number> | null
}

export interface PublicSource {
  id: string
  name: string
  site: string
  color: number
  enabled: boolean
}

export interface TimelineConfig {
  sources: PublicSource[]
  years: number[]
  now: { year: number, month: number }
  canAdd: boolean
}
