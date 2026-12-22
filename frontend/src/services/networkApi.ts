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

export interface PingSample {
  seq: number
  latencyMs: number | null
  error?: string
}

export interface LatencyReport {
  host: string
  port: number
  sent: number
  received: number
  lossPercent: number
  minMs: number | null
  maxMs: number | null
  avgMs: number | null
  jitterMs: number | null
  samples: PingSample[]
}

export interface SpeedResult {
  bytesTransferred: number
  durationSec: number
  mbps: number
  mbPerSec: number
}

export interface SpeedProgressSample {
  phase: 'download' | 'upload'
  bytesTransferred: number
  totalBytes: number
  progress: number
  elapsedSec: number
  mbps: number
  instantMbps: number
}

export interface SpeedTestResult {
  host: string
  port: number
  timestamp: string
  latency: LatencyReport
  download: SpeedResult
  upload: SpeedResult
}

export type SpeedTestPhase = 'idle' | 'latency' | 'download' | 'upload' | 'complete' | 'error'

export interface SpeedTestStreamParams {
  host?: string
  port?: number
  attempts?: number
  interval?: number
  downloadBytes?: number
  uploadBytes?: number
}

export interface SpeedTestStreamHandlers {
  onPhase?: (payload: { phase: Exclude<SpeedTestPhase, 'idle' | 'error'>; label: string }) => void
  onLatencySample?: (payload: { sample: PingSample; index: number; total: number }) => void
  onLatencyDone?: (report: LatencyReport) => void
  onSpeedProgress?: (sample: SpeedProgressSample) => void
  onDownloadDone?: (result: SpeedResult) => void
  onUploadDone?: (result: SpeedResult) => void
  onComplete?: (result: SpeedTestResult) => void
  onError?: (message: string) => void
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

  latencyCheck(host: string = 'google.com.br', port: number = 443, attempts: number = 8, interval: number = 250) {
    const params = new URLSearchParams({
      host,
      port: String(port),
      attempts: String(attempts),
      interval: String(interval),
    })
    return requestJson<LatencyReport>(`/api/latency?${params}`)
  },

  speedDownload(bytes: number = 25_000_000) {
    const params = new URLSearchParams({ bytes: String(bytes) })
    return requestJson<SpeedResult>(`/api/speed/download?${params}`)
  },

  speedUpload(bytes: number = 10_000_000) {
    return requestJson<SpeedResult>('/api/speed/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bytes }),
    })
  },

  streamSpeedTest(params: SpeedTestStreamParams, handlers: SpeedTestStreamHandlers) {
    const query = new URLSearchParams()
    if (params.host) query.set('host', params.host)
    if (params.port !== undefined) query.set('port', String(params.port))
    if (params.attempts !== undefined) query.set('attempts', String(params.attempts))
    if (params.interval !== undefined) query.set('interval', String(params.interval))
    if (params.downloadBytes !== undefined) query.set('downloadBytes', String(params.downloadBytes))
    if (params.uploadBytes !== undefined) query.set('uploadBytes', String(params.uploadBytes))

    const source = new EventSource(`/api/speedtest/stream?${query.toString()}`)
    let finished = false

    const parseJson = <T,>(raw: string): T | null => {
      try {
        return JSON.parse(raw) as T
      } catch {
        return null
      }
    }

    source.addEventListener('phase', (e) => {
      const data = parseJson<{ phase: Exclude<SpeedTestPhase, 'idle' | 'error'>; label: string }>((e as MessageEvent).data)
      if (data) handlers.onPhase?.(data)
    })

    source.addEventListener('latency_sample', (e) => {
      const data = parseJson<{ sample: PingSample; index: number; total: number }>((e as MessageEvent).data)
      if (data) handlers.onLatencySample?.(data)
    })

    source.addEventListener('latency_done', (e) => {
      const data = parseJson<LatencyReport>((e as MessageEvent).data)
      if (data) handlers.onLatencyDone?.(data)
    })

    source.addEventListener('speed_progress', (e) => {
      const data = parseJson<SpeedProgressSample>((e as MessageEvent).data)
      if (data) handlers.onSpeedProgress?.(data)
    })

    source.addEventListener('download_done', (e) => {
      const data = parseJson<SpeedResult>((e as MessageEvent).data)
      if (data) handlers.onDownloadDone?.(data)
    })

    source.addEventListener('upload_done', (e) => {
      const data = parseJson<SpeedResult>((e as MessageEvent).data)
      if (data) handlers.onUploadDone?.(data)
    })

    source.addEventListener('complete', (e) => {
      finished = true
      const data = parseJson<SpeedTestResult>((e as MessageEvent).data)
      source.close()
      if (data) handlers.onComplete?.(data)
    })

    source.addEventListener('error', (e) => {
      if (finished) return
      const msgEvent = e as MessageEvent
      if (typeof msgEvent.data === 'string' && msgEvent.data) {
        const parsed = parseJson<{ message?: string }>(msgEvent.data)
        finished = true
        source.close()
        handlers.onError?.(parsed?.message ?? 'Erro durante o teste de velocidade.')
        return
      }
      if (source.readyState === EventSource.CLOSED || source.readyState === EventSource.CONNECTING) {
        finished = true
        source.close()
        handlers.onError?.('Conexão com o servidor interrompida durante o teste.')
      }
    })

    return {
      close() {
        finished = true
        source.close()
      },
    }
  },
}
