import { ref } from 'vue'

export type AuditToolId = 'audit' | 'tnc' | 'dns' | 'tcp' | 'http' | 'tls' | 'speedtest'

export interface AuditHistoryEntry {
  id: string
  tool: AuditToolId
  target: string
  port?: string | number
  ok: boolean
  summary: string
  timestamp: string
}

const STORAGE_KEY = 'auditnetwork:history:v1'
const MAX_ENTRIES = 15

function loadInitial(): AuditHistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.slice(0, MAX_ENTRIES) : []
  } catch {
    return []
  }
}

const history = ref<AuditHistoryEntry[]>(loadInitial())

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history.value))
  } catch {
    // ignore storage quota errors
  }
}

export function useAuditHistory() {
  function addEntry(entry: Omit<AuditHistoryEntry, 'id' | 'timestamp'>) {
    const newEntry: AuditHistoryEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    }
    history.value = [newEntry, ...history.value].slice(0, MAX_ENTRIES)
    persist()
  }

  function clearHistory() {
    history.value = []
    persist()
  }

  return {
    history,
    addEntry,
    clearHistory,
  }
}
