import { endpoint } from '../../routes/registry';
import * as controller from './cutting.controller';
import { calcInput, modeList, modePatch, modeSchema } from './cutting.validation';

const tag = 'Cutting parameters';
const write = { permission: 'EDIT_TOOLS' } as const;

endpoint('get', '/cutting-parameters', tag, 'Tra cứu chế độ cắt', { query: modeList }, controller.list);
endpoint(
  'post',
  '/cutting-parameters/calculate',
  tag,
  'Tính thông số CNC',
  { body: calcInput },
  controller.calculateMode,
);
endpoint(
  'get',
  '/tools/:toolId/cutting-parameters',
  tag,
  'Chế độ cắt theo dao',
  { query: modeList },
  controller.listForTool,
);
endpoint(
  'post',
  '/tools/:toolId/cutting-parameters',
  tag,
  'Thêm chế độ cắt',
  { ...write, body: modeSchema, status: 201 },
  controller.create,
);
endpoint(
  'patch',
  '/cutting-parameters/:id',
  tag,
  'Sửa chế độ cắt',
  { ...write, body: modePatch },
  controller.update,
);
endpoint('delete', '/cutting-parameters/:id', tag, 'Lưu trữ chế độ cắt', write, controller.archive);
