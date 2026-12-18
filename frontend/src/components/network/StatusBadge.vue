<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircle2, AlertTriangle, XCircle, Loader2, Info } from '@lucide/vue'

const props = withDefaults(
  defineProps<{
    status: 'success' | 'warning' | 'error' | 'loading' | 'neutral'
    label: string
  }>(),
  {
    status: 'neutral',
  },
)

const styleMap = {
  success: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  warning: 'bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/25',
  error: 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25',
  loading: 'bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/25',
  neutral: 'bg-muted text-muted-foreground border-border',
}

const iconComponent = computed(() => {
  switch (props.status) {
    case 'success':
      return CheckCircle2
    case 'warning':
      return AlertTriangle
    case 'error':
      return XCircle
    case 'loading':
      return Loader2
    default:
      return Info
  }
})
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
    :class="styleMap[status]"
  >
    <component :is="iconComponent" class="size-3.5 shrink-0" :class="{ 'animate-spin': status === 'loading' }" />
    <span>{{ label }}</span>
  </span>
</template>
