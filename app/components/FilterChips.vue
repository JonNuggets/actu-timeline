<script setup lang="ts">
import type { PublicSource } from '~~/shared/types'

defineProps<{ sources: PublicSource[], media: string | null, counts: Record<string, number> | null, ready: boolean }>()
defineEmits<{ select: [id: string | null] }>()
</script>

<template>
  <div id="filters" class="filters" role="group" aria-label="Filtrer par média">
    <button class="chip" type="button" :aria-pressed="media === null" @click="$emit('select', null)">Tous les médias</button>
    <button
      v-for="s in sources.filter(s => s.enabled)" :key="s.id" class="chip" type="button"
      :aria-pressed="media === s.id" :style="{ '--c': `var(--m${s.color})` }" @click="$emit('select', s.id)"
    >
      <i />{{ s.name }} <span style="opacity:.6">{{ ready && counts ? counts[s.id] || 0 : '' }}</span>
    </button>
  </div>
</template>
