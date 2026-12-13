import { z } from 'zod';
import { email, label, password, short } from '../../shared/validation';

export const credentials = z
  .object({
    email,
    password: z
      .string()
      .min(1)
      .max(72)
      .refine((value) => Buffer.byteLength(value) <= 72),
  })
  .strict();
export const passwordLink = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password }).strict();
export const profileUpdate = z.object({ name: label.optional(), phone: short.optional() }).strict();
export const passwordChange = z.object({ currentPassword: credentials.shape.password, password }).strict();
export const resetAddress = z.object({ email }).strict();
