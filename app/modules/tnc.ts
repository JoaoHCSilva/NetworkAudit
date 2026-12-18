import DnsCheck from "./dns-check.ts";
import TcpTest from "./tcp-test.ts";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

class testNetworkConnection {

    run = promisify(execFile);
    args = process.argv.slice(2);
    host = this.args.find((argument) => !argument.startsWith("--") && isNaN(Number(argument))) ?? "google.com";
    port = Number(this.args.find((a) => /^\d+$/.test(a))) ?? 443;
    doPing = this.args.includes("--ping");

    async testNetConnection() {
        const dnsCheck = new DnsCheck();
        const tcpTest = new TcpTest();

        let remoteIP = {};
        let dnsMs = 0;

        try {
            const tempo = performance.now();
            remoteIP = await dnsCheck.getPrimeiroIP(this.host);
            dnsMs = Math.round(performance.now() - tempo);
        } catch (error) {
            console.log(`DNS falhou: ${(error as NodeJS.ErrnoException).code}`)
            process.exit(1);

        }

        const tcpResult = await tcpTest.TcpTeste(this.host, this.port);
        const linhas: [string, string][] = [
            ["ComputerName", this.host],
            ["DnsTime", `${dnsMs} ms`],
            ["RemoteAddress", this.formatRemoteAddress(remoteIP)],
            ["RemotePort", String(this.port)],
            ["SourceAddress", tcpResult.localAddress ?? "—"],
            ["TcpTestSucceeded", tcpResult.ok ? "True" : `False (${tcpResult.error})`],
            ["TcpConnectTime", `${tcpResult.ms} ms`],
        ];

        if (this.doPing) {
            const pingResult = await this.ping(this.host);
            linhas.push(["PingSucceeded", pingResult]);
        }
        for (const [key, value] of linhas) {
            console.log(`${key.padEnd(18)}: ${value}`);
        }
        process.exitCode = tcpResult.ok ? 0 : 1;
    }

    /**
     * 
     * @param target host ou ip onde será realizado o pingoin de teste de conectividade
     * @returns string contendo o resultado detalhado do ping (tempo médio ou mensagem de erro)
     */
    async ping(target: string) {
        const isWindows = os.platform() === "win32";
        try {
            const { stdout } = await this.run("ping", isWindows ? ["-n", "2", target] : ["-c", "2", target]);
            const match = stdout.match(/(?:M.dia|Average|avg)[^=]*=\s*([\d.\/]+)\s*ms/i);
            return match ? `OK (${match[1]}ms)` : "OK";
        } catch (error) {
            return `Falha ao pingar (${error})`;
        }
    }

    private formatRemoteAddress(value: unknown): string {
        if (typeof value === "string") return value;
        if (Array.isArray(value)) {
            return value.map((v) => this.formatRemoteAddress(v)).filter((v) => v !== "—").join(", ") || "—";
        }
        if (value && typeof value === "object") {
            if ("addresses" in value) {
                return this.formatRemoteAddress((value as { addresses: unknown }).addresses);
            }
            if ("address" in value) {
                return String((value as { address: unknown }).address);
            }
        }
        return "—";
    }
}

if (import.meta.main) {
    const tester = new testNetworkConnection();
    await tester.testNetConnection();
}