import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { Types, type ClientSession } from 'mongoose';
import { z } from 'zod';
import { env, seconds } from '../../config/env';
import { deliver } from '../../config/mail';
import { permissions } from '../../constants/permissions';
import { active, atomic, repository } from '../../shared/database';
import { conflict, HttpError, invalid, unauthorized } from '../../shared/errors';
import type { Identity } from '../../shared/http';
import { id } from '../../shared/validation';
import { events } from '../../sockets/events';
import { User, type UserRecord } from '../users/user.model';
import { Activation, Refresh, Reset } from './auth.model';

const users = repository(User);
const claim = z.object({ sub: id, sid: id, jti: z.string().optional() });
const hidden = '+passwordHash +failures +lockedUntil +sessionVersion';
const opaque = () => randomBytes(32).toString('hex');
const hash = (v: string) => createHash('sha256').update(v).digest('hex');
export const hashPassword = (v: string) => bcrypt.hash(v, 12);
const fallback = hashPassword(opaque());
export function profile(user: UserRecord) {
  const {
    _id,
    employeeCode,
    name,
    email,
    role,
    status,
    phone,
    department,
    notes,
    mustChangePassword,
    createdAt,
    updatedAt,
  } = user;
  return {
    _id,
    employeeCode,
    name,
    email,
    role,
    status,
    phone,
    department,
    notes,
    mustChangePassword,
    createdAt,
    updatedAt,
    permissions: permissions(role),
  };
}
function decode(token: string, mode: 'access' | 'refresh') {
  try {
    return claim.parse(
      jwt.verify(token, mode === 'access' ? env.JWT_ACCESS_SECRET : env.JWT_REFRESH_SECRET, {
        algorithms: ['HS256'],
        audience: mode,
        issuer: 'nakano-cnc',
      }),
    );
  } catch {
    throw unauthorized();
  }
}
function tokens(user: UserRecord, sid: string, jti: string, expiry: Date) {
  return {
    user: profile(user),
    accessToken: jwt.sign({ sid }, env.JWT_ACCESS_SECRET, {
      subject: String(user._id),
      algorithm: 'HS256',
      issuer: 'nakano-cnc',
      audience: 'access',
      expiresIn: seconds(env.JWT_ACCESS_EXPIRES_IN),
    }),
    refreshToken: jwt.sign({ sid, exp: Math.floor(expiry.getTime() / 1000) }, env.JWT_REFRESH_SECRET, {
      subject: String(user._id),
      jwtid: jti,
      algorithm: 'HS256',
      issuer: 'nakano-cnc',
      audience: 'refresh',
    }),
    expiry,
  };
}
export async function verifyAccess(token: string): Promise<Identity> {
  const { sub, sid } = decode(token, 'access');
  const [user, session] = await Promise.all([
    User.findOne({ _id: sub, status: 'ACTIVE', ...active })
      .select('+sessionVersion')
      .lean(),
    Refresh.findOne({ _id: sid, user: sub, revokedAt: null, expiresAt: { $gt: new Date() } }).lean(),
  ]);
  if (!user || !session || session.version !== user.sessionVersion) throw unauthorized();
  return { id: sub, sid, role: user.role, name: user.name, mustChangePassword: user.mustChangePassword };
}
export async function login(email: string, password: string) {
  const user = await User.findOne({ email, ...active })
    .select(hidden)
    .lean();
  const valid = await bcrypt.compare(password, user?.passwordHash ?? (await fallback));
  const wrong = new HttpError(401, 'LOGIN_FAILED', 'Email hoặc mật khẩu không đúng xin vui lòng thử lại');
  if (!user || user.status !== 'ACTIVE') throw wrong;
  if (user.lockedUntil && user.lockedUntil > new Date())
    throw new HttpError(429, 'LOGIN_THROTTLED', 'Hãy thử lại sau 15 phút');
  if (!valid) {
    if (user.lockedUntil)
      await User.updateOne(
        { _id: user._id, lockedUntil: user.lockedUntil },
        { $set: { failures: 0 }, $unset: { lockedUntil: 1 } },
      );
    const failed = await User.findOneAndUpdate(
      { _id: user._id, lockedUntil: null, status: 'ACTIVE' },
      { $inc: { failures: 1 } },
      { new: true },
    ).select('+failures');
    if ((failed?.failures ?? 0) >= 5)
      await User.updateOne(
        { _id: user._id, lockedUntil: null, failures: { $gte: 5 } },
        { $set: { lockedUntil: new Date(Date.now() + 900000) } },
      );
    throw wrong;
  }
  const sid = new Types.ObjectId();
  const jti = opaque();
  const expiry = new Date(Date.now() + seconds(env.JWT_REFRESH_EXPIRES_IN) * 1000);
  await atomic(async (session) => {
    const current = await User.updateOne(
      {
        _id: user._id,
        status: 'ACTIVE',
        ...active,
        sessionVersion: user.sessionVersion,
        passwordHash: user.passwordHash,
        $or: [{ lockedUntil: null }, { lockedUntil: { $lte: new Date() } }],
      },
      { $set: { failures: 0 }, $unset: { lockedUntil: 1 } },
      { session },
    );
    if (!current.matchedCount) throw wrong;
    await Refresh.create(
      [{ _id: sid, user: user._id, digest: hash(jti), version: user.sessionVersion, expiresAt: expiry }],
      { session },
    );
  });
  return tokens(user, String(sid), jti, expiry);
}
export async function refresh(token: string) {
  const { sub, sid, jti } = decode(token, 'refresh');
  if (!jti) throw unauthorized();
  const user = await User.findOne({ _id: sub, status: 'ACTIVE', ...active })
    .select('+sessionVersion')
    .lean();
  if (!user) throw unauthorized();
  const next = opaque();
  const filter = {
    _id: sid,
    user: sub,
    version: user.sessionVersion,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  };
  const rotated = await Refresh.findOneAndUpdate(
    { ...filter, digest: hash(jti) },
    { $set: { digest: hash(next) } },
    { new: true },
  ).lean();
  if (!rotated) {
    const result = await Refresh.updateOne(filter, { $set: { revokedAt: new Date() } });
    if (result.modifiedCount) events.emit('revoke', sub, sid);
    throw unauthorized();
  }
  return tokens(user, sid, next, rotated.expiresAt);
}
export async function logout(raw: string | undefined) {
  if (!raw) return;
  let token: z.infer<typeof claim>;
  try {
    token = decode(raw, 'refresh');
  } catch {
    return;
  }
  const { sub, sid, jti } = token;
  if (!jti) return;
  const result = await Refresh.updateOne(
    { _id: sid, user: sub, digest: hash(jti), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
  if (result.modifiedCount) events.emit('revoke', sub, sid);
}
export async function revoke(userId: string, session: ClientSession) {
  await User.updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } }, { session });
  await Refresh.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { session },
  );
  await Reset.updateMany({ user: userId, usedAt: null }, { $set: { usedAt: new Date() } }, { session });
  await Activation.updateMany({ user: userId, usedAt: null }, { $set: { usedAt: new Date() } }, { session });
}
const links = {
  activation: { model: Activation, status: 'PENDING_ACTIVATION', path: '/activate-account', ttl: 86400000 },
  reset: { model: Reset, status: 'ACTIVE', path: '/reset-password', ttl: 1800000 },
} as const;
export async function issueLink(userId: string, kind: keyof typeof links) {
  const definition = links[kind];
  const user = await User.findOne({ _id: userId, status: definition.status, ...active })
    .select('+sessionVersion')
    .lean();
  if (!user) throw conflict('Trạng thái tài khoản không phù hợp để gửi liên kết');
  const raw = opaque();
  await definition.model.create({
    user: userId,
    digest: hash(raw),
    version: user.sessionVersion,
    expiresAt: new Date(Date.now() + definition.ttl),
  });
  return deliver(
    user.email,
    kind === 'activation' ? 'activation' : 'forgot',
    env.CLIENT_URL + definition.path + '#token=' + raw,
  );
}
export async function forgot(email: string) {
  const user = await User.findOne({ email, status: 'ACTIVE', ...active }, '_id').lean();
  if (user) void issueLink(String(user._id), 'reset').catch(() => console.error('Could not send reset link'));
}
export async function consume(raw: string, password: string, kind: keyof typeof links) {
  const definition = links[kind],
    passwordHash = await hashPassword(password);
  const user = await atomic(async (session) => {
    const now = new Date();
    const link = await definition.model.findOneAndUpdate(
      { digest: hash(raw), usedAt: null, expiresAt: { $gt: now } },
      { $set: { usedAt: now } },
      { new: true, session },
    );
    if (!link) throw invalid('Liên kết không hợp lệ hoặc đã hết hạn');
    const changed = await User.findOneAndUpdate(
      { _id: link.user, status: definition.status, sessionVersion: link.version, ...active },
      {
        $set: { passwordHash, status: 'ACTIVE', mustChangePassword: false, failures: 0 },
        $unset: { lockedUntil: 1 },
      },
      { new: true, session },
    );
    if (!changed) throw invalid('Liên kết không hợp lệ hoặc đã hết hạn');
    await revoke(String(changed._id), session);
    return changed;
  });
  events.emit('revoke', String(user._id));
  void deliver(user.email, 'password');
}
export const me = async (id: string) => profile(await users.get(id, active));
export async function updateMe(id: string, values: { name?: string; phone?: string }) {
  const result = await users.update({ _id: id, status: 'ACTIVE', ...active }, values);
  if (!result) throw unauthorized();
  return profile(result);
}
export async function changePassword(id: string, current: string, next: string) {
  const user = await User.findOne({ _id: id, status: 'ACTIVE', ...active })
    .select(hidden)
    .lean();
  if (!user || !(await bcrypt.compare(current, user.passwordHash)))
    throw invalid('Mật khẩu hiện tại không đúng');
  if (current === next) throw invalid('Hãy chọn mật khẩu khác mật khẩu hiện tại');
  const passwordHash = await hashPassword(next);
  await atomic(async (session) => {
    const result = await users.update(
      {
        _id: id,
        status: 'ACTIVE',
        ...active,
        sessionVersion: user.sessionVersion,
        passwordHash: user.passwordHash,
      },
      { passwordHash, mustChangePassword: false },
      session,
    );
    if (!result) throw unauthorized();
    await revoke(id, session);
  });
  events.emit('revoke', id);
  void deliver(user.email, 'password');
}
