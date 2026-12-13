import { z } from 'zod';
import { endpoint } from '../../routes/registry';
import { csv, excelType, workbook } from '../../shared/excel';
import { actorOf, ok, page, paramId } from '../../shared/http';
import { batchSchema, issueBatch } from '../inventory/inventory.service';
import { revisionFields, sheetFields } from './sheet.model';
import * as service from './sheet.service';
const tag = 'Tool sheets',
  write = { permission: 'EDIT_PROCESS' } as const,
  sign = { permission: 'APPROVE_PROCESS' } as const;
const exportFormat = z.object({ format: z.enum(['excel', 'csv']).default('excel') });
const operatorColumns = [
  ['slot', 'Ổ dao'],
  ['toolCode', 'Mã dao'],
  ['group', 'Nhóm'],
  ['diameter', 'D (mm)'],
  ['brand', 'Hãng'],
  ['holder', 'Holder'],
  ['length', 'Chiều dài'],
  ['h', 'H Offset'],
  ['d', 'D Offset'],
  ['dValue', 'Giá trị D'],
  ['location', 'Vị trí'],
  ['stockNew', 'Mới'],
  ['stockUsed', 'Tái sử dụng'],
  ['required', 'Cần chuẩn bị'],
  ['shortage', 'Thiếu'],
  ['common', 'Dùng chung'],
].map(([key, label]) => ({ key, label }));
const sheetColumns = [
  ['n', 'N'],
  ['workOffset', 'Gốc'],
  ['grade', 'Cấp'],
  ...operatorColumns.slice(0, 10).map((c) => [c.key, c.label]),
  ['feature', 'Kích thước gia công'],
  ['replaceQty', 'SL thay'],
  ['cycle', 'Chu trình'],
  ['vc', 'Vc'],
  ['rpm', 'S (RPM)'],
  ['feed', 'F (mm/phút)'],
  ['flutes', 'Z'],
  ['fz', 'Fz'],
  ['fn', 'Fn'],
  ['ap', 'Ap'],
  ['ae', 'Ae'],
  ['radialAxialNote', 'Q/P'],
  ['note', 'Ghi chú'],
].map(([key, label]) => ({ key, label }));
endpoint('get', '/tool-sheets', tag, 'Danh sách phiếu', { query: service.sheetList }, async (req, res) =>
  page(res, await service.listSheets(service.sheetList.parse(req.query), req.identity!.role)),
);
endpoint(
  'post',
  '/tool-sheets',
  tag,
  'Tạo phiếu tác nghiệp',
  { ...write, body: service.newSheet, status: 201 },
  async (req, res) => {
    const { stageId, ...data } = service.newSheet.parse(req.body);
    return ok(res, await service.createSheet(stageId, data, actorOf(req)), {}, 201);
  },
);
endpoint('get', '/stages/:id/tool-sheet', tag, 'Phiếu của công đoạn', {}, async (req, res) =>
  ok(res, await service.lookupStage(paramId(req), req.identity!.role)),
);
endpoint(
  'post',
  '/stages/:id/tool-sheet',
  tag,
  'Khởi tạo phiếu từ công đoạn',
  { ...write, body: sheetFields, status: 201 },
  async (req, res) =>
    ok(res, await service.createSheet(paramId(req), sheetFields.parse(req.body), actorOf(req)), {}, 201),
);
endpoint('get', '/tool-sheets/:id', tag, 'Chi tiết phiếu', {}, async (req, res) =>
  ok(res, await service.detailSheet(paramId(req), req.identity!.role)),
);
endpoint(
  'patch',
  '/tool-sheets/:id',
  tag,
  'Cập nhật bản nháp',
  { ...write, body: sheetFields },
  async (req, res) =>
    ok(res, await service.editSheet(paramId(req), sheetFields.parse(req.body), actorOf(req))),
);
endpoint('delete', '/tool-sheets/:id', tag, 'Lưu trữ phiếu', { roles: ['ADMIN'] }, async (req, res) => {
  await service.archiveSheet(paramId(req));
  ok(res);
});
for (const action of ['check', 'approve', 'reopen'] as const) {
  endpoint(
    'post',
    '/tool-sheets/:id/' + action,
    tag,
    { check: 'Ký kiểm tra', approve: 'Ký phê duyệt', reopen: 'Mở lại bản nháp' }[action],
    sign,
    async (req, res) => ok(res, await service.signSheet(paramId(req), action, actorOf(req))),
  );
}
endpoint('get', '/tool-sheets/:id/metrics', tag, 'Tổng giá trị dao', {}, async (req, res) =>
  ok(res, await service.metrics(paramId(req), req.identity!.role)),
);
endpoint('get', '/tool-sheets/:id/revisions', tag, 'Lịch sử Revision', {}, async (req, res) =>
  ok(res, await service.history(paramId(req), req.identity!.role)),
);
endpoint(
  'post',
  '/tool-sheets/:id/revisions',
  tag,
  'Tạo Revision mới',
  { ...write, body: revisionFields, status: 201 },
  async (req, res) =>
    ok(res, await service.newRevision(paramId(req), revisionFields.parse(req.body), actorOf(req)), {}, 201),
);
endpoint('get', '/tool-sheets/:id/revisions/:revisionId', tag, 'Chi tiết Revision', {}, async (req, res) =>
  ok(res, await service.detailSheet(paramId(req), req.identity!.role, paramId(req, 'revisionId'))),
);
endpoint('get', '/tool-sheets/:id/operator-list', tag, 'Danh sách lắp dao', {}, async (req, res) =>
  ok(res, await service.operatorList(paramId(req), req.identity!.role)),
);
endpoint(
  'get',
  '/tool-sheets/:id/operator-list/export',
  tag,
  'Xuất danh sách lắp dao CSV',
  { download: 'text/csv' },
  async (req, res) => {
    const list = await service.operatorList(paramId(req), req.identity!.role);
    return csv(res, 'list-lap-dao', operatorColumns, list.rows);
  },
);
endpoint(
  'get',
  '/tool-sheets/:id/export',
  tag,
  'Xuất bảng dao Excel hoặc CSV',
  { query: exportFormat, download: excelType },
  async (req, res) => {
    const sheet = await service.detailSheet(paramId(req), req.identity!.role);
    const rows = sheet.revision.data.rows.map((r, n) => ({
      ...r,
      n: n + 1,
      slot: 'T' + String(r.t).padStart(2, '0'),
    }));
    if (exportFormat.parse(req.query).format === 'csv') return csv(res, 'tool-sheet', sheetColumns, rows);
    return workbook(res, 'tool-sheet', 'Tài liệu tác nghiệp', sheetColumns, rows);
  },
);
endpoint(
  'post',
  '/tool-sheets/:id/batch-issue',
  tag,
  'Xuất kho theo bộ',
  { permission: 'MANAGE_STOCK', body: batchSchema, status: 201 },
  async (req, res) =>
    ok(
      res,
      await issueBatch(paramId(req), batchSchema.parse(req.body), actorOf(req), req.get('Idempotency-Key')),
      {},
      201,
    ),
);
