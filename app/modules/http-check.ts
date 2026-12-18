import type { HttpCheckInterface } from "../interface/tcpInterface.ts";

export default class HttpCheck {
    async HttpRequest(url: string, metodo: string = "GET", data?: unknown): Promise<HttpCheckInterface> {
        const targetUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
        const parseMetodo = metodo.toUpperCase();

        const hasBody = parseMetodo === "POST" || parseMetodo === "PUT" || parseMetodo === "PATCH";
        const bodyPayload = hasBody && data !== undefined ? this.serializeBody(data) : undefined;
        const headers: Record<string, string> = {};
        if (bodyPayload !== undefined) {
            headers["Content-Type"] = "application/json";
        }

        const inicio = performance.now();

        try {
            const response = await fetch(targetUrl, {
                method: parseMetodo,
                redirect: "manual",
                signal: AbortSignal.timeout(5 * 1000),
                ...(bodyPayload !== undefined ? { body: bodyPayload, headers } : {}),
            });

            const ttfb = performance.now() - inicio;
            const body = await response.arrayBuffer();

            return {
                ok: true,
                url: targetUrl,
                method: parseMetodo,
                status: response.status,
                statusText: response.statusText,
                location: response.headers.get("location"),
                server: response.headers.get("server"),
                contentType: response.headers.get("content-type"),
                bytes: body.byteLength,
                ttfbMs: Math.round(ttfb),
                totalMs: Math.round(performance.now() - inicio),
            };
        } catch (error) {
            const err = error as Error & { cause?: NodeJS.ErrnoException };
            const detail = err.cause?.code ?? err.cause?.message ?? err.message;
            return {
                ok: false,
                url: targetUrl,
                method: parseMetodo,
                status: null,
                statusText: null,
                location: null,
                server: null,
                contentType: null,
                bytes: 0,
                ttfbMs: 0,
                totalMs: Math.round(performance.now() - inicio),
                error: `${err.name}: ${detail}`,
            };
        }
    }

    private serializeBody(data: unknown): string {
        return typeof data === "string" ? data : JSON.stringify(data);
    }
}

if (import.meta.main) {
    const [url = "https://google.com", metodo = "GET"] = process.argv.slice(2);
    console.log(await new HttpCheck().HttpRequest(url, metodo));
}
