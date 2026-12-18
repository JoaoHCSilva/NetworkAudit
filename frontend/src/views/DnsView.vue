<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Globe, Loader2, Search } from '@lucide/vue'
import AppLayout from '@/layout/AppLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MetricCard from '@/components/network/MetricCard.vue'
import StatusBadge from '@/components/network/StatusBadge.vue'
import CopyButton from '@/components/network/CopyButton.vue'
import JsonViewer from '@/components/network/JsonViewer.vue'
import { networkApi, type DnsInspectResult, type DnsLookupResult } from '@/services/networkApi'
import { useAuditHistory } from '@/composables/useAuditHistory'

const route = useRoute()
const { addEntry } = useAuditHistory()

const host = ref('google.com.br')
const family = ref<0 | 4 | 6>(0)
const loading = ref(false)
const errorMsg = ref<string | null>(null)
const lookup = ref<DnsLookupResult | null>(null)
const inspect = ref<DnsInspectResult | null>(null)

async function runDns() {
  const cleanHost = host.value.trim()
  if (!cleanHost) return

  loading.value = true
  errorMsg.value = null
  try {
    const [lookupRes, inspectRes] = await Promise.all([
      networkApi.dnsLookup(cleanHost, family.value),
      networkApi.dnsInspect(cleanHost),
    ])
    lookup.value = lookupRes
    inspect.value = inspectRes
    addEntry({
      tool: 'dns',
      target: cleanHost,
      ok: lookupRes.success,
      summary: lookupRes.success
        ? `${lookupRes.addresses.length} IP(s) em ${lookupRes.ms}ms`
        : (lookupRes.errorCode ?? 'Falhou'),
    })
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Erro na consulta DNS'
  } finally {
    loading.value = false
  }
}

function applyRouteQuery() {
  if (typeof route.query.target === 'string' && route.query.target) {
    host.value = route.query.target
    if (route.query.autorun === '1') {
      runDns()
    }
  }
}

onMounted(applyRouteQuery)
watch(() => route.query, applyRouteQuery)
</script>

<template>
  <AppLayout>
    <section class="rounded-xl border bg-card p-5 shadow-xs">
      <h2 class="text-base font-semibold tracking-tight">DNS Lookup & Inspeção de Domínio</h2>
      <p class="text-xs text-muted-foreground">
        Resolve endereços via <code class="font-mono">dns.lookup</code> e consulta registros autoritativos A (IPv4), AAAA (IPv6) e MX.
      </p>

      <form class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="runDns">
        <div class="flex-1 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="dns-host">Domínio ou Host</label>
          <Input id="dns-host" v-model="host" placeholder="ex: google.com.br" class="font-mono" required />
        </div>

        <div class="space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground">Família (Lookup)</label>
          <div class="flex h-9 rounded-md border bg-background p-0.5">
            <button
              v-for="opt in [
                { label: 'Ambos', value: 0 },
                { label: 'IPv4', value: 4 },
                { label: 'IPv6', value: 6 },
              ]"
              :key="opt.value"
              type="button"
              class="rounded px-3 text-xs font-medium transition-colors"
              :class="family === opt.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
              @click="family = opt.value as 0 | 4 | 6"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <Button type="submit" :disabled="loading" class="gap-2 sm:px-5">
          <Loader2 v-if="loading" class="size-4 animate-spin" />
          <Search v-else class="size-4" />
          <span>{{ loading ? 'Consultando...' : 'Consultar DNS' }}</span>
        </Button>
      </form>

      <div
        v-if="errorMsg"
        class="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400"
      >
        {{ errorMsg }}
      </div>
    </section>

    <template v-if="lookup && inspect">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Status Lookup"
          :value="lookup.success ? 'Resolvido' : (lookup.errorCode ?? 'Erro')"
          :subtext="`${lookup.addresses.length} endereço(s) no SO`"
          :tone="lookup.success ? 'success' : 'error'"
        />
        <MetricCard label="Tempo Lookup" :value="`${lookup.ms} ms`" subtext="dns.lookup (all: true)" />
        <MetricCard
          label="Registros A / AAAA"
          :value="`${inspect.ipv4.length} / ${inspect.ipv6.length}`"
          subtext="IPv4 e IPv6 públicos"
        />
        <MetricCard
          label="Servidores MX"
          :value="inspect.mx.length"
          :subtext="`Inspeção em ${inspect.ms} ms`"
        />
      </div>

      <!-- Lookup Table -->
      <section class="rounded-xl border bg-card">
        <div class="flex items-center justify-between border-b px-5 py-3.5">
          <div class="flex items-center gap-2">
            <Globe class="size-4 text-primary" />
            <h3 class="text-sm font-semibold">Endereços Resolvidos (Lookup)</h3>
          </div>
          <StatusBadge
            :status="lookup.success ? 'success' : 'error'"
            :label="lookup.success ? `${lookup.addresses.length} encontrado(s)` : (lookup.errorCode ?? 'Falha')"
          />
        </div>

        <div v-if="lookup.addresses.length > 0" class="divide-y">
          <div
            v-for="item in lookup.addresses"
            :key="`${item.family}-${item.address}`"
            class="flex items-center justify-between gap-3 px-5 py-3"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                class="rounded px-2 py-0.5 font-mono text-[11px] font-semibold"
                :class="item.family === 4 ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400' : 'bg-violet-500/15 text-violet-600 dark:text-violet-400'"
              >
                IPv{{ item.family }}
              </span>
              <span class="truncate font-mono text-sm">{{ item.address }}</span>
            </div>
            <CopyButton :text="item.address" label="Copiar IP" variant="ghost" />
          </div>
        </div>
        <div v-else class="px-5 py-6 text-center text-xs text-muted-foreground">
          Nenhum endereço retornado para este host.
        </div>
      </section>

      <!-- A / AAAA / MX Grid -->
      <div class="grid gap-4 lg:grid-cols-3">
        <div class="rounded-xl border bg-card p-5">
          <h3 class="text-sm font-semibold mb-3">Registros A (IPv4)</h3>
          <div v-if="inspect.ipv4.length > 0" class="space-y-2">
            <div
              v-for="ip in inspect.ipv4"
              :key="ip"
              class="flex items-center justify-between rounded-md bg-muted/60 px-3 py-1.5"
            >
              <span class="font-mono text-xs">{{ ip }}</span>
              <CopyButton :text="ip" size="icon" variant="ghost" />
            </div>
          </div>
          <p v-else class="text-xs text-muted-foreground">
            Nenhum registro A ({{ inspect.errors?.ipv4 ?? 'vazio' }})
          </p>
        </div>

        <div class="rounded-xl border bg-card p-5">
          <h3 class="text-sm font-semibold mb-3">Registros AAAA (IPv6)</h3>
          <div v-if="inspect.ipv6.length > 0" class="space-y-2">
            <div
              v-for="ip in inspect.ipv6"
              :key="ip"
              class="flex items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-1.5"
            >
              <span class="truncate font-mono text-xs" :title="ip">{{ ip }}</span>
              <CopyButton :text="ip" size="icon" variant="ghost" />
            </div>
          </div>
          <p v-else class="text-xs text-muted-foreground">
            Nenhum registro AAAA ({{ inspect.errors?.ipv6 ?? 'vazio' }})
          </p>
        </div>

        <div class="rounded-xl border bg-card p-5">
          <h3 class="text-sm font-semibold mb-3">Registros MX (E-mail)</h3>
          <div v-if="inspect.mx.length > 0" class="space-y-2">
            <div
              v-for="mx in inspect.mx"
              :key="mx.exchange"
              class="flex items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-1.5 text-xs font-mono"
            >
              <span class="truncate" :title="mx.exchange">{{ mx.exchange }}</span>
              <span class="shrink-0 rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                pri {{ mx.priority }}
              </span>
            </div>
          </div>
          <p v-else class="text-xs text-muted-foreground">
            Nenhum registro MX ({{ inspect.errors?.mx ?? 'vazio' }})
          </p>
        </div>
      </div>

      <JsonViewer :data="{ lookup, inspect }" />
    </template>
  </AppLayout>
</template>
