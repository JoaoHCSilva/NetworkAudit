<script setup lang="ts">
defineProps<{
  label: string
  value: string | number
  subtext?: string
  tone?: 'default' | 'success' | 'warning' | 'error'
  mono?: boolean
}>()

const toneBorder = {
  default: 'border-border',
  success: 'border-emerald-500/30',
  warning: 'border-amber-500/30',
  error: 'border-rose-500/30',
}

const toneValue = {
  default: 'text-foreground',
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  error: 'text-rose-600 dark:text-rose-400',
}
</script>

<template>
  <div
    class="rounded-lg border bg-card p-4 transition-colors"
    :class="toneBorder[tone ?? 'default']"
  >
    <div class="flex items-center justify-between gap-2">
      <p class="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {{ label }}
      </p>
      <slot name="badge" />
    </div>
    <p
      class="mt-2 truncate text-xl font-semibold tracking-tight"
      :class="[toneValue[tone ?? 'default'], mono !== false ? 'font-mono' : '']"
      :title="String(value)"
    >
      {{ value }}
    </p>
    <p v-if="subtext" class="mt-1 truncate text-xs text-muted-foreground" :title="subtext">
      {{ subtext }}
    </p>
  </div>
</template>
