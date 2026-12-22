<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Activity, CheckCircle2, Gauge } from '@lucide/vue'
import type { SpeedTestPhase } from '@/services/networkApi'

const props = withDefaults(
  defineProps<{
    phase: SpeedTestPhase
    value: number
    progress?: number
    unit?: string
    subtitle?: string
    phaseLabel?: string
  }>(),
  {
    progress: 0,
    unit: 'Mbps',
    subtitle: '',
    phaseLabel: '',
  },
)

// Non-linear scale stops matching classic speed tests (evenly spaced along the 240° arc)
const SCALE_STOPS = [0, 5, 10, 25, 50, 100, 250, 500, 1000]
const SCALE_LABELS = ['0', '5', '10', '25', '50', '100', '250', '500', '1G']

const CX = 160
const CY = 152
const RADIUS = 114
const START_ANGLE = 150 // degrees (bottom-left)
const SWEEP_ANGLE = 240 // degrees clockwise

function speedToRatio(mbps: number): number {
  if (!Number.isFinite(mbps) || mbps <= 0) return 0
  const maxStop = SCALE_STOPS[SCALE_STOPS.length - 1] ?? 1000
  if (mbps >= maxStop) return 1

  const segments = SCALE_STOPS.length - 1
  for (let i = 0; i < segments; i++) {
    const low = SCALE_STOPS[i] ?? 0
    const high = SCALE_STOPS[i + 1] ?? maxStop
    if (mbps <= high) {
      const local = (mbps - low) / (high - low)
      return (i + local) / segments
    }
  }
  return 1
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  }
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const clampedSweep = Math.max(0.01, endAngle - startAngle)
  const start = polarToCartesian(cx, cy, r, startAngle)
  const end = polarToCartesian(cx, cy, r, startAngle + clampedSweep)
  const largeArc = clampedSweep > 180 ? 1 : 0
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

const targetRatio = computed(() => {
  if (props.phase === 'idle') return 0
  if (props.phase === 'latency') return Math.min(Math.max(props.progress, 0.04), 1)
  return speedToRatio(props.value)
})

const animatedRatio = ref(0)
const animatedValue = ref(0)
let rafId: number | null = null

function animateTowards() {
  const ratioDiff = targetRatio.value - animatedRatio.value
  const valueDiff = props.value - animatedValue.value

  if (Math.abs(ratioDiff) < 0.0015 && Math.abs(valueDiff) < 0.05) {
    animatedRatio.value = targetRatio.value
    animatedValue.value = props.value
    rafId = null
    return
  }

  animatedRatio.value += ratioDiff * 0.16
  animatedValue.value += valueDiff * 0.18
  rafId = requestAnimationFrame(animateTowards)
}

watch(
  [targetRatio, () => props.value],
  () => {
    if (rafId === null) {
      rafId = requestAnimationFrame(animateTowards)
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  if (rafId !== null) cancelAnimationFrame(rafId)
})

const trackPath = computed(() => describeArc(CX, CY, RADIUS, START_ANGLE, START_ANGLE + SWEEP_ANGLE))

const activeEndAngle = computed(() => START_ANGLE + Math.max(0, Math.min(animatedRatio.value, 1)) * SWEEP_ANGLE)

const activePath = computed(() => {
  if (animatedRatio.value <= 0.002) return ''
  return describeArc(CX, CY, RADIUS, START_ANGLE, activeEndAngle.value)
})

const tipPoint = computed(() => polarToCartesian(CX, CY, RADIUS, activeEndAngle.value))

const ticks = computed(() => {
  const count = SCALE_STOPS.length
  return SCALE_STOPS.map((stop, idx) => {
    const ratio = idx / (count - 1)
    const angle = START_ANGLE + ratio * SWEEP_ANGLE
    const inner = polarToCartesian(CX, CY, RADIUS - 13, angle)
    const outer = polarToCartesian(CX, CY, RADIUS - 6, angle)
    const labelPos = polarToCartesian(CX, CY, RADIUS - 26, angle)
    const active = animatedRatio.value >= ratio - 0.01 && props.phase !== 'idle'
    return {
      stop,
      label: SCALE_LABELS[idx] ?? String(stop),
      inner,
      outer,
      labelPos,
      active,
    }
  })
})

const palette = computed(() => {
  switch (props.phase) {
    case 'download':
      return {
        start: '#38bdf8',
        end: '#2563eb',
        glow: 'rgba(37, 99, 235, 0.35)',
        textClass: 'text-blue-600 dark:text-blue-400',
        badgeClass: 'bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/25',
      }
    case 'upload':
      return {
        start: '#a78bfa',
        end: '#7c3aed',
        glow: 'rgba(124, 58, 237, 0.35)',
        textClass: 'text-violet-600 dark:text-violet-400',
        badgeClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-400 border-violet-500/25',
      }
    case 'latency':
      return {
        start: '#fbbf24',
        end: '#f59e0b',
        glow: 'rgba(245, 158, 11, 0.32)',
        textClass: 'text-amber-600 dark:text-amber-400',
        badgeClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25',
      }
    case 'complete':
      return {
        start: '#34d399',
        end: '#059669',
        glow: 'rgba(5, 150, 105, 0.32)',
        textClass: 'text-emerald-600 dark:text-emerald-400',
        badgeClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
      }
    case 'error':
      return {
        start: '#fb7185',
        end: '#e11d48',
        glow: 'rgba(225, 29, 72, 0.32)',
        textClass: 'text-rose-600 dark:text-rose-400',
        badgeClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25',
      }
    default:
      return {
        start: '#60a5fa',
        end: '#2563eb',
        glow: 'rgba(37, 99, 235, 0.25)',
        textClass: 'text-muted-foreground',
        badgeClass: 'bg-muted text-muted-foreground border-border',
      }
  }
})

const formattedValue = computed(() => {
  if (props.phase === 'idle') return '0.0'
  const val = animatedValue.value
  if (val >= 100) return val.toFixed(1)
  if (val >= 10) return val.toFixed(1)
  return val.toFixed(2)
})

const phaseIcon = computed(() => {
  switch (props.phase) {
    case 'download':
      return ArrowDown
    case 'upload':
      return ArrowUp
    case 'latency':
      return Activity
    case 'complete':
      return CheckCircle2
    default:
      return Gauge
  }
})

const defaultPhaseLabel = computed(() => {
  switch (props.phase) {
    case 'latency':
      return 'Latência'
    case 'download':
      return 'Download'
    case 'upload':
      return 'Upload'
    case 'complete':
      return 'Concluído'
    case 'error':
      return 'Falha'
    default:
      return 'Pronto'
  }
})
</script>

<template>
  <div class="relative mx-auto flex w-full max-w-[340px] flex-col items-center select-none">
    <svg
      viewBox="0 0 320 232"
      class="w-full overflow-visible"
      role="img"
      :aria-label="`Medidor de velocidade: ${formattedValue} ${unit}`"
    >
      <defs>
        <linearGradient id="speedGaugeGrad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" :stop-color="palette.start" />
          <stop offset="100%" :stop-color="palette.end" />
        </linearGradient>
        <filter id="speedGaugeGlow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" :flood-color="palette.glow" />
        </filter>
      </defs>

      <!-- Background track arc -->
      <path
        :d="trackPath"
        fill="none"
        stroke="currentColor"
        stroke-width="14"
        stroke-linecap="round"
        class="text-muted/75 dark:text-muted/50"
      />

      <!-- Scale ticks & labels (hidden during latency progress mode) -->
      <g v-if="phase !== 'latency'">
        <g v-for="tick in ticks" :key="tick.stop">
          <line
            :x1="tick.inner.x"
            :y1="tick.inner.y"
            :x2="tick.outer.x"
            :y2="tick.outer.y"
            stroke="currentColor"
            :stroke-width="tick.active ? 2 : 1.5"
            stroke-linecap="round"
            :class="tick.active ? palette.textClass : 'text-muted-foreground/45'"
          />
          <text
            :x="tick.labelPos.x"
            :y="tick.labelPos.y"
            text-anchor="middle"
            dominant-baseline="middle"
            class="fill-muted-foreground font-mono text-[9.5px] font-medium"
          >
            {{ tick.label }}
          </text>
        </g>
      </g>

      <!-- Active gradient arc -->
      <path
        v-if="activePath"
        :d="activePath"
        fill="none"
        stroke="url(#speedGaugeGrad)"
        stroke-width="14"
        stroke-linecap="round"
        filter="url(#speedGaugeGlow)"
      />

      <!-- Glowing tip indicator -->
      <g v-if="activePath && phase !== 'idle'">
        <circle
          :cx="tipPoint.x"
          :cy="tipPoint.y"
          r="9"
          :fill="palette.end"
          opacity="0.22"
        />
        <circle
          :cx="tipPoint.x"
          :cy="tipPoint.y"
          r="5"
          :fill="palette.end"
          stroke="var(--card)"
          stroke-width="2"
        />
      </g>
    </svg>

    <!-- Center numeric readout overlay -->
    <div class="pointer-events-none absolute inset-x-0 top-[56%] flex -translate-y-1/2 flex-col items-center text-center">
      <span
        class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase transition-colors"
        :class="palette.badgeClass"
      >
        <component
          :is="phaseIcon"
          class="size-3"
          :class="{ 'animate-pulse': phase === 'latency' || phase === 'download' || phase === 'upload' }"
        />
        <span>{{ phaseLabel || defaultPhaseLabel }}</span>
      </span>

      <div class="mt-2 flex items-baseline justify-center gap-1.5">
        <span
          class="font-mono text-5xl font-bold tracking-tight tabular-nums transition-colors"
          :class="phase === 'idle' ? 'text-muted-foreground/60' : 'text-foreground'"
        >
          {{ formattedValue }}
        </span>
      </div>

      <span class="mt-0.5 text-sm font-medium text-muted-foreground">
        {{ unit }}
      </span>

      <span
        v-if="subtitle"
        class="mt-1.5 max-w-[190px] truncate font-mono text-[11px] text-muted-foreground/90"
      >
        {{ subtitle }}
      </span>
    </div>
  </div>
</template>
