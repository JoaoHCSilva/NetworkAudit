import dns from 'node:dns'

class TestNetworkConnection {
    async resolveDNS(host: string) {
        const options = {
            family: 6,
            all: true,
            hints: dns.ADDRCONFIG | dns.V4MAPPED,
        }
        return await dns.resolve(host, options, (err: Error, addresses: array<string>) => {
        });
    }
}