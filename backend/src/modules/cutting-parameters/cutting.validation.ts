import { z } from 'zod';
import { nonnegative, note, short, label, pagination, id } from '../../shared/validation';
import { iso, machine } from '../tools/tool.validation';

const baseCalc = z
  .object({
    machine,
    diameter: nonnegative.positive(),
    flutes: z.number().int().min(1).max(200).default(1),
    speedMode: z.enum(['VC', 'RPM']),
    speed: nonnegative,
    feedMode: z.enum(['FZ', 'FN', 'FEED']),
    feed: nonnegative,
    ap: nonnegative.default(0),
    ae: nonnegative.default(0),
    override: z.number().min(10).max(150).default(100),
  })
  .strict();
export const calcInput = baseCalc.superRefine((v, ctx) => {
  if ((v.machine === 'PHAY' && v.feedMode === 'FN') || (v.machine === 'TIEN' && v.feedMode === 'FZ'))
    ctx.addIssue({
      code: 'custom',
      path: ['feedMode'],
      message: 'Chọn đơn vị chạy dao phù hợp với loại máy',
    });
});
export type CuttingInput = z.input<typeof calcInput>;

export const modeSchema = baseCalc
  .omit({ machine: true, diameter: true, flutes: true, override: true })
  .extend({ iso, strategy: label, note: note.optional(), source: short.optional() })
  .strict();
export const modePatch = modeSchema.partial();
export const modeList = pagination.extend({ toolId: id.optional(), iso: iso.optional() });
export type ModeData = z.infer<typeof modeSchema>;
export type ModeQuery = z.infer<typeof modeList>;
