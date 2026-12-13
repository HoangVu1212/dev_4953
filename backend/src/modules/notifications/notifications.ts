import { z } from 'zod';
import { roles, type Role } from '../../constants/permissions';
import { endpoint } from '../../routes/registry';
import { active, collection, ref, repository, search, type Entity } from '../../shared/database';
import { missing } from '../../shared/errors';
import { ok, page, paramId } from '../../shared/http';
import { pagination, short } from '../../shared/validation';
import { events } from '../../sockets/events';
import { deliver } from '../../config/mail';
import { User } from '../users/user.model';
interface Notification extends Entity {
  user: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  readAt?: Date;
}
export const Notification = collection<Notification>(
  'Notification',
  'notifications',
  {
    user: ref('User'),
    type: String,
    title: String,
    body: String,
    link: String,
    readAt: Date,
  },
  [[{ user: 1, readAt: 1, createdAt: -1 }]],
);
const repo = repository(Notification);
const query = pagination.extend({ unread: z.enum(['true', 'false']).optional(), type: short.optional() });
const tag = 'Notifications';
endpoint('get', '/notifications', tag, 'Danh sách thông báo', { query }, async (req, res) => {
  const q = query.parse(req.query);
  return page(
    res,
    await repo.list(
      {
        user: req.identity!.id,
        ...search(['title', 'body'], q.q),
        ...(q.type && { type: q.type }),
        ...(q.unread && { readAt: q.unread === 'true' ? null : { $ne: null } }),
      },
      q,
      ['title', 'createdAt'],
    ),
  );
});
endpoint('get', '/notifications/unread-count', tag, 'Số thông báo chưa đọc', {}, async (req, res) =>
  ok(res, { count: await Notification.countDocuments({ user: req.identity!.id, readAt: null }) }),
);
endpoint('patch', '/notifications/read-all', tag, 'Đọc toàn bộ thông báo', {}, async (req, res) => {
  await Notification.updateMany({ user: req.identity!.id, readAt: null }, { $set: { readAt: new Date() } });
  ok(res);
});
endpoint('patch', '/notifications/:id/read', tag, 'Đánh dấu đã đọc', {}, async (req, res) => {
  const updated = await repo.update({ _id: paramId(req), user: req.identity!.id }, { readAt: new Date() });
  if (!updated) throw missing('Thông báo');
  return ok(res, updated);
});
export const signal = (type: string, allowed: readonly Role[] = roles) =>
  events.emit('signal', type, allowed);
type Template = 'approved' | 'checked' | 'activation' | 'low' | 'revision';
export async function notify(
  type: string,
  title: string,
  body: string,
  link: string,
  allowed: readonly Role[],
  template?: Template,
) {
  try {
    const users = await User.find(
      { role: { $in: allowed }, status: 'ACTIVE', ...active },
      '_id email',
    ).lean();
    if (!users.length) return;
    const messages = await Notification.insertMany(
      users.map((user) => ({ user: user._id, type, title, body, link })),
    );
    messages.forEach((message) => events.emit('notice', String(message.user), message.toObject()));
    if (template) for (const user of users) void deliver(user.email, template, body);
  } catch {
    console.error('Could not record notifications');
  }
}
