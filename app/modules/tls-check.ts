import tls from 'node:tls';
import type { TlsCheckResult } from '../interface/tcpInterface.ts';

export default class TlsCheck {
    tlsConnect(host: string = 'example.com', port: number = 443, timeout: number = 5000): Promise<TlsCheckResult> {
        return new Promise((resolve) => {
            const inicio = performance.now();
            let finalizado = false;

            const concluir = (resultado: TlsCheckResult) => {
                if (finalizado) return;
                finalizado = true;
                resolve(resultado);
            };

            const socket = tls.connect(
                { host, port, servername: host, timeout, rejectUnauthorized: false },
                () => {
                    const certificado = socket.getPeerCertificate();
                    const validFrom = certificado.valid_from ? new Date(certificado.valid_from) : null;
                    const validTo = certificado.valid_to ? new Date(certificado.valid_to) : null;
                    const diasRestantes =
                        validTo && !Number.isNaN(validTo.getTime())
                            ? Math.floor((validTo.getTime() - Date.now()) / 86_400_000)
                            : null;

                    const sans = certificado.subjectaltname
                        ? certificado.subjectaltname
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                        : [];

                    const cipher = socket.getCipher();
                    const subjectCN = Array.isArray(certificado.subject?.CN)
                        ? certificado.subject.CN.join(', ')
                        : certificado.subject?.CN ?? null;
                    const issuerO = Array.isArray(certificado.issuer?.O)
                        ? certificado.issuer.O.join(', ')
                        : certificado.issuer?.O ?? null;

                    const resposta: TlsCheckResult = {
                        ok: true,
                        host,
                        port,
                        autorizado: socket.authorized,
                        erroValidacao: socket.authorizationError ? String(socket.authorizationError) : null,
                        protocolo: socket.getProtocol() ?? null,
                        cifra: cipher?.name ?? null,
                        sujeito: subjectCN,
                        emissor: issuerO,
                        nomesAlternativos: sans,
                        validoDe: validFrom && !Number.isNaN(validFrom.getTime()) ? validFrom.toISOString() : null,
                        expiraEm: validTo && !Number.isNaN(validTo.getTime()) ? validTo.toISOString() : null,
                        diasRestantes,
                        ms: Math.round(performance.now() - inicio),
                    };

                    socket.end();
                    concluir(resposta);
                },
            );

            socket.setTimeout(timeout);

            socket.once('timeout', () => {
                socket.destroy();
                concluir({
                    ok: false,
                    host,
                    port,
                    autorizado: false,
                    erroValidacao: null,
                    protocolo: null,
                    cifra: null,
                    sujeito: null,
                    emissor: null,
                    nomesAlternativos: [],
                    validoDe: null,
                    expiraEm: null,
                    diasRestantes: null,
                    ms: Math.round(performance.now() - inicio),
                    error: 'ETIMEDOUT (Timeout TLS)',
                });
            });

            socket.once('error', (e: NodeJS.ErrnoException) => {
                socket.destroy();
                concluir({
                    ok: false,
                    host,
                    port,
                    autorizado: false,
                    erroValidacao: null,
                    protocolo: null,
                    cifra: null,
                    sujeito: null,
                    emissor: null,
                    nomesAlternativos: [],
                    validoDe: null,
                    expiraEm: null,
                    diasRestantes: null,
                    ms: Math.round(performance.now() - inicio),
                    error: e.code ? `${e.code}: ${e.message}` : e.message,
                });
            });
        });
    }
}

if (import.meta.main) {
    const [host = 'example.com', port = '443'] = process.argv.slice(2);
    const porta = Number(port) || 443;

    console.log(await new TlsCheck().tlsConnect(host, porta));
}
