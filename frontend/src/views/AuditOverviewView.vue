<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Activity, Loader2, Play, ShieldAlert, ShieldCheck } from '@lucide/vue'
import AppLayout from '@/layout/AppLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MetricCard from '@/components/network/MetricCard.vue'
import StatusBadge from '@/components/network/StatusBadge.vue'
import CopyButton from '@/components/network/CopyButton.vue'
import JsonViewer from '@/components/network/JsonViewer.vue'
import { networkApi, type FullAuditResult } from '@/services/networkApi'
import { useAuditHistory } from '@/composables/useAuditHistory'

const route = useRoute()
const { addEntry } = useAuditHistory()

const host = ref('google.com.br')
const port = ref('443')
const includePing = ref(true)
const loading = ref(false)
const errorMsg = ref<string | null>(null)
const result = ref<FullAuditResult | null>(null)

const quickTargets = ['google.com.br', 'cloudflare.com', 'github.com', '1.1.1.1']

async function runAudit() {
  const cleanHost = host.value.trim()
  if (!cleanHost) return

  loading.value = true
  errorMsg.value = null
  try {
    const portNum = Number(port.value) || 443
    const data = await networkApi.fullAudit(cleanHost, portNum, includePing.value)
    result.value = data
    addEntry({
      tool: 'audit',
      target: cleanHost,
      port: portNum,
      ok: data.tnc.tcpTestSucceeded,
      summary: data.tnc.tcpTestSucceeded
        ? `TCP ${data.tnc.tcpConnectTimeMs}ms · HTTP ${data.http.status ?? '—'}`
        : `Falha: ${data.tnc.tcpError ?? 'inacessível'}`,
    })
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Erro ao executar auditoria'
  } finally {
    loading.value = false
  }
}

const textReport = computed(() => {
  if (!result.value) return ''
  const { tnc, tls, http, dnsInspect } = result.value
  const lines = [
    `=== AuditNetwork — Relatório 360° (${result.value.timestamp}) ===`,
    `Host              : ${tnc.computerName}`,
    `RemoteAddress     : ${tnc.remoteAddresses.join(', ') || '—'}`,
    `DnsTime           : ${tnc.dnsTimeMs} ms`,
    `RemotePort        : ${tnc.remotePort}`,
    `SourceAddress     : ${tnc.sourceAddress ?? '—'}`,
    `TcpTestSucceeded  : ${tnc.tcpTestSucceeded ? 'True' : `False (${tnc.tcpError ?? 'erro'})`}`,
    `TcpConnectTime    : ${tnc.tcpConnectTimeMs} ms`,
    ...(tnc.pingRequested ? [`PingSucceeded     : ${tnc.pingOutput ?? '—'}`] : []),
    `HTTP Status       : ${http.ok ? `${http.status} ${http.statusText} (TTFB ${http.ttfbMs}ms / Total ${http.totalMs}ms)` : `Falha (${http.error})`}`,
    `TLS Certificado   : ${tls.ok ? `${tls.autorizado ? 'Autorizado' : `Inválido (${tls.erroValidacao})`} | ${tls.protocolo} | Expira em ${tls.diasRestantes}d` : `Falha (${tls.error})`}`,
    `DNS IPv4 (A)      : ${dnsInspect.ipv4.join(', ') || '—'}`,
    `DNS IPv6 (AAAA)   : ${dnsInspect.ipv6.join(', ') || '—'}`,
    `DNS MX            : ${dnsInspect.mx.map((m) => `${m.priority} ${m.exchange}`).join(', ') || '—'}`,
  ]
  return lines.join('\n')
})

const tlsTone = computed(() => {
  if (!result.value) return 'default'
  const tls = result.value.tls
  if (!tls.ok || !tls.autorizado || (tls.diasRestantes !== null && tls.diasRestantes <= 0)) return 'error'
  if (tls.diasRestantes !== null && tls.diasRestantes <= 30) return 'warning'
  return 'success'
})

const httpTone = computed(() => {
  if (!result.value) return 'default'
  const http = result.value.http
  if (!http.ok || http.status === null || http.status >= 500) return 'error'
  if (http.status >= 300) return 'warning'
  return 'success'
})

function applyRouteQuery() {
  if (typeof route.query.target === 'string' && route.query.target) {
    host.value = route.query.target
    if (typeof route.query.port === 'string' && route.query.port) {
      port.value = route.query.port
    }
    if (route.query.autorun === '1') {
      runAudit()
    }
  }
}

onMounted(applyRouteQuery)
watch(() => route.query, applyRouteQuery)
</script>

<template>
  <AppLayout>
    <!-- Command Bar -->
    <section class="rounded-xl border bg-card p-5 shadow-xs">
      <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-base font-semibold tracking-tight">Auditoria 360° de Conectividade</h2>
          <p class="text-xs text-muted-foreground">
            Executa DNS, TCP, Ping ICMP, TLS/SSL e HTTP em paralelo para um diagnóstico imediato.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 pt-2 sm:pt-0">
          <span class="text-[11px] text-muted-foreground">Atalhos:</span>
          <button
            v-for="target in quickTargets"
            :key="target"
            type="button"
            class="rounded-md border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors"
            @click="host = target"
          >
            {{ target }}
          </button>
        </div>
      </div>

      <form class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="runAudit">
        <div class="flex-1 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="audit-host">Host ou Domínio</label>
          <Input
            id="audit-host"
            v-model="host"
            placeholder="ex: google.com.br ou 10.1.2.8"
            class="font-mono"
            required
          />
        </div>

        <div class="w-full sm:w-28 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="audit-port">Porta</label>
          <Input
            id="audit-port"
            v-model="port"
            type="number"
            min="1"
            max="65535"
            class="font-mono"
          />
        </div>

        <label class="flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-xs font-medium select-none">
          <input v-model="includePing" type="checkbox" class="accent-primary size-3.5" />
          <span>Incluir Ping</span>
        </label>

        <Button type="submit" :disabled="loading" class="gap-2 sm:px-5">
          <Loader2 v-if="loading" class="size-4 animate-spin" />
          <Play v-else class="size-4" />
          <span>{{ loading ? 'Auditando...' : 'Executar Auditoria' }}</span>
        </Button>
      </form>

      <div
        v-if="errorMsg"
        class="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400"
      >
        {{ errorMsg }}
      </div>
    </section>

    <!-- Empty State -->
    <section
      v-if="!result && !loading"
      class="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/40 px-6 py-14 text-center"
    >
      <div class="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Activity class="size-6" />
      </div>
      <h3 class="mt-4 text-sm font-semibold">Pronto para auditar um alvo</h3>
      <p class="mt-1 max-w-md text-xs text-muted-foreground">
        Informe um domínio ou endereço IP acima e clique em <strong>Executar Auditoria</strong> para inspecionar
        resolução DNS, handshake TCP, latência ICMP, certificado TLS e resposta HTTP em uma única tela.
      </p>
    </section>

    <!-- Results -->
    <template v-if="result">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <StatusBadge
            :status="result.tnc.tcpTestSucceeded ? 'success' : 'error'"
            :label="result.tnc.tcpTestSucceeded ? 'Alvo Acessível' : 'Falha na Conexão'"
          />
          <span class="font-mono text-sm font-semibold">{{ result.host }}:{{ result.port }}</span>
        </div>
        <div class="flex items-center gap-2">
          <CopyButton :text="textReport" label="Copiar Relatório" />
        </div>
      </div>

      <!-- KPI Grid -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="DNS Lookup"
          :value="result.tnc.dnsSuccess ? `${result.tnc.dnsTimeMs} ms` : 'Falhou'"
          :subtext="result.tnc.remoteAddresses[0] ?? result.tnc.dnsError ?? '—'"
          :tone="result.tnc.dnsSuccess ? 'success' : 'error'"
        />
        <MetricCard
          label="TCP Handshake"
          :value="result.tnc.tcpTestSucceeded ? `${result.tnc.tcpConnectTimeMs} ms` : 'Fechada'"
          :subtext="result.tnc.tcpTestSucceeded ? `Origem ${result.tnc.sourceAddress ?? '—'}` : (result.tnc.tcpError ?? 'Erro')"
          :tone="result.tnc.tcpTestSucceeded ? 'success' : 'error'"
        />
        <MetricCard
          label="Ping ICMP"
          :value="!result.tnc.pingRequested ? 'Ignorado' : result.tnc.pingSucceeded ? (result.tnc.pingMs !== null && result.tnc.pingMs !== undefined ? `${result.tnc.pingMs} ms` : 'OK') : 'Falhou'"
          :subtext="result.tnc.pingRequested ? (result.tnc.pingOutput ?? '—') : 'Marque Incluir Ping'"
          :tone="!result.tnc.pingRequested ? 'default' : result.tnc.pingSucceeded ? 'success' : 'error'"
        />
        <MetricCard
          label="TLS / SSL"
          :value="result.tls.ok ? (result.tls.diasRestantes !== null ? `${result.tls.diasRestantes} dias` : 'Ativo') : 'Sem TLS'"
          :subtext="result.tls.ok ? `${result.tls.protocolo ?? '—'} · ${result.tls.emissor ?? '—'}` : (result.tls.error ?? '—')"
          :tone="tlsTone"
        />
        <MetricCard
          label="HTTP Status"
          :value="result.http.ok && result.http.status ? `${result.http.status}` : 'Erro'"
          :subtext="result.http.ok ? `TTFB ${result.http.ttfbMs}ms · Total ${result.http.totalMs}ms` : (result.http.error ?? '—')"
          :tone="httpTone"
        />
      </div>

      <!-- Detailed Cards -->
      <div class="grid gap-4 lg:grid-cols-2">
        <!-- DNS Summary -->
        <div class="rounded-xl border bg-card p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold">Resolução DNS & Registros</h3>
            <span class="font-mono text-xs text-muted-foreground">{{ result.dnsInspect.ms }} ms</span>
          </div>
          <div class="space-y-2.5 text-xs">
            <div>
              <p class="text-muted-foreground mb-1">IPv4 (A)</p>
              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="ip in result.dnsInspect.ipv4"
                  :key="ip"
                  class="rounded bg-muted px-2 py-0.5 font-mono"
                >{{ ip }}</span>
                <span v-if="result.dnsInspect.ipv4.length === 0" class="text-muted-foreground">—</span>
              </div>
            </div>
            <div>
              <p class="text-muted-foreground mb-1">IPv6 (AAAA)</p>
              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="ip in result.dnsInspect.ipv6"
                  :key="ip"
                  class="rounded bg-muted px-2 py-0.5 font-mono"
                >{{ ip }}</span>
                <span v-if="result.dnsInspect.ipv6.length === 0" class="text-muted-foreground">—</span>
              </div>
            </div>
            <div>
              <p class="text-muted-foreground mb-1">Servidores MX</p>
              <div v-if="result.dnsInspect.mx.length > 0" class="space-y-1">
                <div
                  v-for="mx in result.dnsInspect.mx"
                  :key="mx.exchange"
                  class="flex items-center justify-between rounded bg-muted/60 px-2.5 py-1 font-mono"
                >
                  <span>{{ mx.exchange }}</span>
                  <span class="text-muted-foreground">pri {{ mx.priority }}</span>
                </div>
              </div>
              <span v-else class="text-muted-foreground">—</span>
            </div>
          </div>
        </div>

        <!-- TLS & HTTP Summary -->
        <div class="rounded-xl border bg-card p-5 space-y-4">
          <div>
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-sm font-semibold flex items-center gap-1.5">
                <ShieldCheck v-if="result.tls.ok && result.tls.autorizado" class="size-4 text-emerald-500" />
                <ShieldAlert v-else class="size-4 text-amber-500" />
                <span>Certificado TLS</span>
              </h3>
              <StatusBadge
                :status="tlsTone === 'default' ? 'neutral' : tlsTone"
                :label="result.tls.ok ? (result.tls.autorizado ? 'Válido' : 'Não confiável') : 'Indisponível'"
              />
            </div>
            <dl v-if="result.tls.ok" class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <div>
                <dt class="text-muted-foreground">Sujeito (CN)</dt>
                <dd class="font-mono truncate">{{ result.tls.sujeito ?? '—' }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">Emissor</dt>
                <dd class="font-mono truncate">{{ result.tls.emissor ?? '—' }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">Protocolo / Cifra</dt>
                <dd class="font-mono truncate">{{ result.tls.protocolo ?? '—' }} · {{ result.tls.cifra ?? '—' }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">Expira em</dt>
                <dd class="font-mono truncate">
                  {{ result.tls.expiraEm ? new Date(result.tls.expiraEm).toLocaleDateString('pt-BR') : '—' }}
                  ({{ result.tls.diasRestantes ?? '—' }}d)
                </dd>
              </div>
            </dl>
            <p v-else class="text-xs text-muted-foreground font-mono">{{ result.tls.error }}</p>
          </div>

          <div class="border-t pt-4">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-sm font-semibold">Resposta HTTP</h3>
              <StatusBadge
                :status="httpTone === 'default' ? 'neutral' : httpTone"
                :label="result.http.ok && result.http.status ? `${result.http.status} ${result.http.statusText ?? ''}` : 'Falha'"
              />
            </div>
            <dl v-if="result.http.ok" class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <div>
                <dt class="text-muted-foreground">Server</dt>
                <dd class="font-mono truncate">{{ result.http.server ?? '—' }}</dd>
              </div>
              <div>
                <dt class="text-muted-foreground">Content-Type</dt>
                <dd class="font-mono truncate">{{ result.http.contentType ?? '—' }}</dd>
              </div>
              <div v-if="result.http.location" class="col-span-2">
                <dt class="text-muted-foreground">Redirect (Location)</dt>
                <dd class="font-mono truncate text-amber-600 dark:text-amber-400">{{ result.http.location }}</dd>
              </div>
            </dl>
            <p v-else class="text-xs text-rose-500 font-mono">{{ result.http.error }}</p>
          </div>
        </div>
      </div>

      <!-- Raw JSON -->
      <JsonViewer :data="result" title="Inspecionar JSON completo da auditoria" />
    </template>
  </AppLayout>
</template>
