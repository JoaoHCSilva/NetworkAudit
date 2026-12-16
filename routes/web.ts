import express, { type Request, type Response } from 'express';
import DnsResolveController from '../app/Http/Controllers/DnsResolveController.ts';
import { fileURLToPath } from 'node:url';

const router = express.Router();
const dnsResolveController = new DnsResolveController();


router.get('/', (req: Request, res: Response) => {
    res.sendFile(
        fileURLToPath(
            new URL("../src/index.html", import.meta.url)
        ));
});

router.get('/resolvedns', (req: Request, res: Response) => {
    return dnsResolveController.index(req, res)
});

router.get('/resolvedns/inspect', (req: Request, res: Response) => {
    return dnsResolveController.inspecaodedominios(req, res);
})

export default router;