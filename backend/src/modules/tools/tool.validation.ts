import { z } from 'zod';
import { isoGroups } from '../../constants/permissions';
import { id, label, nonnegative, note, short, quantity, pagination } from '../../shared/validation';
import { funcData } from './catalog';
export const machine = z.enum(['PHAY', 'TIEN']);
export const iso = z.enum(isoGroups);
export const toolFields = z
  .object({
    code: label.transform((v) => v.toUpperCase()),
    name: label,
    brand: short.optional(),
    machine,
    group: label,
    usage: short.optional(),
    diameter: nonnegative.positive(),
    flutes: z.number().int().min(1).max(200),
    length: nonnegative.optional(),
    cutLength: nonnegative.optional(),
    shank: nonnegative.optional(),
    material: short.optional(),
    corner: short.optional(),
    radius: nonnegative.optional(),
    coating: short.optional(),
    holder: short.optional(),
    minStock: quantity.or(z.literal(0)).optional(),
    location: short.optional(),
    unitPrice: nonnegative.optional(),
    stdLifePcs: quantity.optional(),
    note: note.optional(),
    unit: short.optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    imageId: id.nullable().optional(),
    isoGroups: z.array(iso).max(6).optional(),
  })
  .strict();
export const toolSchema = toolFields.refine((v) => funcData[v.machine].includes(v.group), {
  path: ['group'],
  message: 'Nhóm dao không phù hợp loại máy',
});

export const toolList = pagination.extend({
  machine: machine.optional(),
  group: short.optional(),
  brand: short.optional(),
  diameter: z.coerce.number().positive().optional(),
  iso: iso.optional(),
});
export const toolPatch = toolFields.partial();
export type ToolQuery = z.infer<typeof toolList>;
