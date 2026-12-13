import type { Request, Response } from 'express';
import { ok, page, paramId } from '../../shared/http';
import { calculate } from './cutting.calculator';
import * as service from './cutting.service';
import { modeList, modePatch, modeSchema } from './cutting.validation';

export const list = async (req: Request, res: Response) =>
  page(res, await service.listModes(modeList.parse(req.query)));

export const calculateMode = (req: Request, res: Response) => ok(res, calculate(req.body));

export const listForTool = async (req: Request, res: Response) =>
  page(res, await service.listToolModes(paramId(req, 'toolId'), modeList.parse(req.query)));

export const create = async (req: Request, res: Response) =>
  ok(res, await service.createMode(paramId(req, 'toolId'), modeSchema.parse(req.body)), {}, 201);

export const update = async (req: Request, res: Response) =>
  ok(res, await service.updateMode(paramId(req), modePatch.parse(req.body)));

export async function archive(req: Request, res: Response) {
  await service.archiveMode(paramId(req));
  ok(res);
}
