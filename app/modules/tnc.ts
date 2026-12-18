import DnsCheck from "./dns-check.ts";
import TcpTest from "./tcp-test.ts";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { TncResult } from "../interface/tcpInterface.ts";

const execFileAsync = promisify(execFile);

export default class TestNetworkConnection {
    private dnsCheck = new DnsCheck();
    private tcpTest = new TcpTest();

    async runCheck(host: string, port: number = 443, doPing: boolean = false): Promise<TncResult> {
        const dnsResult = await this.dnsCheck.getPrimeiroIP(host);
        const remoteAddresses = dnsResult.addresses.map((item) => item.address);

        if (!dnsResult.success) {
            return {
                computerName: host,
                remoteAddresses: [],
                dnsSuccess: false,
                dnsError: dnsResult.errorCode ?? "ERRO_DNS",
                dnsTimeMs: dnsResult.ms,
                remotePort: port,
                sourceAddress: null,
                tcpTestSucceeded: false,
                tcpError: dnsResult.errorCode ?? "DNS falhou",
                tcpConnectTimeMs: 0,
                pingRequested: doPing,
            };
        }

        const tcpResult = await this.tcpTest.TcpTeste(host, port);

        const result: TncResult = {
            computerName: host,
            remoteAddresses: remoteAddresses.length > 0 ? remoteAddresses : tcpResult.remoteAddress ? [tcpResult.remoteAddress] : [],
            dnsSuccess: true,
            dnsTimeMs: dnsResult.ms,
            remotePort: port,
            sourceAddress: tcpResult.localAddress ?? null,
            tcpTestSucceeded: tcpResult.ok,
            ...(tcpResult.error ? { tcpError: tcpResult.error } : {}),
            tcpConnectTimeMs: tcpResult.ms,
            pingRequested: doPing,
        };

        if (doPing) {
            const pingInfo = await this.ping(host);
            result.pingSucceeded = pingInfo.ok;
            result.pingOutput = pingInfo.output;
            result.pingMs = pingInfo.ms;
        }

        return result;
    }

    async ping(target: string): Promise<{ ok: boolean; output: string; ms: number | null }> {
        const isWindows = os.platform() === "win32";
        try {
            const { stdout } = await execFileAsync(
                "ping",
                isWindows ? ["-n", "2", "-w", "2000", target] : ["-c", "2", "-W", "2", target],
                { timeout: 6000 },
            );
            const match = stdout.match(/(?:M.dia|Average|avg)[^=]*=\s*([\d.\/]+)\s*ms/i);
            const rawMs = match?.[1]?.split("/")[0];
            const parsedMs = rawMs ? Math.round(Number(rawMs)) : null;
            return {
                ok: true,
                output: match ? `OK (${match[1]}ms)` : "OK",
                ms: parsedMs !== null && !Number.isNaN(parsedMs) ? parsedMs : null,
            };
        } catch (error) {
            const err = error as Error;
            return {
                ok: false,
                output: `Falha ao pingar (${err.message.split("\n")[0]})`,
                ms: null,
            };
        }
    }
}

if (import.meta.main) {
    const args = process.argv.slice(2);
    const host = args.find((argument) => !argument.startsWith("--") && Number.isNaN(Number(argument))) ?? "google.com";
    const portArg = args.find((a) => /^\d+$/.test(a));
    const port = Number(portArg ?? 443);
    const doPing = args.includes("--ping");

    const tester = new TestNetworkConnection();
    const res = await tester.runCheck(host, port, doPing);

    if (!res.dnsSuccess) {
        console.log(`DNS falhou: ${res.dnsError}`);
        process.exit(1);
    }

    const linhas: [string, string][] = [
        ["ComputerName", res.computerName],
        ["DnsTime", `${res.dnsTimeMs} ms`],
        ["RemoteAddress", res.remoteAddresses.join(", ") || "—"],
        ["RemotePort", String(res.remotePort)],
        ["SourceAddress", res.sourceAddress ?? "—"],
        ["TcpTestSucceeded", res.tcpTestSucceeded ? "True" : `False (${res.tcpError ?? "erro"})`],
        ["TcpConnectTime", `${res.tcpConnectTimeMs} ms`],
    ];

    if (res.pingRequested) {
        linhas.push(["PingSucceeded", res.pingOutput ?? "—"]);
    }

    for (const [key, value] of linhas) {
        console.log(`${key.padEnd(18)}: ${value}`);
    }

    process.exitCode = res.tcpTestSucceeded ? 0 : 1;
}
