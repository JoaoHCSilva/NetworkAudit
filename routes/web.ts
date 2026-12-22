import express, { type Request, type Response } from 'express';
import DnsResolveController from '../app/Http/Controllers/DnsResolveController.ts';
import NetworkAuditController from '../app/Http/Controllers/NetworkAuditController.ts';

const router = express.Router();
const dnsResolveController = new DnsResolveController();
const auditController = new NetworkAuditController();

// Rotas legadas (mantidas por retrocompatibilidade)
router.get('/resolvedns', (req: Request, res: Response) => {
    return dnsResolveController.index(req, res);
});

router.get('/resolvedns/inspect', (req: Request, res: Response) => {
    return dnsResolveController.inspecaodedominios(req, res);
});

// API REST padronizada (/api/*)
router.get('/api/health', (req: Request, res: Response) => auditController.health(req, res));
router.get('/api/dns/lookup', (req: Request, res: Response) => auditController.dnsLookup(req, res));
router.get('/api/dns/inspect', (req: Request, res: Response) => auditController.dnsInspect(req, res));
router.get('/api/tcp', (req: Request, res: Response) => auditController.tcpCheck(req, res));
router.post('/api/http', (req: Request, res: Response) => auditController.httpCheckHandler(req, res));
router.get('/api/http', (req: Request, res: Response) => auditController.httpCheckHandler(req, res));
router.get('/api/tls', (req: Request, res: Response) => auditController.tlsCheckHandler(req, res));
router.get('/api/tnc', (req: Request, res: Response) => auditController.tncCheck(req, res));
router.get('/api/audit', (req: Request, res: Response) => auditController.fullAudit(req, res));
router.post('/api/monitor', (req: Request, res: Response) => auditController.monitorTargets(req, res));
router.get('/api/latency', (req: Request, res: Response) => auditController.latencyCheck(req, res));
router.get('/api/speed/download', (req: Request, res: Response) => auditController.speedDownload(req, res));
router.get('/api/speed/upload', (req: Request, res: Response) => auditController.speedUpload(req, res));
router.post('/api/speed/upload', (req: Request, res: Response) => auditController.speedUpload(req, res));
router.get('/api/speedtest/stream', (req: Request, res: Response) => auditController.speedTestStream(req, res));

export default router;
