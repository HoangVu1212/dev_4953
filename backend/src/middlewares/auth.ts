import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { can, type Permission, type Role } from '../constants/permissions';
import { verifyAccess } from '../modules/auth/auth.service';
import { forbidden, HttpError, unauthorized } from '../shared/errors';
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = req.get('authorization');
  if (!token?.startsWith('Bearer ')) throw unauthorized();
  req.identity = await verifyAccess(token.slice(7));
  next();
};
export const requirePermission =
  (permission: Permission): RequestHandler =>
  (req, _res, next) => {
    if (!req.identity || !can(req.identity.role, permission)) throw forbidden();
    next();
  };
export const authorize =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.identity || !roles.includes(req.identity.role)) throw forbidden();
    next();
  };
export const requirePasswordChange: RequestHandler = (req, _res, next) => {
  if (req.identity?.mustChangePassword)
    throw new HttpError(403, 'PASSWORD_CHANGE_REQUIRED', 'Bạn cần đổi mật khẩu tạm thời');
  next();
};
export const cookieOrigin: RequestHandler = (req, _res, next) => {
  if (req.get('origin') !== env.CLIENT_URL) throw forbidden();
  next();
};
