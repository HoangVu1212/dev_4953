import { createHash, randomUUID } from 'node:crypto';
import { Types, type ClientSession } from 'mongoose';
import { z } from 'zod';
import { active, atomic, repository, search } from '../../shared/database';
import { conflict, invalid, missing } from '../../shared/errors';
import type { Actor } from '../../shared/http';
import { dates, id, pagination, range, short } from '../../shared/validation';
import { notify, signal } from '../notifications/notifications';
import { operatorList } from '../tool-sheets/sheet.service';
import { Tool, type ToolRecord } from '../tools/tool.model';
import { machine } from '../tools/tool.validation';
import { applyStock } from './inventory.rules';
import { ProductionStage } from '../production-stages/stage.model';
import { ToolSheet } from '../tool-sheets/sheet.model';
import {
  Inventory,
  InventoryTransaction,
  StockReceipt,
  transactionType,
  type StockInput,
  type Balance,
} from './inventory.model';

export const transactions = repository(InventoryTransaction);
export const stockQuery = pagination.extend({
  group: short.optional(),
  brand: short.optional(),
  location: short.optional(),
  machine: machine.optional(),
  diameter: z.coerce.number().positive().optional(),
  alert: z.enum(['LOW', 'ZERO', 'OK']).optional(),
});
export const transactionQuery = pagination
  .merge(dates)
  .extend({ toolId: id.optional(), type: transactionType.optional() })
  .refine((v) => !v.from || !v.to || v.from <= v.to);
export const batchSchema = z
  .object({
    mode: z.enum(['one-per-row', 'required']).default('one-per-row'),
    recipient: short.optional(),
    note: short.optional(),
  })
  .strict();
export type StockRow = ToolRecord & Balance & { available: number; low: boolean };
export const txFilter = (query: z.infer<typeof transactionQuery>) => ({
  ...search(['code', 'toolCode', 'recipient', 'machine', 'actorName'], query.q),
  ...range(query.from, query.to),
  ...(query.type && { type: query.type }),
  ...(query.toolId && { tool: query.toolId }),
});
function stockPipeline(query: z.infer<typeof stockQuery>) {
  const { q, group, brand, location, machine, diameter, alert } = query;
  return [
    {
      $match: {
        ...active,
        ...search(['code', 'name', 'brand', 'group', 'location', 'note'], q),
        ...(group && { group }),
        ...(brand && { brand }),
        ...(location && { location }),
        ...(machine && { machine }),
        ...(diameter && { diameter }),
      },
    },
    { $lookup: { from: 'inventories', localField: '_id', foreignField: 'tool', as: 'balance' } },
    {
      $set: {
        stockNew: { $ifNull: [{ $first: '$balance.stockNew' }, 0] },
        stockUsed: { $ifNull: [{ $first: '$balance.stockUsed' }, 0] },
        stockInUse: { $ifNull: [{ $first: '$balance.stockInUse' }, 0] },
      },
    },
    { $unset: 'balance' },
    { $set: { available: { $add: ['$stockNew', '$stockUsed'] } } },
    { $set: { low: { $lte: ['$available', { $ifNull: ['$minStock', 0] }] } } },
    ...(alert
      ? [{ $match: alert === 'LOW' ? { low: true } : alert === 'ZERO' ? { available: 0 } : { low: false } }]
      : []),
  ];
}
export async function listStock(query: z.infer<typeof stockQuery>, forExport = false) {
  const sort = [
    'code',
    'name',
    'brand',
    'group',
    'location',
    'diameter',
    'stockNew',
    'stockUsed',
    'stockInUse',
    'available',
    'unitPrice',
  ].includes(query.sort ?? '')
    ? query.sort!
    : 'code';
  const direction = query.order === 'asc' ? 1 : -1;
  const [result] = await Tool.aggregate<{ data: StockRow[]; count: Array<{ count: number }> }>([
    ...stockPipeline(query),
    {
      $facet: {
        data: [
          { $sort: { [sort]: direction, _id: direction } },
          { $skip: forExport ? 0 : (query.page - 1) * query.limit },
          { $limit: forExport ? 5000 : query.limit },
        ],
        count: [{ $count: 'count' }],
      },
    },
  ]);
  return {
    data: result.data,
    meta: { total: result.count[0]?.count ?? 0, page: query.page, limit: query.limit },
  };
}
export async function stockSummary(query: z.infer<typeof stockQuery>) {
  const [row] = await Tool.aggregate([
    ...stockPipeline(query),
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        stockNew: { $sum: '$stockNew' },
        stockUsed: { $sum: '$stockUsed' },
        stockInUse: { $sum: '$stockInUse' },
        available: { $sum: '$available' },
        low: { $sum: { $cond: ['$low', 1, 0] } },
        zero: { $sum: { $cond: [{ $eq: ['$available', 0] }, 1, 0] } },
        newValue: { $sum: { $multiply: ['$stockNew', { $ifNull: ['$unitPrice', 0] }] } },
      },
    },
  ]);
  return (
    row ?? { count: 0, stockNew: 0, stockUsed: 0, stockInUse: 0, available: 0, low: 0, zero: 0, newValue: 0 }
  );
}
export async function stockDetail(id: string) {
  const tool = await Tool.findOne({ _id: id, ...active }).lean();
  if (!tool) throw missing('Dao');
  const stock = await Inventory.findOne({ tool: id }).lean();
  const balance = {
    stockNew: stock?.stockNew ?? 0,
    stockUsed: stock?.stockUsed ?? 0,
    stockInUse: stock?.stockInUse ?? 0,
  };
  return {
    ...tool,
    ...balance,
    available: balance.stockNew + balance.stockUsed,
    low: balance.stockNew + balance.stockUsed <= (tool.minStock ?? 0),
  };
}
async function record(input: StockInput, actor: Actor, session: ClientSession, batch?: string) {
  const { toolId, type, quantity } = input;
  const tool = await Tool.findOne({ _id: toolId, ...active, status: 'ACTIVE' })
    .session(session)
    .lean();
  if (!tool) throw missing('Dao hoạt động');
  const stock = await Inventory.findOne({ tool: toolId }).session(session).lean();
  if (!stock) throw missing('Tồn kho');
  const before = { stockNew: stock.stockNew, stockUsed: stock.stockUsed, stockInUse: stock.stockInUse };
  const after = applyStock(before, type, quantity);
  const oldPrice = tool.unitPrice ?? 0;
  const unitPrice = type === 'IN' ? input.unitPrice! : oldPrice;
  if (type === 'IN' && (!Number.isFinite(unitPrice) || unitPrice <= 0))
    throw invalid('Đơn giá nhập phải lớn hơn 0');
  const changed = await Inventory.updateOne(
    { _id: stock._id, ...before },
    { $set: after },
    { session, runValidators: true },
  );
  if (!changed.matchedCount) throw conflict('Tồn kho vừa thay đổi, hãy thử lại');
  // Touch the catalog entry in the same transaction so archival cannot race a movement.
  const catalog = await Tool.updateOne(
    { _id: toolId, ...active, status: 'ACTIVE' },
    { $set: { unitPrice, updatedAt: new Date() } },
    { session },
  );
  if (!catalog.matchedCount) throw conflict('Trạng thái dao vừa thay đổi');
  const row = await transactions.create(
    {
      code: 'KHO-' + randomUUID().toUpperCase(),
      tool: toolId,
      toolCode: tool.code,
      type,
      quantity,
      oldPrice,
      unitPrice,
      total: quantity * unitPrice,
      priceDelta: unitPrice - oldPrice,
      machine: input.machine,
      recipient: input.recipient,
      note: input.note,
      actor: actor.id,
      actorName: actor.name,
      sheet: input.sheetId,
      stage: input.stageId,
      before,
      after,
      batch,
    },
    session,
  );
  const min = tool.minStock ?? 0;
  return { row, low: before.stockNew + before.stockUsed > min && after.stockNew + after.stockUsed <= min };
}
async function validateLinks(input: StockInput, session: ClientSession) {
  if (input.stageId && !(await ProductionStage.exists({ _id: input.stageId, ...active }).session(session)))
    throw invalid('Công đoạn không tồn tại');
  if (input.sheetId) {
    const sheet = await ToolSheet.findOne({ _id: input.sheetId, ...active, approvedRevision: { $ne: null } })
      .session(session)
      .lean();
    if (!sheet || (input.stageId && String(sheet.stage) !== input.stageId))
      throw invalid('Phiếu phê duyệt không khớp công đoạn');
    return { ...input, stageId: String(sheet.stage) };
  }
  return input;
}
async function idempotent<T>(
  key: string | undefined,
  actor: Actor,
  payload: unknown,
  operation: (session: ClientSession) => Promise<T>,
) {
  if (!key) return atomic(async (session) => ({ data: await operation(session), replayed: false }));
  if (!/^[\w-]{12,100}$/.test(key)) throw invalid('Idempotency-Key không hợp lệ');
  const digest = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const criteria = { actor: actor.id, key };
  const parse = (r: { digest: string; result: unknown }) => {
    if (r.digest !== digest) throw conflict('Idempotency-Key đã dùng cho yêu cầu khác');
    return { data: r.result as T, replayed: true };
  };
  try {
    return await atomic(async (session) => {
      const existing = await StockReceipt.findOne(criteria).session(session).lean();
      if (existing) return parse(existing);
      const receipt = new Types.ObjectId();
      await StockReceipt.create([{ ...criteria, _id: receipt, digest }], { session });
      const data = await operation(session);
      await StockReceipt.updateOne({ _id: receipt }, { $set: { result: data } }, { session });
      return { data, replayed: false };
    });
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === 11000) {
      const receipt = await StockReceipt.findOne(criteria).lean();
      if (receipt) return parse(receipt);
    }
    throw error;
  }
}
function announce(lows: string[]) {
  signal('inventory:updated');
  signal('inventory:transaction-created', ['ADMIN', 'TOOL_CRIB']);
  if (lows.length) {
    signal('inventory:low-stock');
    void notify(
      'inventory:low-stock',
      'Cảnh báo tồn kho thấp',
      lows.join(', '),
      '/inventory/alerts',
      ['ADMIN', 'TOOL_CRIB'],
      'low',
    );
  }
}
export async function movement(input: StockInput, actor: Actor, key?: string) {
  const result = await idempotent(key, actor, { movement: input }, async (session) =>
    record(await validateLinks(input, session), actor, session),
  );
  if (!result.replayed) announce(result.data.low ? [result.data.row.toolCode] : []);
  return result.data.row;
}
export async function issueBatch(
  sheetId: string,
  input: z.infer<typeof batchSchema>,
  actor: Actor,
  key: string | undefined,
) {
  if (!key) throw invalid('Cần Idempotency-Key cho xuất theo bộ');
  const result = await idempotent(key, actor, { sheetId, input }, async (session) => {
    const list = await operatorList(sheetId, actor.role!, session, true);
    if (list.duplicates.length) throw conflict('Có ổ dao gán nhiều mã dao, cần kiểm tra lại phiếu');
    if (!list.rows.length) throw invalid('Phiếu không có danh sách dao');
    const pool = new Map<string, { quantity: number; available: number; toolCode: string }>();
    for (const row of list.rows) {
      const entry = pool.get(row.toolId) ?? { quantity: 0, available: row.available, toolCode: row.toolCode };
      entry.quantity += input.mode === 'required' ? row.required : 1;
      pool.set(row.toolId, entry);
    }
    const batch = randomUUID(),
      lows: string[] = [];
    const rows = [];
    for (const [toolId, request] of [...pool.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const quantity = Math.min(request.available, request.quantity);
      let code: string | undefined;
      if (quantity) {
        const outcome = await record(
          {
            toolId,
            type: 'OUT',
            quantity,
            machine: list.machine,
            recipient: input.recipient,
            note: input.note,
            sheetId,
            stageId: list.stage,
          },
          actor,
          session,
          batch,
        );
        code = outcome.row.code;
        if (outcome.low) lows.push(request.toolCode);
      }
      rows.push({
        toolId,
        toolCode: request.toolCode,
        requested: request.quantity,
        issued: quantity,
        missing: request.quantity - quantity,
        code,
      });
    }
    return { batch, rows, lows };
  });
  if (!result.replayed) announce(result.data.lows);
  return { ...result.data, replayed: result.replayed };
}
