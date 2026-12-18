export interface DnsAddress {
  address: string
  family: number
}

export interface DnsLookupResult {
  success: boolean
  host: string
  addresses: DnsAddress[]
  ms: number
  errorCode?: string
}

export interface DnsMxRecord {
  exchange: string
  priority: number
}

export interface DnsInspectResult {
  success: boolean
  host: string
  ipv4: string[]
  ipv6: string[]
  mx: DnsMxRecord[]
  ms: number
  errors?: {
    ipv4?: string
    ipv6?: string
    mx?: string
  }
}

export interface TcpResult {
  host: string
  port: number | string
  ok: boolean
  remoteAddress?: string
  localAddress?: string
  ms: number
  error?: string
}

export interface TcpBatchResult {
  host: string
  timeoutMs: number
  totalPorts: number
  openPorts: number
  results: TcpResult[]
}

export interface HttpCheckResult {
  ok: boolean
  url: string
  method: string
  status: number | null
  statusText: string | null
  location: string | null
  server: string | null
  contentType: string | null
  bytes: number
  ttfbMs: number
  totalMs: number
  error?: string
}

export interface TlsCheckResult {
  ok: boolean
  host: string
  port: number
  autorizado: boolean
  erroValidacao: string | null
  protocolo: string | null
  cifra: string | null
  sujeito: string | null
  emissor: string | null
  nomesAlternativos: string[]
  validoDe: string | null
  expiraEm: string | null
  diasRestantes: number | null
  ms: number
  error?: string
}

export interface TncResult {
  computerName: string
  remoteAddresses: string[]
  dnsSuccess: boolean
  dnsError?: string
  dnsTimeMs: number
  remotePort: number
  sourceAddress: string | null
  tcpTestSucceeded: boolean
  tcpError?: string
  tcpConnectTimeMs: number
  pingRequested: boolean
  pingSucceeded?: boolean
  pingOutput?: string
  pingMs?: number | null
}

export interface FullAuditResult {
  host: string
  port: number
  timestamp: string
  tnc: TncResult
  dnsInspect: DnsInspectResult
  tls: TlsCheckResult
  http: HttpCheckResult
}

export interface MonitorTargetInput {
  id?: string
  label?: string
  host: string
  port: number
}

export interface MonitorTargetStatus {
  id?: string
  label: string
  host: string
  port: number
  ok: boolean
  remoteAddress: string | null
  dnsTimeMs: number
  tcpConnectTimeMs: number
  error?: string
  checkedAt: string
}

export interface MonitorBatchResult {
  total: number
  online: number
  offline: number
  avgTcpMs: number | null
  checkedAt: string
  items: MonitorTargetStatus[]
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const text = await res.text()
  let parsed: unknown
  try {
    parsed = text ? JSON.parse(text) : {}
  } catch {
    throw new Error(`Resposta inválida do servidor (HTTP ${res.status})`)
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed === 'object' && parsed !== null && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : `Erro HTTP ${res.status}`
    throw new Error(errMsg)
  }

  return parsed as T
}

export const networkApi = {
  health() {
    return requestJson<{ ok: boolean; service: string; timestamp: string }>('/api/health')
  },

  dnsLookup(host: string, family: 0 | 4 | 6 = 0) {
    const params = new URLSearchParams({ host, family: String(family) })
    return requestJson<DnsLookupResult>(`/api/dns/lookup?${params}`)
  },

  dnsInspect(host: string) {
    const params = new URLSearchParams({ host })
    return requestJson<DnsInspectResult>(`/api/dns/inspect?${params}`)
  },

  tcpCheck(host: string, ports: string, timeout: number = 3000) {
    const params = new URLSearchParams({ host, ports, timeout: String(timeout) })
    return requestJson<TcpBatchResult>(`/api/tcp?${params}`)
  },

  httpCheck(url: string, method: string = 'GET', data?: unknown) {
    return requestJson<HttpCheckResult>('/api/http', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, method, ...(data !== undefined ? { data } : {}) }),
    })
  },

  tlsCheck(host: string, port: number = 443, timeout: number = 5000) {
    const params = new URLSearchParams({ host, port: String(port), timeout: String(timeout) })
    return requestJson<TlsCheckResult>(`/api/tls?${params}`)
  },

  tncCheck(host: string, port: number = 443, ping: boolean = false) {
    const params = new URLSearchParams({ host, port: String(port), ping: String(ping) })
    return requestJson<TncResult>(`/api/tnc?${params}`)
  },

  fullAudit(host: string, port: number = 443, ping: boolean = true) {
    const params = new URLSearchParams({ host, port: String(port), ping: String(ping) })
    return requestJson<FullAuditResult>(`/api/audit?${params}`)
  },

  monitorTargets(targets: MonitorTargetInput[]) {
    return requestJson<MonitorBatchResult>('/api/monitor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targets }),
    })
  },
}
