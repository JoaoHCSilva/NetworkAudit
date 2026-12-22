<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Gauge,
  Loader2,
  Play,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Square,
  Wifi,
  XCircle,
  Zap,
} from '@lucide/vue'
import AppLayout from '@/layout/AppLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MetricCard from '@/components/network/MetricCard.vue'
import StatusBadge from '@/components/network/StatusBadge.vue'
import CopyButton from '@/components/network/CopyButton.vue'
import JsonViewer from '@/components/network/JsonViewer.vue'
import SpeedGauge from '@/components/network/SpeedGauge.vue'
import {
  networkApi,
  type LatencyReport,
  type PingSample,
  type SpeedProgressSample,
  type SpeedResult,
  type SpeedTestPhase,
  type SpeedTestResult,
} from '@/services/networkApi'
import { useAuditHistory } from '@/composables/useAuditHistory'

type LoadProfileId = 'fast' | 'standard' | 'heavy'

interface LoadProfile {
  id: LoadProfileId
  label: string
  hint: string
  attempts: number
  downloadBytes: number
  uploadBytes: number
}

const LOAD_PROFILES: LoadProfile[] = [
  {
    id: 'fast',
    label: 'Rápido',
    hint: '10 MB ↓ / 5 MB ↑',
    attempts: 6,
    downloadBytes: 10_000_000,
    uploadBytes: 5_000_000,
  },
  {
    id: 'standard',
    label: 'Padrão',
    hint: '25 MB ↓ / 10 MB ↑',
    attempts: 8,
    downloadBytes: 25_000_000,
    uploadBytes: 10_000_000,
  },
  {
    id: 'heavy',
    label: 'Intenso',
    hint: '50 MB ↓ / 20 MB ↑',
    attempts: 12,
    downloadBytes: 50_000_000,
    uploadBytes: 20_000_000,
  },
]

const HOST_PRESETS = ['google.com.br', '1.1.1.1', '8.8.8.8', 'cloudflare.com']

const route = useRoute()
const { addEntry } = useAuditHistory()

const host = ref('google.com.br')
const port = ref('443')
const selectedProfileId = ref<LoadProfileId>('standard')
const showSettings = ref(false)

const phase = ref<SpeedTestPhase>('idle')
const statusText = ref('Pronto para medir a latência e a velocidade da sua conexão.')
const errorMsg = ref<string | null>(null)
const latencyOnlyMode = ref(false)

// Live telemetry
const gaugeValue = ref(0)
const gaugeProgress = ref(0)
const liveSamples = ref<PingSample[]>([])
const liveDownloadPoints = ref<number[]>([])
const liveUploadPoints = ref<number[]>([])
const currentDownloadMbps = ref<number | null>(null)
const currentUploadMbps = ref<number | null>(null)
const currentSpeedMeta = ref<SpeedProgressSample | null>(null)

// Completed results
const latencyReport = ref<LatencyReport | null>(null)
const downloadResult = ref<SpeedResult | null>(null)
const uploadResult = ref<SpeedResult | null>(null)
const fullResult = ref<SpeedTestResult | null>(null)
const sessionRuns = ref<SpeedTestResult[]>([])

let activeStream: { close: () => void } | null = null

const selectedProfile = computed(
  () => LOAD_PROFILES.find((p) => p.id === selectedProfileId.value) ?? LOAD_PROFILES[1]!,
)

const isRunning = computed(
  () => phase.value === 'latency' || phase.value === 'download' || phase.value === 'upload',
)

const gaugeUnit = computed(() => {
  if (phase.value === 'latency') return 'ms'
  if (phase.value === 'complete' && latencyOnlyMode.value) return 'ms'
  return 'Mbps'
})

const gaugePhaseLabel = computed(() => {
  switch (phase.value) {
    case 'latency':
      return `Latência (${liveSamples.value.length}/${selectedProfile.value.attempts})`
    case 'download':
      return 'Download'
    case 'upload':
      return 'Upload'
    case 'complete':
      return latencyOnlyMode.value ? 'Latência OK' : 'Concluído'
    case 'error':
      return 'Erro'
    default:
      return 'Speed Test'
  }
})

const gaugeSubtitle = computed(() => {
  if (phase.value === 'latency') {
    const valid = liveSamples.value.filter((s) => s.latencyMs !== null).map((s) => s.latencyMs as number)
    if (valid.length === 0) return `Host: ${host.value.trim()}`
    const avg = (valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1)
    return `Média parcial: ${avg} ms`
  }
  if ((phase.value === 'download' || phase.value === 'upload') && currentSpeedMeta.value) {
    const mb = (currentSpeedMeta.value.bytesTransferred / (1024 * 1024)).toFixed(1)
    const totalMb = (currentSpeedMeta.value.totalBytes / (1024 * 1024)).toFixed(0)
    const mbPerSec = (currentSpeedMeta.value.mbps / 8).toFixed(2)
    return `${mbPerSec} MB/s · ${mb}/${totalMb} MB`
  }
  if (phase.value === 'complete' && downloadResult.value) {
    return `${downloadResult.value.mbPerSec} MB/s · ${latencyReport.value?.avgMs ?? '—'} ms`
  }
  if (phase.value === 'complete' && latencyReport.value) {
    return `Jitter: ${latencyReport.value.jitterMs ?? '—'} ms`
  }
  return `${host.value.trim()}:${port.value || '443'}`
})

const liveAvgLatency = computed(() => {
  if (latencyReport.value?.avgMs !== undefined && latencyReport.value?.avgMs !== null) {
    return latencyReport.value.avgMs
  }
  const valid = liveSamples.value.filter((s) => s.latencyMs !== null).map((s) => s.latencyMs as number)
  if (valid.length === 0) return null
  return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2))
})

const displayedSamples = computed<PingSample[]>(() => {
  return latencyReport.value?.samples ?? liveSamples.value
})

const maxSampleMs = computed(() => {
  const vals = displayedSamples.value
    .map((s) => s.latencyMs)
    .filter((v): v is number => v !== null && v > 0)
  return vals.length > 0 ? Math.max(...vals, 10) : 100
})

// Sparkline SVG path for live throughput curve
const activeSparklinePoints = computed(() => {
  if (phase.value === 'upload') return liveUploadPoints.value
  if (phase.value === 'download') return liveDownloadPoints.value
  if (liveDownloadPoints.value.length > 0) return liveDownloadPoints.value
  return []
})

const sparklineColor = computed(() => {
  if (phase.value === 'upload') return { stroke: '#7c3aed', fill: 'rgba(124, 58, 237, 0.16)' }
  return { stroke: '#2563eb', fill: 'rgba(37, 99, 235, 0.16)' }
})

const sparklinePaths = computed(() => {
  const pts = activeSparklinePoints.value
  if (pts.length < 2) return null

  const width = 260
  const height = 46
  const padY = 5
  const maxVal = Math.max(...pts, 10) * 1.12
  const minVal = 0

  const coords = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * width
    const ratio = (v - minVal) / (maxVal - minVal)
    const y = height - padY - ratio * (height - padY * 2)
    return { x, y }
  })

  const line = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')
  const area = `${line} L ${width} ${height} L 0 ${height} Z`
  return { line, area }
})

// Google Speed Test qualitative verdict
interface ConnectionVerdict {
  headline: string
  description: string
  tone: 'success' | 'warning' | 'error'
  capabilities: {
    label: string
    status: 'good' | 'ok' | 'poor'
  }[]
}

const verdict = computed<ConnectionVerdict | null>(() => {
  if (phase.value !== 'complete') return null

  const down = downloadResult.value?.mbps ?? null
  const up = uploadResult.value?.mbps ?? null
  const ping = latencyReport.value?.avgMs ?? null
  const jitter = latencyReport.value?.jitterMs ?? null
  const loss = latencyReport.value?.lossPercent ?? 0

  // Latency-only verdict
  if (down === null && latencyReport.value) {
    if (loss >= 20 || ping === null) {
      return {
        headline: 'Conexão instável ou com perda severa de pacotes',
        description: `Foram detectados ${loss}% de perda de pacotes no host ${latencyReport.value.host}. Verifique a rota, firewall ou qualidade do enlace.`,
        tone: 'error',
        capabilities: [
          { label: 'Jogos Online', status: 'poor' },
          { label: 'Videochamada', status: 'poor' },
          { label: 'VoIP / RDP', status: 'poor' },
          { label: 'Navegação', status: ping !== null ? 'ok' : 'poor' },
        ],
      }
    }
    if (ping <= 35 && (jitter ?? 0) <= 10 && loss === 0) {
      return {
        headline: 'Latência excelente e conexão muito estável',
        description: `Média de ${ping} ms com jitter de ${jitter ?? 0} ms e 0% de perda. Ideal para aplicações em tempo real, jogos competitivos e acesso remoto.`,
        tone: 'success',
        capabilities: [
          { label: 'Jogos Online', status: 'good' },
          { label: 'Videochamada', status: 'good' },
          { label: 'VoIP / RDP', status: 'good' },
          { label: 'Navegação', status: 'good' },
        ],
      }
    }
    return {
      headline: ping <= 90 ? 'Latência adequada para uso cotidiano' : 'Latência elevada detectada',
      description: `Latência média de ${ping} ms (jitter ${jitter ?? 0} ms, perda ${loss}%). Aplicações sensíveis a atraso podem notar leve resposta tardia.`,
      tone: ping <= 90 && loss === 0 ? 'warning' : 'error',
      capabilities: [
        { label: 'Jogos Online', status: ping <= 60 ? 'ok' : 'poor' },
        { label: 'Videochamada', status: ping <= 100 ? 'ok' : 'poor' },
        { label: 'VoIP / RDP', status: ping <= 80 ? 'ok' : 'poor' },
        { label: 'Navegação', status: 'good' },
      ],
    }
  }

  if (down === null || up === null) return null

  const lowLatency = ping !== null && ping <= 45 && (jitter ?? 0) <= 15 && loss === 0
  const okLatency = ping !== null && ping <= 100 && loss <= 5

  const capabilities: ConnectionVerdict['capabilities'] = [
    {
      label: 'Streaming 4K',
      status: down >= 35 ? 'good' : down >= 15 ? 'ok' : 'poor',
    },
    {
      label: 'Videochamada HD',
      status: down >= 10 && up >= 5 && okLatency ? 'good' : down >= 4 && up >= 2 ? 'ok' : 'poor',
    },
    {
      label: 'Jogos Online',
      status: lowLatency && down >= 15 ? 'good' : okLatency && down >= 5 ? 'ok' : 'poor',
    },
    {
      label: 'Upload Nuvem',
      status: up >= 40 ? 'good' : up >= 10 ? 'ok' : 'poor',
    },
  ]

  if (down >= 100 && up >= 25 && loss < 2) {
    return {
      headline: 'Sua conexão de internet é muito rápida',
      description:
        'Ela consegue lidar com vários dispositivos transmitindo vídeos em 4K simultaneamente, videochamadas em alta definição, downloads grandes e jogos online sem engasgos.',
      tone: 'success',
      capabilities,
    }
  }

  if (down >= 40 && up >= 10 && loss < 5) {
    return {
      headline: 'Sua conexão de internet é rápida',
      description:
        'Sua conexão deve lidar bem com múltiplos dispositivos em streaming HD/4K, chamadas de vídeo e trabalho remoto simultâneo.',
      tone: 'success',
      capabilities,
    }
  }

  if (down >= 15) {
    return {
      headline: 'Sua conexão de internet é moderada',
      description:
        'Adequada para navegação, streaming em HD e videochamadas em poucos dispositivos simultâneos. Downloads pesados podem levar mais tempo.',
      tone: 'warning',
      capabilities,
    }
  }

  return {
    headline: 'Sua conexão de internet está lenta',
    description:
      'Você pode enfrentar travamentos em vídeos em alta definição ou chamadas de vídeo, especialmente com mais de um dispositivo conectado.',
    tone: 'error',
    capabilities,
  }
})

const copyableSummary = computed(() => {
  if (!fullResult.value && !latencyReport.value) return ''
  const lines = [
    `AuditNetwork — Speed Test & Latência`,
    `Host TCP: ${latencyReport.value?.host ?? host.value}:${latencyReport.value?.port ?? port.value}`,
  ]
  if (downloadResult.value) {
    lines.push(`Download: ${downloadResult.value.mbps} Mbps (${downloadResult.value.mbPerSec} MB/s em ${downloadResult.value.durationSec}s)`)
  }
  if (uploadResult.value) {
    lines.push(`Upload:   ${uploadResult.value.mbps} Mbps (${uploadResult.value.mbPerSec} MB/s em ${uploadResult.value.durationSec}s)`)
  }
  if (latencyReport.value) {
    lines.push(
      `Latência: média ${latencyReport.value.avgMs ?? '—'} ms | mín ${latencyReport.value.minMs ?? '—'} ms | máx ${latencyReport.value.maxMs ?? '—'} ms | jitter ${latencyReport.value.jitterMs ?? '—'} ms | perda ${latencyReport.value.lossPercent}%`,
    )
  }
  return lines.join('\n')
})

function resetRunState() {
  errorMsg.value = null
  gaugeValue.value = 0
  gaugeProgress.value = 0
  liveSamples.value = []
  liveDownloadPoints.value = []
  liveUploadPoints.value = []
  currentDownloadMbps.value = null
  currentUploadMbps.value = null
  currentSpeedMeta.value = null
  latencyReport.value = null
  downloadResult.value = null
  uploadResult.value = null
  fullResult.value = null
}

function stopTest() {
  if (activeStream) {
    activeStream.close()
    activeStream = null
  }
  if (isRunning.value) {
    phase.value = 'idle'
    statusText.value = 'Teste cancelado pelo usuário.'
    gaugeValue.value = 0
    gaugeProgress.value = 0
  }
}

function startFullSpeedTest() {
  const cleanHost = host.value.trim() || 'google.com.br'
  const portNum = Number(port.value) || 443
  const profile = selectedProfile.value

  stopTest()
  resetRunState()
  latencyOnlyMode.value = false
  phase.value = 'latency'
  statusText.value = `Iniciando medição de latência em ${cleanHost}:${portNum}...`

  activeStream = networkApi.streamSpeedTest(
    {
      host: cleanHost,
      port: portNum,
      attempts: profile.attempts,
      interval: 180,
      downloadBytes: profile.downloadBytes,
      uploadBytes: profile.uploadBytes,
    },
    {
      onPhase({ phase: nextPhase, label }) {
        phase.value = nextPhase
        statusText.value = label
        if (nextPhase === 'download' || nextPhase === 'upload') {
          gaugeValue.value = 0
          gaugeProgress.value = 0
          currentSpeedMeta.value = null
        }
      },
      onLatencySample({ sample, index, total }) {
        liveSamples.value = [...liveSamples.value, sample]
        gaugeProgress.value = index / total
        if (sample.latencyMs !== null) {
          gaugeValue.value = sample.latencyMs
        }
      },
      onLatencyDone(report) {
        latencyReport.value = report
        if (report.avgMs !== null) {
          gaugeValue.value = report.avgMs
        }
        gaugeProgress.value = 1
      },
      onSpeedProgress(sample) {
        currentSpeedMeta.value = sample
        gaugeProgress.value = sample.progress
        // Blend running avg and instantaneous speed for responsive yet smooth needle
        const smoothDisplay = sample.instantMbps > 0 ? sample.mbps * 0.65 + sample.instantMbps * 0.35 : sample.mbps
        gaugeValue.value = Number(smoothDisplay.toFixed(2))

        if (sample.phase === 'download') {
          currentDownloadMbps.value = sample.mbps
          liveDownloadPoints.value = [...liveDownloadPoints.value.slice(-40), smoothDisplay]
        } else {
          currentUploadMbps.value = sample.mbps
          liveUploadPoints.value = [...liveUploadPoints.value.slice(-40), smoothDisplay]
        }
      },
      onDownloadDone(res) {
        downloadResult.value = res
        currentDownloadMbps.value = res.mbps
        gaugeValue.value = res.mbps
      },
      onUploadDone(res) {
        uploadResult.value = res
        currentUploadMbps.value = res.mbps
        gaugeValue.value = res.mbps
      },
      onComplete(result) {
        activeStream = null
        fullResult.value = result
        latencyReport.value = result.latency
        downloadResult.value = result.download
        uploadResult.value = result.upload
        currentDownloadMbps.value = result.download.mbps
        currentUploadMbps.value = result.upload.mbps
        gaugeValue.value = result.download.mbps
        gaugeProgress.value = 1
        phase.value = 'complete'
        statusText.value = 'Teste de velocidade concluído com sucesso.'

        sessionRuns.value = [result, ...sessionRuns.value].slice(0, 8)
        addEntry({
          tool: 'speedtest',
          target: result.host,
          port: result.port,
          ok: result.latency.lossPercent < 100 && result.download.mbps > 0,
          summary: `↓ ${result.download.mbps} / ↑ ${result.upload.mbps} Mbps · ${result.latency.avgMs ?? '—'}ms`,
        })
      },
      onError(message) {
        activeStream = null
        phase.value = 'error'
        errorMsg.value = message
        statusText.value = 'Não foi possível concluir o teste.'
      },
    },
  )
}

async function runLatencyOnly() {
  const cleanHost = host.value.trim() || 'google.com.br'
  const portNum = Number(port.value) || 443
  const profile = selectedProfile.value

  stopTest()
  resetRunState()
  latencyOnlyMode.value = true
  phase.value = 'latency'
  gaugeProgress.value = 0.25
  statusText.value = `Medindo ${profile.attempts} amostras TCP em ${cleanHost}:${portNum}...`

  try {
    const report = await networkApi.latencyCheck(cleanHost, portNum, profile.attempts, 180)
    latencyReport.value = report
    liveSamples.value = report.samples
    gaugeValue.value = report.avgMs ?? 0
    gaugeProgress.value = 1
    phase.value = 'complete'
    statusText.value = `Medição de latência concluída (${report.received}/${report.sent} respostas).`

    addEntry({
      tool: 'speedtest',
      target: report.host,
      port: report.port,
      ok: report.received > 0,
      summary: report.avgMs !== null ? `Ping ${report.avgMs}ms · Jitter ${report.jitterMs ?? 0}ms` : '100% perda',
    })
  } catch (err) {
    phase.value = 'error'
    errorMsg.value = err instanceof Error ? err.message : 'Erro ao medir latência.'
    statusText.value = 'Falha ao medir latência.'
  }
}

function barHeightPercent(ms: number | null) {
  if (ms === null) return 100
  return Math.max(12, Math.min(100, Math.round((ms / maxSampleMs.value) * 100)))
}

function sampleBarTone(sample: PingSample) {
  if (sample.latencyMs === null) return 'bg-rose-500/80'
  if (sample.latencyMs <= 40) return 'bg-emerald-500/85'
  if (sample.latencyMs <= 100) return 'bg-amber-500/85'
  return 'bg-rose-500/85'
}

function formatRunTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  } catch {
    return ''
  }
}

function applyRouteQuery() {
  if (typeof route.query.target === 'string' && route.query.target) {
    host.value = route.query.target
    if (typeof route.query.port === 'string' && route.query.port) {
      port.value = route.query.port
    }
    if (route.query.autorun === '1') {
      startFullSpeedTest()
    }
  }
}

onMounted(applyRouteQuery)
watch(() => route.query, applyRouteQuery)
onUnmounted(stopTest)
</script>

<template>
  <AppLayout>
    <!-- Hero Speed Test Card (Google Speed Test Style) -->
    <section class="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <!-- Top Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/25 px-5 py-4">
        <div class="flex items-center gap-3">
          <div class="flex size-9 items-center justify-center rounded-xl bg-blue-600/12 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <Gauge class="size-5" />
          </div>
          <div>
            <h2 class="text-base font-semibold tracking-tight">Teste de Velocidade de Internet</h2>
            <p class="text-xs text-muted-foreground">
              Latência TCP, jitter, perda de pacotes, download e upload em tempo real
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <StatusBadge
            :status="
              isRunning
                ? 'loading'
                : phase === 'complete'
                  ? 'success'
                  : phase === 'error'
                    ? 'error'
                    : 'neutral'
            "
            :label="
              phase === 'latency'
                ? 'Medindo Latência'
                : phase === 'download'
                  ? 'Medindo Download'
                  : phase === 'upload'
                    ? 'Medindo Upload'
                    : phase === 'complete'
                      ? 'Teste Concluído'
                      : phase === 'error'
                        ? 'Falha no Teste'
                        : 'Pronto'
            "
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="gap-1.5"
            :disabled="isRunning"
            @click="showSettings = !showSettings"
          >
            <SlidersHorizontal class="size-3.5" />
            <span class="hidden sm:inline">Opções</span>
          </Button>
        </div>
      </div>

      <!-- Collapsible Settings Panel -->
      <div
        v-if="showSettings"
        class="border-b bg-muted/15 px-5 py-4 transition-all"
      >
        <div class="grid gap-4 md:grid-cols-[1fr_110px_auto] md:items-end">
          <div class="space-y-1.5">
            <label class="text-xs font-medium text-muted-foreground" for="speed-host">
              Host de referência (Ping TCP & Jitter)
            </label>
            <Input
              id="speed-host"
              v-model="host"
              placeholder="ex: google.com.br"
              class="font-mono"
              :disabled="isRunning"
            />
            <div class="flex flex-wrap gap-1.5 pt-0.5">
              <button
                v-for="preset in HOST_PRESETS"
                :key="preset"
                type="button"
                class="rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors"
                :class="
                  host === preset
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground'
                "
                :disabled="isRunning"
                @click="host = preset"
              >
                {{ preset }}
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="text-xs font-medium text-muted-foreground" for="speed-port">Porta TCP</label>
            <Input
              id="speed-port"
              v-model="port"
              type="number"
              min="1"
              max="65535"
              class="font-mono"
              :disabled="isRunning"
            />
          </div>

          <div class="space-y-1.5">
            <span class="block text-xs font-medium text-muted-foreground">Perfil de transferência</span>
            <div class="inline-flex rounded-lg border bg-background p-1">
              <button
                v-for="prof in LOAD_PROFILES"
                :key="prof.id"
                type="button"
                class="rounded-md px-3 py-1.5 text-left transition-colors"
                :class="
                  selectedProfileId === prof.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                "
                :disabled="isRunning"
                @click="selectedProfileId = prof.id"
              >
                <span class="block text-xs font-semibold leading-tight">{{ prof.label }}</span>
                <span
                  class="block font-mono text-[10px] leading-tight opacity-80"
                >
                  {{ prof.hint }}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 3-Stage Stepper Bar -->
      <div class="grid grid-cols-3 border-b text-xs">
        <div
          class="flex items-center justify-center gap-2 border-r px-3 py-2.5 transition-colors"
          :class="
            phase === 'latency'
              ? 'bg-amber-500/10 font-semibold text-amber-600 dark:text-amber-400'
              : latencyReport
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground'
          "
        >
          <Loader2 v-if="phase === 'latency'" class="size-3.5 animate-spin" />
          <CheckCircle2 v-else-if="latencyReport" class="size-3.5" />
          <Activity v-else class="size-3.5" />
          <span>1. Latência</span>
        </div>

        <div
          class="flex items-center justify-center gap-2 border-r px-3 py-2.5 transition-colors"
          :class="
            phase === 'download'
              ? 'bg-blue-500/10 font-semibold text-blue-600 dark:text-blue-400'
              : downloadResult
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground'
          "
        >
          <Loader2 v-if="phase === 'download'" class="size-3.5 animate-spin" />
          <CheckCircle2 v-else-if="downloadResult" class="size-3.5" />
          <ArrowDown v-else class="size-3.5" />
          <span>2. Download</span>
        </div>

        <div
          class="flex items-center justify-center gap-2 px-3 py-2.5 transition-colors"
          :class="
            phase === 'upload'
              ? 'bg-violet-500/10 font-semibold text-violet-600 dark:text-violet-400'
              : uploadResult
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground'
          "
        >
          <Loader2 v-if="phase === 'upload'" class="size-3.5 animate-spin" />
          <CheckCircle2 v-else-if="uploadResult" class="size-3.5" />
          <ArrowUp v-else class="size-3.5" />
          <span>3. Upload</span>
        </div>
      </div>

      <!-- Main Stage -->
      <div class="grid gap-8 p-6 md:p-8 lg:grid-cols-[1.05fr_1fr] lg:items-center">
        <!-- Left: Radial Gauge + Live Sparkline + CTA -->
        <div class="flex flex-col items-center">
          <SpeedGauge
            :phase="phase"
            :value="gaugeValue"
            :progress="gaugeProgress"
            :unit="gaugeUnit"
            :phase-label="gaugePhaseLabel"
            :subtitle="gaugeSubtitle"
          />

          <!-- Live Throughput Curve Sparkline -->
          <div class="mt-2 h-12 w-full max-w-[270px]">
            <svg
              v-if="sparklinePaths"
              viewBox="0 0 260 46"
              class="size-full overflow-visible"
              preserveAspectRatio="none"
            >
              <path :d="sparklinePaths.area" :fill="sparklineColor.fill" />
              <path
                :d="sparklinePaths.line"
                fill="none"
                :stroke="sparklineColor.stroke"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <p
              v-else
              class="flex h-full items-center justify-center text-center text-xs text-muted-foreground"
            >
              {{ statusText }}
            </p>
          </div>

          <!-- Primary Google-Style Action Controls -->
          <div class="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button
              v-if="!isRunning"
              type="button"
              size="lg"
              class="h-11 rounded-full bg-blue-600 px-7 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
              @click="startFullSpeedTest"
            >
              <RotateCcw v-if="phase === 'complete'" class="size-4" />
              <Play v-else class="size-4" />
              <span>{{ phase === 'complete' ? 'Testar Novamente' : 'Executar Teste de Velocidade' }}</span>
            </Button>

            <Button
              v-else
              type="button"
              size="lg"
              variant="outline"
              class="h-11 rounded-full border-rose-500/40 px-7 text-sm font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
              @click="stopTest"
            >
              <Square class="size-3.5 fill-current" />
              <span>Cancelar Teste</span>
            </Button>

            <Button
              v-if="!isRunning"
              type="button"
              variant="outline"
              size="lg"
              class="h-11 rounded-full px-5 text-xs font-medium"
              @click="runLatencyOnly"
            >
              <Zap class="size-3.5" />
              <span>Só Latência</span>
            </Button>
          </div>
        </div>

        <!-- Right: Google Speed Test Summary Readout -->
        <div class="space-y-5">
          <!-- Download & Upload Big Readouts -->
          <div class="grid grid-cols-2 gap-4">
            <div
              class="rounded-xl border p-5 transition-all"
              :class="
                phase === 'download'
                  ? 'border-blue-500/60 bg-blue-500/6 ring-2 ring-blue-500/15'
                  : 'bg-background/70'
              "
            >
              <div class="flex items-center justify-between">
                <span class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  <ArrowDown class="size-3.5" />
                  Download
                </span>
                <Loader2 v-if="phase === 'download'" class="size-3.5 animate-spin text-blue-500" />
              </div>

              <div class="mt-3 flex items-baseline gap-1.5">
                <span class="font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                  {{ currentDownloadMbps !== null ? currentDownloadMbps.toFixed(1) : '—' }}
                </span>
                <span class="text-xs font-medium text-muted-foreground">Mbps</span>
              </div>

              <p class="mt-2 font-mono text-[11px] text-muted-foreground">
                <template v-if="downloadResult">
                  {{ downloadResult.mbPerSec }} MB/s · {{ downloadResult.durationSec }}s
                </template>
                <template v-else-if="phase === 'download'">
                  Transferindo {{ Math.round(selectedProfile.downloadBytes / 1_000_000) }} MB...
                </template>
                <template v-else>
                  Aguardando teste
                </template>
              </p>
            </div>

            <div
              class="rounded-xl border p-5 transition-all"
              :class="
                phase === 'upload'
                  ? 'border-violet-500/60 bg-violet-500/6 ring-2 ring-violet-500/15'
                  : 'bg-background/70'
              "
            >
              <div class="flex items-center justify-between">
                <span class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                  <ArrowUp class="size-3.5" />
                  Upload
                </span>
                <Loader2 v-if="phase === 'upload'" class="size-3.5 animate-spin text-violet-500" />
              </div>

              <div class="mt-3 flex items-baseline gap-1.5">
                <span class="font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                  {{ currentUploadMbps !== null ? currentUploadMbps.toFixed(1) : '—' }}
                </span>
                <span class="text-xs font-medium text-muted-foreground">Mbps</span>
              </div>

              <p class="mt-2 font-mono text-[11px] text-muted-foreground">
                <template v-if="uploadResult">
                  {{ uploadResult.mbPerSec }} MB/s · {{ uploadResult.durationSec }}s
                </template>
                <template v-else-if="phase === 'upload'">
                  Enviando {{ Math.round(selectedProfile.uploadBytes / 1_000_000) }} MB...
                </template>
                <template v-else>
                  Aguardando teste
                </template>
              </p>
            </div>
          </div>

          <!-- Compact Latency / Jitter / Server Meta Row (Google Speed Test Footer Style) -->
          <div class="grid grid-cols-3 gap-3 rounded-xl border bg-muted/20 p-4 text-center sm:text-left">
            <div>
              <p class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Latência</p>
              <p class="mt-1 font-mono text-lg font-semibold tabular-nums">
                {{ liveAvgLatency !== null ? `${liveAvgLatency} ms` : '—' }}
              </p>
            </div>
            <div>
              <p class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Jitter</p>
              <p class="mt-1 font-mono text-lg font-semibold tabular-nums">
                {{ latencyReport?.jitterMs !== null && latencyReport?.jitterMs !== undefined ? `${latencyReport.jitterMs} ms` : '—' }}
              </p>
            </div>
            <div>
              <p class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Perda</p>
              <p
                class="mt-1 font-mono text-lg font-semibold tabular-nums"
                :class="
                  latencyReport && latencyReport.lossPercent > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : ''
                "
              >
                {{ latencyReport ? `${latencyReport.lossPercent}%` : '—' }}
              </p>
            </div>
          </div>

          <!-- Server Info Line -->
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span class="inline-flex items-center gap-1.5">
              <Server class="size-3.5" />
              <span>
                Ping TCP: <strong class="font-mono text-foreground">{{ host }}:{{ port || 443 }}</strong>
                · Banda: <strong class="font-mono text-foreground">speed.cloudflare.com</strong>
              </span>
            </span>
            <CopyButton v-if="copyableSummary" :text="copyableSummary" label="Copiar resumo" />
          </div>

          <!-- Error Alert -->
          <div
            v-if="errorMsg"
            class="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400"
          >
            <XCircle class="mt-0.5 size-4 shrink-0" />
            <span>{{ errorMsg }}</span>
          </div>

          <!-- Google-Style Qualitative Verdict Box -->
          <div
            v-if="verdict"
            class="rounded-xl border p-4 transition-all"
            :class="{
              'border-emerald-500/30 bg-emerald-500/7': verdict.tone === 'success',
              'border-amber-500/30 bg-amber-500/7': verdict.tone === 'warning',
              'border-rose-500/30 bg-rose-500/7': verdict.tone === 'error',
            }"
          >
            <div class="flex items-start gap-3">
              <div
                class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg"
                :class="{
                  'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400': verdict.tone === 'success',
                  'bg-amber-500/15 text-amber-600 dark:text-amber-400': verdict.tone === 'warning',
                  'bg-rose-500/15 text-rose-600 dark:text-rose-400': verdict.tone === 'error',
                }"
              >
                <Wifi v-if="verdict.tone === 'success'" class="size-4" />
                <AlertTriangle v-else class="size-4" />
              </div>
              <div class="min-w-0 flex-1">
                <h3 class="text-sm font-semibold tracking-tight text-foreground">
                  {{ verdict.headline }}
                </h3>
                <p class="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {{ verdict.description }}
                </p>

                <div class="mt-3 flex flex-wrap gap-2">
                  <span
                    v-for="cap in verdict.capabilities"
                    :key="cap.label"
                    class="inline-flex items-center gap-1.5 rounded-full border bg-background/80 px-2.5 py-0.5 text-[11px] font-medium"
                  >
                    <span
                      class="size-1.5 rounded-full"
                      :class="{
                        'bg-emerald-500': cap.status === 'good',
                        'bg-amber-500': cap.status === 'ok',
                        'bg-rose-500': cap.status === 'poor',
                      }"
                    />
                    <span>{{ cap.label }}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Detailed Latency & Ping Samples Section -->
    <template v-if="displayedSamples.length > 0">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Latência Média"
          :value="liveAvgLatency !== null ? `${liveAvgLatency} ms` : '—'"
          :subtext="`${host}:${port || 443}`"
          :tone="
            liveAvgLatency === null
              ? 'error'
              : liveAvgLatency <= 45
                ? 'success'
                : liveAvgLatency <= 100
                  ? 'warning'
                  : 'error'
          "
        />
        <MetricCard
          label="Mín / Máx"
          :value="
            latencyReport && latencyReport.minMs !== null && latencyReport.maxMs !== null
              ? `${latencyReport.minMs} / ${latencyReport.maxMs} ms`
              : '—'
          "
          subtext="Variação total entre pacotes"
        />
        <MetricCard
          label="Jitter"
          :value="
            latencyReport && latencyReport.jitterMs !== null ? `${latencyReport.jitterMs} ms` : '—'
          "
          subtext="Estabilidade entre amostras"
          :tone="
            !latencyReport || latencyReport.jitterMs === null
              ? 'default'
              : latencyReport.jitterMs <= 10
                ? 'success'
                : latencyReport.jitterMs <= 25
                  ? 'warning'
                  : 'error'
          "
        />
        <MetricCard
          label="Perda de Pacotes"
          :value="latencyReport ? `${latencyReport.lossPercent}%` : '—'"
          :subtext="
            latencyReport
              ? `${latencyReport.received} de ${latencyReport.sent} recebidos`
              : `${liveSamples.length} amostras coletadas`
          "
          :tone="
            !latencyReport
              ? 'default'
              : latencyReport.lossPercent === 0
                ? 'success'
                : latencyReport.lossPercent < 20
                  ? 'warning'
                  : 'error'
          "
        />
      </div>

      <!-- Visual Ping Samples Bar Chart -->
      <section class="rounded-xl border bg-card p-5 shadow-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold tracking-tight">Amostras de Latência TCP (Ping)</h3>
            <p class="text-xs text-muted-foreground">
              Tempo de handshake TCP por tentativa em <span class="font-mono">{{ host }}:{{ port || 443 }}</span>
            </p>
          </div>
          <div class="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span class="inline-flex items-center gap-1">
              <span class="size-2 rounded-full bg-emerald-500" /> ≤ 40ms
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="size-2 rounded-full bg-amber-500" /> 41–100ms
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="size-2 rounded-full bg-rose-500" /> &gt; 100ms / erro
            </span>
          </div>
        </div>

        <div class="mt-5 flex h-40 items-end gap-2 rounded-lg border bg-muted/15 px-4 pt-6 pb-3">
          <div
            v-for="sample in displayedSamples"
            :key="sample.seq"
            class="group relative flex h-full flex-1 flex-col items-center justify-end gap-1.5"
            :title="sample.latencyMs !== null ? `#${sample.seq}: ${sample.latencyMs} ms` : `#${sample.seq}: ${sample.error ?? 'Falha'}`"
          >
            <span class="font-mono text-[10px] font-medium text-muted-foreground">
              {{ sample.latencyMs !== null ? `${sample.latencyMs}` : 'ERR' }}
            </span>
            <div class="flex h-full w-full max-w-10 items-end">
              <div
                class="w-full rounded-t-md transition-all duration-300 group-hover:opacity-85"
                :class="sampleBarTone(sample)"
                :style="{ height: `${barHeightPercent(sample.latencyMs)}%` }"
              />
            </div>
            <span class="font-mono text-[10px] text-muted-foreground/80">#{{ sample.seq }}</span>
          </div>
        </div>
      </section>
    </template>

    <!-- Session Comparison History -->
    <section v-if="sessionRuns.length > 0" class="rounded-xl border bg-card p-5 shadow-xs">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold tracking-tight">Comparativo desta Sessão</h3>
          <p class="text-xs text-muted-foreground">Resultados recentes executados nesta aba</p>
        </div>
        <span class="font-mono text-xs text-muted-foreground">{{ sessionRuns.length }} teste(s)</span>
      </div>

      <div class="mt-3 overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th class="py-2 pr-4 font-medium">Horário</th>
              <th class="py-2 pr-4 font-medium">Host TCP</th>
              <th class="py-2 pr-4 font-medium">Download</th>
              <th class="py-2 pr-4 font-medium">Upload</th>
              <th class="py-2 pr-4 font-medium">Latência</th>
              <th class="py-2 pr-4 font-medium">Jitter</th>
              <th class="py-2 font-medium">Perda</th>
            </tr>
          </thead>
          <tbody class="divide-y font-mono">
            <tr v-for="run in sessionRuns" :key="run.timestamp" class="hover:bg-muted/25">
              <td class="py-2.5 pr-4 text-muted-foreground">{{ formatRunTime(run.timestamp) }}</td>
              <td class="py-2.5 pr-4">{{ run.host }}:{{ run.port }}</td>
              <td class="py-2.5 pr-4 font-semibold text-blue-600 dark:text-blue-400">
                {{ run.download.mbps }} Mbps
              </td>
              <td class="py-2.5 pr-4 font-semibold text-violet-600 dark:text-violet-400">
                {{ run.upload.mbps }} Mbps
              </td>
              <td class="py-2.5 pr-4">{{ run.latency.avgMs ?? '—' }} ms</td>
              <td class="py-2.5 pr-4">{{ run.latency.jitterMs ?? '—' }} ms</td>
              <td
                class="py-2.5"
                :class="run.latency.lossPercent > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'"
              >
                {{ run.latency.lossPercent }}%
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Raw JSON Inspector -->
    <JsonViewer v-if="fullResult || latencyReport" :data="fullResult ?? latencyReport" />
  </AppLayout>
</template>
