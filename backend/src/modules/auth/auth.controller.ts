import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import { unauthorized } from '../../shared/errors';
import { ok } from '../../shared/http';
import * as service from './auth.service';
import { credentials, passwordChange, passwordLink, profileUpdate, resetAddress } from './auth.validation';

const cookieName = 'nakano_refresh';
const cookie: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
  path: '/api/v1/auth',
};

function session(res: Response, value: Awaited<ReturnType<typeof service.login>>) {
  res.cookie(cookieName, value.refreshToken, { ...cookie, expires: value.expiry });
  return ok(res, { accessToken: value.accessToken, user: value.user });
}

export async function login(req: Request, res: Response) {
  const { email, password } = credentials.parse(req.body);
  return session(res, await service.login(email, password));
}

export async function refresh(req: Request, res: Response) {
  const token = req.cookies[cookieName];
  if (typeof token !== 'string') throw unauthorized();
  return session(res, await service.refresh(token));
}

export async function logout(req: Request, res: Response) {
  await service.logout(req.cookies[cookieName]);
  res.clearCookie(cookieName, cookie);
  ok(res);
}

export const me = async (req: Request, res: Response) => ok(res, await service.me(req.identity!.id));

export const updateMe = async (req: Request, res: Response) =>
  ok(res, await service.updateMe(req.identity!.id, profileUpdate.parse(req.body)));

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, password } = passwordChange.parse(req.body);
  await service.changePassword(req.identity!.id, currentPassword, password);
  res.clearCookie(cookieName, cookie);
  ok(res);
}

export async function forgot(req: Request, res: Response) {
  await service.forgot(resetAddress.parse(req.body).email);
  ok(res);
}

export const consume = (kind: 'activation' | 'reset') => async (req: Request, res: Response) => {
  const { token, password } = passwordLink.parse(req.body);
  await service.consume(token, password, kind);
  ok(res);
};
