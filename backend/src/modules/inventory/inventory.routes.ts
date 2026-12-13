import { endpoint } from '../../routes/registry';
import { excelType, workbook } from '../../shared/excel';
import { actorOf, ok, page, paramId } from '../../shared/http';
import { stockInput, InventoryTransaction } from './inventory.model';
import * as service from './inventory.service';
const tag = 'Inventory',
  write = { permission: 'MANAGE_STOCK' } as const;
const stockColumns = [
  ['code', 'Mã dao'],
  ['name', 'Tên dao'],
  ['group', 'Nhóm'],
  ['brand', 'Hãng'],
  ['diameter', 'D (mm)'],
  ['location', 'Vị trí'],
  ['stockNew', 'Mới'],
  ['stockUsed', 'Tái sử dụng'],
  ['stockInUse', 'Đang dùng'],
  ['available', 'Khả dụng'],
  ['minStock', 'Tối thiểu'],
  ['unitPrice', 'Đơn giá VND'],
].map(([key, label]) => ({ key, label }));
const txColumns = [
  ['code', 'Mã giao dịch'],
  ['toolCode', 'Mã dao'],
  ['type', 'Loại'],
  ['quantity', 'Số lượng'],
  ['oldPrice', 'Đơn giá trước'],
  ['unitPrice', 'Đơn giá giao dịch'],
  ['priceDelta', 'Chênh lệch VND'],
  ['total', 'Thành tiền VND'],
  ['machine', 'Máy'],
  ['actorName', 'Người thực hiện'],
  ['recipient', 'Người nhận'],
  ['note', 'Ghi chú'],
  ['createdAt', 'Thời điểm'],
].map(([key, label]) => ({ key, label }));
endpoint('get', '/inventory', tag, 'Tồn kho dao', { query: service.stockQuery }, async (req, res) =>
  page(res, await service.listStock(service.stockQuery.parse(req.query))),
);
endpoint(
  'get',
  '/inventory/summary',
  tag,
  'Tổng hợp tồn kho',
  { query: service.stockQuery },
  async (req, res) => ok(res, await service.stockSummary(service.stockQuery.parse(req.query))),
);
endpoint(
  'get',
  '/inventory/alerts',
  tag,
  'Cảnh báo theo mức tồn',
  { query: service.stockQuery },
  async (req, res) =>
    page(res, await service.listStock({ ...service.stockQuery.parse(req.query), alert: 'LOW' })),
);
endpoint(
  'get',
  '/inventory/export',
  tag,
  'Xuất tồn kho Excel',
  { ...write, query: service.stockQuery, download: excelType },
  async (req, res) => {
    const { data } = await service.listStock(service.stockQuery.parse(req.query), true);
    return workbook(res, 'ton-kho', 'Kho dao', stockColumns, data);
  },
);
endpoint(
  'get',
  '/inventory/transactions',
  tag,
  'Nhật ký giao dịch',
  { ...write, query: service.transactionQuery },
  async (req, res) => {
    const q = service.transactionQuery.parse(req.query);
    return page(
      res,
      await service.transactions.list(service.txFilter(q), q, [
        'createdAt',
        'type',
        'toolCode',
        'quantity',
        'total',
      ]),
    );
  },
);
endpoint(
  'get',
  '/inventory/transactions/export',
  tag,
  'Xuất nhật ký giao dịch',
  { ...write, query: service.transactionQuery, download: excelType },
  async (req, res) => {
    const rows = await InventoryTransaction.find(service.txFilter(service.transactionQuery.parse(req.query)))
      .sort({ createdAt: -1 })
      .limit(10000)
      .lean();
    return workbook(res, 'nhat-ky-kho', 'Giao dịch kho', txColumns, rows);
  },
);
endpoint('get', '/inventory/transactions/:id', tag, 'Chi tiết giao dịch', write, async (req, res) =>
  ok(res, await service.transactions.get(paramId(req))),
);
endpoint(
  'post',
  '/inventory/transactions',
  tag,
  'Ghi giao dịch kho',
  { ...write, body: stockInput, status: 201 },
  async (req, res) =>
    ok(
      res,
      await service.movement(stockInput.parse(req.body), actorOf(req), req.get('Idempotency-Key')),
      {},
      201,
    ),
);
endpoint(
  'get',
  '/inventory/:toolId/price-history',
  tag,
  'Lịch sử đơn giá nhập',
  { ...write, query: service.transactionQuery },
  async (req, res) => {
    const toolId = paramId(req, 'toolId'),
      q = service.transactionQuery.parse(req.query);
    return page(
      res,
      await service.transactions.list(service.txFilter({ ...q, toolId, type: 'IN' }), q, [
        'createdAt',
        'unitPrice',
        'priceDelta',
      ]),
    );
  },
);
endpoint('get', '/inventory/:toolId', tag, 'Chi tiết số lượng dao', {}, async (req, res) =>
  ok(res, await service.stockDetail(paramId(req, 'toolId'))),
);
