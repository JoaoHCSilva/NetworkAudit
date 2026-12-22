<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  Activity,
  ArrowLeftRight,
  ArrowUpRight,
  Cable,
  Gauge,
  Globe,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Trash2,
} from '@lucide/vue'
import AppLayout from '@/layout/AppLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MetricCard from '@/components/network/MetricCard.vue'
import StatusBadge from '@/components/network/StatusBadge.vue'
import { networkApi, type MonitorBatchResult, type MonitorTargetStatus } from '@/services/networkApi'
import { useWatchlist } from '@/composables/useWatchlist'
import { useAuditHistory, type AuditHistoryEntry, type AuditToolId } from '@/composables/useAuditHistory'

const router = useRouter()
const { targets, addTarget, removeTarget, resetDefaults } = useWatchlist()
const { history } = useAuditHistory()

const loading = ref(false)
const errorMsg = ref<string | null>(null)
const batch = ref<MonitorBatchResult | null>(null)
const refreshSeconds = ref<number>(30)
const countdown = ref<number>(30)

const newLabel = ref('')
const newHost = ref('')
const newPort = ref('443')
const showAddForm = ref(false)

let tickTimer: ReturnType<typeof setInterval> | undefined

const tools = [
  {
    title: 'Auditoria 360°',
    description: 'DNS, TCP, Ping, TLS e HTTP em paralelo com relatório copiável.',
    to: '/audit',
    icon: Activity,
  },
  {
    title: 'Test-NetConnection',
    description: 'Saída estilo PowerShell com DNS, TCP e Ping ICMP.',
    to: '/tnc',
    icon: Terminal,
  },
  {
    title: 'DNS Lookup & MX',
    description: 'Consulta registros A, AAAA e servidores de e-mail MX.',
    to: '/dns',
    icon: Globe,
  },
  {
    title: 'Portas TCP',
    description: 'Testa uma ou múltiplas portas simultaneamente com presets.',
    to: '/tcp',
    icon: Cable,
  },
  {
    title: 'Inspeção HTTP',
    description: 'Status code, redirects, TTFB vs Total e cabeçalhos.',
    to: '/http',
    icon: ArrowLeftRight,
  },
  {
    title: 'Certificado TLS',
    description: 'Validade, dias restantes, protocolo, cifra e SANs.',
    to: '/tls',
    icon: ShieldCheck,
  },
  {
    title: 'Velocidade & Latência',
    description: 'Medidor em tempo real de latência TCP, jitter, download e upload.',
    to: '/speedtest',
    icon: Gauge,
  },
]

const statusById = computed(() => {
  const map = new Map<string, MonitorTargetStatus>()
  if (!batch.value) return map
  for (const item of batch.value.items) {
    if (item.id) map.set(item.id, item)
  }
  return map
})

const availabilityPercent = computed(() => {
  if (!batch.value || batch.value.total === 0) return '—'
  return `${Math.round((batch.value.online / batch.value.total) * 100)}%`
})

const lastCheckedFormatted = computed(() => {
  if (!batch.value?.checkedAt) return '—'
  try {
    return new Date(batch.value.checkedAt).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return '—'
  }
})

async function checkAll() {
  if (targets.value.length === 0) {
    batch.value = null
    return
  }

  loading.value = true
  errorMsg.value = null
  try {
    batch.value = await networkApi.monitorTargets(
      targets.value.map((t) => ({
        id: t.id,
        label: t.label,
        host: t.host,
        port: t.port,
      })),
    )
    countdown.value = refreshSeconds.value
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Erro ao verificar alvos monitorados'
  } finally {
    loading.value = false
  }
}

async function handleAddTarget() {
  if (!newHost.value.trim()) return
  const added = addTarget({
    label: newLabel.value,
    host: newHost.value,
    port: Number(newPort.value) || 443,
  })
  if (added) {
    newLabel.value = ''
    newHost.value = ''
    newPort.value = '443'
    showAddForm.value = false
    await checkAll()
  }
}

async function handleRemoveTarget(id: string) {
  removeTarget(id)
  if (targets.value.length > 0) {
    await checkAll()
  } else {
    batch.value = null
  }
}

async function handleResetDefaults() {
  resetDefaults()
  await checkAll()
}

function openToolWithTarget(path: string, host: string, port: number) {
  router.push({ path, query: { target: host, port: String(port), autorun: '1' } })
}

const toolRouteMap: Record<AuditToolId, string> = {
  audit: '/audit',
  tnc: '/tnc',
  dns: '/dns',
  tcp: '/tcp',
  http: '/http',
  tls: '/tls',
  speedtest: '/speedtest',
}

function replayHistory(entry: AuditHistoryEntry) {
  const path = toolRouteMap[entry.tool]
  const query: Record<string, string> = { target: entry.target, autorun: '1' }
  if (entry.port !== undefined && entry.port !== '') {
    query.port = String(entry.port)
  }
  router.push({ path, query })
}

function startTicker() {
  if (tickTimer) clearInterval(tickTimer)
  countdown.value = refreshSeconds.value
  if (refreshSeconds.value <= 0) return

  tickTimer = setInterval(() => {
    if (loading.value) return
    countdown.value -= 1
    if (countdown.value <= 0) {
      checkAll()
    }
  }, 1000)
}

watch(refreshSeconds, startTicker)

onMounted(() => {
  checkAll()
  startTicker()
})

onUnmounted(() => {
  if (tickTimer) clearInterval(tickTimer)
})
</script>

<template>
  <AppLayout>
    <!-- Hero / Operational Header -->
    <section class="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
      <div class="space-y-1">
        <div class="flex items-center gap-2.5">
          <span class="relative flex size-2.5">
            <span
              class="absolute inline-flex h-full w-full rounded-full opacity-75"
              :class="batch && batch.offline > 0 ? 'animate-ping bg-amber-400' : 'animate-ping bg-emerald-400'"
            />
            <span
              class="relative inline-flex size-2.5 rounded-full"
              :class="batch && batch.offline > 0 ? 'bg-amber-500' : 'bg-emerald-500'"
            />
          </span>
          <h2 class="text-lg font-semibold tracking-tight">Monitoramento em Tempo Real</h2>
        </div>
        <p class="text-xs text-muted-foreground">
          Acompanhe a disponibilidade e latência dos seus serviços críticos sem necessidade de login.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div class="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1 text-xs">
          <span class="text-muted-foreground">Auto-refresh:</span>
          <select
            v-model.number="refreshSeconds"
            class="bg-transparent font-mono font-medium focus:outline-none"
          >
            <option :value="0">Pausado</option>
            <option :value="15">15s</option>
            <option :value="30">30s</option>
            <option :value="60">60s</option>
          </select>
          <span v-if="refreshSeconds > 0" class="font-mono text-[11px] text-muted-foreground">
            ({{ countdown }}s)
          </span>
        </div>

        <Button type="button" variant="outline" size="sm" class="gap-1.5" @click="showAddForm = !showAddForm">
          <Plus class="size-3.5" />
          <span>Adicionar Alvo</span>
        </Button>

        <Button type="button" size="sm" :disabled="loading || targets.length === 0" class="gap-1.5" @click="checkAll">
          <Loader2 v-if="loading" class="size-3.5 animate-spin" />
          <RefreshCw v-else class="size-3.5" />
          <span>{{ loading ? 'Verificando...' : 'Atualizar Agora' }}</span>
        </Button>
      </div>
    </section>

    <!-- Add Target Form (collapsible) -->
    <section v-if="showAddForm" class="rounded-xl border border-primary/30 bg-card p-4 shadow-xs">
      <form class="flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="handleAddTarget">
        <div class="flex-1 space-y-1">
          <label class="text-xs font-medium text-muted-foreground" for="wl-label">Nome / Rótulo (opcional)</label>
          <Input id="wl-label" v-model="newLabel" placeholder="ex: Servidor ERP, Firewall Matriz" />
        </div>
        <div class="flex-1 space-y-1">
          <label class="text-xs font-medium text-muted-foreground" for="wl-host">Host ou IP</label>
          <Input id="wl-host" v-model="newHost" placeholder="ex: 10.1.2.8 ou api.empresa.com.br" class="font-mono" required />
        </div>
        <div class="w-full sm:w-28 space-y-1">
          <label class="text-xs font-medium text-muted-foreground" for="wl-port">Porta TCP</label>
          <Input id="wl-port" v-model="newPort" type="number" min="1" max="65535" class="font-mono" required />
        </div>
        <div class="flex items-center gap-2">
          <Button type="submit" size="sm">Salvar</Button>
          <Button type="button" variant="ghost" size="sm" @click="showAddForm = false">Cancelar</Button>
        </div>
      </form>
    </section>

    <div
      v-if="errorMsg"
      class="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400"
    >
      {{ errorMsg }}
    </div>

    <!-- KPI Grid -->
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        label="Alvos Online"
        :value="batch ? `${batch.online} / ${batch.total}` : `— / ${targets.length}`"
        :subtext="`Disponibilidade: ${availabilityPercent}`"
        :tone="!batch ? 'default' : batch.offline === 0 ? 'success' : batch.online > 0 ? 'warning' : 'error'"
      />
      <MetricCard
        label="Latência Média TCP"
        :value="batch && batch.avgTcpMs !== null ? `${batch.avgTcpMs} ms` : '—'"
        subtext="Média dos alvos acessíveis"
      />
      <MetricCard
        label="Quedas / Alertas"
        :value="batch ? batch.offline : 0"
        :subtext="batch && batch.offline > 0 ? 'Alvo(s) indisponível(is)' : 'Nenhum incidente ativo'"
        :tone="batch && batch.offline > 0 ? 'error' : 'success'"
      />
      <MetricCard
        label="Última Verificação"
        :value="lastCheckedFormatted"
        :subtext="refreshSeconds > 0 ? `Próxima em ${countdown}s` : 'Atualização manual'"
      />
    </div>

    <!-- Watchlist Table -->
    <section class="overflow-hidden rounded-xl border bg-card">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5">
        <div>
          <h3 class="text-sm font-semibold">Watchlist de Serviços Monitorados</h3>
          <p class="text-xs text-muted-foreground">
            Lista salva localmente no navegador. Clique em um alvo para abrir o diagnóstico detalhado.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" class="gap-1.5 text-xs text-muted-foreground" @click="handleResetDefaults">
          <RotateCcw class="size-3.5" />
          <span>Restaurar padrões</span>
        </Button>
      </div>

      <div v-if="targets.length > 0" class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="border-b bg-muted/40 text-muted-foreground">
            <tr>
              <th class="px-5 py-3 font-medium">Serviço</th>
              <th class="px-5 py-3 font-medium">Status</th>
              <th class="px-5 py-3 font-medium">Destino</th>
              <th class="px-5 py-3 font-medium">IP Resolvido</th>
              <th class="px-5 py-3 font-medium">DNS</th>
              <th class="px-5 py-3 font-medium">TCP</th>
              <th class="px-5 py-3 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="target in targets" :key="target.id" class="hover:bg-muted/30">
              <td class="px-5 py-3 font-medium">
                <p>{{ target.label }}</p>
                <p v-if="statusById.get(target.id)?.error" class="font-mono text-[11px] text-rose-500">
                  {{ statusById.get(target.id)?.error }}
                </p>
              </td>
              <td class="px-5 py-3">
                <StatusBadge
                  v-if="!statusById.has(target.id)"
                  status="loading"
                  label="Aguardando"
                />
                <StatusBadge
                  v-else
                  :status="statusById.get(target.id)?.ok ? 'success' : 'error'"
                  :label="statusById.get(target.id)?.ok ? 'Online' : 'Offline'"
                />
              </td>
              <td class="px-5 py-3 font-mono text-muted-foreground">{{ target.host }}:{{ target.port }}</td>
              <td class="px-5 py-3 font-mono text-muted-foreground">
                {{ statusById.get(target.id)?.remoteAddress ?? '—' }}
              </td>
              <td class="px-5 py-3 font-mono">
                {{ statusById.has(target.id) ? `${statusById.get(target.id)?.dnsTimeMs} ms` : '—' }}
              </td>
              <td class="px-5 py-3 font-mono">
                {{ statusById.has(target.id) ? `${statusById.get(target.id)?.tcpConnectTimeMs} ms` : '—' }}
              </td>
              <td class="px-5 py-3">
                <div class="flex items-center justify-end gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="h-7 px-2 text-xs"
                    title="Abrir Auditoria 360°"
                    @click="openToolWithTarget('/audit', target.host, target.port)"
                  >
                    360°
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="h-7 px-2 text-xs"
                    title="Abrir Test-NetConnection"
                    @click="openToolWithTarget('/tnc', target.host, target.port)"
                  >
                    TNC
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    class="size-7 text-muted-foreground hover:text-rose-500"
                    title="Remover da watchlist"
                    @click="handleRemoveTarget(target.id)"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else class="px-5 py-10 text-center text-xs text-muted-foreground">
        Nenhum alvo cadastrado na watchlist. Clique em <strong>Adicionar Alvo</strong> acima para começar a monitorar.
      </div>
    </section>

    <!-- Bottom Grid: Tools Shortcut + Recent Activity -->
    <div class="grid gap-6 lg:grid-cols-3">
      <!-- Quick Tools -->
      <section class="lg:col-span-2 space-y-3">
        <h3 class="text-sm font-semibold">Ferramentas de Diagnóstico</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <RouterLink
            v-for="tool in tools"
            :key="tool.to"
            :to="tool.to"
            class="group flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent/40"
          >
            <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <component :is="tool.icon" class="size-4" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <p class="text-sm font-semibold group-hover:text-primary transition-colors">{{ tool.title }}</p>
                <ArrowUpRight class="size-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <p class="mt-0.5 text-xs text-muted-foreground leading-relaxed">{{ tool.description }}</p>
            </div>
          </RouterLink>
        </div>
      </section>

      <!-- Recent Activity Feed -->
      <section class="space-y-3">
        <div class="flex items-center gap-2">
          <History class="size-4 text-muted-foreground" />
          <h3 class="text-sm font-semibold">Últimas Auditorias</h3>
        </div>
        <div class="rounded-xl border bg-card">
          <div v-if="history.length > 0" class="divide-y">
            <button
              v-for="entry in history.slice(0, 6)"
              :key="entry.id"
              type="button"
              class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
              @click="replayHistory(entry)"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span
                    class="size-2 shrink-0 rounded-full"
                    :class="entry.ok ? 'bg-emerald-500' : 'bg-rose-500'"
                  />
                  <span class="truncate font-mono text-xs font-medium">{{ entry.target }}</span>
                </div>
                <p class="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {{ entry.tool.toUpperCase() }} · {{ entry.summary }}
                </p>
              </div>
              <ArrowUpRight class="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          </div>
          <div v-else class="px-4 py-10 text-center text-xs text-muted-foreground">
            As consultas que você executar nas ferramentas aparecerão aqui para re-execução rápida.
          </div>
        </div>
      </section>
    </div>
  </AppLayout>
</template>
