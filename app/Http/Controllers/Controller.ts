import { type Request, type Response } from "express";

export default class Controller {

    query(req: Request): Object {
        return req.query;
    }
}