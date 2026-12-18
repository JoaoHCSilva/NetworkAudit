<script setup lang="ts">
import { ref } from 'vue'
import { Check, Copy } from '@lucide/vue'
import { Button } from '@/components/ui/button'

const props = withDefaults(
  defineProps<{
    text: string
    label?: string
    size?: 'sm' | 'default' | 'icon'
    variant?: 'outline' | 'ghost' | 'secondary'
  }>(),
  {
    label: 'Copiar',
    size: 'sm',
    variant: 'outline',
  },
)

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

async function handleCopy() {
  try {
    await navigator.clipboard.writeText(props.text)
    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => {
      copied.value = false
    }, 1800)
  } catch {
    // fallback if clipboard API is unavailable
  }
}
</script>

<template>
  <Button :variant="variant" :size="size" type="button" class="gap-1.5" @click="handleCopy">
    <Check v-if="copied" class="size-3.5 text-emerald-500" />
    <Copy v-else class="size-3.5" />
    <span v-if="size !== 'icon'">{{ copied ? 'Copiado!' : label }}</span>
  </Button>
</template>
