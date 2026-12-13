import { z } from 'zod';
import { collection, ref, softDelete, type Entity } from '../../shared/database';
import { id, label, short, note, nonnegative } from '../../shared/validation';
export const difficulty = z.enum(['D1', 'D2', 'D3', 'D4']);
export const deploy = z.enum(['PENDING', 'IN_PROGRESS', 'DONE']);
export const drawingSchema = z
  .object({
    managementCode: label,
    code: label,
    name: label,
    customerCode: short.optional(),
    customerName: short.optional(),
    quotationNo: short.optional(),
    difficulty,
    unitPriceUsd: nonnegative.optional(),
    netRevenueUsd: nonnegative.optional(),
    material: short.optional(),
    blankSize: short.optional(),
    quoteMinutes: nonnegative.optional(),
    changeNote: note.optional(),
    warning: short.optional(),
    status: deploy.optional(),
    attachmentId: id.nullable().optional(),
  })
  .strict();
export type DrawingData = z.infer<typeof drawingSchema>;
export interface DrawingRecord extends Entity, DrawingData {
  currentVersion: string;
  version: number;
  createdBy: string;
  updatedBy: string;
}
export interface DrawingVersionRecord extends Entity, DrawingData {
  drawing: string;
  version: number;
  createdBy: string;
  updatedBy: string;
}
const fields = {
  managementCode: String,
  code: String,
  name: String,
  customerCode: String,
  customerName: String,
  quotationNo: String,
  difficulty: String,
  unitPriceUsd: Number,
  netRevenueUsd: Number,
  material: String,
  blankSize: String,
  quoteMinutes: Number,
  changeNote: String,
  warning: String,
  status: { type: String, default: 'PENDING' },
  attachmentId: ref('Attachment', false),
  version: Number,
  createdBy: ref('User'),
  updatedBy: ref('User'),
};
export const Drawing = collection<DrawingRecord>(
  'Drawing',
  'drawings',
  {
    ...fields,
    managementCode: { type: String, unique: true, required: true },
    code: { type: String, required: true },
    currentVersion: ref('DrawingVersion'),
    ...softDelete,
  },
  [[{ customerCode: 1, difficulty: 1, status: 1 }], [{ code: 1 }]],
);
export const DrawingVersion = collection<DrawingVersionRecord>(
  'DrawingVersion',
  'drawing_versions',
  {
    ...fields,
    drawing: ref('Drawing'),
    ...softDelete,
  },
  [[{ drawing: 1, version: 1 }, { unique: true }]],
);
