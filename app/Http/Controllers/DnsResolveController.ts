import Controller from "./Controller.ts";
import DnsCheck from "../../../modules/dns-check.ts";
import { type Request, type Response } from "express";
const dnscheck = new DnsCheck();

export default class DnsResolveController extends Controller {
    async index(req: Request, res: Response) {
        const host: string = this.query(req).host

        if (typeof host !== "string" || host.trim() === "") {
            res.status(400).send({
                "messagem": "Informe um host válido"
            });
            return;
        }

        const retorno = await dnscheck.getPrimeiroIP(host.trim());

        res.send(retorno);
    }

    async inspecaodedominios(req: Request, res: Response) {
        const host: string = this.query(req).host;

        if (typeof host !== "string" || host.trim() === "") {
            res.status(400).send({
                "messagem": "Informe um host válido"
            });
            return;
        }

        const retorno = await dnscheck.inspencionarDominios(host.trim());
        res.send(retorno);
    }
}