import type { ArticlePage, TimelineConfig } from '~~/shared/types'

export const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const WAIT = 250 // délai minimal (ms) avant d'afficher un nouveau contenu, pour un rendu plus fluide
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export type Status = 'loading' | 'ok' | 'error'

function message(e: unknown): string {
  const err = e as { data?: { error?: string }, message?: string }
  return err.data?.error || err.message || 'Erreur inconnue'
}

/** État et chargements de la frise (années, mois, articles paginés par 20 côté serveur). */
export function useTimeline() {
  const cfg = ref<TimelineConfig | null>(null)
  const state = reactive({ y: 0, mo: null as number | null, media: null as string | null, q: '' })
  const counts = ref<Record<number, number>>({})
  const data = ref<ArticlePage>({ items: [], hasMore: false, total: null, counts: null })
  const status = ref<Status>('loading')
  const errorMsg = ref('')
  const moreBusy = ref(false)
  const moreError = ref(false)
  let seq = 0 // ignore les réponses obsolètes
  const countsCache: Record<number, Record<number, number>> = {} // la colonne de gauche ne se recharge pas

  const searching = computed(() => state.q.trim().length > 0)

  async function loadConfig() {
    cfg.value = await $fetch<TimelineConfig>('/api/config')
  }

  async function loadMonths(force = false) {
    const y = state.y
    if (force) for (const k of Object.keys(countsCache)) delete countsCache[Number(k)]
    counts.value = countsCache[y] ?? {}
    if (countsCache[y]) return
    try {
      const r = await $fetch<{ counts: Record<number, number> }>('/api/months', { query: { year: y } })
      countsCache[y] = r.counts
      if (y === state.y) counts.value = r.counts
    } catch { /* les compteurs sont optionnels */ }
  }

  function query(offset: number) {
    const q = state.q.trim()
    return {
      ...(q ? { q } : { year: state.y, ...(state.mo ? { month: state.mo } : {}) }),
      ...(state.media ? { media: state.media } : {}),
      ...(offset ? { offset } : {}),
    }
  }

  /** Première page (pagination côté serveur : 20 articles par requête). */
  async function loadArticles() {
    const id = ++seq
    status.value = 'loading'; moreBusy.value = false; moreError.value = false
    try {
      const [r] = await Promise.all([$fetch<ArticlePage>('/api/articles', { query: query(0) }), sleep(WAIT)])
      if (id !== seq) return
      data.value = r; status.value = 'ok'
    } catch (e) {
      if (id !== seq) return
      status.value = 'error'; errorMsg.value = message(e)
    }
  }

  /** Page suivante, ajoutée à la liste. */
  async function loadMore() {
    if (moreBusy.value || status.value !== 'ok' || !data.value.hasMore) return
    const id = seq
    moreBusy.value = true; moreError.value = false
    try {
      const [r] = await Promise.all([$fetch<ArticlePage>('/api/articles', { query: query(data.value.items.length) }), sleep(WAIT)])
      if (id !== seq) return
      data.value = { ...data.value, items: [...data.value.items, ...r.items], hasMore: r.hasMore, total: r.total ?? data.value.total }
    } catch {
      if (id !== seq) return
      moreError.value = true
    }
    moreBusy.value = false
  }

  function selectYear(y: number) {
    state.y = y; state.mo = y === cfg.value!.now.year ? cfg.value!.now.month : 12; state.media = null; state.q = ''
    loadMonths(); loadArticles()
  }
  function selectMonth(mo: number | null) {
    state.mo = mo; state.media = null; state.q = ''; loadArticles()
  }
  function selectMedia(id: string | null) {
    state.media = id; loadArticles()
  }
  function setQuery(q: string) {
    state.q = q; state.media = null
    if (q.trim().length === 1) return // 2 caractères minimum
    loadArticles()
  }
  /** Après un ajout ou un changement de médias affichés. */
  async function sourcesChanged() {
    await loadConfig()
    if (state.media && !cfg.value!.sources.find(s => s.id === state.media)?.enabled) state.media = null
    loadMonths(true); loadArticles()
  }

  async function init() {
    await loadConfig()
    state.y = cfg.value!.now.year; state.mo = cfg.value!.now.month
    loadMonths(); loadArticles()
  }

  return { cfg, state, counts, data, status, errorMsg, moreBusy, moreError, searching, init, loadConfig, loadMore, loadArticles, selectYear, selectMonth, selectMedia, setQuery, sourcesChanged }
}
