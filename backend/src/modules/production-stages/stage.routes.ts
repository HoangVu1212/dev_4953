import { z } from 'zod';
import { endpoint } from '../../routes/registry';
import { active } from '../../shared/database';
import { ok, paramId } from '../../shared/http';
import { id } from '../../shared/validation';
import { stageSchema, stageStatuses, stageLabels, operations } from './stage.model';
import * as service from './stage.service';
const tag = 'Production stages',
  write = { permission: 'EDIT_PROCESS' } as const;
const patch = stageSchema.partial(),
  status = z.object({ status: stageStatuses }).strict(),
  order = z.object({ order: z.array(id).max(500) }).strict();
endpoint('get', '/stages/catalog', tag, 'Các nhóm công đoạn', {}, (_req, res) =>
  ok(res, { groups: stageLabels, operations }),
);
endpoint('get', '/drawing-versions/:id/stages', tag, 'Chuỗi công đoạn', {}, async (req, res) =>
  ok(res, await service.listStages(paramId(req))),
);
endpoint(
  'post',
  '/drawing-versions/:id/stages',
  tag,
  'Thêm công đoạn',
  { ...write, body: stageSchema, status: 201 },
  async (req, res) =>
    ok(res, (await service.createStages(paramId(req), stageSchema.parse(req.body)))[0], {}, 201),
);
endpoint(
  'post',
  '/drawing-versions/:id/stages/defaults',
  tag,
  'Khởi tạo chuỗi mặc định',
  { ...write, status: 201 },
  async (req, res) => ok(res, await service.createStages(paramId(req)), {}, 201),
);
endpoint(
  'patch',
  '/drawing-versions/:id/stages/reorder',
  tag,
  'Sắp xếp công đoạn',
  { ...write, body: order },
  async (req, res) => ok(res, await service.reorder(paramId(req), order.parse(req.body).order)),
);
endpoint('get', '/stages/:id', tag, 'Chi tiết công đoạn', {}, async (req, res) => {
  const result = await service.stages.get(paramId(req), active);
  await service.checkVersion(String(result.drawingVersion));
  return ok(res, result);
});
endpoint('patch', '/stages/:id', tag, 'Cập nhật công đoạn', { ...write, body: patch }, async (req, res) =>
  ok(res, await service.editStage(paramId(req), patch.parse(req.body))),
);
endpoint(
  'patch',
  '/stages/:id/status',
  tag,
  'Cập nhật trạng thái công đoạn',
  { ...write, body: status },
  async (req, res) => ok(res, await service.editStage(paramId(req), status.parse(req.body))),
);
endpoint('delete', '/stages/:id', tag, 'Lưu trữ công đoạn', write, async (req, res) => {
  await service.archiveStage(paramId(req));
  ok(res);
});
