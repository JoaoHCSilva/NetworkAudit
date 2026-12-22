import net from "node:net";
import DnsCheck from "./dns-check.ts";
import type { LatencyReport, PingSample } from "../interface/tcpInterface.ts";

export interface LatencyMeasureOptions {
  onSample?: (sample: PingSample, index: number, total: number) => void;
  signal?: AbortSignal;
}

export default class LatenciaCheck {
  /**
   *
   * @param host host onde será realizado o ping de dados
   * @param port porta padrão 443
   * @param timeOutMs timeout padrao de 3s
   * @returns realiza uma chamada ping em um determinado host
   */
  static async tcpPing(
    host: string = "google.com.br",
    port = 443,
    timeOutMs = 3000,
    signal?: AbortSignal,
  ): Promise<number> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error("Teste cancelado"));
        return;
      }

      const socket = new net.Socket();
      const start = performance.now();

      const onAbort = () => {
        limpeza();
        reject(new Error("Teste cancelado"));
      };

      const limpeza = () => {
        signal?.removeEventListener("abort", onAbort);
        socket.removeAllListeners();
        socket.destroy();
      };

      signal?.addEventListener("abort", onAbort, { once: true });
      socket.setTimeout(timeOutMs);

      socket.once("connect", () => {
        const duracao = performance.now() - start;
        limpeza();
        resolve(Number(duracao.toFixed(2)));
      });

      socket.once("timeout", () => {
        limpeza();
        reject(new Error(`Timeout após ${timeOutMs}ms`));
      });

      socket.once("error", (err) => {
        limpeza();
        reject(err);
      });

      socket.connect(port, host);
    });
  }

  /**
   *
   * @param host host onde será realizado o teste do ping
   * @param port  porta padrao 443
   * @param attempts tentativas de ping, padrão 5
   * @param intervalMs timout de 300ms
   * @returns
   */
  static async measureLatency(
    host: string = "google.com.br",
    port = 443,
    attempts = 5,
    intervalMs = 300,
    options?: LatencyMeasureOptions,
  ): Promise<LatencyReport> {
    function calculateJitter(values: number[]): number {
      if (values.length < 2) return 0;

      let diffSum = 0;
      for (let i = 1; i < values.length; i++) {
        const curr = values[i];
        const prev = values[i - 1];
        if (curr !== undefined && prev !== undefined) {
          diffSum += Math.abs(curr - prev);
        }
      }

      return Number((diffSum / (values.length - 1)).toFixed(2));
    }

    const samples: PingSample[] = [];
    const validLatencies: number[] = [];

    for (let i = 1; i <= attempts; i++) {
      if (options?.signal?.aborted) {
        throw new Error("Teste cancelado");
      }

      let sample: PingSample;
      try {
        const latencyMs: number = await this.tcpPing(host, port, 3000, options?.signal);
        sample = { seq: i, latencyMs };
        samples.push(sample);
        validLatencies.push(latencyMs);
      } catch (err) {
        if (options?.signal?.aborted) {
          throw new Error("Teste cancelado");
        }
        const message =
          err instanceof Error ? err.message : "Erro desconhecido";
        sample = { seq: i, latencyMs: null, error: message };
        samples.push(sample);
      }

      options?.onSample?.(sample, i, attempts);

      if (i < attempts) {
        await new Promise<void>((res, rej) => {
          const timer = setTimeout(() => {
            options?.signal?.removeEventListener("abort", onAbort);
            res();
          }, intervalMs);
          const onAbort = () => {
            clearTimeout(timer);
            rej(new Error("Teste cancelado"));
          };
          options?.signal?.addEventListener("abort", onAbort, { once: true });
        });
      }
    }

    const received = validLatencies.length;
    const lossPercent = Number(
      (((attempts - received) / attempts) * 100).toFixed(1),
    );

    if (received === 0) {
      return {
        host,
        port,
        sent: attempts,
        received: 0,
        lossPercent: 100,
        minMs: null,
        maxMs: null,
        avgMs: null,
        jitterMs: null,
        samples,
      };
    }

    const minMs = Math.min(...validLatencies);
    const maxMs = Math.max(...validLatencies);
    const avgMs = Number(
      (validLatencies.reduce((acc, v) => acc + v, 0) / received).toFixed(2),
    );
    const jitterMs = calculateJitter(validLatencies);

    return {
      host,
      port,
      sent: attempts,
      received,
      lossPercent,
      minMs,
      maxMs,
      avgMs,
      jitterMs,
      samples,
    };
  }
}

if (import.meta.main) {
  const [host = "google.com.br"] = process.argv.slice(2);
  console.log(`Latência do ping : ${await LatenciaCheck.tcpPing(host)}`);
  const dnsChec = new DnsCheck();
  const { ipv4 } = await dnsChec.inspencionarDominios(host);
  console.log(await LatenciaCheck.measureLatency(ipv4[0] ?? host, 443, 10));
}
