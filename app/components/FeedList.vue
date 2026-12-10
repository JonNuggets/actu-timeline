<script setup lang="ts">
import type { Article, PublicSource } from '~~/shared/types'
import type { Status } from '~/composables/useTimeline'
import { MONTHS } from '~/composables/useTimeline'

const props = defineProps<{
  status: Status
  errorMsg: string
  items: Article[]
  sources: PublicSource[]
  q: string
  showMonths: boolean
  hasMore: boolean
  moreBusy: boolean
  moreError: boolean
}>()
const emit = defineEmits<{ retry: [], more: [] }>()

const byId = computed(() => Object.fromEntries(props.sources.map(s => [s.id, s])))

interface Group { key: string, month: string | null, day: number, weekday: string, items: Article[] }

/** Articles regroupés par jour (et séparés par mois dans les vues « Tous » et recherche). */
const groups = computed<Group[]>(() => {
  const out: Group[] = []
  let lastMonth = ''
  for (const a of props.items) {
    const last = out[out.length - 1]
    if (last && last.key === a.ld) { last.items.push(a); continue }
    const [y, m, d] = a.ld.split('-').map(Number) as [number, number, number]
    const month = props.showMonths && a.ld.slice(0, 7) !== lastMonth ? `${MONTHS[m - 1]} ${y}` : null
    if (month) lastMonth = a.ld.slice(0, 7)
    out.push({
      key: a.ld, month, day: d, items: [a],
      weekday: new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' }),
    })
  }
  return out
})

/* Scroll infini : quand le repère en bas du fil approche, on charge la page suivante */
const sentinel = ref<HTMLElement | null>(null)
let io: IntersectionObserver | null = null

function watchSentinel() {
  io?.disconnect()
  if (sentinel.value && props.hasMore && !props.moreBusy && !props.moreError) io?.observe(sentinel.value)
}
onMounted(() => {
  io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) emit('more') }, { rootMargin: '400px 0px' })
  watchSentinel()
})
onBeforeUnmount(() => io?.disconnect())
// observer à nouveau après chaque page : si le repère est encore visible, la page suivante part tout de suite
watch([sentinel, () => props.items.length, () => props.moreBusy, () => props.moreError, () => props.hasMore], watchSentinel, { flush: 'post' })
</script>

<template>
  <div id="feed" aria-live="polite" :aria-busy="status === 'loading'">
    <template v-if="status === 'loading'">
      <div v-for="i in 4" :key="i" class="skel" />
    </template>
    <div v-else-if="status === 'error'" class="state err">
      <p>{{ errorMsg || 'Impossible de charger les articles.' }}</p>
      <button type="button" @click="emit('retry')">Réessayer</button>
    </div>
    <div v-else-if="!items.length" class="state">
      Aucun article ne correspond. Essayez un autre mot, un autre mois ou retirez le filtre de média.
    </div>
    <template v-else>
      <template v-for="g in groups" :key="g.key">
        <div v-if="g.month" class="month">{{ g.month }}</div>
        <section class="day">
          <div class="date"><b>{{ g.day }}</b> <span>{{ g.weekday }}</span></div>
          <div class="rail" />
          <div class="cards">
            <ArticleCard
              v-for="a in g.items" :key="a.id" :article="a" :q="q"
              :name="byId[a.s]?.name ?? a.s" :color="byId[a.s]?.color ?? 0"
            />
          </div>
        </section>
      </template>
      <div v-if="moreError" class="more-wrap">
        <button class="more-btn" type="button" @click="emit('more')">Erreur de chargement — Réessayer</button>
      </div>
      <div v-else-if="hasMore" ref="sentinel" class="more-wrap" role="status">Chargement…</div>
    </template>
  </div>
</template>
