import { Types, type ClientSession, type Model } from 'mongoose';
import { endpoint } from '../../routes/registry';
import { atomic, collection, ref, repository, type Entity, type Row } from '../../shared/database';
import { conflict, invalid } from '../../shared/errors';
import { actorOf, ok, page, type Actor } from '../../shared/http';
import { pagination } from '../../shared/validation';
import { CuttingMode } from '../cutting-parameters/cutting.model';
import { Drawing, DrawingVersion } from '../drawings/drawing.model';
import { Inventory, InventoryTransaction } from '../inventory/inventory.model';
import { signal } from '../notifications/notifications';
import { ProductionStage } from '../production-stages/stage.model';
import { ToolSheet, ToolSheetRevision } from '../tool-sheets/sheet.model';
import { Tool } from '../tools/tool.model';
import { funcData } from '../tools/catalog';
import { backupSchema, restoreSchema, type Backup } from './backup.validation';
import { migrateLegacy, migrationInput, migrationRestore } from './legacy-migration';

const models = {
  drawings: Drawing,
  drawingVersions: DrawingVersion,
  stages: ProductionStage,
  tools: Tool,
  modes: CuttingMode,
  inventories: Inventory,
  toolSheets: ToolSheet,
  revisions: ToolSheetRevision,
  transactions: InventoryTransaction,
};
type Key = keyof typeof models;
const keys = Object.keys(models) as Key[];
interface History extends Entity {
  actor: string;
  action: string;
  version: number;
  count: number;
  outcome: string;
}
const BackupHistory = collection<History>(
  'BackupHistory',
  'backup_histories',
  { actor: ref('User'), action: String, version: Number, count: Number, outcome: String },
  [[{ createdAt: -1 }]],
);
const history = repository(BackupHistory);
const options = { permission: 'MANAGE_USERS' } as const,
  tag = 'Backups';

function serializeBackupValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(serializeBackupValue);
  if (value && typeof value === 'object') {
    if (value instanceof Date) return value;
    if ('toHexString' in value && typeof value.toHexString === 'function') return value.toHexString();
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([key]) => !/password|token|secret|cookie|authorization|mongodb_uri|^content$|^digest$/i.test(key),
        )
        .map(([key, child]) => [key, serializeBackupValue(child)]),
    );
  }
  return value;
}

export async function exportData(actor: Actor) {
  const records: Partial<Record<Key, unknown>> = {};
  await atomic(async (session) => {
    for (const key of keys) {
      const rows = await models[key].collection
        .find({}, { session, projection: { attachmentId: 0, imageId: 0 } })
        .toArray();
      records[key] = serializeBackupValue(rows);
    }
    const count = keys.reduce((total, key) => total + (records[key] as unknown[]).length, 0);
    await history.create({ actor: actor.id, action: 'EXPORT', version: 1, count, outcome: 'DONE' }, session);
  });
  return { ...{ format: 'nakano-cnc', version: 1, exportedAt: new Date().toISOString() }, records };
}
function rows(backup: Backup, key: Key): Row[] {
  return backup.records[key] as unknown as Row[];
}
function naturalRows(backup: Backup) {
  return {
    drawings: backup.records.drawings.map((r) => r.managementCode),
    tools: backup.records.tools.map((r) => r.code),
    transactions: backup.records.transactions.map((r) => r.code),
    inventories: backup.records.inventories.map((r) => r.tool),
    drawingVersions: backup.records.drawingVersions.map((r) => r.drawing + '#' + r.version),
    revisions: backup.records.revisions.map((r) => r.sheet + '#' + r.version),
    toolSheets: backup.records.toolSheets.filter((r) => !r.deletedAt).map((r) => r.stage),
    modes: backup.records.modes
      .filter((r) => !r.deletedAt)
      .map((r) => r.tool + '#' + r.iso + '#' + r.strategy),
  };
}
function verifyStructure(backup: Backup) {
  const byKey = Object.fromEntries(
    keys.map((key) => [key, new Map(rows(backup, key).map((row) => [String(row._id), row]))]),
  ) as Record<Key, Map<string, Row>>;
  const required = (key: Key, value: unknown, source: string) => {
    const row = byKey[key].get(String(value));
    if (!row) throw invalid('Liên kết ' + source + ' không tồn tại trong backup');
    return row;
  };
  for (const key of keys)
    if (byKey[key].size !== rows(backup, key).length) throw invalid('Trùng ID trong ' + key);
  for (const [key, values] of Object.entries(naturalRows(backup)))
    if (new Set(values).size !== values.length) throw invalid('Trùng khóa nghiệp vụ trong ' + key);
  for (const row of backup.records.drawings) {
    if (
      row.attachmentId ||
      required('drawingVersions', row.currentVersion, 'Drawing.currentVersion').drawing !== row._id
    )
      throw invalid('Phiên bản hoặc tệp bản vẽ không hợp lệ');
  }
  for (const row of backup.records.drawingVersions) {
    if (row.attachmentId) throw invalid('Gói JSON không hỗ trợ tệp nhị phân');
    required('drawings', row.drawing, 'DrawingVersion.drawing');
  }
  for (const row of backup.records.stages) {
    if (required('drawingVersions', row.drawingVersion, 'Stage.version').drawing !== row.drawing)
      throw invalid('Công đoạn liên kết sai bản vẽ');
    if (row.sheet && required('toolSheets', row.sheet, 'Stage.sheet').stage !== row._id)
      throw invalid('Phiếu liên kết sai công đoạn');
  }
  for (const row of backup.records.toolSheets) {
    const stage = required('stages', row.stage, 'Sheet.stage');
    if (
      stage.drawing !== row.drawing ||
      stage.drawingVersion !== row.drawingVersion ||
      required('revisions', row.currentRevision, 'Sheet.currentRevision').sheet !== row._id
    )
      throw invalid('Dữ liệu phiếu liên kết không hợp lệ');
    if (row.approvedRevision) {
      const rev = required('revisions', row.approvedRevision, 'Sheet.approvedRevision');
      if (rev.sheet !== row._id || rev.status !== 'APPROVED')
        throw invalid('Revision phát hành không hợp lệ');
    }
  }
  for (const row of backup.records.revisions) {
    required('toolSheets', row.sheet, 'Revision.sheet');
    if (row.status === 'APPROVED' && (!row.checked || !row.approved))
      throw invalid('Thiếu thông tin ký của Revision đã duyệt');
    for (const item of row.data.rows) required('tools', item.toolId, 'Revision.tool');
  }
  for (const row of backup.records.tools) {
    if (row.imageId) throw invalid('Gói JSON không hỗ trợ ảnh nhị phân');
    if (!funcData[row.machine].includes(row.group))
      throw invalid('Nhóm dao không phù hợp loại máy: ' + row.code);
  }
  for (const row of [...backup.records.modes, ...backup.records.inventories, ...backup.records.transactions])
    required('tools', row.tool, 'Tool relation');
  for (const row of backup.records.transactions) {
    if (row.stage) required('stages', row.stage, 'Transaction.stage');
    if (row.sheet) required('toolSheets', row.sheet, 'Transaction.sheet');
    if (!row.legacy && (!row.before || !row.after)) throw invalid('Thiếu số dư trước hoặc sau giao dịch');
    if (Math.abs(row.total - row.unitPrice * row.quantity) > 0.01)
      throw invalid('Thành tiền giao dịch không hợp lệ');
  }
}
export async function preview(backup: Backup, session?: ClientSession) {
  verifyStructure(backup);
  const results = [];
  for (const key of keys) {
    const set = rows(backup, key);
    const existing = await models[key].collection
      .find(
        { _id: { $in: set.map((row) => new Types.ObjectId(String(row._id))) } },
        { session, projection: { _id: 1 } },
      )
      .toArray();
    results.push({
      collection: key,
      total: set.length,
      existing: existing.length,
      insert: set.length - existing.length,
      conflict: 0,
    });
  }
  // Business-key collisions with distinct identifiers make a restore unsafe.
  for (const [key, field] of [
    ['drawings', 'managementCode'],
    ['tools', 'code'],
    ['transactions', 'code'],
    ['inventories', 'tool'],
  ] as const) {
    const set = rows(backup, key);
    const existing = await models[key].collection
      .find(
        {
          [field]: {
            $in: set.map((row) => (field === 'tool' ? new Types.ObjectId(String(row[field])) : row[field])),
          },
        },
        { session, projection: { _id: 1, [field]: 1 } },
      )
      .toArray();
    const ids = new Map(set.map((row) => [String(row[field]), String(row._id)]));
    results.find((r) => r.collection === key)!.conflict = existing.filter(
      (row) => ids.get(String(row[field])) !== String(row._id),
    ).length;
  }
  return {
    version: backup.version,
    collections: results,
    conflicts: results.reduce((sum, r) => sum + r.conflict, 0),
  };
}
export async function restore(backup: Backup, actor: Actor) {
  const outcome = await atomic(async (session) => {
    const report = await preview(backup, session);
    if (report.conflicts) throw conflict('Có mã nghiệp vụ trùng với ID khác. Hãy kiểm tra bản xem trước');
    let inserted = 0;
    for (const key of keys) {
      for (const row of rows(backup, key)) {
        const { _id, ...data } = row;
        const model = models[key] as unknown as Model<Entity>;
        let values: Row = { ...data };
        // Operational account references from a package may belong to another database.
        if ('createdBy' in values) values = { ...values, createdBy: actor.id, updatedBy: actor.id };
        if (key === 'transactions') values.actor = actor.id;
        const result = await model.updateOne(
          { _id },
          { $setOnInsert: values },
          { upsert: true, session, timestamps: false, setDefaultsOnInsert: false },
        );
        inserted += result.upsertedCount;
      }
    }
    await history.create(
      { actor: actor.id, action: 'RESTORE', version: backup.version, count: inserted, outcome: 'DONE' },
      session,
    );
    return { inserted, collections: report.collections };
  });
  for (const event of [
    'tool:updated',
    'drawing:updated',
    'inventory:updated',
    'tool-sheet:approved',
    'production-stage:updated',
  ])
    signal(event);
  return outcome;
}
endpoint(
  'get',
  '/backups/export',
  tag,
  'Tải gói sao lưu JSON',
  { ...options, download: 'application/json' },
  async (req, res) => res.attachment('nakano-cnc-backup.json').json(await exportData(actorOf(req))),
);
endpoint(
  'post',
  '/backups/validate',
  tag,
  'Xem trước dữ liệu sao lưu',
  { ...options, body: backupSchema },
  async (req, res) => ok(res, await preview(backupSchema.parse(req.body))),
);
endpoint(
  'post',
  '/backups/restore',
  tag,
  'Khôi phục bổ sung',
  { ...options, body: restoreSchema },
  async (req, res) => ok(res, await restore(restoreSchema.parse(req.body).backup, actorOf(req))),
);
endpoint(
  'get',
  '/backups/history',
  tag,
  'Lịch sử sao lưu',
  { ...options, query: pagination },
  async (req, res) =>
    page(res, await history.list({}, pagination.parse(req.query), ['createdAt', 'action', 'count'])),
);
endpoint(
  'post',
  '/backups/migration/validate',
  tag,
  'Kiểm tra gói HTML cũ',
  { ...options, body: migrationInput },
  async (req, res) => {
    const result = migrateLegacy(migrationInput.parse(req.body), actorOf(req));
    return ok(res, {
      ...(await preview(result.backup)),
      warnings: result.warnings,
      accounts: result.accounts,
    });
  },
);
endpoint(
  'post',
  '/backups/migration/restore',
  tag,
  'Nhập bổ sung gói HTML cũ',
  { ...options, body: migrationRestore },
  async (req, res) => {
    const result = migrateLegacy(migrationRestore.parse(req.body).backup, actorOf(req));
    return ok(res, await restore(result.backup, actorOf(req)));
  },
);
