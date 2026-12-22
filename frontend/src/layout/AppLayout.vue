<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  Activity,
  ArrowLeftRight,
  Cable,
  Gauge,
  Globe,
  History,
  LayoutDashboard,
  Moon,
  Network,
  ShieldCheck,
  Sun,
  Terminal,
  Trash2,
} from '@lucide/vue'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/composables/useTheme'
import { useAuditHistory, type AuditHistoryEntry, type AuditToolId } from '@/composables/useAuditHistory'
import { networkApi } from '@/services/networkApi'

const route = useRoute()
const router = useRouter()
const { theme, toggleTheme } = useTheme()
const { history, clearHistory } = useAuditHistory()

const apiOnline = ref<'checking' | 'online' | 'offline'>('checking')

const navItems = [
  {
    title: 'Início (Monitor)',
    to: '/',
    icon: LayoutDashboard,
    description: 'Painel de acompanhamento em tempo real',
  },
  {
    title: 'Auditoria 360°',
    to: '/audit',
    icon: Activity,
    description: 'Diagnóstico completo',
  },
  {
    title: 'Velocidade & Latência',
    to: '/speedtest',
    icon: Gauge,
    description: 'Speed test: Ping, Jitter, Download e Upload',
  },
  {
    title: 'Test-NetConnection',
    to: '/tnc',
    icon: Terminal,
    description: 'DNS + TCP + Ping',
  },
  {
    title: 'DNS Lookup & MX',
    to: '/dns',
    icon: Globe,
    description: 'A, AAAA e servidores MX',
  },
  {
    title: 'Portas TCP',
    to: '/tcp',
    icon: Cable,
    description: 'Teste de conectividade TCP',
  },
  {
    title: 'Inspeção HTTP',
    to: '/http',
    icon: ArrowLeftRight,
    description: 'Status, TTFB e headers',
  },
  {
    title: 'Certificado TLS',
    to: '/tls',
    icon: ShieldCheck,
    description: 'SSL, validade e SANs',
  },
]

const currentNav = computed(
  () => navItems.find((item) => item.to === route.path) ?? navItems[0],
)

const toolRouteMap: Record<AuditToolId, string> = {
  audit: '/audit',
  tnc: '/tnc',
  dns: '/dns',
  tcp: '/tcp',
  http: '/http',
  tls: '/tls',
  speedtest: '/speedtest',
}

function replayEntry(entry: AuditHistoryEntry) {
  const path = toolRouteMap[entry.tool]
  const query: Record<string, string> = { target: entry.target, autorun: '1' }
  if (entry.port !== undefined && entry.port !== '') {
    query.port = String(entry.port)
  }
  router.push({ path, query })
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

onMounted(async () => {
  try {
    await networkApi.health()
    apiOnline.value = 'online'
  } catch {
    apiOnline.value = 'offline'
  }
})
</script>

<template>
  <SidebarProvider>
    <Sidebar>
      <SidebarHeader class="border-b border-sidebar-border px-3 py-3">
        <RouterLink to="/" class="flex items-center gap-2.5 px-1">
          <div class="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <Network class="size-4" />
          </div>
          <div class="flex flex-col leading-tight">
            <span class="text-sm font-semibold tracking-tight">AuditNetwork</span>
            <span class="text-[11px] text-muted-foreground">NetOps Workbench</span>
          </div>
        </RouterLink>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Ferramentas de Rede</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem v-for="item in navItems" :key="item.to">
                <SidebarMenuButton as-child :is-active="route.path === item.to">
                  <RouterLink :to="item.to">
                    <component :is="item.icon" />
                    <span>{{ item.title }}</span>
                  </RouterLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator v-if="history.length > 0" />

        <SidebarGroup v-if="history.length > 0">
          <SidebarGroupLabel class="flex items-center gap-1.5">
            <History class="size-3.5" />
            <span>Recentes</span>
          </SidebarGroupLabel>
          <SidebarGroupAction title="Limpar histórico" @click="clearHistory">
            <Trash2 class="size-3.5" />
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem v-for="entry in history.slice(0, 8)" :key="entry.id">
                <SidebarMenuButton
                  size="sm"
                  class="h-auto py-1.5"
                  :title="`${entry.tool.toUpperCase()} — ${entry.target} (${entry.summary})`"
                  @click="replayEntry(entry)"
                >
                  <span
                    class="size-2 shrink-0 rounded-full"
                    :class="entry.ok ? 'bg-emerald-500' : 'bg-rose-500'"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-mono text-xs">{{ entry.target }}</p>
                    <p class="truncate text-[10px] text-muted-foreground">
                      {{ entry.tool.toUpperCase() }} · {{ formatTime(entry.timestamp) }}
                    </p>
                  </div>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter class="border-t border-sidebar-border px-3 py-2.5">
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <div class="flex items-center gap-2">
            <span
              class="size-2 rounded-full"
              :class="{
                'bg-emerald-500': apiOnline === 'online',
                'bg-rose-500': apiOnline === 'offline',
                'bg-amber-500 animate-pulse': apiOnline === 'checking',
              }"
            />
            <span>
              {{ apiOnline === 'online' ? 'API Conectada' : apiOnline === 'offline' ? 'API Offline' : 'Verificando...' }}
            </span>
          </div>
          <span class="font-mono text-[10px] opacity-70">v1.0</span>
        </div>
      </SidebarFooter>
    </Sidebar>

    <SidebarInset>
      <header class="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/85 px-4 backdrop-blur-sm">
        <div class="flex items-center gap-3 min-w-0">
          <SidebarTrigger class="-ml-1" />
          <div class="h-4 w-px bg-border" />
          <div class="min-w-0">
            <h1 class="truncate text-sm font-semibold leading-tight">
              {{ currentNav?.title }}
            </h1>
            <p class="truncate text-xs text-muted-foreground hidden sm:block">
              {{ currentNav?.description }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            type="button"
            :title="theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'"
            @click="toggleTheme"
          >
            <Sun v-if="theme === 'dark'" class="size-4" />
            <Moon v-else class="size-4" />
          </Button>
        </div>
      </header>

      <main class="flex-1 p-4 md:p-6">
        <div class="mx-auto w-full max-w-6xl space-y-6">
          <slot />
        </div>
      </main>
    </SidebarInset>
  </SidebarProvider>
</template>
