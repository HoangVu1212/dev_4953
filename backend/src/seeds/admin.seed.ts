import mongoose from 'mongoose';
import { env } from '../config/env';
import { connectDatabase } from '../config/database';
import { password } from '../shared/validation';
import { User } from '../modules/users/user.model';
import { hashPassword } from '../modules/auth/auth.service';

export async function seedAdmin(email: string, name: string, initialPassword: string) {
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    if (existing.role !== 'ADMIN' || existing.status !== 'ACTIVE' || existing.deletedAt)
      throw new Error('Email đã tồn tại với vai trò hoặc trạng thái khác ADMIN hoạt động');
    return false;
  }
  const passwordHash = await hashPassword(password.parse(initialPassword));
  const result = await User.updateOne(
    { email },
    {
      $setOnInsert: {
        email,
        employeeCode: 'ADMIN',
        name,
        passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        mustChangePassword: false,
      },
    },
    { upsert: true },
  );
  return Boolean(result.upsertedCount);
}
async function main() {
  try {
    if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) throw new Error('Missing configuration');
    await connectDatabase();
    const created = await seedAdmin(env.ADMIN_EMAIL, env.ADMIN_NAME ?? 'Administrator', env.ADMIN_PASSWORD);
    console.log(created ? 'Đã tạo tài khoản ADMIN.' : 'Tài khoản ADMIN đã tồn tại.');
  } catch (error) {
    console.error('Không thể seed ADMIN.', error instanceof Error ? error.name : '');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
if (require.main === module) void main();
