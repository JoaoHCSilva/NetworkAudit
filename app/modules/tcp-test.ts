import type { TcpResult } from "../interface/tcpInterface.ts";
import net from 'node:net';

export default class TcpTest {

    /**
     * 
     * @param host host onde será realizado o test de conexao TCP
     * @param port porta para testar TLS
     * @param timeOutMs tempo de timeout 
     * @returns 
     */
    async TcpTeste(host: string, port: number, timeOutMs = 3000): Promise<TcpResult> {
        return new Promise((resolve) => {
            const inicio = performance.now();
            const socket = new net.Socket();

            const finalizar = (ok: boolean, error?: string) => {
                const result: TcpResult = {
                    host, port, ok, error,
                    remoteAddress: socket.remoteAddress,
                    localAddress: socket.localAddress,
                    ms: Math.round(performance.now() - inicio),
                };
                socket.destroy();
                resolve(result);
            };

            socket.setTimeout(timeOutMs);
            socket.once('connect', () => finalizar(true));
            socket.once('timeout', () => finalizar(false, "ETIMEDOUT (sem resposta)"));
            socket.once('error', (err: NodeJS.ErrnoException) => finalizar(false, err.code ?? err.message));
            socket.connect(port, host);
        });
    }
}

if (import.meta.main) {
    const TestTCP = new TcpTest();
    const [host = "google.com", port = 443] = process.argv.slice(2);
    console.log(await TestTCP.TcpTeste(host, Number(port)));
}
