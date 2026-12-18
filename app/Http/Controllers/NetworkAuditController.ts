import type { Request, Response } from "express";
import Controller from "./Controller.ts";
import DnsCheck from "../../modules/dns-check.ts";
import TcpTest from "../../modules/tcp-test.ts";
import HttpCheck from "../../modules/http-check.ts";
import TlsCheck from "../../modules/tls-check.ts";
import TestNetworkConnection from "../../modules/tnc.ts";
import type {
    FullAuditResult,
    MonitorBatchResult,
    MonitorTargetInput,
    MonitorTargetStatus,
} from "../../interface/tcpInterface.ts";

const HOST_REGEX = /^[a-zA-Z0-9._:-]{1,253}$/;
const ALLOWED_HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

export default class NetworkAuditController extends Controller {
    private dnsCheck = new DnsCheck();
    private tcpTest = new TcpTest();
    private httpCheck = new HttpCheck();
    private tlsCheck = new TlsCheck();
    private tnc = new TestNetworkConnection();

    private sanitizeHost(raw: unknown): string | null {
        if (typeof raw !== "string") return null;
        const cleaned = raw
            .trim()
            .replace(/^https?:\/\//i, "")
            .split("/")[0]
            ?.trim();
        if (!cleaned || !HOST_REGEX.test(cleaned)) return null;
        return cleaned;
    }

    private parsePort(raw: unknown, fallback: number = 443): number | null {
        if (raw === undefined || raw === null || raw === "") return fallback;
        const n = Number(raw);
        if (!Number.isInteger(n) || n < 1 || n > 65535) return null;
        return n;
    }

    private parseTimeout(raw: unknown, fallback: number = 3000, max: number = 15000): number {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 200) return fallback;
        return Math.min(Math.round(n), max);
    }

    async health(_req: Request, res: Response) {
        res.json({ ok: true, service: "AuditNetwork", timestamp: new Date().toISOString() });
    }

    async dnsLookup(req: Request, res: Response) {
        const host = this.sanitizeHost(req.query.host);
        if (!host) {
            res.status(400).json({ error: "Informe um host ou domínio válido." });
            return;
        }

        const rawFamily = Number(req.query.family ?? 0);
        const family: 0 | 4 | 6 = rawFamily === 4 || rawFamily === 6 ? rawFamily : 0;

        const result = await this.dnsCheck.getPrimeiroIP(host, family);
        res.json(result);
    }

    async dnsInspect(req: Request, res: Response) {
        const host = this.sanitizeHost(req.query.host);
        if (!host) {
            res.status(400).json({ error: "Informe um host ou domínio válido." });
            return;
        }

        const result = await this.dnsCheck.inspencionarDominios(host);
        res.json(result);
    }

    async tcpCheck(req: Request, res: Response) {
        const host = this.sanitizeHost(req.query.host);
        if (!host) {
            res.status(400).json({ error: "Informe um host ou IP válido." });
            return;
        }

        const timeout = this.parseTimeout(req.query.timeout, 3000, 10000);
        const rawPorts =
            typeof req.query.ports === "string" && req.query.ports.trim() !== ""
                ? req.query.ports
                : typeof req.query.port === "string" && req.query.port.trim() !== ""
                  ? req.query.port
                  : "443";

        const portList = Array.from(
            new Set(
                rawPorts
                    .split(/[,\s;]+/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((p) => Number(p)),
            ),
        );

        if (portList.length === 0 || portList.length > 20 || portList.some((p) => !Number.isInteger(p) || p < 1 || p > 65535)) {
            res.status(400).json({ error: "Informe entre 1 e 20 portas válidas (1 a 65535)." });
            return;
        }

        const results = await Promise.all(portList.map((port) => this.tcpTest.TcpTeste(host, port, timeout)));
        res.json({
            host,
            timeoutMs: timeout,
            totalPorts: results.length,
            openPorts: results.filter((r) => r.ok).length,
            results,
        });
    }

    async httpCheckHandler(req: Request, res: Response) {
        const body = (req.body ?? {}) as { url?: unknown; method?: unknown; data?: unknown };
        const rawUrl = typeof body.url === "string" ? body.url.trim() : typeof req.query.url === "string" ? req.query.url.trim() : "";

        if (!rawUrl || rawUrl.length > 2048) {
            res.status(400).json({ error: "Informe uma URL válida." });
            return;
        }

        const rawMethod =
            typeof body.method === "string"
                ? body.method.toUpperCase()
                : typeof req.query.method === "string"
                  ? req.query.method.toUpperCase()
                  : "GET";

        if (!ALLOWED_HTTP_METHODS.has(rawMethod)) {
            res.status(400).json({ error: `Método HTTP não suportado: ${rawMethod}` });
            return;
        }

        const result = await this.httpCheck.HttpRequest(rawUrl, rawMethod, body.data);
        res.json(result);
    }

    async tlsCheckHandler(req: Request, res: Response) {
        const host = this.sanitizeHost(req.query.host);
        if (!host) {
            res.status(400).json({ error: "Informe um host ou domínio válido." });
            return;
        }

        const port = this.parsePort(req.query.port, 443);
        if (!port) {
            res.status(400).json({ error: "Informe uma porta válida (1 a 65535)." });
            return;
        }

        const timeout = this.parseTimeout(req.query.timeout, 5000, 15000);
        const result = await this.tlsCheck.tlsConnect(host, port, timeout);
        res.json(result);
    }

    async tncCheck(req: Request, res: Response) {
        const host = this.sanitizeHost(req.query.host);
        if (!host) {
            res.status(400).json({ error: "Informe um host ou domínio válido." });
            return;
        }

        const port = this.parsePort(req.query.port, 443);
        if (!port) {
            res.status(400).json({ error: "Informe uma porta válida (1 a 65535)." });
            return;
        }

        const doPing = req.query.ping === "true" || req.query.ping === "1";
        const result = await this.tnc.runCheck(host, port, doPing);
        res.json(result);
    }

    async fullAudit(req: Request, res: Response) {
        const host = this.sanitizeHost(req.query.host);
        if (!host) {
            res.status(400).json({ error: "Informe um host ou domínio válido." });
            return;
        }

        const port = this.parsePort(req.query.port, 443);
        if (!port) {
            res.status(400).json({ error: "Informe uma porta válida (1 a 65535)." });
            return;
        }

        const doPing = req.query.ping === "true" || req.query.ping === "1";
        const httpUrl = port === 80 ? `http://${host}` : port === 443 ? `https://${host}` : `https://${host}:${port}`;

        const [tnc, dnsInspect, tls, http] = await Promise.all([
            this.tnc.runCheck(host, port, doPing),
            this.dnsCheck.inspencionarDominios(host),
            this.tlsCheck.tlsConnect(host, port, 5000),
            this.httpCheck.HttpRequest(httpUrl, "GET"),
        ]);

        const payload: FullAuditResult = {
            host,
            port,
            timestamp: new Date().toISOString(),
            tnc,
            dnsInspect,
            tls,
            http,
        };

        res.json(payload);
    }

    async monitorTargets(req: Request, res: Response) {
        const body = (req.body ?? {}) as { targets?: unknown };
        if (!Array.isArray(body.targets) || body.targets.length === 0) {
            res.status(400).json({ error: "Informe uma lista com ao menos 1 alvo para monitorar." });
            return;
        }

        if (body.targets.length > 20) {
            res.status(400).json({ error: "O limite máximo é de 20 alvos por verificação." });
            return;
        }

        const parsedTargets: MonitorTargetInput[] = [];
        for (const raw of body.targets) {
            if (!raw || typeof raw !== "object") continue;
            const entry = raw as { id?: unknown; label?: unknown; host?: unknown; port?: unknown };
            const host = this.sanitizeHost(entry.host);
            const port = this.parsePort(entry.port, 443);
            if (!host || !port) {
                res.status(400).json({ error: `Alvo inválido na lista: ${String(entry.host ?? "")}:${String(entry.port ?? "")}` });
                return;
            }
            parsedTargets.push({
                ...(typeof entry.id === "string" ? { id: entry.id } : {}),
                label: typeof entry.label === "string" && entry.label.trim() ? entry.label.trim() : host,
                host,
                port,
            });
        }

        const checkedAt = new Date().toISOString();
        const items: MonitorTargetStatus[] = await Promise.all(
            parsedTargets.map(async (target) => {
                const tnc = await this.tnc.runCheck(target.host, target.port, false);
                return {
                    ...(target.id ? { id: target.id } : {}),
                    label: target.label ?? target.host,
                    host: target.host,
                    port: target.port,
                    ok: tnc.tcpTestSucceeded,
                    remoteAddress: tnc.remoteAddresses[0] ?? null,
                    dnsTimeMs: tnc.dnsTimeMs,
                    tcpConnectTimeMs: tnc.tcpConnectTimeMs,
                    ...(tnc.tcpError ? { error: tnc.tcpError } : {}),
                    checkedAt: new Date().toISOString(),
                };
            }),
        );

        const onlineItems = items.filter((i) => i.ok);
        const avgTcpMs =
            onlineItems.length > 0
                ? Math.round(onlineItems.reduce((acc, item) => acc + item.tcpConnectTimeMs, 0) / onlineItems.length)
                : null;

        const responsePayload: MonitorBatchResult = {
            total: items.length,
            online: onlineItems.length,
            offline: items.length - onlineItems.length,
            avgTcpMs,
            checkedAt,
            items,
        };

        res.json(responsePayload);
    }
}
