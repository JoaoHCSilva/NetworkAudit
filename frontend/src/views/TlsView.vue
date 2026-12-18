<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Loader2, Lock, ShieldAlert, ShieldCheck } from '@lucide/vue'
import AppLayout from '@/layout/AppLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MetricCard from '@/components/network/MetricCard.vue'
import StatusBadge from '@/components/network/StatusBadge.vue'
import CopyButton from '@/components/network/CopyButton.vue'
import JsonViewer from '@/components/network/JsonViewer.vue'
import { networkApi, type TlsCheckResult } from '@/services/networkApi'
import { useAuditHistory } from '@/composables/useAuditHistory'

const route = useRoute()
const { addEntry } = useAuditHistory()

const host = ref('google.com.br')
const port = ref('443')
const loading = ref(false)
const errorMsg = ref<string | null>(null)
const result = ref<TlsCheckResult | null>(null)

async function runTls() {
  const cleanHost = host.value.trim()
  if (!cleanHost) return

  loading.value = true
  errorMsg.value = null
  try {
    const portNum = Number(port.value) || 443
    const data = await networkApi.tlsCheck(cleanHost, portNum)
    result.value = data
    addEntry({
      tool: 'tls',
      target: cleanHost,
      port: portNum,
      ok: data.ok && data.autorizado,
      summary: data.ok
        ? `${data.protocolo ?? 'TLS'} · ${data.diasRestantes ?? '—'}d restantes`
        : (data.error ?? 'Falhou'),
    })
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Erro ao verificar certificado TLS'
  } finally {
    loading.value = false
  }
}

const expiryTone = computed<'success' | 'warning' | 'error' | 'default'>(() => {
  if (!result.value || !result.value.ok) return 'error'
  const days = result.value.diasRestantes
  if (days === null) return 'default'
  if (days <= 0) return 'error'
  if (days <= 30) return 'warning'
  return 'success'
})

function formatDate(iso: string | null) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function applyRouteQuery() {
  if (typeof route.query.target === 'string' && route.query.target) {
    host.value = route.query.target
    if (typeof route.query.port === 'string' && route.query.port) {
      port.value = route.query.port
    }
    if (route.query.autorun === '1') {
      runTls()
    }
  }
}

onMounted(applyRouteQuery)
watch(() => route.query, applyRouteQuery)
</script>

<template>
  <AppLayout>
    <section class="rounded-xl border bg-card p-5 shadow-xs">
      <h2 class="text-base font-semibold tracking-tight">Inspeção de Certificado TLS / SSL</h2>
      <p class="text-xs text-muted-foreground">
        Inspeciona cadeia de confiança, protocolo negociado, cifra, data de expiração e SANs (mesmo em certificados vencidos ou autoassinados).
      </p>

      <form class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="runTls">
        <div class="flex-1 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="tls-host">Host / Domínio</label>
          <Input id="tls-host" v-model="host" placeholder="ex: google.com.br" class="font-mono" required />
        </div>

        <div class="w-full sm:w-28 space-y-1.5">
          <label class="text-xs font-medium text-muted-foreground" for="tls-port">Porta</label>
          <Input id="tls-port" v-model="port" type="number" min="1" max="65535" class="font-mono" />
        </div>

        <Button type="submit" :disabled="loading" class="gap-2 sm:px-5">
          <Loader2 v-if="loading" class="size-4 animate-spin" />
          <Lock v-else class="size-4" />
          <span>{{ loading ? 'Conectando...' : 'Verificar TLS' }}</span>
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
      <!-- Trust Banner -->
      <section
        class="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
        :class="
          result.ok && result.autorizado
            ? 'border-emerald-500/30 bg-emerald-500/8'
            : 'border-rose-500/30 bg-rose-500/8'
        "
      >
        <div class="flex items-start gap-3">
          <ShieldCheck v-if="result.ok && result.autorizado" class="mt-0.5 size-5 shrink-0 text-emerald-500" />
          <ShieldAlert v-else class="mt-0.5 size-5 shrink-0 text-rose-500" />
          <div>
            <p class="text-sm font-semibold">
              {{
                !result.ok
                  ? 'Falha no Handshake TLS'
                  : result.autorizado
                    ? 'Certificado Confiável e Autorizado'
                    : 'Certificado Não Autorizado'
              }}
            </p>
            <p class="font-mono text-xs text-muted-foreground">
              {{
                !result.ok
                  ? result.error
                  : result.autorizado
                    ? `${result.host}:${result.port} · Handshake em ${result.ms} ms`
                    : `Motivo: ${result.erroValidacao ?? 'Desconhecido'}`
              }}
            </p>
          </div>
        </div>
        <StatusBadge
          :status="result.ok && result.autorizado ? 'success' : 'error'"
          :label="result.ok ? (result.autorizado ? 'Autorizado' : 'Inválido') : 'Erro'"
        />
      </section>

      <template v-if="result.ok">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Validade Restante"
            :value="result.diasRestantes !== null ? `${result.diasRestantes} dias` : '—'"
            :subtext="`Expira: ${formatDate(result.expiraEm)}`"
            :tone="expiryTone"
          />
          <MetricCard
            label="Protocolo"
            :value="result.protocolo ?? '—'"
            :subtext="`Handshake: ${result.ms} ms`"
          />
          <MetricCard
            label="Cifra Negociada"
            :value="result.cifra ?? '—'"
            subtext="Cipher Suite"
          />
          <MetricCard
            label="Emissor (CA)"
            :value="result.emissor ?? '—'"
            :subtext="`CN: ${result.sujeito ?? '—'}`"
            :mono="false"
          />
        </div>

        <section class="rounded-xl border bg-card p-5 space-y-4">
          <h3 class="text-sm font-semibold">Detalhes do Certificado</h3>
          <dl class="grid gap-3 sm:grid-cols-2 text-xs">
            <div class="rounded-lg bg-muted/40 p-3">
              <dt class="text-muted-foreground">Sujeito (Common Name)</dt>
              <dd class="mt-1 font-mono">{{ result.sujeito ?? '—' }}</dd>
            </div>
            <div class="rounded-lg bg-muted/40 p-3">
              <dt class="text-muted-foreground">Autoridade Certificadora (Issuer)</dt>
              <dd class="mt-1 font-mono">{{ result.emissor ?? '—' }}</dd>
            </div>
            <div class="rounded-lg bg-muted/40 p-3">
              <dt class="text-muted-foreground">Válido a partir de</dt>
              <dd class="mt-1 font-mono">{{ formatDate(result.validoDe) }}</dd>
            </div>
            <div class="rounded-lg bg-muted/40 p-3">
              <dt class="text-muted-foreground">Expira em</dt>
              <dd class="mt-1 font-mono">{{ formatDate(result.expiraEm) }}</dd>
            </div>
          </dl>

          <div class="border-t pt-4">
            <div class="flex items-center justify-between mb-2">
              <h4 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Nomes Alternativos — SANs ({{ result.nomesAlternativos.length }})
              </h4>
              <CopyButton
                v-if="result.nomesAlternativos.length > 0"
                :text="result.nomesAlternativos.join('\n')"
                label="Copiar SANs"
                variant="ghost"
              />
            </div>
            <div v-if="result.nomesAlternativos.length > 0" class="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
              <span
                v-for="san in result.nomesAlternativos"
                :key="san"
                class="rounded-md border bg-muted/50 px-2 py-0.5 font-mono text-[11px]"
              >
                {{ san }}
              </span>
            </div>
            <p v-else class="text-xs text-muted-foreground">Nenhum SAN listado.</p>
          </div>
        </section>
      </template>

      <JsonViewer :data="result" />
    </template>
  </AppLayout>
</template>
