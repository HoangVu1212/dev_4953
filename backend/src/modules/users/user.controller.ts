import type { Request, Response } from 'express';
import { workbook } from '../../shared/excel';
import { ok, page, paramId } from '../../shared/http';
import { employeeColumns, previewEmployees } from './user-excel';
import * as service from './user.service';
import * as schema from './user.validation';

export const list = async (req: Request, res: Response) =>
  page(res, await service.userList(schema.listSchema.parse(req.query)));
export const summary = async (_req: Request, res: Response) => ok(res, await service.userSummary());
export const create = async (req: Request, res: Response) =>
  ok(res, await service.createUser(schema.createSchema.parse(req.body)), {}, 201);
export const inviteBulk = async (req: Request, res: Response) =>
  ok(res, await service.inviteEmployees(schema.batchSchema.parse(req.body).employees));
export const previewExcel = async (req: Request, res: Response) => ok(res, await previewEmployees(req.file));
export const excelTemplate = (_req: Request, res: Response) =>
  workbook(res, 'mau-moi-nhan-vien', 'Danh sách nhân viên', employeeColumns, []);
export const detail = async (req: Request, res: Response) => ok(res, await service.userDetail(paramId(req)));
export const edit = async (req: Request, res: Response) =>
  ok(res, await service.changeUser(paramId(req), schema.editSchema.parse(req.body), req.identity!.id));
export const archive = async (req: Request, res: Response) =>
  ok(
    res,
    await service.changeUser(paramId(req), { deletedAt: new Date(), status: 'DISABLED' }, req.identity!.id),
  );
export const changeRole = async (req: Request, res: Response) =>
  ok(res, await service.changeUser(paramId(req), schema.roleSchema.parse(req.body), req.identity!.id));
export const changeStatus = async (req: Request, res: Response) =>
  ok(res, await service.changeUser(paramId(req), schema.statusSchema.parse(req.body), req.identity!.id));
export const revokeSessions = async (req: Request, res: Response) =>
  ok(res, await service.revokeUserSessions(paramId(req)));
export const resendActivation = async (req: Request, res: Response) =>
  ok(res, await service.sendUserLink(paramId(req), 'activation'));
export const resetPassword = async (req: Request, res: Response) =>
  ok(res, await service.sendUserLink(paramId(req), 'reset'));
