import express, { type Express, type Request, type Response } from 'express';
import { fileURLToPath } from 'node:url';
import router from './routes/web.ts';
import 'dotenv/config'

const app = express();
const port = process.env.PORT ?? 3000;

app.use(express.json());

const frontendDist = fileURLToPath(new URL('./frontend/dist', import.meta.url));

app.use('/', router);

app.use(express.static(frontendDist))

app.get('/{*splat}', (_req, res) => {
    res.sendFile('index.html', { root: frontendDist })
})

app.listen(port, () => {
    console.log(`Servidor rodando em http://localhost:${port}`);
})
