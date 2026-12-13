import type { z } from 'zod';
import { collection, ref, softDelete, type Entity } from '../../shared/database';
import type { toolFields } from './tool.validation';
export interface ToolRecord extends Entity, z.infer<typeof toolFields> {}
export const Tool = collection<ToolRecord>(
  'Tool',
  'tools',
  {
    code: { type: String, required: true, unique: true },
    name: String,
    brand: String,
    group: String,
    machine: String,
    usage: String,
    diameter: Number,
    flutes: Number,
    length: Number,
    cutLength: Number,
    shank: Number,
    material: String,
    corner: String,
    radius: Number,
    coating: String,
    holder: String,
    minStock: { type: Number, default: 0 },
    location: String,
    unitPrice: { type: Number, default: 0 },
    stdLifePcs: Number,
    note: String,
    unit: { type: String, default: 'cây' },
    status: { type: String, default: 'ACTIVE' },
    imageId: ref('Attachment', false),
    isoGroups: [String],
    ...softDelete,
  },
  [[{ machine: 1, group: 1, diameter: 1 }], [{ brand: 1 }], [{ updatedAt: -1 }]],
);
