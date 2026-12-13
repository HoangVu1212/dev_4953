import type { ClientSession } from 'mongoose';
import { active, atomic, repository } from '../../shared/database';
import { conflict, invalid, missing } from '../../shared/errors';
import { drawings, versions } from '../drawings/drawing.service';
import { signal } from '../notifications/notifications';
import { ToolSheet, ToolSheetRevision } from '../tool-sheets/sheet.model';
import { ProductionStage, stageGroups, stageLabels, type StageRecord, type stageSchema } from './stage.model';
import type { z } from 'zod';

export const stages = repository(ProductionStage);
type Fields = z.infer<typeof stageSchema>;
export async function checkVersion(id: string, session?: ClientSession) {
  const version = await versions.get(id, active, session);
  const drawing = await drawings.get(String(version.drawing), active, session);
  return { version, drawing };
}
async function editableVersion(id: string, session: ClientSession) {
  const { version, drawing } = await checkVersion(id, session);
  if (String(drawing.currentVersion) !== id)
    throw conflict('Chỉ chỉnh công đoạn của phiên bản bản vẽ hiện hành');
  const lock = await drawings.update(
    { _id: drawing._id, currentVersion: id, ...active },
    { updatedAt: new Date() },
    session,
  );
  if (!lock) throw conflict('Phiên bản bản vẽ đã thay đổi');
  return version;
}
export async function listStages(versionId: string) {
  await checkVersion(versionId);
  return ProductionStage.find({ drawingVersion: versionId, ...active })
    .sort({ position: 1, _id: 1 })
    .lean();
}
export async function createStages(versionId: string, input?: Fields) {
  const result = await atomic(async (session) => {
    const version = await editableVersion(versionId, session);
    const last = await ProductionStage.findOne({ drawingVersion: versionId, ...active })
      .sort({ position: -1 })
      .session(session)
      .lean();
    if (!input && last) throw conflict('Chuỗi công đoạn đã được khởi tạo');
    const definitions = input ? [input] : stageGroups.map((group) => ({ group, name: stageLabels[group] }));
    const created = [];
    for (const [index, data] of definitions.entries()) {
      const stage = await stages.create(
        {
          ...data,
          drawing: version.drawing,
          drawingVersion: versionId,
          position: (last?.position ?? 0) + index + 1,
        },
        session,
      );
      created.push(stage);
    }
    return created;
  });
  changed();
  return result;
}
function changed() {
  signal('production-stage:updated');
  signal('drawing:updated');
}
export async function editStage(id: string, data: Partial<Fields>) {
  const result = await atomic(async (session) => {
    const before = await stages.get(id, active, session);
    await editableVersion(String(before.drawingVersion), session);
    const row = await stages.update({ _id: id, ...active }, data, session);
    if (!row) throw missing();
    const sheet = before.sheet
      ? await ToolSheet.findOne({ _id: before.sheet, status: 'DRAFT', ...active })
          .session(session)
          .lean()
      : null;
    if (sheet) {
      const sync = stageSync(row);
      await ToolSheetRevision.updateOne(
        { _id: sheet.currentRevision, status: 'DRAFT' },
        { $set: Object.fromEntries(Object.entries(sync).map(([key, value]) => ['data.' + key, value])) },
        { session },
      );
      await ToolSheet.updateOne(
        { _id: sheet._id },
        { $set: { machine: sync.machine, program: sync.program, operation: sync.operation } },
        { session },
      );
    }
    return { row, synced: Boolean(sheet) };
  });
  changed();
  if (result.synced) signal('tool-sheet:updated', ['ADMIN', 'ENGINEER']);
  return result.row;
}
export function stageSync(row: StageRecord) {
  return {
    machine: row.machine ?? '',
    program: row.program ?? '',
    operation: row.operation ?? '',
    setupMinutes: row.setupMinutes ?? 0,
    cycleMinutes: row.cycleMinutes ?? 0,
  };
}
export async function reorder(versionId: string, order: string[]) {
  await atomic(async (session) => {
    await editableVersion(versionId, session);
    const current = await ProductionStage.find({ drawingVersion: versionId, ...active })
      .sort({ position: 1 })
      .session(session)
      .lean();
    const ids = current.map((s) => String(s._id));
    if (
      ids.length !== order.length ||
      new Set(order).size !== order.length ||
      order.some((id) => !ids.includes(id))
    )
      throw invalid('Thứ tự cần chứa đủ công đoạn, mỗi công đoạn một lần');
    await ProductionStage.bulkWrite(
      order.map((id, index) => ({
        updateOne: { filter: { _id: id }, update: { $set: { position: index + 1 } } },
      })),
      { session },
    );
  });
  changed();
  return listStages(versionId);
}
export async function archiveStage(id: string) {
  await atomic(async (session) => {
    const row = await stages.get(id, active, session);
    await editableVersion(String(row.drawingVersion), session);
    if (row.sheet && (await ToolSheet.exists({ _id: row.sheet, ...active }).session(session)))
      throw conflict('Cần lưu trữ phiếu liên kết trước');
    await stages.update({ _id: id, ...active }, { deletedAt: new Date() }, session);
  });
  changed();
}
