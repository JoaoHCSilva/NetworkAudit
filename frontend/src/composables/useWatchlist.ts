import { ref } from 'vue'

export interface WatchlistTarget {
  id: string
  label: string
  host: string
  port: number
}

const STORAGE_KEY = 'auditnetwork:watchlist:v1'

const DEFAULT_TARGETS: WatchlistTarget[] = [
  { id: 'default-google', label: 'Google BR (HTTPS)', host: 'google.com.br', port: 443 },
  { id: 'default-cloudflare', label: 'Cloudflare Edge', host: 'cloudflare.com', port: 443 },
  { id: 'default-dns-1111', label: 'Cloudflare DNS', host: '1.1.1.1', port: 53 },
  { id: 'default-github', label: 'GitHub', host: 'github.com', port: 443 },
]

function loadWatchlist(): WatchlistTarget[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return [...DEFAULT_TARGETS]
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
    }
    return [...DEFAULT_TARGETS]
  } catch {
    return [...DEFAULT_TARGETS]
  }
}

const targets = ref<WatchlistTarget[]>(loadWatchlist())

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(targets.value))
  } catch {
    // ignore storage errors
  }
}

export function useWatchlist() {
  function addTarget(input: { label?: string; host: string; port: number }) {
    const cleanHost = input.host.trim().replace(/^https?:\/\//i, '').split('/')[0] ?? ''
    if (!cleanHost) return null
    const cleanPort = Number.isInteger(input.port) && input.port >= 1 && input.port <= 65535 ? input.port : 443
    const item: WatchlistTarget = {
      id: `target-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: input.label?.trim() || `${cleanHost}:${cleanPort}`,
      host: cleanHost,
      port: cleanPort,
    }
    targets.value = [...targets.value, item]
    persist()
    return item
  }

  function removeTarget(id: string) {
    targets.value = targets.value.filter((t) => t.id !== id)
    persist()
  }

  function resetDefaults() {
    targets.value = [...DEFAULT_TARGETS]
    persist()
  }

  return {
    targets,
    addTarget,
    removeTarget,
    resetDefaults,
  }
}
