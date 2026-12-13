import type { Request, Response, RequestHandler, ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { MulterError } from 'multer';
import { HttpError, missing } from './errors';
import { id } from './validation';
import type { Role } from '../constants/permissions';
export interface Identity {
  id: string;
  sid: string;
  role: Role;
  name: string;
  mustChangePassword: boolean;
}
export type Actor = Partial<Pick<Identity, 'id' | 'role' | 'name'>>;

declare module 'express-serve-static-core' {
  interface Request {
    identity?: Identity;
  }
}
export const actorOf = (req: Request): Actor => ({
  id: req.identity?.id,
  role: req.identity?.role,
  name: req.identity?.name,
});
export const paramId = (req: Request, key = 'id') => id.parse(req.params[key]);
export const ok = (res: Response, data: unknown = null, meta = {}, status = 200) =>
  res.status(status).json({ success: true, message: 'Thao tác thành công', data, meta });
export const page = (res: Response, result: { data: unknown; meta: object }) =>
  ok(res, result.data, result.meta);
export const notFound: RequestHandler = (_req, _res, next) => next(missing('Đường dẫn'));
export const errors: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  let e: unknown = err;
  if (err instanceof ZodError)
    e = new HttpError(
      422,
      'VALIDATION_ERROR',
      'Dữ liệu không hợp lệ',
      err.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
    );
  else if (err instanceof MulterError)
    e = new HttpError(
      400,
      'UPLOAD_ERROR',
      err.code === 'LIMIT_FILE_SIZE' ? 'Tệp vượt kích thước cho phép' : 'Tệp tải lên không hợp lệ',
    );
  else if (err?.code === 11000) e = new HttpError(409, 'DUPLICATE', 'Mã hoặc giá trị duy nhất đã tồn tại');
  else if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large')
    e = new HttpError(400, 'INVALID_BODY', 'JSON không hợp lệ hoặc vượt kích thước');
  if (!(e instanceof HttpError)) {
    console.error('API request failed', err?.name, typeof err?.code === 'number' ? err.code : '');
    e = new HttpError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống');
  }
  const reason = e as HttpError;
  res
    .status(reason.status)
    .json({ success: false, message: reason.message, errorCode: reason.code, errors: reason.details });
};
