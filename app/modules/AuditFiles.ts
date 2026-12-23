import { stat } from "node:fs/promises";
import path from "node:path";
import fs from "node:fs";

export default class AuditFiles {
  #tamanhos: Array<string> = ["Bytes", "KB", "MB", "GB", "TB"];
  #KiloBytes: number = 1024;

  #formatarSaida(bytes: number, decimais: number = 2): string {
    const informacao = Math.floor(Math.log(bytes) / Math.log(this.#KiloBytes));

    return `${parseFloat((bytes / Math.pow(this.#KiloBytes, informacao)).toFixed(decimais))} ${this.#tamanhos[informacao]}`;
  }

  async verTamanhoLocal(caminhoArquivo: string): Promise<string> {
    const info = await stat(caminhoArquivo);

    return this.#formatarSaida(info.size);
  }
}

if (import.meta.main) {
  const [caminho = ""] = process.argv.slice(2);

  try {
    const existe = fs.existsSync(caminho);
    if (existe && caminho !== "") {
      const audit = new AuditFiles().verTamanhoLocal(caminho);
      console.log(await audit);
    }

    if (caminho === ""){
        console.warn("É necessário informar ao menos um caminho.")
    }
  } catch (e: unknown) {
    const erro = e as NodeJS.ErrnoException;
    console.error(
      `Erro ao, verifique o arquivo informado: ${(erro.message, erro.errno)}`,
    );
  }
}
