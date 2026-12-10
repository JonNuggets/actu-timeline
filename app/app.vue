<script setup lang="ts">
import { MONTHS } from '~/composables/useTimeline'

const t = useTimeline()
const { cfg, state, counts, data, status } = t
const qInput = ref<HTMLInputElement | null>(null)
const dialog = ref<{ open: () => void } | null>(null)
const fatal = ref(false)

try {
  await t.init()
} catch {
  fatal.value = true
}

// recherche : on attend 350 ms après la dernière frappe
let timer: ReturnType<typeof setTimeout>
function onInput(e: Event) {
  const v = (e.target as HTMLInputElement).value
  clearTimeout(timer)
  timer = setTimeout(() => t.setQuery(v), 350)
}

function onKey(e: KeyboardEvent) {
  const typing = /^(input|textarea)$/i.test(document.activeElement?.tagName ?? '')
  if (e.key === '/' && !typing) { e.preventDefault(); qInput.value?.focus() }
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))

const q = computed(() => state.q.trim())
const items = computed(() => data.value.items)
const yearTotal = computed(() => Object.keys(counts.value).length ? Object.values(counts.value).reduce((a, b) => a + b, 0) : null)

const meta = computed(() => {
  if (status.value !== 'ok') return ''
  const total = data.value.total ?? (state.media || state.mo !== null ? null : yearTotal.value)
  const n = items.value.length
  const base = total !== null ? `${total} article${total > 1 ? 's' : ''}` : `${n}${data.value.hasMore ? '+' : ''} article${n > 1 ? 's' : ''}`
  return base + (q.value ? ' · toutes archives' : '')
})
</script>

<template>
  <div class="wrap">
    <header class="top">
      <div class="wrap">
        <div class="brand">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <rect x="1" y="1" width="38" height="38" rx="11" fill="var(--accent)" />
            <path d="M13 11v18M13 14h4M13 20h4M13 26h4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" />
            <circle cx="13" cy="14" r="2.6" fill="#fff" /><circle cx="13" cy="20" r="2.6" fill="#fff" /><circle cx="13" cy="26" r="2.6" fill="#fff" />
            <path d="M21 14h8M21 20h6M21 26h8" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".75" />
          </svg>
          <div><h1>Actualités<i>.</i></h1><p>Comprendre l’actualité dans le temps</p></div>
        </div>
        <label class="search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input id="q" ref="qInput" type="search" placeholder="Rechercher dans toutes les archives…" autocomplete="off" aria-label="Rechercher dans l’actualité" @input="onInput">
          <kbd>/</kbd>
        </label>
        <button v-if="cfg?.canAdd" id="add-open" class="btn-add" type="button" aria-haspopup="dialog" @click="dialog?.open()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span>Ajouter un média</span>
        </button>
        <ThemeToggle />
      </div>
    </header>

    <div v-if="fatal" class="page">
      <main><div id="feed" class="state err"><p>L’API ne répond pas. Vérifiez que le serveur Nuxt est lancé, puis rechargez la page.</p></div></main>
    </div>
    <div v-else-if="cfg" class="page">
      <SideNav
        :years="cfg.years" :now-year="cfg.now.year" :now-month="cfg.now.month" :year="state.y" :month="state.mo"
        :counts="counts" :searching="t.searching.value" @year="t.selectYear" @month="t.selectMonth"
      />
      <main>
        <div class="head">
          <h2 id="title">
            <template v-if="q">Résultats pour <span>« {{ q }} »</span></template>
            <template v-else-if="state.mo === null">{{ state.y }}</template>
            <template v-else>{{ MONTHS[state.mo - 1] }} <span>{{ state.y }}</span></template>
          </h2>
          <div id="meta" class="meta">{{ meta }}</div>
        </div>
        <FilterChips :sources="cfg.sources" :media="state.media" :counts="data.counts" :ready="status === 'ok'" @select="t.selectMedia" />
        <FeedList
          :status="status" :error-msg="t.errorMsg.value" :items="items" :sources="cfg.sources" :q="q"
          :show-months="!!q || state.mo === null" :has-more="data.hasMore" :more-busy="t.moreBusy.value" :more-error="t.moreError.value"
          @retry="t.loadArticles" @more="t.loadMore"
        />
      </main>
    </div>
    <MediaDialog v-if="cfg" ref="dialog" :sources="cfg.sources" @changed="t.sourcesChanged" />
  </div>
</template>
