<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Cable, Loader2, Play } from '@lucide/vue'
import AppLayout from '@/layout/AppLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MetricCard from '@/components/network/MetricCard.vue'
import StatusBadge from '@/components/network/StatusBadge.vue'
import JsonViewer from '@/components/network/JsonViewer.vue'
import { networkApi, type TcpBatchResult } from '@/services/networkApi'
import { useAuditHistory } from '@/composables/useAuditHistory'

const route = useRoute()
const { addEntry } = useAuditHistory()

const host = ref('google.com.br')
const ports = ref('80,443')
const timeout = ref('3000')
const loading = ref(false)
const errorMsg = ref<string | null>(null)
const result = ref<TcpBatchResult | null>(null)

const presets = [
  { label: 'Web (80, 443)', ports: '80,443' },
  { label: 'SSH (22)', ports: '22' },
  { label: 'DNS (53)', ports: '53' },
  { label: 'Bancos (3306, 5432, 6379)', ports: '3306,5432,6379' },
  { label: 'RDP / WinRM (3389, 5985)', ports: '3389,5985' },
  { label: 'Infra Comum', ports: '22,53,80,443,3306,3389,8080' },
]

async function runTcp() {
  const cleanHost = host.value.trim()
  if (!cleanHost) return

  loading.value = true
  errorMsg.value = null
  try {
    const data = await networkApi.tcpCheck(cleanHost, ports.value, Number(timeout.value) || 3000)
    result.value = data
    addEntry({
      tool: 'tcp',
      target: cleanHost,
      port: ports.value,
      ok: data.openPorts > 0,
      summary: `${data.openPorts}/${data.totalPorts} porta(s) aberta(s)`,
    })
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Erro no teste TCP'
  } finally {
    loading.value = false
  }
}

function applyRouteQuery() {
  if (typeof route.query.target === 'string' && route.query.target) {
    host.value = route.query.target
    if (typeof route.query.port === 'string' && route.query.port) {
      ports.value = route.query.port
    }
    if (route.query.autorun === '1') {
      runTcp()
    }
  }
}

onMounted(applyRouteQuery)
watch(() => route.query, applyRouteQuery)
</script>

<template>
  <AppLayout>
    <section class="rounded-xl border bg-card p-5 shadow-xs">
      <h2 class="text-base font-semibold tracking-tight">Teste de Conectividade TCP</h2>
      <p class="text-xs text-muted-foreground">
        Testa uma porta única ou múltiplas portas simultaneamente (até 20 portas separadas por vírgula).
      </p>

      <div class="mt-3 flex flex-wrap gap-1.5">
        <button
          v-for="preset in presets"
          :key="preset.label"
          type="button"
          class="rounded-md border bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors"
          @click="ports = preset.ports"
        >
          {{ preset.label }}
        </button>
      </div>

      <form class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="runTcp">
        <div class="flex-1 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="tcp-host">Host ou IP</label>
          <Input id="tcp-host" v-model="host" placeholder="ex: 10.1.2.8 ou google.com.br" class="font-mono" required />
        </div>

        <div class="w-full sm:w-56 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="tcp-ports">Porta(s)</label>
          <Input id="tcp-ports" v-model="ports" placeholder="80,443,22" class="font-mono" required />
        </div>

        <div class="w-full sm:w-32 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="tcp-timeout">Timeout (ms)</label>
          <Input id="tcp-timeout" v-model="timeout" type="number" min="200" max="10000" class="font-mono" />
        </div>

        <Button type="submit" :disabled="loading" class="gap-2 sm:px-5">
          <Loader2 v-if="loading" class="size-4 animate-spin" />
          <Play v-else class="size-4" />
          <span>{{ loading ? 'Testando...' : 'Testar Portas' }}</span>
        </Button>
      </form>

      <div
        v-if="errorMsg"
        class="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400"
      >
        {{ errorMsg }}
      </div>
    </section>

    <template v-if="result">
      <div class="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Portas Abertas"
          :value="`${result.openPorts} / ${result.totalPorts}`"
          :subtext="`Alvo: ${result.host}`"
          :tone="result.openPorts === result.totalPorts ? 'success' : result.openPorts > 0 ? 'warning' : 'error'"
        />
        <MetricCard
          label="Portas Fechadas / Timeout"
          :value="result.totalPorts - result.openPorts"
          :subtext="`Timeout configurado: ${result.timeoutMs} ms`"
          :tone="result.totalPorts - result.openPorts === 0 ? 'default' : 'error'"
        />
        <MetricCard
          label="Menor Latência"
          :value="result.results.some((r) => r.ok) ? `${Math.min(...result.results.filter((r) => r.ok).map((r) => r.ms))} ms` : '—'"
          subtext="Handshake TCP mais rápido"
        />
      </div>

      <section class="overflow-hidden rounded-xl border bg-card">
        <div class="flex items-center gap-2 border-b px-5 py-3.5">
          <Cable class="size-4 text-primary" />
          <h3 class="text-sm font-semibold">Resultado por Porta</h3>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="border-b bg-muted/40 text-muted-foreground">
              <tr>
                <th class="px-5 py-3 font-medium">Porta</th>
                <th class="px-5 py-3 font-medium">Status</th>
                <th class="px-5 py-3 font-medium">Latência</th>
                <th class="px-5 py-3 font-medium">IP Remoto</th>
                <th class="px-5 py-3 font-medium">IP Origem</th>
                <th class="px-5 py-3 font-medium">Detalhe / Erro</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="item in result.results" :key="item.port" class="hover:bg-muted/30">
                <td class="px-5 py-3 font-mono font-semibold">{{ item.port }}</td>
                <td class="px-5 py-3">
                  <StatusBadge
                    :status="item.ok ? 'success' : 'error'"
                    :label="item.ok ? 'Aberta' : 'Fechada'"
                  />
                </td>
                <td class="px-5 py-3 font-mono">{{ item.ms }} ms</td>
                <td class="px-5 py-3 font-mono text-muted-foreground">{{ item.remoteAddress ?? '—' }}</td>
                <td class="px-5 py-3 font-mono text-muted-foreground">{{ item.localAddress ?? '—' }}</td>
                <td class="px-5 py-3 font-mono text-rose-500">{{ item.error ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <JsonViewer :data="result" />
    </template>
  </AppLayout>
</template>
