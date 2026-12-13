import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import { z } from 'zod';
dotenv.config({ path: existsSync('backend/.env') ? 'backend/.env' : '.env' });
const duration = z.string().regex(/^[1-9]\d*[smhd]$/);
const secret = z
  .string()
  .min(32)
  .refine((v) => !v.startsWith('<'));
const parsed = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    CLIENT_URL: z
      .string()
      .url()
      .default('http://localhost:5173')
      .transform((v) => new URL(v).origin),
    MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
    MONGODB_DB: z
      .string()
      .regex(/^[\w-]+$/)
      .default('CNC_HoangVu_Dev'),
    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
    JWT_ACCESS_EXPIRES_IN: duration.default('15m'),
    JWT_REFRESH_EXPIRES_IN: duration.default('7d'),
    EMAIL_HOST: z.string().default('smtp.gmail.com'),
    EMAIL_PORT: z.coerce.number().int().positive().default(587),
    EMAIL_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    EMAIL_USER: z.string().email().optional(),
    EMAIL_PASS: z.string().optional(),
    ADMIN_NAME: z.string().optional(),
    ADMIN_EMAIL: z
      .string()
      .email()
      .transform((v) => v.toLowerCase())
      .optional(),
    ADMIN_PASSWORD: z.string().optional(),
    MAX_FILE_SIZE: z.coerce.number().int().min(1).max(15_000_000).default(10_485_760),
    TZ: z.string().default('Asia/Ho_Chi_Minh'),
    TRUST_PROXY: z.coerce.number().int().nonnegative().default(0),
  })
  .refine((v) => v.JWT_ACCESS_SECRET !== v.JWT_REFRESH_SECRET, { path: ['JWT_REFRESH_SECRET'] })
  .safeParse(process.env);
if (!parsed.success)
  throw new Error('Cấu hình không hợp lệ: ' + parsed.error.issues.map((e) => e.path.join('.')).join(', '));
export const env = parsed.data;
export const seconds = (v: string) =>
  Number(v.slice(0, -1)) * ({ s: 1, m: 60, h: 3600, d: 86400 }[v.at(-1)!] ?? 0);
