import type { ClientSession } from 'mongoose';
import type { z } from 'zod';
import { active, atomic } from '../../shared/database';
import { conflict, invalid, missing } from '../../shared/errors';
import { FileStore } from '../../shared/files';
import type { Actor } from '../../shared/http';
import { CuttingMode } from '../cutting-parameters/cutting.model';
import { Inventory } from '../inventory/inventory.model';
import { signal } from '../notifications/notifications';
import { descriptions, funcData, isoLabels } from './catalog';
import { Tool } from './tool.model';
import { tools } from './tool.repository';
import { toolSchema, type toolFields, type toolPatch } from './tool.validation';

export const catalog = { descriptions, groups: funcData, isoLabels };
export const detailTool = (id: string) => tools.get(id, active);
export async function geometry(id: string) {
  const { machine, group, diameter, flutes, length, cutLength, shank, material, corner, radius, coating } =
    await detailTool(id);
  return {
    machine,
    group,
    diameter,
    flutes,
    length,
    cutLength,
    shank,
    material,
    corner,
    radius,
    coating,
    ldRatio: cutLength ? cutLength / diameter : null,
  };
}
async function checkImage(imageId: string | null | undefined, actor: Actor, session: ClientSession) {
  if (!imageId) return;
  const file = await FileStore.findOneAndUpdate(
    { _id: imageId, area: 'tools', $or: [{ owner: actor.id }, { linkedAt: { $ne: null } }] },
    { $set: { linkedAt: new Date() } },
    { session },
  );
  if (!file) throw invalid('Ảnh dao không tồn tại');
}
async function createOne(input: z.infer<typeof toolFields>, actor: Actor, session: ClientSession) {
  await checkImage(input.imageId, actor, session);
  const result = await tools.create(input, session);
  await Inventory.create([{ tool: result._id }], { session });
  return result;
}
export async function createTool(input: z.infer<typeof toolFields>, actor: Actor) {
  const result = await atomic((session) => createOne(input, actor, session));
  signal('tool:updated');
  return result;
}
export async function importTools(records: unknown[], actor: Actor) {
  const items = records.map((item, index) => {
    const result = toolSchema.safeParse(item);
    if (!result.success)
      throw invalid(
        'Dòng ' +
          (index + 2) +
          ': ' +
          result.error.issues.map((e) => e.path.join('.') + ' ' + e.message).join(', '),
      );
    return result.data;
  });
  if (!items.length || new Set(items.map((i) => i.code)).size !== items.length)
    throw invalid('Tệp trống hoặc có mã dao trùng');
  const count = await atomic(async (session) => {
    if (await Tool.exists({ code: { $in: items.map((i) => i.code) } }).session(session))
      throw conflict('Tệp chứa mã dao đã tồn tại');
    for (const item of items) await createOne(item, actor, session);
    return items.length;
  });
  signal('tool:updated');
  return { count };
}
export async function updateTool(id: string, values: z.infer<typeof toolPatch>, actor: Actor) {
  const result = await atomic(async (session) => {
    const before = await tools.get(id, active, session);
    if (!funcData[values.machine ?? before.machine].includes(values.group ?? before.group))
      throw invalid('Nhóm dao không phù hợp loại máy');
    if (
      values.machine &&
      values.machine !== before.machine &&
      (await CuttingMode.exists({
        tool: id,
        ...active,
        feedMode: values.machine === 'PHAY' ? 'FN' : 'FZ',
      }).session(session))
    )
      throw conflict('Cập nhật chế độ cắt trước khi đổi loại máy');
    await checkImage(values.imageId, actor, session);
    const row = await tools.update({ _id: id, ...active }, values, session);
    if (!row) throw missing();
    return row;
  });
  signal('tool:updated');
  return result;
}
export async function archiveTool(id: string) {
  await atomic(async (session) => {
    await tools.get(id, active, session);
    const stock = await Inventory.findOne({ tool: id }).session(session).lean();
    if (stock && stock.stockNew + stock.stockUsed + stock.stockInUse > 0)
      throw conflict('Dao còn tồn hoặc đang sử dụng');
    const result = await tools.update({ _id: id, ...active }, { deletedAt: new Date() }, session);
    if (!result) throw missing();
    await CuttingMode.updateMany({ tool: id, ...active }, { $set: { deletedAt: new Date() } }, { session });
  });
  signal('tool:updated');
}
