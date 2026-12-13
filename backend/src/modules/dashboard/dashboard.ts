import { z } from 'zod';
import { can, technical, type Role } from '../../constants/permissions';
import { endpoint } from '../../routes/registry';
import { active } from '../../shared/database';
import { ok } from '../../shared/http';
import { dates, range } from '../../shared/validation';
import { Drawing } from '../drawings/drawing.model';
import { InventoryTransaction } from '../inventory/inventory.model';
import { listStock, stockSummary, stockQuery } from '../inventory/inventory.service';
import { ProductionStage } from '../production-stages/stage.model';
import { ToolSheet } from '../tool-sheets/sheet.model';
import { Tool } from '../tools/tool.model';
const query = dates
  .extend({ groupBy: z.enum(['day', 'month', 'year']).default('month') })
  .refine((v) => !v.from || !v.to || v.from <= v.to);
const tag = 'Dashboard';
function visibility(role: Role) {
  return technical(role)
    ? active
    : { ...active, approvedRevision: { $ne: null }, status: { $ne: 'ARCHIVED' } };
}
async function stats(q: z.infer<typeof query>, role: Role) {
  const filter = range(q.from, q.to);
  const groups = ['day', 'month', 'year'],
    patterns = ['%Y-%m-%d', '%Y-%m', '%Y'];
  const showTx = can(role, 'MANAGE_STOCK') || technical(role);
  const [tools, stages, sheets, tx] = await Promise.all([
    Tool.aggregate([
      { $match: active },
      { $group: { _id: '$group', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    ProductionStage.aggregate([
      { $match: { ...active, ...filter } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    ToolSheet.aggregate([
      { $match: { ...visibility(role), ...filter } },
      { $group: { _id: technical(role) ? '$status' : 'APPROVED', count: { $sum: 1 } } },
    ]),
    showTx
      ? InventoryTransaction.aggregate([
          { $match: filter },
          {
            $facet: {
              trend: [
                {
                  $group: {
                    _id: {
                      $dateToString: {
                        date: '$createdAt',
                        format: patterns[groups.indexOf(q.groupBy)],
                        timezone: 'Asia/Ho_Chi_Minh',
                      },
                    },
                    incoming: { $sum: { $cond: [{ $eq: ['$type', 'IN'] }, '$quantity', 0] } },
                    outgoing: { $sum: { $cond: [{ $eq: ['$type', 'OUT'] }, '$quantity', 0] } },
                  },
                },
                { $sort: { _id: -1 } },
                { $limit: 366 },
                { $sort: { _id: 1 } },
              ],
              totals: [{ $group: { _id: '$type', count: { $sum: 1 }, quantity: { $sum: '$quantity' } } }],
              top: [
                { $match: { type: 'OUT' } },
                { $group: { _id: '$toolCode', count: { $sum: '$quantity' } } },
                { $sort: { count: -1 } },
                { $limit: 10 },
              ],
            },
          },
        ])
      : [],
  ]);
  return {
    tools,
    stages,
    sheets,
    trend: tx[0]?.trend ?? [],
    totals: tx[0]?.totals ?? [],
    top: tx[0]?.top ?? [],
  };
}
endpoint('get', '/dashboard/overview', tag, 'Tổng quan xưởng', { query }, async (req, res) => {
  const q = query.parse(req.query),
    role = req.identity!.role,
    filter = range(q.from, q.to);
  const [stock, drawings, stages, sheets, pending, approved, statistics] = await Promise.all([
    stockSummary(stockQuery.parse({})),
    Drawing.countDocuments({ ...active, ...filter }),
    ProductionStage.countDocuments({ ...active, ...filter }),
    ToolSheet.countDocuments({ ...visibility(role), ...filter }),
    technical(role) ? ToolSheet.countDocuments({ ...active, status: 'CHECKED', ...filter }) : 0,
    ToolSheet.countDocuments({ ...active, approvedRevision: { $ne: null }, ...filter }),
    stats(q, role),
  ]);
  return ok(res, { stock, drawings, stages, sheets, pending, approved, statistics });
});
endpoint('get', '/dashboard/statistics', tag, 'Biểu đồ thống kê', { query }, async (req, res) =>
  ok(res, await stats(query.parse(req.query), req.identity!.role)),
);
endpoint('get', '/dashboard/alerts', tag, 'Cảnh báo sản xuất', {}, async (req, res) => {
  const [stock, openStages, checked] = await Promise.all([
    listStock(stockQuery.parse({ alert: 'LOW', limit: 12 })),
    ProductionStage.countDocuments({ ...active, status: { $in: ['PENDING', 'IN_PROGRESS'] } }),
    technical(req.identity!.role) ? ToolSheet.countDocuments({ ...active, status: 'CHECKED' }) : 0,
  ]);
  return ok(res, { stock: stock.data, count: stock.meta.total, openStages, checked });
});
endpoint(
  'get',
  '/dashboard/recent-transactions',
  tag,
  'Giao dịch gần đây',
  { permission: 'MANAGE_STOCK' },
  async (_req, res) => ok(res, await InventoryTransaction.find().sort({ createdAt: -1 }).limit(10).lean()),
);
