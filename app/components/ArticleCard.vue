<script setup lang="ts">
import type { Article } from '~~/shared/types'

const props = defineProps<{ article: Article, name: string, color: number, q: string }>()

const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Libreville' })
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)
const time = computed(() => timeFmt.format(new Date(props.article.d)))

/** Texte échappé, avec le mot recherché surligné. */
function highlight(text: string): string {
  const safe = esc(text)
  const q = props.q.trim()
  if (!q) return safe
  return safe.replace(new RegExp(`(${esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'), '<mark>$1</mark>')
}
</script>

<template>
  <article class="card">
    <div class="row">
      <span :class="['badge', `c${color}`]">{{ name }}</span>
      <time :datetime="article.d">{{ time }}</time>
    </div>
    <h3 v-html="highlight(article.t)" />
    <p v-if="article.x" v-html="highlight(article.x)" />
    <a class="more" :href="article.id" target="_blank" rel="noopener noreferrer">
      Lire la suite
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      <span class="sr"> : {{ article.t }}</span>
    </a>
  </article>
</template>
