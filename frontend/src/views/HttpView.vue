<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeftRight, Loader2, Send } from '@lucide/vue'
import AppLayout from '@/layout/AppLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MetricCard from '@/components/network/MetricCard.vue'
import StatusBadge from '@/components/network/StatusBadge.vue'
import CopyButton from '@/components/network/CopyButton.vue'
import JsonViewer from '@/components/network/JsonViewer.vue'
import { networkApi, type HttpCheckResult } from '@/services/networkApi'
import { useAuditHistory } from '@/composables/useAuditHistory'

const route = useRoute()
const { addEntry } = useAuditHistory()

const url = ref('https://google.com.br')
const method = ref<'GET' | 'HEAD' | 'POST' | 'PUT'>('GET')
const bodyText = ref('{\n  "ping": true\n}')
const loading = ref(false)
const errorMsg = ref<string | null>(null)
const result = ref<HttpCheckResult | null>(null)

const showBodyEditor = computed(() => method.value === 'POST' || method.value === 'PUT')

async function runHttp() {
  const cleanUrl = url.value.trim()
  if (!cleanUrl) return

  let parsedBody: unknown = undefined
  if (showBodyEditor.value && bodyText.value.trim() !== '') {
    try {
      parsedBody = JSON.parse(bodyText.value)
    } catch {
      errorMsg.value = 'O corpo JSON informado não é um JSON válido.'
      return
    }
  }

  loading.value = true
  errorMsg.value = null
  try {
    const data = await networkApi.httpCheck(cleanUrl, method.value, parsedBody)
    result.value = data
    addEntry({
      tool: 'http',
      target: cleanUrl,
      ok: data.ok && (data.status ?? 500) < 400,
      summary: data.ok && data.status ? `${method.value} ${data.status} (${data.totalMs}ms)` : (data.error ?? 'Falhou'),
    })
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Erro na requisição HTTP'
  } finally {
    loading.value = false
  }
}

const statusTone = computed<'success' | 'warning' | 'error' | 'default'>(() => {
  if (!result.value) return 'default'
  if (!result.value.ok || result.value.status === null || result.value.status >= 500) return 'error'
  if (result.value.status >= 400) return 'error'
  if (result.value.status >= 300) return 'warning'
  return 'success'
})

const ttfbPercent = computed(() => {
  if (!result.value || result.value.totalMs <= 0) return 0
  return Math.min(100, Math.max(4, Math.round((result.value.ttfbMs / result.value.totalMs) * 100)))
})

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function applyRouteQuery() {
  if (typeof route.query.target === 'string' && route.query.target) {
    url.value = route.query.target
    if (route.query.autorun === '1') {
      runHttp()
    }
  }
}

onMounted(applyRouteQuery)
watch(() => route.query, applyRouteQuery)
</script>

<template>
  <AppLayout>
    <section class="rounded-xl border bg-card p-5 shadow-xs">
      <h2 class="text-base font-semibold tracking-tight">Inspeção HTTP / HTTPS</h2>
      <p class="text-xs text-muted-foreground">
        Analisa status code, redirecionamentos (<code class="font-mono">redirect: manual</code>), cabeçalhos e latência TTFB vs Total.
      </p>

      <form class="mt-4 space-y-3" @submit.prevent="runHttp">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div class="w-full sm:w-32 space-y-1.5">
            <label class="text-xs font-medium text-muted-foreground" for="http-method">Método</label>
            <select
              id="http-method"
              v-model="method"
              class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 font-mono text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="GET">GET</option>
              <option value="HEAD">HEAD</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
            </select>
          </div>

          <div class="flex-1 space-y-1.5">
            <label class="text-xs font-medium text-muted-foreground" for="http-url">URL Alvo</label>
            <Input
              id="http-url"
              v-model="url"
              placeholder="https://exemplo.com.br ou google.com.br"
              class="font-mono"
              required
            />
          </div>

          <Button type="submit" :disabled="loading" class="gap-2 sm:px-5">
            <Loader2 v-if="loading" class="size-4 animate-spin" />
            <Send v-else class="size-4" />
            <span>{{ loading ? 'Enviando...' : 'Inspecionar' }}</span>
          </Button>
        </div>

        <div v-if="showBodyEditor" class="space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="http-body">Corpo JSON ({{ method }})</label>
          <textarea
            id="http-body"
            v-model="bodyText"
            rows="4"
            class="w-full rounded-md border border-input bg-background p-3 font-mono text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
      </form>

      <div
        v-if="errorMsg"
        class="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400"
      >
        {{ errorMsg }}
      </div>
    </section>

    <template v-if="result">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Status HTTP"
          :value="result.ok && result.status !== null ? `${result.status}` : 'Falha'"
          :subtext="result.ok ? (result.statusText || 'OK') : (result.error ?? 'Erro de conexão')"
          :tone="statusTone"
        />
        <MetricCard
          label="TTFB (1º Byte)"
          :value="`${result.ttfbMs} ms`"
          subtext="Tempo de resposta do servidor"
        />
        <MetricCard
          label="Tempo Total"
          :value="`${result.totalMs} ms`"
          :subtext="`Download: ${Math.max(0, result.totalMs - result.ttfbMs)} ms`"
        />
        <MetricCard
          label="Tamanho do Corpo"
          :value="formatBytes(result.bytes)"
          :subtext="`${result.bytes} bytes`"
        />
      </div>

      <!-- Timing Breakdown + Headers -->
      <section class="rounded-xl border bg-card p-5 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <ArrowLeftRight class="size-4 text-primary" />
            <h3 class="text-sm font-semibold">Detalhes da Resposta</h3>
          </div>
          <StatusBadge
            :status="statusTone === 'default' ? 'neutral' : statusTone"
            :label="result.ok && result.status ? `${result.method} · ${result.status} ${result.statusText ?? ''}` : 'Falha de Rede'"
          />
        </div>

        <div v-if="result.ok" class="space-y-2">
          <div class="flex items-center justify-between text-xs text-muted-foreground">
            <span>Distribuição de Tempo (TTFB vs Transferência)</span>
            <span class="font-mono">TTFB {{ result.ttfbMs }}ms / Total {{ result.totalMs }}ms</span>
          </div>
          <div class="flex h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              class="bg-primary transition-all"
              :style="{ width: `${ttfbPercent}%` }"
              :title="`TTFB: ${result.ttfbMs} ms`"
            />
            <div
              class="bg-emerald-500/80 transition-all"
              :style="{ width: `${100 - ttfbPercent}%` }"
              :title="`Transferência: ${Math.max(0, result.totalMs - result.ttfbMs)} ms`"
            />
          </div>
          <div class="flex items-center gap-4 text-[11px] text-muted-foreground">
            <span class="flex items-center gap-1.5">
              <span class="size-2 rounded-full bg-primary" /> TTFB (Servidor)
            </span>
            <span class="flex items-center gap-1.5">
              <span class="size-2 rounded-full bg-emerald-500/80" /> Transferência do corpo
            </span>
          </div>
        </div>

        <dl class="grid gap-3 border-t pt-4 sm:grid-cols-2 text-xs">
          <div class="rounded-lg bg-muted/40 p-3">
            <dt class="text-muted-foreground">URL Consultada</dt>
            <dd class="mt-1 break-all font-mono">{{ result.url }}</dd>
          </div>
          <div class="rounded-lg bg-muted/40 p-3">
            <dt class="text-muted-foreground">Server</dt>
            <dd class="mt-1 font-mono">{{ result.server ?? '—' }}</dd>
          </div>
          <div class="rounded-lg bg-muted/40 p-3">
            <dt class="text-muted-foreground">Content-Type</dt>
            <dd class="mt-1 font-mono">{{ result.contentType ?? '—' }}</dd>
          </div>
          <div class="rounded-lg bg-muted/40 p-3">
            <div class="flex items-center justify-between">
              <dt class="text-muted-foreground">Location (Redirect)</dt>
              <CopyButton v-if="result.location" :text="result.location" size="icon" variant="ghost" />
            </div>
            <dd class="mt-1 break-all font-mono" :class="result.location ? 'text-amber-600 dark:text-amber-400' : ''">
              {{ result.location ?? '—' }}
            </dd>
          </div>
        </dl>

        <div
          v-if="!result.ok && result.error"
          class="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 font-mono text-xs text-rose-500"
        >
          {{ result.error }}
        </div>
      </section>

      <JsonViewer :data="result" />
    </template>
  </AppLayout>
</template>
