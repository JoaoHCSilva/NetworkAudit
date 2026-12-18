import dns from 'node:dns/promises';
import type { DnsInspectResult, DnsLookupResult } from '../interface/tcpInterface.ts';

export default class DnsCheck {
    /**
     * @param host host a ser procurado, por exemplo: sistemaX.test ou site.com.br
     * @param [family=0] busca com base no tipo de IP (0 = ambos, 4 = IPv4, 6 = IPv6)
     * @returns resultado estruturado contendo os endereços resolvidos e o tempo em ms
     */
    async getPrimeiroIP(host: string, family: 0 | 4 | 6 = 0): Promise<DnsLookupResult> {
        const inicio = performance.now();
        try {
            const addresses = await dns.lookup(host, {
                all: true,
                family,
            });

            return {
                success: true,
                host,
                addresses,
                ms: Math.round(performance.now() - inicio),
            };
        } catch (error: unknown) {
            const err = error as NodeJS.ErrnoException;
            return {
                success: false,
                host,
                addresses: [],
                ms: Math.round(performance.now() - inicio),
                errorCode: err.code ?? 'DESCONHECIDO',
            };
        }
    }

    /**
     * @param host host onde será realizada a verificação dos registros DNS
     * @returns objeto contendo os IPs v4, v6 e registros MX (servidores de e-mail)
     */
    async inspencionarDominios(host: string): Promise<DnsInspectResult> {
        const inicio = performance.now();
        const [v4Res, v6Res, mxRes] = await Promise.allSettled([
            dns.resolve4(host),
            dns.resolve6(host),
            dns.resolveMx(host),
        ]);

        const errors: DnsInspectResult['errors'] = {};
        const ipv4 = v4Res.status === 'fulfilled' ? v4Res.value : [];
        if (v4Res.status === 'rejected') {
            errors.ipv4 = (v4Res.reason as NodeJS.ErrnoException)?.code ?? 'ERRO';
        }

        const ipv6 = v6Res.status === 'fulfilled' ? v6Res.value : [];
        if (v6Res.status === 'rejected') {
            errors.ipv6 = (v6Res.reason as NodeJS.ErrnoException)?.code ?? 'ERRO';
        }

        const mx =
            mxRes.status === 'fulfilled'
                ? [...mxRes.value].sort((a, b) => a.priority - b.priority)
                : [];
        if (mxRes.status === 'rejected') {
            errors.mx = (mxRes.reason as NodeJS.ErrnoException)?.code ?? 'ERRO';
        }

        const success = ipv4.length > 0 || ipv6.length > 0 || mx.length > 0;

        return {
            success,
            host,
            ipv4,
            ipv6,
            mx,
            ms: Math.round(performance.now() - inicio),
            ...(Object.keys(errors).length > 0 ? { errors } : {}),
        };
    }
}

if (import.meta.main) {
    const [host = 'google.com'] = process.argv.slice(2);
    const checker = new DnsCheck();
    console.log(await checker.getPrimeiroIP(host));
    console.log(await checker.inspencionarDominios(host));
}
