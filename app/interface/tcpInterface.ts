export interface DnsAddress {
    address: string;
    family: number;
}

export interface DnsLookupResult {
    success: boolean;
    host: string;
    addresses: DnsAddress[];
    ms: number;
    errorCode?: string;
}

export interface DnsMxRecord {
    exchange: string;
    priority: number;
}

export interface DnsInspectResult {
    success: boolean;
    host: string;
    ipv4: string[];
    ipv6: string[];
    mx: DnsMxRecord[];
    ms: number;
    errors?: {
        ipv4?: string;
        ipv6?: string;
        mx?: string;
    };
}

export interface TcpResult {
    host: string;
    port: number | string;
    ok: boolean;
    remoteAddress?: string;
    localAddress?: string;
    ms: number;
    error?: string;
}

export interface HttpCheckInterface {
    ok: boolean;
    url: string;
    method: string;
    status: number | null;
    statusText: string | null;
    location: string | null;
    server: string | null;
    contentType: string | null;
    bytes: number;
    ttfbMs: number;
    totalMs: number;
    error?: string;
}

export interface TlsCheckResult {
    ok: boolean;
    host: string;
    port: number;
    autorizado: boolean;
    erroValidacao: string | null;
    protocolo: string | null;
    cifra: string | null;
    sujeito: string | null;
    emissor: string | null;
    nomesAlternativos: string[];
    validoDe: string | null;
    expiraEm: string | null;
    diasRestantes: number | null;
    ms: number;
    error?: string;
}

export interface TncResult {
    computerName: string;
    remoteAddresses: string[];
    dnsSuccess: boolean;
    dnsError?: string;
    dnsTimeMs: number;
    remotePort: number;
    sourceAddress: string | null;
    tcpTestSucceeded: boolean;
    tcpError?: string;
    tcpConnectTimeMs: number;
    pingRequested: boolean;
    pingSucceeded?: boolean;
    pingOutput?: string;
    pingMs?: number | null;
}

export interface FullAuditResult {
    host: string;
    port: number;
    timestamp: string;
    tnc: TncResult;
    dnsInspect: DnsInspectResult;
    tls: TlsCheckResult;
    http: HttpCheckInterface;
}

export interface MonitorTargetInput {
    id?: string;
    label?: string;
    host: string;
    port: number;
}

export interface MonitorTargetStatus {
    id?: string;
    label: string;
    host: string;
    port: number;
    ok: boolean;
    remoteAddress: string | null;
    dnsTimeMs: number;
    tcpConnectTimeMs: number;
    error?: string;
    checkedAt: string;
}

export interface MonitorBatchResult {
    total: number;
    online: number;
    offline: number;
    avgTcpMs: number | null;
    checkedAt: string;
    items: MonitorTargetStatus[];
}
