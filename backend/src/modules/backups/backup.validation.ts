import { z } from 'zod';
import { drawingSchema } from '../drawings/drawing.model';
import { stageSchema } from '../production-stages/stage.model';
import { revisionFields, rowSchema, sheetFields, sheetStatuses } from '../tool-sheets/sheet.model';
import { toolFields } from '../tools/tool.validation';
import { modeSchema } from '../cutting-parameters/cutting.validation';
import { transactionType } from '../inventory/inventory.model';
import { id, label, nonnegative, note, quantity, short } from '../../shared/validation';
const when = z.string().datetime({ offset: true });
const base = z.object({ _id: id, createdAt: when, updatedAt: when, deletedAt: when.nullable().optional() });
const balance = z
  .object({
    stockNew: z.number().int().min(0).max(1e9),
    stockUsed: z.number().int().min(0).max(1e9),
    stockInUse: z.number().int().min(0).max(1e9),
  })
  .strict();
const signature = z.object({ user: id, name: label, date: when }).strict();
const snapRow = rowSchema.extend({
  toolCode: label,
  brand: short.optional(),
  unitPrice: nonnegative.optional(),
  stdLifePcs: quantity.optional(),
  location: short.optional(),
});
const snapshot = sheetFields.extend({
  managementCode: label,
  drawingCode: label,
  drawingName: label,
  customerName: short.optional(),
  rows: z.array(snapRow).max(200),
  prepared: signature,
});
export const datasets = {
  drawings: base
    .merge(drawingSchema)
    .extend({ currentVersion: id, version: quantity, createdBy: id, updatedBy: id })
    .strict(),
  drawingVersions: base
    .merge(drawingSchema)
    .extend({ drawing: id, version: quantity, createdBy: id, updatedBy: id })
    .strict(),
  stages: base
    .merge(stageSchema)
    .extend({ drawing: id, drawingVersion: id, position: quantity, sheet: id.nullable().optional() })
    .strict(),
  tools: base.merge(toolFields).strict(),
  modes: base.merge(modeSchema).extend({ tool: id }).strict(),
  inventories: base.merge(balance).extend({ tool: id }).strict(),
  toolSheets: base
    .extend({
      drawing: id,
      drawingVersion: id,
      stage: id,
      currentRevision: id,
      approvedRevision: id.nullable().optional(),
      status: sheetStatuses,
      version: quantity,
      documentNo: short.optional(),
      drawingCode: label,
      drawingName: label,
      machine: short.optional(),
      program: short.optional(),
      operation: short.optional(),
    })
    .strict(),
  revisions: base
    .merge(revisionFields.partial())
    .omit({ effectiveDate: true })
    .extend({
      sheet: id,
      version: quantity,
      status: sheetStatuses,
      data: snapshot,
      legacyNote: note.optional(),
      checked: signature.nullable().optional(),
      approved: signature.nullable().optional(),
    })
    .strict(),
  transactions: base
    .extend({
      code: label,
      tool: id,
      toolCode: label,
      type: transactionType,
      quantity,
      unitPrice: nonnegative,
      oldPrice: nonnegative,
      total: z.number().finite().nonnegative(),
      priceDelta: z.number().finite(),
      machine: short.optional(),
      recipient: short.optional(),
      note: note.optional(),
      actor: id,
      actorName: label,
      sheet: id.optional(),
      stage: id.optional(),
      before: balance.optional(),
      after: balance.optional(),
      legacy: z.literal(true).optional(),
      batch: short.optional(),
    })
    .strict(),
};
const records = z
  .object({
    drawings: z.array(datasets.drawings).max(5000),
    drawingVersions: z.array(datasets.drawingVersions).max(10000),
    stages: z.array(datasets.stages).max(20000),
    tools: z.array(datasets.tools).max(5000),
    modes: z.array(datasets.modes).max(20000),
    inventories: z.array(datasets.inventories).max(5000),
    toolSheets: z.array(datasets.toolSheets).max(10000),
    revisions: z.array(datasets.revisions).max(20000),
    transactions: z.array(datasets.transactions).max(40000),
  })
  .strict();
export const backupSchema = z
  .object({ format: z.literal('nakano-cnc'), version: z.literal(1), exportedAt: when, records })
  .strict();
export type Backup = z.infer<typeof backupSchema>;
export const restoreSchema = z.object({ backup: backupSchema, confirmation: z.literal('RESTORE') }).strict();
