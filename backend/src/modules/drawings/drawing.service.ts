import { Types, type ClientSession } from 'mongoose';
import { active, atomic, repository, search } from '../../shared/database';
import { conflict, invalid, missing } from '../../shared/errors';
import { FileStore } from '../../shared/files';
import type { Actor } from '../../shared/http';
import { pagination, short } from '../../shared/validation';
import { signal } from '../notifications/notifications';
import { ProductionStage, machiningGroups, type StageRecord } from '../production-stages/stage.model';
import { ToolSheet, ToolSheetRevision } from '../tool-sheets/sheet.model';
import { Drawing, DrawingVersion, difficulty, deploy, type DrawingData } from './drawing.model';
import type { z } from 'zod';
export const drawings = repository(Drawing),
  versions = repository(DrawingVersion);
export const drawingList = pagination.extend({
  customer: short.optional(),
  difficulty: difficulty.optional(),
  status: deploy.optional(),
});
export const drawingFilter = (q: z.infer<typeof drawingList>) => ({
  ...active,
  ...search(['managementCode', 'code', 'name', 'customerName', 'customerCode', 'material'], q.q),
  ...(q.customer && { $and: [search(['customerCode', 'customerName'], q.customer)] }),
  ...(q.difficulty && { difficulty: q.difficulty }),
  ...(q.status && { status: q.status }),
});
async function verifyAttachment(id: string | null | undefined, actor: Actor, session: ClientSession) {
  if (
    id &&
    !(await FileStore.findOneAndUpdate(
      { _id: id, area: 'drawings', $or: [{ owner: actor.id }, { linkedAt: { $ne: null } }] },
      { $set: { linkedAt: new Date() } },
      { session },
    ))
  )
    throw invalid('Tệp bản vẽ không tồn tại');
}
export async function createDrawing(data: DrawingData, actor: Actor) {
  const row = await atomic(async (session) => {
    await verifyAttachment(data.attachmentId, actor, session);
    const _id = new Types.ObjectId(),
      versionId = new Types.ObjectId();
    const fields = { ...data, version: 1, createdBy: actor.id, updatedBy: actor.id };
    await versions.create({ ...fields, _id: versionId, drawing: _id }, session);
    return drawings.create({ ...fields, _id, currentVersion: versionId }, session);
  });
  signal('drawing:updated');
  return row;
}
export async function updateDrawing(id: string, data: Partial<DrawingData>, actor: Actor) {
  const row = await atomic(async (session) => {
    const before = await drawings.get(id, active, session);
    await verifyAttachment(data.attachmentId, actor, session);
    const fields = { ...data, updatedBy: actor.id };
    await versions.update({ _id: before.currentVersion }, fields, session);
    const result = await drawings.update({ _id: id, ...active }, fields, session);
    if (!result) throw missing();
    const synced = await synchronizeDrawingDrafts(String(before.currentVersion), result, session);
    return { result, synced };
  });
  signal('drawing:updated');
  if (row.synced) signal('tool-sheet:updated', ['ADMIN', 'ENGINEER']);
  return row.result;
}
async function synchronizeDrawingDrafts(version: string, data: DrawingData, session: ClientSession) {
  const sheets = await ToolSheet.find({ drawingVersion: version, status: 'DRAFT', ...active })
    .session(session)
    .lean();
  for (const sheet of sheets) {
    await ToolSheetRevision.updateOne(
      { _id: sheet.currentRevision, status: 'DRAFT' },
      {
        $set: {
          'data.managementCode': data.managementCode,
          'data.drawingCode': data.code,
          'data.drawingName': data.name,
          'data.customerName': data.customerName ?? '',
          'data.material': data.material ?? '',
          'data.blankSize': data.blankSize ?? '',
        },
      },
      { session },
    );
    await ToolSheet.updateOne(
      { _id: sheet._id },
      { $set: { drawingCode: data.code, drawingName: data.name } },
      { session },
    );
  }
  return sheets.length;
}
export async function nextDrawingVersion(id: string, changes: Partial<DrawingData>, actor: Actor) {
  const result = await atomic(async (session) => {
    const current = await drawings.get(id, active, session);
    if (changes.managementCode && changes.managementCode !== current.managementCode)
      throw invalid('Mã quản lý được giữ xuyên suốt các phiên bản');
    await verifyAttachment(changes.attachmentId, actor, session);
    const previous = await versions.get(String(current.currentVersion), active, session);
    const { _id, createdAt, updatedAt, deletedAt, ...fields } = previous;
    void [createdAt, updatedAt, deletedAt];
    const version = await versions.create(
      { ...fields, ...changes, version: current.version + 1, createdBy: actor.id, updatedBy: actor.id },
      session,
    );
    const oldStages = await ProductionStage.find({ drawingVersion: _id, ...active })
      .sort({ position: 1 })
      .session(session)
      .lean();
    for (const stage of oldStages) {
      const { _id, createdAt, updatedAt, deletedAt, sheet, ...fields } = stage;
      void [_id, createdAt, updatedAt, deletedAt, sheet];
      await ProductionStage.create([{ ...fields, drawingVersion: version._id, status: 'PENDING' }], {
        session,
      });
    }
    const row = await drawings.update(
      { _id: id, ...active },
      { ...changes, currentVersion: version._id, version: version.version, updatedBy: actor.id },
      session,
    );
    if (!row) throw missing();
    return version;
  });
  signal('drawing:updated');
  return result;
}
export async function archiveDrawing(id: string, actor: Actor) {
  await atomic(async (session) => {
    await drawings.get(id, active, session);
    if (await ToolSheet.exists({ drawing: id, ...active }).session(session))
      throw conflict('Cần lưu trữ phiếu liên kết trước');
    const result = await drawings.update(
      { _id: id, ...active },
      { deletedAt: new Date(), updatedBy: actor.id },
      session,
    );
    if (!result) throw missing();
  });
  signal('drawing:updated');
}
export function sheetMetrics(rows: Array<{ toolCode: string; unitPrice?: number; common?: boolean }>) {
  return rows.reduce(
    (metrics, row) => ({
      activeToolsCount: metrics.activeToolsCount + 1,
      totalToolValue: metrics.totalToolValue + (row.unitPrice ?? 0),
      dedicatedToolValue: metrics.dedicatedToolValue + (row.common ? 0 : (row.unitPrice ?? 0)),
    }),
    { activeToolsCount: 0, totalToolValue: 0, dedicatedToolValue: 0 },
  );
}
export async function metricsFor(versionId: string, technical: boolean) {
  const stages = await ProductionStage.find({
    drawingVersion: versionId,
    ...active,
    status: { $ne: 'SKIPPED' },
  }).lean();
  const sheets = await ToolSheet.find({
    stage: { $in: stages.map((s) => s._id) },
    ...active,
    status: { $ne: 'ARCHIVED' },
  }).lean();
  const ids = sheets.map((s) => (technical ? s.currentRevision : s.approvedRevision)).filter(Boolean);
  const revisions = await ToolSheetRevision.find({ _id: { $in: ids } }).lean();
  const byId = new Map(revisions.map((r) => [String(r._id), r]));
  const byStage = new Map(
    sheets.map((s) => [
      String(s.stage),
      byId.get(String(technical ? s.currentRevision : s.approvedRevision)),
    ]),
  );
  const totals = stages.reduce(
    (a, s: StageRecord) => {
      const sheet = byStage.get(String(s._id))?.data;
      return {
        opCount: a.opCount + Number(machiningGroups.includes(s.group)),
        totalSetup: a.totalSetup + (sheet?.setupMinutes ?? s.setupMinutes ?? 0),
        totalCycle: a.totalCycle + (sheet?.cycleMinutes ?? s.cycleMinutes ?? 0),
        totalClamp: a.totalClamp + (s.clampMinutes ?? 0),
        totalToolFixtureCost:
          a.totalToolFixtureCost + (s.fixtureCost ?? 0) + sheetMetrics(sheet?.rows ?? []).totalToolValue,
        totalWearPerPcs: a.totalWearPerPcs + (sheet?.toolWearCost ?? 0),
        done: a.done + Number(s.status === 'DONE'),
        total: a.total + 1,
      };
    },
    {
      opCount: 0,
      totalSetup: 0,
      totalCycle: 0,
      totalClamp: 0,
      totalToolFixtureCost: 0,
      totalWearPerPcs: 0,
      done: 0,
      total: 0,
    },
  );
  return {
    ...totals,
    totalSetup: Number(totals.totalSetup.toFixed(1)),
    totalCycle: Number(totals.totalCycle.toFixed(2)),
    totalClamp: Number(totals.totalClamp.toFixed(2)),
  };
}
