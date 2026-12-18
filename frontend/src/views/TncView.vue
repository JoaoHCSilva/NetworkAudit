<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Loader2, Play, Terminal } from '@lucide/vue'
import AppLayout from '@/layout/AppLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MetricCard from '@/components/network/MetricCard.vue'
import StatusBadge from '@/components/network/StatusBadge.vue'
import CopyButton from '@/components/network/CopyButton.vue'
import JsonViewer from '@/components/network/JsonViewer.vue'
import { networkApi, type TncResult } from '@/services/networkApi'
import { useAuditHistory } from '@/composables/useAuditHistory'

const route = useRoute()
const { addEntry } = useAuditHistory()

const host = ref('google.com.br')
const port = ref('443')
const doPing = ref(true)
const loading = ref(false)
const errorMsg = ref<string | null>(null)
const result = ref<TncResult | null>(null)

async function runTnc() {
  const cleanHost = host.value.trim()
  if (!cleanHost) return

  loading.value = true
  errorMsg.value = null
  try {
    const portNum = Number(port.value) || 443
    const data = await networkApi.tncCheck(cleanHost, portNum, doPing.value)
    result.value = data
    addEntry({
      tool: 'tnc',
      target: cleanHost,
      port: portNum,
      ok: data.tcpTestSucceeded,
      summary: data.tcpTestSucceeded ? `TCP ${data.tcpConnectTimeMs}ms` : (data.tcpError ?? 'Falhou'),
    })
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Erro ao executar Test-NetConnection'
  } finally {
    loading.value = false
  }
}

const terminalOutput = computed(() => {
  if (!result.value) return ''
  const r = result.value
  const rows: [string, string][] = [
    ['ComputerName', r.computerName],
    ['DnsTime', `${r.dnsTimeMs} ms`],
    ['RemoteAddress', r.remoteAddresses.join(', ') || '—'],
    ['RemotePort', String(r.remotePort)],
    ['SourceAddress', r.sourceAddress ?? '—'],
    ['TcpTestSucceeded', r.tcpTestSucceeded ? 'True' : `False (${r.tcpError ?? 'erro'})`],
    ['TcpConnectTime', `${r.tcpConnectTimeMs} ms`],
  ]
  if (r.pingRequested) {
    rows.push(['PingSucceeded', r.pingOutput ?? '—'])
  }
  return rows.map(([k, v]) => `${k.padEnd(18)}: ${v}`).join('\n')
})

function applyRouteQuery() {
  if (typeof route.query.target === 'string' && route.query.target) {
    host.value = route.query.target
    if (typeof route.query.port === 'string' && route.query.port) {
      port.value = route.query.port
    }
    if (route.query.autorun === '1') {
      runTnc()
    }
  }
}

onMounted(applyRouteQuery)
watch(() => route.query, applyRouteQuery)
</script>

<template>
  <AppLayout>
    <section class="rounded-xl border bg-card p-5 shadow-xs">
      <h2 class="text-base font-semibold tracking-tight">Test-NetConnection (TNC)</h2>
      <p class="text-xs text-muted-foreground">
        Equivalente ao <code class="font-mono">Test-NetConnection</code> do PowerShell: valida DNS, abertura de porta TCP e Ping ICMP.
      </p>

      <form class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="runTnc">
        <div class="flex-1 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="tnc-host">Host / IP</label>
          <Input id="tnc-host" v-model="host" placeholder="ex: google.com.br" class="font-mono" required />
        </div>

        <div class="w-full sm:w-28 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="tnc-port">Porta TCP</label>
          <Input id="tnc-port" v-model="port" type="number" min="1" max="65535" class="font-mono" />
        </div>

        <label class="flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-xs font-medium select-none">
          <input v-model="doPing" type="checkbox" class="accent-primary size-3.5" />
          <span>--ping (ICMP)</span>
        </label>

        <Button type="submit" :disabled="loading" class="gap-2 sm:px-5">
          <Loader2 v-if="loading" class="size-4 animate-spin" />
          <Play v-else class="size-4" />
          <span>{{ loading ? 'Testando...' : 'Executar TNC' }}</span>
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
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Status TCP"
          :value="result.tcpTestSucceeded ? 'True' : 'False'"
          :subtext="result.tcpTestSucceeded ? `Porta ${result.remotePort} aberta` : (result.tcpError ?? 'Falha')"
          :tone="result.tcpTestSucceeded ? 'success' : 'error'"
        />
        <MetricCard
          label="Latência DNS"
          :value="`${result.dnsTimeMs} ms`"
          :subtext="result.remoteAddresses[0] ?? 'Sem endereço'"
          :tone="result.dnsSuccess ? 'default' : 'error'"
        />
        <MetricCard
          label="Latência TCP"
          :value="`${result.tcpConnectTimeMs} ms`"
          :subtext="`Origem: ${result.sourceAddress ?? '—'}`"
        />
        <MetricCard
          label="Ping ICMP"
          :value="!result.pingRequested ? 'Desativado' : result.pingSucceeded ? 'OK' : 'Falhou'"
          :subtext="result.pingRequested ? (result.pingOutput ?? '—') : 'Ative --ping'"
          :tone="!result.pingRequested ? 'default' : result.pingSucceeded ? 'success' : 'error'"
        />
      </div>

      <!-- PowerShell-style Terminal Output -->
      <section class="overflow-hidden rounded-xl border bg-zinc-950 text-zinc-100 shadow-sm">
        <div class="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2.5">
          <div class="flex items-center gap-2 text-xs text-zinc-400">
            <Terminal class="size-3.5 text-emerald-400" />
            <span class="font-mono">tnc {{ result.computerName }} {{ result.remotePort }}{{ result.pingRequested ? ' --ping' : '' }}</span>
          </div>
          <div class="flex items-center gap-2">
            <StatusBadge
              :status="result.tcpTestSucceeded ? 'success' : 'error'"
              :label="result.tcpTestSucceeded ? 'Exit 0' : 'Exit 1'"
            />
            <CopyButton :text="terminalOutput" label="Copiar saída" variant="secondary" />
          </div>
        </div>
        <pre class="overflow-x-auto p-5 font-mono text-sm leading-7 text-emerald-300/95">{{ terminalOutput }}</pre>
      </section>

      <JsonViewer :data="result" />
    </template>
  </AppLayout>
</template>
