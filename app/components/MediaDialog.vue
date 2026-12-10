<script setup lang="ts">
import type { PublicSource } from '~~/shared/types'

const props = defineProps<{ sources: PublicSource[] }>()
const emit = defineEmits<{ changed: [] }>()

const dlg = ref<HTMLDialogElement | null>(null)
const name = ref('')
const url = ref('')
const addError = ref('')
const mediaError = ref('')
const busy = ref(false)
const nameEl = ref<HTMLInputElement | null>(null)
const urlEl = ref<HTMLInputElement | null>(null)
// cases cochées, tenues localement pendant l'enregistrement
const checked = ref<Set<string>>(new Set())
const toggling = ref(false)

const onlyOne = computed(() => checked.value.size === 1)
const hostOf = (site: string) => site.replace(/^https?:\/\/(www\.)?/, '')
const errText = (e: unknown) => (e as { data?: { error?: string }, message?: string }).data?.error || (e as Error).message || 'Erreur inconnue'

function syncChecked() { checked.value = new Set(props.sources.filter(s => s.enabled).map(s => s.id)) }
watch(() => props.sources, syncChecked)

function open() {
  name.value = ''; url.value = ''; addError.value = ''; mediaError.value = ''
  syncChecked()
  dlg.value?.showModal()
  nextTick(() => nameEl.value?.focus())
}
defineExpose({ open })

async function submit() {
  const n = name.value.trim(), u = url.value.trim()
  if (!n) { addError.value = 'Indiquez le nom du média.'; nameEl.value?.focus(); return }
  if (!u) { addError.value = 'Indiquez le lien du site.'; urlEl.value?.focus(); return }
  addError.value = ''; busy.value = true
  try {
    await $fetch('/api/add-source', { method: 'POST', body: { name: n, url: u } })
    dlg.value?.close()
    emit('changed')
  } catch (e) {
    addError.value = errText(e)
  } finally {
    busy.value = false
  }
}

async function toggle(id: string, on: boolean) {
  const next = new Set(checked.value)
  if (on) next.add(id); else next.delete(id)
  checked.value = next
  mediaError.value = ''; toggling.value = true
  try {
    await $fetch('/api/set-enabled', { method: 'POST', body: { enabled: [...next] } })
    emit('changed')
  } catch (e) {
    mediaError.value = errText(e)
    emit('changed') // resynchronise les cases avec la base
  } finally {
    toggling.value = false
  }
}

const nameInvalid = computed(() => addError.value === 'Indiquez le nom du média.')
</script>

<template>
  <dialog id="add-dialog" ref="dlg" aria-labelledby="add-title" @click="(e: MouseEvent) => e.target === dlg && dlg?.close()">
    <div class="dlg-head">
      <h2 id="add-title">Médias</h2>
      <button id="add-close" type="button" class="dlg-close" aria-label="Fermer" @click="dlg?.close()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
    <form id="add-form" method="dialog" novalidate @submit.prevent="submit">
      <h3>Ajouter un média</h3>
      <p class="hint">Collez l’adresse du site : le flux RSS est détecté automatiquement et ses derniers articles sont importés.</p>
      <label for="add-name">Nom du média</label>
      <input id="add-name" ref="nameEl" v-model="name" name="name" type="text" maxlength="60" placeholder="Gabonreview" autocomplete="off" required :aria-invalid="nameInvalid">
      <label for="add-url">Lien du site ou du flux</label>
      <input id="add-url" ref="urlEl" v-model="url" name="url" type="text" inputmode="url" placeholder="https://www.gabonreview.com" autocomplete="off" spellcheck="false" required :aria-invalid="!!addError && !nameInvalid">
      <p v-if="addError" id="add-error" class="form-error" role="alert">{{ addError }}</p>
      <div class="actions"><button id="add-submit" type="submit" class="btn primary" :disabled="busy">{{ busy ? 'Recherche du flux…' : 'Ajouter' }}</button></div>
    </form>
    <section class="media-list" aria-labelledby="media-title">
      <h3 id="media-title">Médias affichés</h3>
      <p class="hint">Décochez un média pour le masquer de la frise, des filtres et des compteurs.</p>
      <ul id="media-list">
        <li v-for="s in sources" :key="s.id">
          <label>
            <input
              type="checkbox" :checked="checked.has(s.id)" :disabled="toggling || (checked.has(s.id) && onlyOne)"
              @change="toggle(s.id, ($event.target as HTMLInputElement).checked)"
            >
            <i class="dot" :style="{ background: `var(--m${s.color})` }" /><span>{{ s.name }}</span><span class="site">{{ hostOf(s.site) }}</span>
          </label>
        </li>
      </ul>
      <p v-if="mediaError" id="media-error" class="form-error" role="alert">{{ mediaError }}</p>
    </section>
  </dialog>
</template>
