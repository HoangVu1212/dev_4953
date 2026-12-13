import type { Server as HttpServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from '../config/env';
import type { Role } from '../constants/permissions';
import { verifyAccess } from '../modules/auth/auth.service';
import { events, userRoom } from './events';
export function attachSockets(server: HttpServer) {
  const io = new Server(server, {
    cors: { origin: env.CLIENT_URL, credentials: true },
    allowRequest: (req, cb) => cb(null, req.headers.origin === env.CLIENT_URL),
  });
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (typeof token !== 'string') throw new Error();
      socket.data.identity = await verifyAccess(token);
      if (socket.data.identity.mustChangePassword) throw new Error();
      const claims = jwt.decode(token);
      if (!claims || typeof claims === 'string' || !claims.exp) throw new Error();
      socket.data.exp = claims.exp;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });
  io.on('connection', (socket) => {
    const { id, sid, role } = socket.data.identity;
    void socket.join([userRoom(id), 'role:' + role, 'session:' + sid]);
    const timer = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.exp * 1000 - Date.now()));
    socket.on('disconnect', () => clearTimeout(timer));
  });
  const signal = (type: string, allowed: readonly Role[]) =>
    io.to(allowed.map((role) => 'role:' + role)).emit(type);
  const notice = (user: string, payload: unknown) => io.to(userRoom(user)).emit('notification:new', payload);
  const locked = (user: string) => io.to(userRoom(user)).emit('account:locked');
  const revoke = (user: string, sid?: string) =>
    io.in(sid ? 'session:' + sid : userRoom(user)).disconnectSockets(true);
  events.on('signal', signal).on('notice', notice).on('revoke', revoke).on('locked', locked);
  server.on('close', () => {
    events.off('signal', signal).off('notice', notice).off('revoke', revoke).off('locked', locked);
  });
  return io;
}
