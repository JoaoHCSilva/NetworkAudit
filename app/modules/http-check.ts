import type { HttpCheckInterface } from "../interface/tcpInterface.ts";

export default class HttpCheck {
    /**
     * 
     * @param url url onde será realizada a requisição HTTP
     * @param metodo Metodo HTTP utilizado, atualmente é aceito POST e GET
     * @param data Payload para realização do post method
     * @returns retorna uma resposta json do servidor, contendo payload ou não.
     */
    async HttpRequest(url: string, metodo: string = "GET", data?: object): Promise<HttpCheckInterface | undefined> {
        const targetUrl = /^https:\/\//i.test(url) ? url : `https://${url}`;
        const parseMetodo = metodo.toUpperCase();

        const corpo = () => {
            if (parseMetodo == "POST") {
                return { body: this.post(data) };
            }
            return
        }
        const inicio = performance.now();

        try {
            const response = await fetch(targetUrl, {
                method: parseMetodo,
                redirect: "manual",
                signal: AbortSignal.timeout(5 * 1000),
                ...corpo()
            },
            )

            const ttfb = performance.now() - inicio;
            const body = await response.arrayBuffer();

            const res: HttpCheckInterface = {
                status: response.status,
                statusText: response.statusText,
                location: response.headers.get('location'),
                server: response.headers.get('server'),
                contentType: response.headers.get('content-type'),
                bytes: body.byteLength,
                ttfbMs: Math.round(ttfb),
                totalMs: Math.round(performance.now() - inicio),
            }

            return res;

        } catch (error) {
            const err = error as Error & { cause?: NodeJS.ErrnoException };
            console.error("Falha:", err.name, err.message, "| causa:", err.cause?.code ?? err.cause?.message);
        }
    }

    /**
     * 
     * @param data payload que será enviado ao fetch API
     * @returns retorna um json em formato de string pura
     */
    private post(data?: Object): string {
        return JSON.stringify(data);
    }
}

if (import.meta.main) {
    const [url = "https://google.com"] = process.argv.slice(2)
    console.log(await new HttpCheck().HttpRequest(url));
}