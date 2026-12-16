import dns from 'node:dns/promises';

export default class DnsCheck {
    /**
     * 
     * @param host host a ser procurado, por exemplo: sistemaX.test ou site.com.br
     * @param [family=0] busca com base no tipo de IP 
     * @returns retorna um objeto ou array de objetos caso all seja true
     * contendo address e qual família ele pertence
     */
    async getPrimeiroIP(host: string, family: 0 | 4 | 6 = 0): Promise<Object | string> {
        try {
            const addresses = await dns.lookup(host, {
                all: true,
                family: family
            });

            return {
                sucess: true,
                host,
                addresses
            };
        } catch (error: any) {
            const err = error as NodeJS.ErrnoException
            return {
                sucess: false,
                host,
                addresses: [],
                errorCode: err.code ?? 'DESCONHECIDO'
            };
        }
    }

    /**
     * 
     * @param host host onde será realizada a verificação do ip
     * @returns retorna um objeto contendo os ips v4 e v6 juntamente com o servidor SMTP
     */
    async inspencionarDominios(host: string): Promise<object> {
        const IPv4 = await dns.resolve4(host);
        const IPv6 = await dns.resolve6(host);
        const emails = await dns.resolveMx(host);

        return {
            host: host,
            ipv4: IPv4,
            ipv6: IPv6,
            emails: emails
        }
    }
}