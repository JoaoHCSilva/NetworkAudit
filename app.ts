import express, { type Express, type Request, type Response } from 'express';
import router from './routes/web.ts';
import 'dotenv/config'

const app = express();
const port = process.env.PORT ?? 3000;

app.use('/', router);

app.listen(port, () => {
    console.log(`Servidor rodando em http://localhost:${port}`);
})
