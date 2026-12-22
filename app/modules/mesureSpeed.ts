import { performance } from "node:perf_hooks";
import crypto from "node:crypto";
import type { SpeedProgressSample, SpeedResult } from "../interface/tcpInterface.ts";

export interface SpeedMeasureOptions {
  onProgress?: (sample: SpeedProgressSample) => void;
  signal?: AbortSignal;
}

type StreamingRequestInit = RequestInit & { duplex: "half" };

export default class MesureLatencia {
  #formatSpeed(bytes: number, durationMs: number): SpeedResult {
    const durationSec = Math.max(durationMs / 1000, 0.001);
    const bits = bytes * 8;
    const mbps = bits / durationSec / 1_000_000;
    const mbPerSec = bytes / durationSec / (1024 * 1024);

    return {
      bytesTransferred: bytes,
      durationSec: Number(durationSec.toFixed(2)),
      mbps: Number(mbps.toFixed(2)),
      mbPerSec: Number(mbPerSec.toFixed(2)),
    };
  }

  async run() {
    console.log("Medindo velocidade de Download (25 MB)...");
    const down = await this.measureDownloadSpeed(25_000_000);
    console.log(
      `Download: ${down.mbps} Mbps (${down.mbPerSec} MB/s) em ${down.durationSec}s`,
    );

    console.log("\nMedindo velocidade de Upload (10 MB)...");
    const up = await this.measureUploadSpeed(10_000_000);
    console.log(
      `Upload:   ${up.mbps} Mbps (${up.mbPerSec} MB/s) em ${up.durationSec}s`,
    );
  }

  /**
   * Mede a velocidade de download lendo o stream de bytes
   * @param sizeBytes Quantidade de bytes a baixar (padrão: 25 MB)
   */
  async measureDownloadSpeed(
    sizeBytes = 25_000_000,
    options?: SpeedMeasureOptions,
  ): Promise<SpeedResult> {
    const url = `https://speed.cloudflare.com/__down?bytes=${sizeBytes}&nocache=${Date.now()}`;
    const response = await fetch(url, {
      ...(options?.signal ? { signal: options.signal } : {}),
    });

    if (!response.ok || !response.body) {
      throw new Error(`Falha no download: HTTP ${response.status}`);
    }

    const reader = response.body.getReader();
    let totalBytes = 0;

    // Inicia o cronômetro quando o primeiro byte está pronto para ser lido
    // (isso evita descontar o tempo de DNS/TLS da velocidade de transferência)
    const start = performance.now();
    let lastEmitTime = start;
    let lastEmitBytes = 0;

    try {
      while (true) {
        if (options?.signal?.aborted) {
          await reader.cancel();
          throw new Error("Teste cancelado");
        }
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;

        const now = performance.now();
        if (options?.onProgress && now - lastEmitTime >= 110) {
          const elapsedSec = Math.max((now - start) / 1000, 0.001);
          const windowSec = Math.max((now - lastEmitTime) / 1000, 0.001);
          const avgMbps = (totalBytes * 8) / elapsedSec / 1_000_000;
          const instantMbps = ((totalBytes - lastEmitBytes) * 8) / windowSec / 1_000_000;

          options.onProgress({
            phase: "download",
            bytesTransferred: totalBytes,
            totalBytes: sizeBytes,
            progress: Math.min(totalBytes / sizeBytes, 0.99),
            elapsedSec: Number(elapsedSec.toFixed(2)),
            mbps: Number(avgMbps.toFixed(2)),
            instantMbps: Number(instantMbps.toFixed(2)),
          });

          lastEmitTime = now;
          lastEmitBytes = totalBytes;
        }
      }
    } finally {
      reader.releaseLock();
    }

    const durationMs = performance.now() - start;
    const result = this.#formatSpeed(totalBytes, durationMs);

    options?.onProgress?.({
      phase: "download",
      bytesTransferred: result.bytesTransferred,
      totalBytes: sizeBytes,
      progress: 1,
      elapsedSec: result.durationSec,
      mbps: result.mbps,
      instantMbps: result.mbps,
    });

    return result;
  }

  /**
   * Mede a velocidade de upload enviando um payload binário
   * @param sizeBytes Quantidade de bytes a enviar (padrão: 10 MB)
   */
  async measureUploadSpeed(
    sizeBytes = 10_000_000,
    options?: SpeedMeasureOptions,
  ): Promise<SpeedResult> {
    const url = "https://speed.cloudflare.com/__up";
    const chunkSize = 64 * 1024;
    const baseChunk = crypto.randomBytes(chunkSize);

    let sentBytes = 0;
    const start = performance.now();
    let lastEmitTime = start;
    let lastEmitBytes = 0;

    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (options?.signal?.aborted) {
          controller.error(new Error("Teste cancelado"));
          return;
        }
        if (sentBytes >= sizeBytes) {
          controller.close();
          return;
        }

        const remaining = sizeBytes - sentBytes;
        const sliceSize = Math.min(chunkSize, remaining);
        const chunk = sliceSize === chunkSize ? baseChunk : baseChunk.subarray(0, sliceSize);
        controller.enqueue(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
        sentBytes += sliceSize;

        const now = performance.now();
        if (options?.onProgress && now - lastEmitTime >= 110) {
          const elapsedSec = Math.max((now - start) / 1000, 0.001);
          const windowSec = Math.max((now - lastEmitTime) / 1000, 0.001);
          const avgMbps = (sentBytes * 8) / elapsedSec / 1_000_000;
          const instantMbps = ((sentBytes - lastEmitBytes) * 8) / windowSec / 1_000_000;

          options.onProgress({
            phase: "upload",
            bytesTransferred: sentBytes,
            totalBytes: sizeBytes,
            progress: Math.min((sentBytes / sizeBytes) * 0.95, 0.95),
            elapsedSec: Number(elapsedSec.toFixed(2)),
            mbps: Number(avgMbps.toFixed(2)),
            instantMbps: Number(instantMbps.toFixed(2)),
          });

          lastEmitTime = now;
          lastEmitBytes = sentBytes;
        }
      },
    });

    const init: StreamingRequestInit = {
      method: "POST",
      body: stream,
      duplex: "half",
      headers: {
        "Content-Type": "application/octet-stream",
      },
      ...(options?.signal ? { signal: options.signal } : {}),
    };

    const response = await fetch(url, init);

    if (!response.ok) {
      throw new Error(`Falha no upload: HTTP ${response.status}`);
    }

    const durationMs = performance.now() - start;
    const result = this.#formatSpeed(sizeBytes, durationMs);

    options?.onProgress?.({
      phase: "upload",
      bytesTransferred: result.bytesTransferred,
      totalBytes: sizeBytes,
      progress: 1,
      elapsedSec: result.durationSec,
      mbps: result.mbps,
      instantMbps: result.mbps,
    });

    return result;
  }
}

if (import.meta.main) {
  console.log(await new MesureLatencia().run());
}
