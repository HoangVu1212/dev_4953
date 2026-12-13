import { endpoint } from '../../routes/registry';
import { missing } from '../../shared/errors';
import { actorOf, ok, page, paramId } from '../../shared/http';
import { saveAttachment, serveAttachment, upload } from '../../shared/files';
import { excelType, readWorkbook, workbook } from '../../shared/excel';
import { toolList, toolPatch, toolSchema } from './tool.validation';
import { toolExport, toolPage } from './tool.repository';
import * as service from './tool.service';
const tag = 'Tools',
  write = { permission: 'EDIT_TOOLS' } as const;
const excelFields = [
  'code',
  'name',
  'brand',
  'machine',
  'group',
  'usage',
  'diameter',
  'flutes',
  'length',
  'cutLength',
  'shank',
  'material',
  'corner',
  'radius',
  'coating',
  'holder',
  'minStock',
  'location',
  'unitPrice',
  'stdLifePcs',
  'note',
  'unit',
  'status',
];
endpoint('get', '/tools/catalog', tag, 'Nhóm dao và nhóm ISO', {}, (_req, res) => ok(res, service.catalog));
endpoint('get', '/tools', tag, 'Danh mục dao', { query: toolList }, async (req, res) =>
  page(res, await toolPage(toolList.parse(req.query))),
);
endpoint(
  'get',
  '/tools/export',
  tag,
  'Xuất danh mục Excel',
  { query: toolList, download: excelType },
  async (req, res) =>
    workbook(
      res,
      'danh-muc-dao',
      'Danh mục dao',
      excelFields.map((key) => ({ key, label: key })),
      await toolExport(toolList.parse(req.query)),
    ),
);
endpoint(
  'post',
  '/tools/import',
  tag,
  'Nhập danh mục Excel',
  { ...write, middleware: [upload], upload: true, status: 201 },
  async (req, res) => ok(res, await service.importTools(await readWorkbook(req.file), actorOf(req)), {}, 201),
);
endpoint(
  'post',
  '/tools/attachments',
  tag,
  'Tải ảnh dao',
  { ...write, middleware: [upload], upload: true, status: 201 },
  async (req, res) => ok(res, await saveAttachment(req, 'tools'), {}, 201),
);
endpoint('get', '/tools/:id/image', tag, 'Xem ảnh dao', { download: 'image/*' }, async (req, res) => {
  const tool = await service.detailTool(paramId(req));
  if (!tool.imageId) throw missing('Ảnh dao');
  return serveAttachment(res, tool.imageId, 'tools');
});
endpoint('get', '/tools/:id/geometry', tag, 'Kích thước hình học', {}, async (req, res) =>
  ok(res, await service.geometry(paramId(req))),
);
endpoint('get', '/tools/:id', tag, 'Chi tiết dao', {}, async (req, res) =>
  ok(res, await service.detailTool(paramId(req))),
);
endpoint('post', '/tools', tag, 'Thêm dao', { ...write, body: toolSchema, status: 201 }, async (req, res) =>
  ok(res, await service.createTool(toolSchema.parse(req.body), actorOf(req)), {}, 201),
);
endpoint('patch', '/tools/:id', tag, 'Cập nhật dao', { ...write, body: toolPatch }, async (req, res) =>
  ok(res, await service.updateTool(paramId(req), toolPatch.parse(req.body), actorOf(req))),
);
endpoint('delete', '/tools/:id', tag, 'Lưu trữ dao', { permission: 'DELETE_TOOLS' }, async (req, res) => {
  await service.archiveTool(paramId(req));
  ok(res);
});
