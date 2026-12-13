import { createHash } from 'node:crypto';
import { z } from 'zod';
import { invalid } from '../../shared/errors';
import type { Actor } from '../../shared/http';
import { descriptions, funcData } from '../tools/catalog';
import { backupSchema } from './backup.validation';
const object = z.record(z.unknown());
const account = z.object({
  username: z.string().max(180).optional(),
  fullName: z.string().max(180).optional(),
  email: z.string().max(254).optional(),
  role: z.string().max(40).optional(),
});
const packageInput = z
  .object({
    exportedAt: z.string().optional(),
    drawingsDB: z.array(object).max(5000),
    toolsDB: z.record(object),
    txLogs: z.array(object).max(40000),
    partsDB: z.array(object).max(5000),
    usersDB: z.array(account).max(5000).optional(),
  })
  .strict();
export const migrationInput = packageInput;
export const migrationRestore = z
  .object({ backup: packageInput, confirmation: z.literal('RESTORE') })
  .strict();
type Legacy = z.infer<typeof packageInput>;
type Values = z.infer<typeof object>;
const uuid = (kind: string, key: string) =>
  createHash('sha256')
    .update('nakano-html:' + kind + ':' + key)
    .digest('hex')
    .slice(0, 24);
const value = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const list = (v: unknown) => z.array(object).parse(v ?? []);
const numeric = (v: unknown) => (v === '' || v == null ? undefined : Number(v));
const count = (v: unknown, fallback: number) => numeric(v) ?? fallback;
const positive = (v: unknown) => {
  const n = numeric(v);
  return n === 0 ? undefined : n;
};
const asDate = (v: unknown, otherwise: string) => {
  const s = value(v);
  const local = /(?:(\d{1,2}):(\d{2})(?::(\d{2}))?[, ]+)?(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  const dd = (v: string | undefined) => String(v ?? 0).padStart(2, '0');
  const parsed = local
    ? new Date(
        local[6] +
          '-' +
          dd(local[5]) +
          '-' +
          dd(local[4]) +
          'T' +
          dd(local[1]) +
          ':' +
          dd(local[2]) +
          ':' +
          dd(local[3]) +
          '+07:00',
      )
    : new Date(s);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : otherwise;
};
function minutes(v: unknown) {
  if (typeof v === 'number') return v;
  const s = value(v);
  if (!s || /^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  const unit = (char: string) => Number(s.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*' + char, 'i'))?.[1] ?? 0);
  return Number((60 * unit('h') + unit('m') + unit('s') / 60).toFixed(2));
}
function required(v: unknown, label: string) {
  const result = value(v);
  if (!result) throw invalid('Gói cũ thiếu ' + label);
  return result;
}
function versionNo(v: unknown) {
  return Number(value(v).match(/\d+/)?.[0]) || 1;
}
function unique<T>(map: Map<string, T>, key: string, data: T, message: string) {
  if (map.has(key)) throw invalid(message + ' ' + key);
  map.set(key, data);
}
export function migrateLegacy(source: Legacy, actor: Actor) {
  const fallback = asDate(source.exportedAt, '2000-01-01T00:00:00.000Z');
  const timestamps = (when?: unknown) => {
    const at = asDate(when, fallback);
    return { createdAt: at, updatedAt: at };
  };
  const author = { createdBy: actor.id, updatedBy: actor.id };
  const records: Record<string, Values[]> = {
    drawings: [],
    drawingVersions: [],
    stages: [],
    tools: [],
    modes: [],
    inventories: [],
    toolSheets: [],
    revisions: [],
    transactions: [],
  };
  const tools = new Map<string, Values>(),
    drawingsByKey = new Map<string, Values>(),
    drawingsBySource = new Map<string, Values>();
  const stageBySource = new Map<string, Values>(),
    stageByPart = new Map<string, Values>();
  const warnings: string[] = [];
  for (const [key, original] of Object.entries(source.toolsDB)) {
    const code = required(original.code ?? key, 'mã dao').toUpperCase(),
      machine = value(original.Machine) || 'PHAY',
      group = required(original.Function, 'nhóm dao ' + code);
    if ((machine !== 'PHAY' && machine !== 'TIEN') || !funcData[machine].includes(group))
      throw invalid('Loại máy hoặc nhóm dao không khớp: ' + code);
    const _id = uuid('tool', code);
    const description = descriptions[group as keyof typeof descriptions];
    const tool = {
      ...timestamps(),
      _id,
      code,
      name: value(original.name) || description,
      brand: value(original.Brand),
      machine,
      group,
      diameter: numeric(original.D),
      flutes: count(original.Z, 1),
      length: numeric(original.Geo_L),
      cutLength: numeric(original.Geo_Lc),
      shank: numeric(original.Geo_D_Shank),
      material: value(original.Geo_Mat_Type),
      corner: value(original.Geo_Corner),
      coating: value(original.Geo_Coat),
      minStock: count(original.minStock, 0),
      location: value(original.location),
      unitPrice: count(original.unitPrice, 0),
      stdLifePcs: positive(original.stdLifePcs),
      note: value(original.note),
      status: 'ACTIVE',
      unit: 'cây',
    };
    unique(tools, code, tool, 'Trùng mã dao');
    records.tools.push(tool);
    records.inventories.push({
      ...timestamps(),
      _id: uuid('stock', code),
      tool: _id,
      stockNew: count(original.stockNew, 0),
      stockUsed: count(original.stockUsed, 0),
      stockInUse: count(original.stockInUse, 0),
    });
    let warnedTurning = false;
    for (const [i, mode] of list(original.modes).entries()) {
      const speedMode = mode.vcMode === 'RPM' ? 'RPM' : 'VC',
        feedMode = mode.fMode === 'FEED' || machine === 'TIEN' ? 'FEED' : 'FZ';
      if (machine === 'TIEN' && !warnedTurning) {
        warnings.push(code + ' · giá trị chạy dao tiện được giữ theo mm/phút và cần kiểm tra lại.');
        warnedTurning = true;
      }
      records.modes.push({
        ...timestamps(),
        _id: uuid('mode', code + ':' + i),
        tool: _id,
        iso: value(mode.Material),
        strategy: value(mode.Strategy) || 'Thông số gốc',
        speedMode,
        speed: count(mode.vcInput ?? (speedMode === 'RPM' ? mode.S : mode.Vc), 0),
        feedMode,
        feed: count(
          machine === 'TIEN' ? mode.F : (mode.fInput ?? (feedMode === 'FEED' ? mode.F : mode.fz)),
          0,
        ),
        ap: count(mode.ap, 0),
        ae: count(mode.ae, 0),
        source: 'Gói HTML cũ · Cần xác minh',
      });
    }
  }
  for (const original of source.drawingsDB) {
    const sourceId = required(original.id, 'ID bản vẽ'),
      code = required(original.drawingCode, 'mã bản vẽ'),
      managementCode = value(original.mgmtCode) || code;
    const drawing = uuid('drawing', managementCode),
      version = versionNo(original.version),
      versionId = uuid('version', managementCode + ':' + version);
    const stages = list(original.stages).sort((a, b) => count(a.seq, 0) - count(b.seq, 0));
    const active = stages.filter((s) => s.status !== 'SKIPPED');
    const status =
      active.length && active.every((s) => s.status === 'DONE')
        ? 'DONE'
        : active.some((s) => s.status === 'DONE' || s.status === 'IN_PROGRESS')
          ? 'IN_PROGRESS'
          : 'PENDING';
    const data = {
      ...timestamps(original.createdDate),
      ...author,
      managementCode,
      code,
      name: value(original.drawingName) || code,
      customerCode: value(original.customerCode),
      customerName: value(original.customerName),
      quotationNo: value(original.quoteNo),
      difficulty: value(original.difficulty) || 'D1',
      unitPriceUsd: numeric(original.unitPriceUSD),
      netRevenueUsd: numeric(original.netRevenueUSD),
      material: value(original.materialCode),
      blankSize: value(original.blankSize),
      quoteMinutes: numeric(original.quotedTimeMin),
      changeNote: value(original.changeNote),
      warning: original.highlightAlert ? 'Cảnh báo từ hệ thống cũ' : '',
      status,
      version,
    };
    records.drawingVersions.push({ ...data, _id: versionId, drawing });
    const item = { ...data, _id: drawing, currentVersion: versionId };
    unique(drawingsBySource, sourceId, item, 'Trùng ID bản vẽ');
    if (Number(drawingsByKey.get(managementCode)?.version ?? 0) < version)
      drawingsByKey.set(managementCode, item);
    for (const [index, s] of stages.entries()) {
      const id = required(s.id, 'ID công đoạn của ' + code);
      const stage = {
        ...timestamps(original.createdDate),
        _id: uuid('stage', sourceId + ':' + id),
        drawing,
        drawingVersion: versionId,
        position: index + 1,
        group: value(s.stageType),
        name: value(s.subProcess) || value(s.opCode) || value(s.stageType),
        operation: value(s.opCode),
        machine: value(s.machineOrVendor),
        program: value(s.progNo),
        setupMinutes: numeric(s.setupMin),
        cycleMinutes: numeric(s.cycleMin),
        clampMinutes: numeric(s.clampingMin),
        fixtureCost: numeric(s.fixtureCostVND),
        note: value(s.note),
        inspection: value(s.inspection),
        status: value(s.status) || 'PENDING',
      };
      unique(stageBySource, sourceId + ':' + id, stage, 'Trùng ID công đoạn');
      if (s.linkedPartId)
        unique(stageByPart, value(s.linkedPartId), stage, 'Phiếu được gắn vào nhiều công đoạn');
      records.stages.push(stage);
    }
  }
  records.drawings = [...drawingsByKey.values()];
  for (const part of source.partsDB) {
    const partId = required(part.id, 'ID phiếu'),
      code = required(part.partCode, 'mã bản vẽ trên phiếu');
    const explicitDrawing = drawingsBySource.get(value(part.linkedDrawingId));
    const choices = records.drawings.filter((d) => d.code === code);
    const sourceDrawing = explicitDrawing ?? (choices.length === 1 ? choices[0] : undefined);
    const explicitStage =
      stageBySource.get(value(part.linkedDrawingId) + ':' + value(part.linkedStageId)) ??
      stageByPart.get(partId);
    const stageChoices = sourceDrawing
      ? records.stages.filter(
          (s) => s.drawingVersion === sourceDrawing.currentVersion && s.operation === part.operation,
        )
      : [];
    const stage = explicitStage ?? (stageChoices.length === 1 ? stageChoices[0] : undefined);
    if (!stage) throw invalid('Không xác định được công đoạn của phiếu ' + partId + ' · ' + code);
    if (stage.sheet) throw invalid('Nhiều phiếu trỏ cùng một công đoạn: ' + code);
    const drawing = records.drawingVersions.find((d) => d._id === stage.drawingVersion)!;
    const sheet = uuid('sheet', partId),
      version = versionNo(part.revNo),
      currentRevision = uuid('revision', partId + ':' + version);
    const times = timestamps(part.effectiveDate),
      program = value(part.progNo) || stage.program,
      machine = value(part.machine) || stage.machine,
      operation = value(part.operation) || stage.operation;
    const rows = list(part.steps).flatMap((line, index) => {
      const toolCode = value(line.toolCode).toUpperCase();
      if (!toolCode) return [];
      const tool = tools.get(toolCode);
      if (!tool) throw invalid('Không tìm thấy dao ' + toolCode + ' trong phiếu ' + partId);
      return [
        {
          toolId: tool._id,
          t: count(line.t, index + 1),
          group: tool.group,
          workOffset: value(line.gWork),
          grade: value(line.grade),
          toolCode,
          brand: value(line.brand) || tool.brand,
          diameter: positive(line.dia) ?? tool.diameter,
          common: line.common === 'O',
          h: value(line.h),
          d: value(line.d),
          dValue: value(line.dVal),
          length: numeric(line.length) ?? tool.length,
          feature: value(line.featureDim),
          replaceQty: positive(line.replaceQty),
          cycle: value(line.cycle),
          rpm: numeric(line.s),
          feed: numeric(line.f),
          flutes: positive(line.z),
          ap: numeric(value(line.aeAp).match(/ap\s*([0-9.]+)/i)?.[1]),
          ae: numeric(value(line.aeAp).match(/ae\s*([0-9.]+)/i)?.[1]),
          radialAxialNote: value(line.aeAp),
          holder: value(line.holderNote),
          unitPrice: tool.unitPrice,
          stdLifePcs: tool.stdLifePcs,
          location: tool.location,
        },
      ];
    });
    const data = {
      managementCode: value(part.mgmtCode) || drawing.managementCode,
      documentNo: value(part.docNo),
      drawingCode: code,
      drawingName: value(part.partName) || drawing.name,
      customerName: value(part.customer) || drawing.customerName,
      material: value(part.materialGrade) || drawing.material,
      blankSize: value(part.stockSize) || drawing.blankSize,
      iso: value(part.materialISO) || undefined,
      effectiveDate: part.effectiveDate
        ? new Date(Date.parse(times.createdAt) + 7 * 3600000).toISOString().slice(0, 10)
        : undefined,
      pageNo: value(part.pageNo) || '1',
      pcsPerCycle: count(part.pcsPerCycle, 1),
      batchQty: count(part.batchQty, 1),
      toolWearCost: numeric(part.toolWearCost),
      program,
      machine,
      operation,
      setupMinutes: minutes(part.setupTime),
      cycleMinutes: minutes(part.cycleTimeStr),
      deburrMinutes: minutes(part.deburrTime),
      dedicatedToolLocation: value(part.dedicatedToolLoc),
      fixtureNo: value(part.fixtureNo),
      jawNo: value(part.jawNo),
      nextOperation: value(part.nextOp),
      clampingNote: value(part.clampingNote),
      rows,
      prepared: { user: actor.id, name: actor.name, date: times.createdAt },
    };
    const details = [
      ['Người lập bản cũ', value(part.preparedBy), value(part.preparedDate)],
      ['Người kiểm tra bản cũ', value(part.checkedBy), value(part.checkedDate)],
      ['Người duyệt bản cũ', value(part.approvedBy), value(part.approvedDate)],
      ...list(part.revisions).map((r) => [
        'Rev ' + value(r.rev),
        value(r.date),
        value(r.progNo),
        value(r.desc),
        value(r.reason),
        value(r.author),
        value(r.approver),
      ]),
    ]
      .map((values) => values.filter(Boolean).join(' · '))
      .join('\n');
    if (details.length > 4000)
      throw invalid('Lịch sử trên phiếu ' + partId + ' vượt giới hạn ghi chú chuyển đổi');
    stage.sheet = sheet;
    records.toolSheets.push({
      ...times,
      _id: sheet,
      stage: stage._id,
      drawing: stage.drawing,
      drawingVersion: stage.drawingVersion,
      currentRevision,
      status: 'DRAFT',
      version,
      drawingCode: code,
      drawingName: data.drawingName,
      documentNo: data.documentNo,
      program,
      machine,
      operation,
    });
    records.revisions.push({
      ...times,
      _id: currentRevision,
      sheet,
      version,
      status: 'DRAFT',
      data,
      legacyNote: details,
    });
  }
  for (const [index, tx] of source.txLogs.entries()) {
    const toolCode = required(tx.code, 'mã dao trong giao dịch').toUpperCase(),
      tool = tools.get(toolCode);
    if (!tool) throw invalid('Giao dịch chứa mã dao chưa khai báo: ' + toolCode);
    const type = value(tx.type),
      quantity = numeric(tx.qty),
      unitPrice = count(tx.unitPrice, 0),
      oldPrice = count(tx.oldPrice, unitPrice);
    const legacyId = value(tx.id) || String(index);
    records.transactions.push({
      ...timestamps(tx.time),
      _id: uuid('tx', legacyId + ':' + toolCode),
      code: 'LEGACY-' + uuid('tx', legacyId + ':' + toolCode),
      tool: tool._id,
      toolCode,
      type,
      quantity,
      unitPrice,
      oldPrice,
      total: Number(quantity) * unitPrice,
      priceDelta: unitPrice - oldPrice,
      machine: value(tx.machine),
      recipient: value(tx.operator),
      note: value(tx.note),
      actor: actor.id,
      actorName: actor.name,
      legacy: true,
    });
  }
  if (source.partsDB.length)
    warnings.push(
      'Phiếu cũ được chuyển thành bản nháp. Chữ ký ghi tay và mô tả Revision cũ được lưu dạng ghi nhận; gói cũ không có snapshot của từng Revision.',
    );
  if (source.txLogs.length)
    warnings.push(
      'Giao dịch cũ được lưu làm lịch sử; gói cũ không chứa đủ số dư trước và sau. Tồn kho hiện tại lấy từ danh mục dao.',
    );
  if (source.usersDB?.length)
    warnings.push('Đối chiếu tài khoản theo metadata và cấp lại tài khoản, mật khẩu từ màn hình quản trị.');
  const backup = backupSchema.parse({ format: 'nakano-cnc', version: 1, exportedAt: fallback, records });
  return { backup, warnings, accounts: source.usersDB ?? [] };
}
