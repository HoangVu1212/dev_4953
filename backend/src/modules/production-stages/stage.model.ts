import { z } from 'zod';
import { collection, ref, softDelete, type Entity } from '../../shared/database';
import { label, short, note, nonnegative } from '../../shared/validation';
export const stageGroups = [
  'MUA_VL',
  'IQC_VL',
  'GIA_CONG',
  'IPQC',
  'XU_LY_DB',
  'GIA_CONG_TINH',
  'OQC_XUAT',
] as const;
export const stageLabels: Record<(typeof stageGroups)[number], string> = {
  MUA_VL: 'Mua vật liệu / cấp phôi',
  IQC_VL: 'Kiểm tra đầu vào IQC',
  GIA_CONG: 'Gia công cơ khí',
  IPQC: 'Kiểm tra bán thành phẩm IPQC',
  XU_LY_DB: 'Xử lý đặc biệt',
  GIA_CONG_TINH: 'Gia công tinh sau xử lý',
  OQC_XUAT: 'Kiểm tra thành phẩm và xuất hàng OQC',
};
export const machiningGroups = ['GIA_CONG', 'GIA_CONG_TINH', 'XU_LY_DB'];
export const stageStatuses = z.enum(['PENDING', 'IN_PROGRESS', 'DONE', 'SKIPPED']);
export const operations = [
  'Phay CNC',
  'Tiện CNC',
  'Mài phẳng',
  'Mài tròn',
  'Cắt dây EDM',
  'Làm nguội',
  'Lấy bavia',
  'Anod',
  'Nhiệt luyện',
  'Xi mạ',
  'Kiểm tra chất lượng',
];
export const stageSchema = z
  .object({
    group: z.enum(stageGroups),
    name: label,
    operation: short.optional(),
    machine: short.optional(),
    vendor: short.optional(),
    program: short.optional(),
    setupMinutes: nonnegative.optional(),
    cycleMinutes: nonnegative.optional(),
    clampMinutes: nonnegative.optional(),
    fixtureCost: nonnegative.optional(),
    note: note.optional(),
    inspection: note.optional(),
    status: stageStatuses.optional(),
  })
  .strict();
export interface StageRecord extends Entity, z.infer<typeof stageSchema> {
  drawing: string;
  drawingVersion: string;
  position: number;
  sheet?: string;
}
export const ProductionStage = collection<StageRecord>(
  'ProductionStage',
  'production_stages',
  {
    drawing: ref('Drawing'),
    drawingVersion: ref('DrawingVersion'),
    position: Number,
    group: String,
    name: String,
    operation: String,
    machine: String,
    vendor: String,
    program: String,
    setupMinutes: Number,
    cycleMinutes: Number,
    clampMinutes: Number,
    fixtureCost: Number,
    note: String,
    inspection: String,
    status: { type: String, default: 'PENDING' },
    sheet: ref('ToolSheet', false),
    ...softDelete,
  },
  [[{ drawingVersion: 1, position: 1, deletedAt: 1 }], [{ drawing: 1 }], [{ status: 1 }]],
);
