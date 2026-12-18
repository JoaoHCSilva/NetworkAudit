<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, ChevronRight, Code2 } from '@lucide/vue'
import CopyButton from './CopyButton.vue'

const props = withDefaults(
  defineProps<{
    data: unknown
    title?: string
    defaultOpen?: boolean
  }>(),
  {
    title: 'Payload JSON bruto',
    defaultOpen: false,
  },
)

const open = ref(props.defaultOpen)
const formatted = computed(() => JSON.stringify(props.data, null, 2))
</script>

<template>
  <div class="rounded-lg border bg-card">
    <div class="flex items-center justify-between gap-2 px-4 py-2.5">
      <button
        type="button"
        class="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        @click="open = !open"
      >
        <ChevronDown v-if="open" class="size-4" />
        <ChevronRight v-else class="size-4" />
        <Code2 class="size-3.5" />
        <span>{{ title }}</span>
      </button>
      <CopyButton :text="formatted" label="Copiar JSON" size="sm" variant="ghost" />
    </div>
    <div v-if="open" class="border-t bg-muted/40 p-4 overflow-x-auto">
      <pre class="font-mono text-xs leading-relaxed text-foreground/90">{{ formatted }}</pre>
    </div>
  </div>
</template>
