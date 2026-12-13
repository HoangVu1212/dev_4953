import { Schema } from 'mongoose';
import { z } from 'zod';
import { collection, ref, type Entity } from '../../shared/database';
import { id, nonnegative, short, note, quantity } from '../../shared/validation';
export const transactionTypes = ['IN', 'OUT', 'RETURN_USED', 'SCRAP'] as const;
export const transactionType = z.enum(transactionTypes);
export const transactionFields = z
  .object({
    toolId: id,
    type: transactionType,
    quantity,
    unitPrice: nonnegative.optional(),
    machine: short.optional(),
    recipient: short.optional(),
    note: note.optional(),
    sheetId: id.optional(),
    stageId: id.optional(),
  })
  .strict();
export const stockInput = transactionFields.refine(
  (v) => v.type !== 'IN' || Boolean(v.unitPrice && v.unitPrice > 0),
  { path: ['unitPrice'], message: 'Đơn giá nhập phải lớn hơn 0' },
);
export type StockInput = z.infer<typeof stockInput>;
export interface Balance {
  stockNew: number;
  stockUsed: number;
  stockInUse: number;
}
interface Stock extends Entity, Balance {
  tool: string;
}
export const Inventory = collection<Stock>('Inventory', 'inventories', {
  tool: { ...ref('Tool'), unique: true },
  stockNew: { type: Number, default: 0, min: 0 },
  stockUsed: { type: Number, default: 0, min: 0 },
  stockInUse: { type: Number, default: 0, min: 0 },
});
interface Transaction extends Entity {
  code: string;
  tool: string;
  toolCode: string;
  type: (typeof transactionTypes)[number];
  quantity: number;
  unitPrice: number;
  oldPrice: number;
  total: number;
  priceDelta: number;
  machine?: string;
  recipient?: string;
  note?: string;
  actor: string;
  actorName: string;
  sheet?: string;
  stage?: string;
  before?: Balance;
  after?: Balance;
  batch?: string;
  legacy?: boolean;
}
export const InventoryTransaction = collection<Transaction>(
  'InventoryTransaction',
  'inventory_transactions',
  {
    code: { type: String, unique: true },
    tool: ref('Tool'),
    toolCode: String,
    type: { type: String, enum: transactionTypes },
    quantity: Number,
    unitPrice: Number,
    oldPrice: Number,
    total: Number,
    priceDelta: Number,
    machine: String,
    recipient: String,
    note: String,
    actor: ref('User'),
    actorName: String,
    sheet: ref('ToolSheet', false),
    stage: ref('ProductionStage', false),
    before: Schema.Types.Mixed,
    after: Schema.Types.Mixed,
    batch: String,
    legacy: Boolean,
  },
  [[{ tool: 1, createdAt: -1 }], [{ type: 1, createdAt: -1 }], [{ createdAt: -1 }]],
);
interface Receipt extends Entity {
  actor: string;
  key: string;
  digest: string;
  result: unknown;
}
export const StockReceipt = collection<Receipt>(
  'StockReceipt',
  'stock_receipts',
  {
    actor: ref('User'),
    key: String,
    digest: String,
    result: Schema.Types.Mixed,
  },
  [
    [{ actor: 1, key: 1 }, { unique: true }],
    [{ createdAt: 1 }, { expireAfterSeconds: 604800 }],
  ],
);
