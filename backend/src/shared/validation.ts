import { z } from 'zod';
export const id = z.string().regex(/^[a-f0-9]{24}$/i, 'Mã đối tượng không hợp lệ');
export const short = z.string().trim().max(180);
export const label = short.min(1);
export const note = z.string().trim().max(4000);
export const nonnegative = z.number().finite().min(0).max(1e12);
export const quantity = z.number().int().min(1).max(1_000_000);
export const password = z
  .string()
  .min(10)
  .max(72)
  .refine((v) => Buffer.byteLength(v) <= 72);
export const email = z.string().trim().email().max(254).toLowerCase();
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(v);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
  });
export const pagination = z.object({
  q: short.optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: short.optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});
export const dates = z.object({ from: date.optional(), to: date.optional() });
export function range(from?: string, to?: string) {
  if (!from && !to) return {};
  if (from && to && from > to) throw new Error('Invalid date range');
  return {
    createdAt: {
      ...(from && { $gte: new Date(from + 'T00:00:00+07:00') }),
      ...(to && { $lte: new Date(to + 'T23:59:59.999+07:00') }),
    },
  };
}
