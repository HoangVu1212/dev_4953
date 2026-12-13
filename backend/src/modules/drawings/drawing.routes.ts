import { z } from 'zod';
import { technical } from '../../constants/permissions';
import { endpoint } from '../../routes/registry';
import { active } from '../../shared/database';
import { excelType, workbook } from '../../shared/excel';
import { missing } from '../../shared/errors';
import { upload, saveAttachment, serveAttachment } from '../../shared/files';
import { actorOf, ok, page, paramId } from '../../shared/http';
import { Drawing, DrawingVersion, drawingSchema } from './drawing.model';
import * as service from './drawing.service';
export const drawingColumns = [
  ['managementCode', 'Mã quản lý'],
  ['code', 'Mã bản vẽ'],
  ['name', 'Tên bản vẽ'],
  ['customerCode', 'Mã khách hàng'],
  ['customerName', 'Khách hàng'],
  ['quotationNo', 'Số báo giá'],
  ['difficulty', 'Độ khó'],
  ['unitPriceUsd', 'Đơn giá USD'],
  ['netRevenueUsd', 'Doanh thu USD'],
  ['version', 'Phiên bản'],
  ['material', 'Vật liệu'],
  ['blankSize', 'Phôi'],
  ['quoteMinutes', 'Thời gian báo giá'],
  ['changeNote', 'Thay đổi'],
  ['warning', 'Cảnh báo'],
  ['opCount', 'Nguyên công'],
  ['totalSetup', 'Setting (phút)'],
  ['totalCycle', 'Gia công (phút)'],
  ['totalClamp', 'Gá đặt (phút)'],
  ['totalToolFixtureCost', 'Chi phí dao và đồ gá'],
  ['totalWearPerPcs', 'Hao mòn / SP'],
  ['status', 'Trạng thái'],
].map(([key, label]) => ({ key, label }));
const tag = 'Drawings',
  write = { permission: 'EDIT_PROCESS' } as const,
  patch = drawingSchema.partial();
const versionInput = patch.extend({ changeNote: z.string().trim().min(1).max(4000) });
endpoint('get', '/drawings', tag, 'Nguồn bản vẽ', { query: service.drawingList }, async (req, res) => {
  const q = service.drawingList.parse(req.query);
  const result = await service.drawings.list(service.drawingFilter(q), q, [
    'code',
    'name',
    'customerCode',
    'difficulty',
    'status',
    'version',
    'updatedAt',
    'unitPriceUsd',
    'netRevenueUsd',
  ]);
  const data = await Promise.all(
    result.data.map(async (d) => ({
      ...d,
      ...(await service.metricsFor(String(d.currentVersion), technical(req.identity!.role))),
    })),
  );
  return page(res, { ...result, data });
});
endpoint(
  'get',
  '/drawings/export',
  tag,
  'Xuất nguồn bản vẽ',
  { query: service.drawingList, download: excelType },
  async (req, res) => {
    const list = await Drawing.find(service.drawingFilter(service.drawingList.parse(req.query)))
      .sort({ code: 1 })
      .limit(2000)
      .lean();
    const rows = [];
    for (const drawing of list)
      rows.push({
        ...drawing,
        ...(await service.metricsFor(String(drawing.currentVersion), technical(req.identity!.role))),
      });
    return workbook(res, 'nguon-ban-ve', 'Nguồn bản vẽ', drawingColumns, rows);
  },
);
endpoint(
  'post',
  '/drawings/attachments',
  tag,
  'Tải tệp bản vẽ',
  { ...write, middleware: [upload], upload: true, status: 201 },
  async (req, res) => ok(res, await saveAttachment(req, 'drawings'), {}, 201),
);
endpoint(
  'get',
  '/drawings/:id/attachment',
  tag,
  'Tải xuống bản vẽ',
  { download: 'application/octet-stream' },
  async (req, res) => {
    const drawing = await service.drawings.get(paramId(req), active);
    if (!drawing.attachmentId) throw missing('Tệp');
    await serveAttachment(res, drawing.attachmentId, 'drawings');
  },
);
endpoint('get', '/drawings/:id', tag, 'Chi tiết bản vẽ', {}, async (req, res) =>
  ok(res, await service.drawings.get(paramId(req), active)),
);
endpoint(
  'post',
  '/drawings',
  tag,
  'Thêm bản vẽ',
  { ...write, body: drawingSchema, status: 201 },
  async (req, res) =>
    ok(res, await service.createDrawing(drawingSchema.parse(req.body), actorOf(req)), {}, 201),
);
endpoint('patch', '/drawings/:id', tag, 'Cập nhật bản vẽ', { ...write, body: patch }, async (req, res) =>
  ok(res, await service.updateDrawing(paramId(req), patch.parse(req.body), actorOf(req))),
);
endpoint('delete', '/drawings/:id', tag, 'Lưu trữ bản vẽ', { roles: ['ADMIN'] }, async (req, res) => {
  await service.archiveDrawing(paramId(req), actorOf(req));
  ok(res);
});
endpoint('get', '/drawings/:id/metrics', tag, 'Tổng hợp triển khai', {}, async (req, res) => {
  const drawing = await service.drawings.get(paramId(req), active);
  return ok(res, await service.metricsFor(String(drawing.currentVersion), technical(req.identity!.role)));
});
endpoint('get', '/drawings/:id/versions', tag, 'Lịch sử phiên bản', {}, async (req, res) => {
  const drawing = await service.drawings.get(paramId(req), active);
  return ok(
    res,
    await DrawingVersion.find({ drawing: drawing._id, ...active })
      .sort({ version: -1 })
      .lean(),
  );
});
endpoint(
  'post',
  '/drawings/:id/versions',
  tag,
  'Tạo phiên bản Ver +1',
  { ...write, body: versionInput, status: 201 },
  async (req, res) =>
    ok(
      res,
      await service.nextDrawingVersion(paramId(req), versionInput.parse(req.body), actorOf(req)),
      {},
      201,
    ),
);
