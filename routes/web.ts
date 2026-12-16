import express, { type Request, type Response } from 'express';
import DnsResolveController from '../app/Http/Controllers/DnsResolveController.ts';

const router = express.Router();
const dnsResolveController = new DnsResolveController();


router.get('/resolvedns', (req: Request, res: Response) => {
    return dnsResolveController.index(req, res)
});

router.get('/resolvedns/inspect', (req: Request, res: Response) => {
    return dnsResolveController.inspecaodedominios(req, res);
})

export default router;