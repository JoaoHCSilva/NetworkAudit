export interface TcpResult {
    host: string,
    port: number | string,
    ok: boolean,
    remoteAddress?: string,
    localAddress?: string,
    ms: number,
    error?: string
}

export interface HttpCheckInterface {
    status: number,
    statusText: string,
    location: string | null,
    server: string | null,
    contentType: string | null,
    bytes: number,
    ttfbMs: number,
    totalMs: number
}