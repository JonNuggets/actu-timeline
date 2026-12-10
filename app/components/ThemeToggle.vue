<script setup lang="ts">
const checked = ref(false)
let choice: string | null = null
let mq: MediaQueryList

function apply() {
  const root = document.documentElement
  if (choice === 'light' || choice === 'dark') root.dataset.theme = choice; else delete root.dataset.theme
  const dark = choice ? choice === 'dark' : mq.matches
  root.dataset.eff = dark ? 'dark' : 'light'
  checked.value = dark
}

function toggle() {
  choice = document.documentElement.dataset.eff === 'dark' ? 'light' : 'dark'
  try { localStorage.setItem('theme', choice) } catch { /* stockage indisponible */ }
  apply()
}

onMounted(() => {
  mq = matchMedia('(prefers-color-scheme: dark)')
  try { choice = localStorage.getItem('theme') } catch { /* stockage indisponible */ }
  mq.addEventListener('change', apply)
  apply()
})
onBeforeUnmount(() => mq?.removeEventListener('change', apply))
</script>

<template>
  <button id="theme" class="theme" type="button" role="switch" :aria-checked="checked" aria-label="Mode nuit" title="Basculer jour / nuit" @click="toggle">
    <svg class="ico sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
    <svg class="ico moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" /></svg>
    <span class="knob" aria-hidden="true">
      <svg class="k-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      <svg class="k-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" /></svg>
    </span>
  </button>
</template>
