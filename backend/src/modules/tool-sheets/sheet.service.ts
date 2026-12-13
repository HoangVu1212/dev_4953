import { Types, type ClientSession } from 'mongoose';
import { z } from 'zod';
import { technical, type Role } from '../../constants/permissions';
import { active, atomic, repository, search } from '../../shared/database';
import { conflict, invalid, missing } from '../../shared/errors';
import { id, pagination, short } from '../../shared/validation';
import type { Actor } from '../../shared/http';
import { drawings, versions, sheetMetrics } from '../drawings/drawing.service';
import { Inventory } from '../inventory/inventory.model';
import { notify, signal } from '../notifications/notifications';
import { machiningGroups } from '../production-stages/stage.model';
import { checkVersion, stages, stageSync } from '../production-stages/stage.service';
import { Tool } from '../tools/tool.model';
import {
  sheetFields,
  revisionFields,
  sheetStatuses,
  ToolSheet,
  ToolSheetRevision,
  type Snapshot,
  type ToolRow,
} from './sheet.model';

const sheets = repository(ToolSheet),
  revisions = repository(ToolSheetRevision);
type Fields = z.infer<typeof sheetFields>;
export const newSheet = sheetFields.extend({ stageId: id }).strict();
export const sheetList = pagination.extend({
  status: sheetStatuses.optional(),
  drawingId: id.optional(),
  machine: short.optional(),
});
export async function listSheets(query: z.infer<typeof sheetList>, role: Role) {
  const sorts = ['drawingCode', 'drawingName', 'machine', 'program', 'status', 'version', 'updatedAt'];
  const filter = {
    ...search(['drawingCode', 'drawingName', 'machine', 'program', 'documentNo'], query.q),
    ...(query.machine && { machine: query.machine }),
    ...(query.status && { status: query.status }),
  };
  if (technical(role))
    return sheets.list(
      { ...active, ...filter, ...(query.drawingId && { drawing: query.drawingId }) },
      query,
      sorts,
    );
  const sort = query.sort && sorts.includes(query.sort) ? query.sort : 'createdAt',
    direction = query.order === 'asc' ? 1 : -1;
  const [result] = await ToolSheet.aggregate<{ data: unknown[]; total: Array<{ count: number }> }>([
    {
      $match: {
        ...active,
        approvedRevision: { $ne: null },
        status: { $ne: 'ARCHIVED' },
        ...(query.drawingId && { drawing: new Types.ObjectId(query.drawingId) }),
      },
    },
    {
      $lookup: {
        from: 'tool_sheet_revisions',
        localField: 'approvedRevision',
        foreignField: '_id',
        as: 'release',
      },
    },
    { $unwind: '$release' },
    { $match: { 'release.status': 'APPROVED' } },
    {
      $set: {
        drawingCode: '$release.data.drawingCode',
        drawingName: '$release.data.drawingName',
        documentNo: '$release.data.documentNo',
        machine: '$release.data.machine',
        program: '$release.data.program',
        operation: '$release.data.operation',
        version: '$release.version',
        currentRevision: '$release._id',
        updatedAt: '$release.updatedAt',
        status: 'APPROVED',
      },
    },
    { $unset: 'release' },
    { $match: filter },
    {
      $facet: {
        data: [
          { $sort: { [sort]: direction, _id: direction } },
          { $skip: (query.page - 1) * query.limit },
          { $limit: query.limit },
        ],
        total: [{ $count: 'count' }],
      },
    },
  ]);
  return {
    data: result.data,
    meta: { total: result.total[0]?.count ?? 0, page: query.page, limit: query.limit },
  };
}
const head = (v: Snapshot) => ({
  drawingCode: v.drawingCode,
  drawingName: v.drawingName,
  documentNo: v.documentNo,
  machine: v.machine,
  program: v.program,
  operation: v.operation,
});
const sign = (actor: Actor) => ({ user: actor.id!, name: actor.name!, date: new Date() });
async function hydrate(
  rows: NonNullable<Fields['rows']>,
  session: ClientSession,
  existing: ToolRow[] = [],
): Promise<ToolRow[]> {
  const tools = await Tool.find({ _id: { $in: rows.map((r) => r.toolId) }, ...active, status: 'ACTIVE' })
    .session(session)
    .lean();
  const map = new Map(tools.map((t) => [String(t._id), t]));
  return rows.map((row) => {
    const tool = map.get(row.toolId);
    if (!tool) {
      const previous = existing.find((r) => String(r.toolId) === row.toolId);
      if (!previous) throw invalid('Một mã dao không còn trong danh mục hoạt động');
      return { ...previous, ...row };
    }
    if (row.group && row.group !== tool.group)
      throw invalid('Mã dao ' + tool.code + ' không thuộc nhóm đã chọn');
    return {
      ...row,
      group: tool.group,
      toolCode: tool.code,
      brand: tool.brand,
      diameter: row.diameter ?? tool.diameter,
      length: row.length ?? tool.length,
      flutes: row.flutes ?? tool.flutes,
      holder: row.holder ?? tool.holder,
      unitPrice: tool.unitPrice,
      stdLifePcs: tool.stdLifePcs,
      location: tool.location,
    };
  });
}
async function syncLinks(
  id: string,
  stageId: string,
  drawingId: string,
  versionId: string,
  data: Snapshot,
  actor: Actor,
  session: ClientSession,
) {
  const current = await drawings.get(drawingId, active, session);
  if (String(current.currentVersion) !== versionId)
    throw conflict('Bản vẽ đã có phiên bản mới. Tạo phiếu trên công đoạn hiện hành');
  const drawingData = {
    name: data.drawingName,
    material: data.material,
    blankSize: data.blankSize,
    updatedBy: actor.id,
  };
  await versions.update({ _id: versionId }, drawingData, session);
  await drawings.update({ _id: drawingId, currentVersion: versionId, ...active }, drawingData, session);
  await stages.update(
    { _id: stageId, ...active },
    {
      sheet: id,
      machine: data.machine,
      program: data.program,
      operation: data.operation,
      setupMinutes: data.setupMinutes,
      cycleMinutes: data.cycleMinutes,
    },
    session,
  );
  const siblings = await ToolSheet.find({
    _id: { $ne: id },
    drawingVersion: versionId,
    status: 'DRAFT',
    ...active,
  })
    .session(session)
    .lean();
  for (const sheet of siblings) {
    await ToolSheetRevision.updateOne(
      { _id: sheet.currentRevision, status: 'DRAFT' },
      {
        $set: {
          'data.drawingName': data.drawingName,
          'data.material': data.material ?? '',
          'data.blankSize': data.blankSize ?? '',
        },
      },
      { session },
    );
    await ToolSheet.updateOne({ _id: sheet._id }, { $set: { drawingName: data.drawingName } }, { session });
  }
}
function draftSignal() {
  signal('tool-sheet:updated', ['ADMIN', 'ENGINEER']);
  signal('drawing:updated');
  signal('production-stage:updated');
}
export async function createSheet(stageId: string, input: Fields, actor: Actor) {
  const result = await atomic(async (session) => {
    const stage = await stages.get(stageId, active, session);
    if (!machiningGroups.includes(stage.group)) throw invalid('Công đoạn này không nhận phiếu tác nghiệp');
    const { version, drawing } = await checkVersion(String(stage.drawingVersion), session);
    if (await ToolSheet.exists({ stage: stageId, ...active }).session(session))
      throw conflict('Công đoạn đã có phiếu tác nghiệp');
    const sheetId = new Types.ObjectId(),
      revisionId = new Types.ObjectId();
    const data: Snapshot = {
      ...stageSync(stage),
      managementCode: version.managementCode,
      drawingCode: version.code,
      drawingName: version.name,
      customerName: version.customerName,
      material: version.material,
      blankSize: version.blankSize,
      batchQty: 1,
      pcsPerCycle: 1,
      pageNo: '1',
      ...input,
      prepared: sign(actor),
      rows: await hydrate(input.rows ?? [], session),
    };
    const sheet = await sheets.create(
      {
        _id: sheetId,
        drawing: drawing._id,
        drawingVersion: version._id,
        stage: stageId,
        currentRevision: revisionId,
        status: 'DRAFT',
        version: 1,
        ...head(data),
      },
      session,
    );
    const revision = await revisions.create(
      { _id: revisionId, sheet: sheetId, version: 1, status: 'DRAFT', data },
      session,
    );
    await syncLinks(String(sheetId), stageId, String(drawing._id), String(version._id), data, actor, session);
    return { ...sheet, revision };
  });
  draftSignal();
  return result;
}
export async function detailSheet(id: string, role: Role, revisionId?: string, session?: ClientSession) {
  const sheet = await sheets.get(id, active, session);
  const editable = technical(role);
  const current = revisionId ?? (editable ? sheet.currentRevision : sheet.approvedRevision);
  if (!current || (!editable && sheet.status === 'ARCHIVED')) throw missing('Phiếu đã phê duyệt');
  const revision = await revisions.get(
    String(current),
    { sheet: id, ...(!editable && { status: 'APPROVED' }) },
    session,
  );
  return {
    ...sheet,
    ...head(revision.data),
    currentRevision: revision._id,
    version: revision.version,
    status: revision.status,
    revision,
  };
}
export async function lookupStage(stageId: string, role: Role) {
  const stage = await stages.get(stageId, active);
  if (!stage.sheet) throw missing('Phiếu công đoạn');
  return detailSheet(String(stage.sheet), role);
}
export async function editSheet(id: string, input: Fields, actor: Actor) {
  const result = await atomic(async (session) => {
    const before = await detailSheet(id, actor.role!, undefined, session);
    if (before.status !== 'DRAFT')
      throw conflict('Chỉ phiếu nháp được chỉnh sửa. Hãy tạo Revision hoặc mở lại phiếu đã kiểm tra');
    const data: Snapshot = {
      ...before.revision.data,
      ...input,
      rows: input.rows
        ? await hydrate(input.rows, session, before.revision.data.rows)
        : before.revision.data.rows,
    };
    const revision = await revisions.update({ _id: before.revision._id, status: 'DRAFT' }, { data }, session);
    if (!revision) throw conflict('Phiếu vừa đổi trạng thái');
    await syncLinks(
      id,
      String(before.stage),
      String(before.drawing),
      String(before.drawingVersion),
      data,
      actor,
      session,
    );
    await sheets.update({ _id: id, status: 'DRAFT' }, head(data), session);
    return { ...before, ...head(data), revision };
  });
  draftSignal();
  return result;
}
function keySlots(rows: ToolRow[]) {
  const slots = new Map<number, string>();
  const duplicates = new Set<number>();
  for (const row of rows) {
    if (slots.has(row.t) && slots.get(row.t) !== row.toolCode) duplicates.add(row.t);
    slots.set(row.t, row.toolCode);
  }
  return [...duplicates].sort((a, b) => a - b);
}
export async function signSheet(id: string, mode: 'check' | 'approve' | 'reopen', actor: Actor) {
  const result = await atomic(async (session) => {
    const before = await detailSheet(id, actor.role!, undefined, session);
    const required = mode === 'check' ? 'DRAFT' : 'CHECKED';
    if (before.status !== required) throw conflict('Trạng thái phiếu không phù hợp');
    const data = before.revision.data;
    if (mode === 'check' && (!data.rows.length || !data.machine || !data.program || !data.operation))
      throw invalid('Cần ít nhất một dao, máy, chương trình NC và nguyên công');
    const status = mode === 'check' ? 'CHECKED' : mode === 'approve' ? 'APPROVED' : 'DRAFT';
    const revision = await revisions.update(
      { _id: before.revision._id, status: required },
      {
        status,
        ...(mode === 'check' && { checked: sign(actor) }),
        ...(mode === 'approve' && { approved: sign(actor) }),
        ...(mode === 'reopen' && { checked: null }),
      },
      session,
    );
    if (!revision) throw conflict('Phiếu vừa đổi trạng thái');
    await sheets.update(
      { _id: id, status: required },
      { status, ...(mode === 'approve' && { approvedRevision: revision._id }) },
      session,
    );
    return { ...before, status, revision };
  });
  if (mode === 'approve') {
    signal('tool-sheet:approved');
    void notify(
      'tool-sheet:approved',
      'Phiếu đã phê duyệt',
      result.drawingCode + ' · ' + (result.program ?? ''),
      '/tool-sheets/' + id,
      ['ADMIN', 'ENGINEER', 'TOOL_CRIB', 'OPERATOR'],
      'approved',
    );
  } else {
    draftSignal();
    if (mode === 'check')
      void notify(
        'tool-sheet:updated',
        'Phiếu đã ký kiểm tra',
        result.drawingCode,
        '/tool-sheets/' + id,
        ['ADMIN', 'ENGINEER'],
        'checked',
      );
  }
  return result;
}
export async function newRevision(id: string, input: z.infer<typeof revisionFields>, actor: Actor) {
  const result = await atomic(async (session) => {
    const before = await detailSheet(id, actor.role!, undefined, session);
    if (before.status !== 'APPROVED') throw conflict('Chỉ tạo Revision từ phiếu đã phê duyệt');
    const data = {
      ...before.revision.data,
      ...(input.effectiveDate && { effectiveDate: input.effectiveDate }),
      prepared: sign(actor),
    };
    const revision = await revisions.create(
      {
        sheet: id,
        version: before.version + 1,
        status: 'DRAFT',
        data,
        description: input.description,
        reason: input.reason,
      },
      session,
    );
    await syncLinks(
      id,
      String(before.stage),
      String(before.drawing),
      String(before.drawingVersion),
      data,
      actor,
      session,
    );
    const updated = await sheets.update(
      { _id: id, status: 'APPROVED' },
      { status: 'DRAFT', version: revision.version, currentRevision: revision._id },
      session,
    );
    if (!updated) throw conflict('Phiếu vừa đổi trạng thái');
    return { ...updated, revision };
  });
  draftSignal();
  signal('tool-sheet:revision-created', ['ADMIN', 'ENGINEER']);
  void notify(
    'tool-sheet:revision-created',
    'Revision mới',
    result.drawingCode + ' · Rev ' + result.version,
    '/tool-sheets/' + id,
    ['ADMIN', 'ENGINEER'],
    'revision',
  );
  return result;
}
export async function history(id: string, role: Role) {
  await detailSheet(id, role);
  return ToolSheetRevision.find({ sheet: id, ...(!technical(role) && { status: 'APPROVED' }) })
    .sort({ version: -1 })
    .lean();
}
export async function archiveSheet(id: string) {
  await atomic(async (session) => {
    const before = await sheets.get(id, active, session);
    await sheets.update({ _id: id, ...active }, { status: 'ARCHIVED', deletedAt: new Date() }, session);
    await stages.update({ _id: before.stage, sheet: id }, { sheet: null }, session);
  });
  signal('tool-sheet:approved');
  draftSignal();
}
export const metrics = async (id: string, role: Role) =>
  sheetMetrics((await detailSheet(id, role)).revision.data.rows);
export async function operatorList(id: string, role: Role, session?: ClientSession, forceApproved = false) {
  const sheet = await detailSheet(id, forceApproved ? 'TOOL_CRIB' : role, undefined, session);
  const { data } = sheet.revision;
  const stocks = await Inventory.find({ tool: { $in: data.rows.map((r) => r.toolId) } })
    .session(session ?? null)
    .lean();
  const activeTools = await Tool.find(
    { _id: { $in: data.rows.map((r) => r.toolId) }, ...active, status: 'ACTIVE' },
    '_id location',
  )
    .session(session ?? null)
    .lean();
  const byTool = new Map(stocks.map((s) => [String(s.tool), s]));
  const location = new Map(activeTools.map((t) => [String(t._id), t.location]));
  const consumed = new Map<string, number>();
  const rows = [...data.rows]
    .sort((a, b) => a.t - b.t)
    .map((row) => {
      const toolId = String(row.toolId),
        stock = byTool.get(toolId),
        enabled = location.has(toolId);
      const stockNew = enabled ? (stock?.stockNew ?? 0) : 0,
        stockUsed = enabled ? (stock?.stockUsed ?? 0) : 0;
      const life = row.replaceQty ?? row.stdLifePcs;
      const required = life ? Math.ceil((data.batchQty ?? 1) / life) : 1;
      const available = stockNew + stockUsed;
      const remaining = Math.max(0, available - (consumed.get(toolId) ?? 0));
      consumed.set(toolId, (consumed.get(toolId) ?? 0) + required);
      return {
        ...row,
        toolId,
        slot: 'T' + String(row.t).padStart(2, '0'),
        location: location.get(toolId) ?? row.location ?? data.dedicatedToolLocation ?? '',
        stockNew,
        stockUsed,
        available,
        required,
        shortage: Math.max(0, required - remaining),
        missingLife: !life,
        enabled,
      };
    });
  return {
    sheetId: id,
    drawingCode: data.drawingCode,
    drawingName: data.drawingName,
    program: data.program,
    machine: data.machine,
    operation: data.operation,
    version: sheet.version,
    stage: String(sheet.stage),
    rows,
    duplicates: keySlots(data.rows),
    metrics: sheetMetrics(data.rows),
  };
}
