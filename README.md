# NetworkAudit

Aplicação web e API REST em **TypeScript (Node.js + Express)** com interface em **Vue 3 + Vite + Tailwind CSS** para diagnóstico, monitoramento e auditoria rápida de rede.

## Principais Recursos

- **Auditoria Completa (`/audit` · `GET /api/audit`)**: visão consolidada de conectividade e saúde de um domínio/host.
- **DNS (`/dns` · `GET /api/dns/lookup`, `GET /api/dns/inspect`)**: resolução e inspeção detalhada de registros DNS.
- **TCP (`/tcp` · `GET /api/tcp`)**: teste de conectividade em múltiplas portas com controle de timeout.
- **HTTP/HTTPS (`/http` · `GET/POST /api/http`)**: inspeção de requisições HTTP, status, cabeçalhos e latência.
- **TLS/SSL (`/tls` · `GET /api/tls`)**: verificação de certificados, protocolo negociado, validade e SANs.
- **Test-NetConnection (`/tnc` · `GET /api/tnc`)**: diagnóstico combinado de DNS, porta TCP e ping ICMP opcional.
- **Teste de Velocidade & Latência (`/speedtest` · `GET /api/latency`, `/api/speed/*`, `/api/speedtest/stream`)**: medição de latência, download e upload com acompanhamento em tempo real.
- **Monitoramento & Histórico (`POST /api/monitor`)**: acompanhamento de alvos (watchlist) e histórico de auditorias no painel.

## Como Executar

### Localmente (Node.js >= 22.18 / 24.12+)

```bash
# Instalar dependências do backend e frontend
npm install
npm --prefix frontend install

# Gerar o build do frontend
npm --prefix frontend run build

# Iniciar o servidor (porta padrão: 3000)
npm run dev
```

Acesse `http://localhost:3000` (ou a porta configurada em `PORT` no `.env`).

### Com Docker

```bash
docker compose up -d --build
```

> **Nota:** o `docker-compose.yaml` expõe a aplicação na porta `3002` (mapeada para `3000` no container) e utiliza a rede externa `rede_dados_geral`.
