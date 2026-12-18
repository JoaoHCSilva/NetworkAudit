import tls from 'node:tls';

export default class TlsCheck {

    async tlsConnect(host: string = "example.com", port: number = 443, timeout = 5000) {
        return new Promise((resolve, reject) => {
            const socket = tls.connect(
                { host, port, servername: host, timeout, rejectUnauthorized: false },
                () => {
                    const certificado = socket.getPeerCertificate();
                    const validTo = new Date(certificado.valid_to);

                    const resposta = {
                        autorizado: socket.authorized,
                        erroValidacao: socket.authorizationError ?? null,
                        protocolo: socket.getProtocol(),
                        cifra: socket.getCipher().name,
                        sujeito: certificado.subject?.CN,
                        emissor: certificado.issuer?.O,
                        nomesAlternativos: certificado.subjectaltname,
                        expiraEm: validTo.toISOString(),
                        diasRestantes: Math.floor((validTo.getTime() - Date.now()) / 86_400_000),
                    };

                    socket.end();
                    resolve(resposta);
                }
            );

            socket.once('timeout', () => {
                socket.destroy();
                reject(new Error("Timeout TLS"));
            });

            socket.once('error', (e: NodeJS.ErrnoException) => {
                socket.destroy();
                reject(e);
            });
        });
    }
}

if (import.meta.main) {
    const [host = "example.com", port = 443] = process.argv.slice(2);
    const porta = Number(port);

    console.log(await new TlsCheck().tlsConnect(
        host, porta
    ));
}