<script setup lang="ts">
import { MONTHS } from '~/composables/useTimeline'

const props = defineProps<{
  years: number[]
  nowYear: number
  nowMonth: number
  year: number
  month: number | null
  counts: Record<number, number>
  searching: boolean
}>()
defineEmits<{ year: [y: number], month: [m: number | null] }>()

const last = computed(() => props.year === props.nowYear ? props.nowMonth : 12)
const months = computed(() => Array.from({ length: last.value }, (_, i) => last.value - i))
const total = computed(() => Object.values(props.counts).reduce((a, b) => a + b, 0))
const loaded = computed(() => Object.keys(props.counts).length > 0)
</script>

<template>
  <aside class="side" aria-label="Archives">
    <div>
      <h2>Année</h2>
      <ul id="years" class="yr">
        <li v-for="y in years" :key="y">
          <button type="button" :aria-current="y === year && !searching" @click="$emit('year', y)">{{ y }}</button>
        </li>
      </ul>
    </div>
    <div>
      <h2>Mois</h2>
      <ul id="months">
        <li>
          <button type="button" :aria-current="month === null && !searching" @click="$emit('month', null)">
            Tous<span class="n">{{ loaded ? total : '' }}</span>
          </button>
        </li>
        <li v-for="m in months" :key="m">
          <button type="button" :disabled="counts[m] === 0" :aria-current="month === m && !searching" @click="$emit('month', m)">
            {{ MONTHS[m - 1] }}<span class="n">{{ counts[m] ?? '' }}</span>
          </button>
        </li>
      </ul>
    </div>
  </aside>
</template>
