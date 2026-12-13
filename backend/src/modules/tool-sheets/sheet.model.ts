import { Schema } from 'mongoose';
import { z } from 'zod';
import { collection, ref, softDelete, type Entity } from '../../shared/database';
import { date, id, label, nonnegative, note, quantity, short } from '../../shared/validation';
import { iso } from '../tools/tool.validation';
export const sheetStatuses = z.enum(['DRAFT', 'CHECKED', 'APPROVED', 'ARCHIVED']);
export const rowSchema = z
  .object({
    toolId: id,
    t: quantity,
    group: short.optional(),
    workOffset: short.optional(),
    grade: short.optional(),
    diameter: nonnegative.positive().optional(),
    common: z.boolean().optional(),
    h: short.optional(),
    d: short.optional(),
    dValue: short.optional(),
    length: nonnegative.optional(),
    feature: short.optional(),
    replaceQty: quantity.optional(),
    cycle: short.optional(),
    vc: nonnegative.optional(),
    rpm: nonnegative.optional(),
    feed: nonnegative.optional(),
    fz: nonnegative.optional(),
    fn: nonnegative.optional(),
    flutes: quantity.optional(),
    ap: nonnegative.optional(),
    ae: nonnegative.optional(),
    radialAxialNote: short.optional(),
    holder: short.optional(),
    note: note.optional(),
  })
  .strict();
export const sheetFields = z
  .object({
    documentNo: short.optional(),
    effectiveDate: date.optional(),
    pageNo: short.optional(),
    drawingName: label.optional(),
    material: short.optional(),
    blankSize: short.optional(),
    iso: iso.optional(),
    pcsPerCycle: quantity.optional(),
    batchQty: quantity.optional(),
    toolWearCost: nonnegative.optional(),
    machine: short.optional(),
    program: short.optional(),
    operation: short.optional(),
    setupMinutes: nonnegative.optional(),
    cycleMinutes: nonnegative.optional(),
    deburrMinutes: nonnegative.optional(),
    dedicatedToolLocation: short.optional(),
    fixtureNo: short.optional(),
    jawNo: short.optional(),
    nextOperation: short.optional(),
    clampingNote: note.optional(),
    rows: z.array(rowSchema).max(200).optional(),
  })
  .strict();
export const revisionFields = z
  .object({ description: label, reason: label, effectiveDate: date.optional() })
  .strict();
export interface Sign {
  user: string;
  name: string;
  date: Date;
}
export interface ToolRow extends z.infer<typeof rowSchema> {
  toolCode: string;
  brand?: string;
  unitPrice?: number;
  stdLifePcs?: number;
  location?: string;
}
export interface Snapshot extends Omit<z.infer<typeof sheetFields>, 'rows'> {
  managementCode: string;
  drawingCode: string;
  drawingName: string;
  customerName?: string;
  rows: ToolRow[];
  prepared: Sign;
}
export interface SheetRecord extends Entity {
  drawing: string;
  drawingVersion: string;
  stage: string;
  currentRevision: string;
  approvedRevision?: string;
  status: z.infer<typeof sheetStatuses>;
  version: number;
  documentNo?: string;
  drawingCode: string;
  drawingName: string;
  machine?: string;
  program?: string;
  operation?: string;
}
export interface RevisionRecord extends Entity {
  sheet: string;
  version: number;
  status: z.infer<typeof sheetStatuses>;
  data: Snapshot;
  description?: string;
  reason?: string;
  legacyNote?: string;
  checked?: Sign;
  approved?: Sign;
}
export const ToolSheet = collection<SheetRecord>(
  'ToolSheet',
  'tool_sheets',
  {
    drawing: ref('Drawing'),
    drawingVersion: ref('DrawingVersion'),
    stage: ref('ProductionStage'),
    currentRevision: ref('ToolSheetRevision'),
    approvedRevision: ref('ToolSheetRevision', false),
    status: String,
    version: Number,
    documentNo: String,
    drawingCode: String,
    drawingName: String,
    machine: String,
    program: String,
    operation: String,
    ...softDelete,
  },
  [
    [{ stage: 1 }, { unique: true, partialFilterExpression: { deletedAt: null } }],
    [{ status: 1, updatedAt: -1 }],
    [{ drawing: 1 }],
  ],
);
export const ToolSheetRevision = collection<RevisionRecord>(
  'ToolSheetRevision',
  'tool_sheet_revisions',
  {
    sheet: ref('ToolSheet'),
    version: Number,
    status: String,
    data: Schema.Types.Mixed,
    description: String,
    reason: String,
    legacyNote: String,
    checked: Schema.Types.Mixed,
    approved: Schema.Types.Mixed,
  },
  [[{ sheet: 1, version: 1 }, { unique: true }], [{ sheet: 1, status: 1 }]],
);
