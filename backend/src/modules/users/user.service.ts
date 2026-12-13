import { randomBytes } from 'node:crypto';
import type { z } from 'zod';
import { deliver } from '../../config/mail';
import { active, atomic, repository, search, type Page } from '../../shared/database';
import { conflict, forbidden, missing } from '../../shared/errors';
import { events } from '../../sockets/events';
import { hashPassword, issueLink, profile, revoke } from '../auth/auth.service';
import { SystemSetting } from '../settings/settings.model';
import { User, type UserRecord } from './user.model';
import { inviteRow, type NewEmployee, type createSchema } from './user.validation';
const repo = repository(User);
// Archived accounts remain visible to administrators under their disabled status.
const managedAccounts = { $or: [active, { status: 'DISABLED' }] };
export const userList = (query: Page & { role?: string; status?: string }) =>
  repo.list(
    {
      $and: [managedAccounts, search(['name', 'email', 'employeeCode'], query.q)],
      ...(query.role && { role: query.role }),
      ...(query.status && { status: query.status }),
    },
    query,
    ['name', 'email', 'employeeCode', 'role', 'status'],
  );
export async function userSummary() {
  const groups = await User.aggregate<{ _id: UserRecord['status']; count: number }>([
    { $match: managedAccounts },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  return {
    total: groups.reduce((total, group) => total + group.count, 0),
    byStatus: Object.fromEntries(groups.map(({ _id, count }) => [_id, count])),
  };
}
export const userDetail = async (id: string) => profile(await repo.get(id, managedAccounts));
async function persistUser(fields: NewEmployee, temporaryPassword?: string) {
  const passwordHash = await hashPassword(temporaryPassword ?? randomBytes(32).toString('hex'));
  return repo.create({
    ...fields,
    passwordHash,
    status: temporaryPassword ? 'ACTIVE' : 'PENDING_ACTIVATION',
    mustChangePassword: Boolean(temporaryPassword),
  });
}

async function sendActivation(userId: string): Promise<Awaited<ReturnType<typeof issueLink>>> {
  try {
    return await issueLink(userId, 'activation');
  } catch {
    console.error('Could not create account activation link');
    return 'FAILED';
  }
}

export async function createUser(input: z.infer<typeof createSchema>) {
  const { mode, temporaryPassword, ...fields } = input;
  const password =
    mode === 'temporary' ? (temporaryPassword ?? randomBytes(18).toString('base64url')) : undefined;
  const user = await persistUser(fields, password);
  const emailDelivery = password
    ? await deliver(user.email, 'account', { temporaryPassword: password })
    : await sendActivation(String(user._id));
  return { ...profile(user), emailDelivery };
}

type InviteResult = { row: number } & (
  | { status: 'CREATED'; userId: string; emailDelivery: Awaited<ReturnType<typeof issueLink>> }
  | { status: 'INVALID' | 'DUPLICATE' | 'FAILED'; message: string }
);

const invalidFields: Record<string, string> = {
  employeeCode: 'Mã nhân viên không hợp lệ hoặc đang để trống.',
  name: 'Họ và tên không hợp lệ hoặc đang để trống.',
  email: 'Email không hợp lệ hoặc đang để trống.',
  phone: 'Số điện thoại quá dài.',
  department: 'Tên bộ phận quá dài.',
  role: 'Hãy chọn một vai trò nhân viên hợp lệ.',
};

export async function inviteEmployees(employees: Array<Record<string, unknown>>) {
  const results = new Array<InviteResult>(employees.length);
  const created: { index: number; userId: string }[] = [];

  // Preserve input order when several rows have the same email or employee code.
  for (const [index, employee] of employees.entries()) {
    const row = index + 1;
    const parsed = inviteRow.safeParse(employee);
    if (!parsed.success) {
      const message = parsed.error.issues
        .map(({ path }) => invalidFields[String(path[0])] ?? 'Dòng có trường dữ liệu không được hỗ trợ.')
        .join(' ');
      results[index] = { row, status: 'INVALID', message };
      continue;
    }
    try {
      const user = await persistUser(parsed.data);
      created.push({ index, userId: String(user._id) });
    } catch (error) {
      const duplicate = error instanceof Error && 'code' in error && error.code === 11000;
      results[index] = duplicate
        ? { row, status: 'DUPLICATE', message: 'Email hoặc mã nhân viên đã tồn tại.' }
        : { row, status: 'FAILED', message: 'Không thể tạo tài khoản. Vui lòng thử lại.' };
      if (!duplicate) console.error('Could not persist employee from batch invitation');
    }
  }

  // Limit SMTP concurrency and record the delivery outcome separately from account creation.
  for (let start = 0; start < created.length; start += 5) {
    await Promise.all(
      created.slice(start, start + 5).map(async ({ index, userId }) => {
        results[index] = {
          row: index + 1,
          status: 'CREATED',
          userId,
          emailDelivery: await sendActivation(userId),
        };
      }),
    );
  }
  return results;
}
type Change = Partial<
  Pick<
    UserRecord,
    'name' | 'email' | 'employeeCode' | 'phone' | 'department' | 'notes' | 'role' | 'status' | 'deletedAt'
  >
>;
export async function changeUser(id: string, changes: Change, actorId: string) {
  const result = await atomic(async (session) => {
    const before = await repo.get(id, managedAccounts, session);
    const affectsAccess = Boolean(changes.status || changes.role || changes.email || changes.deletedAt);
    if (id === actorId && (changes.role || changes.status || changes.deletedAt)) throw forbidden();
    if (changes.deletedAt && before.deletedAt) return { after: before, affectsAccess: false };
    if (changes.status === 'PENDING_ACTIVATION' && before.status !== 'PENDING_ACTIVATION')
      throw conflict('Chỉ tài khoản mới có thể chờ kích hoạt');
    if (before.status === 'PENDING_ACTIVATION' && changes.status === 'ACTIVE')
      throw conflict('Tài khoản cần thiết lập mật khẩu qua liên kết kích hoạt');
    if (
      before.role === 'ADMIN' &&
      before.status === 'ACTIVE' &&
      ((changes.role && changes.role !== 'ADMIN') ||
        (changes.status && changes.status !== 'ACTIVE') ||
        changes.deletedAt)
    ) {
      await SystemSetting.updateOne(
        { key: 'active-admin-guard' },
        { $inc: { revision: 1 } },
        { upsert: true, session },
      );
      if ((await User.countDocuments({ role: 'ADMIN', status: 'ACTIVE', ...active }).session(session)) <= 1)
        throw conflict('Không thể vô hiệu hóa quản trị viên cuối cùng');
    }
    const update =
      before.deletedAt && changes.status && changes.status !== 'DISABLED'
        ? { ...changes, deletedAt: null }
        : changes;
    const after = Object.keys(update).length
      ? await repo.update({ _id: id, ...managedAccounts }, update, session)
      : before;
    if (!after) throw missing('Tài khoản');
    if (affectsAccess) await revoke(id, session);
    return { after, affectsAccess };
  });
  if (changes.status === 'LOCKED') events.emit('locked', id);
  if (result.affectsAccess) events.emit('revoke', id);
  if (changes.status === 'LOCKED') void deliver(result.after.email, 'locked');
  return profile(result.after);
}
export async function revokeUserSessions(id: string) {
  const user = await atomic(async (session) => {
    const account = await repo.get(id, managedAccounts, session);
    await revoke(id, session);
    return account;
  });
  events.emit('revoke', id);
  return profile(user);
}

export async function sendUserLink(id: string, kind: 'activation' | 'reset') {
  await repo.get(id, active);
  const emailDelivery = await issueLink(id, kind);
  return { emailDelivery };
}
