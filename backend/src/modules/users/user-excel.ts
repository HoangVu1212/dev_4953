import { invalid } from '../../shared/errors';
import { readWorkbook } from '../../shared/excel';
import { batchLimit } from './user.validation';

export const employeeColumns = [
  { key: 'employeeCode', label: 'Mã nhân viên', numberFormat: '@' },
  { key: 'name', label: 'Họ và tên', width: 30 },
  { key: 'email', label: 'Email', width: 35 },
  { key: 'phone', label: 'Số điện thoại', numberFormat: '@' },
  { key: 'department', label: 'Bộ phận' },
  { key: 'role', label: 'Vai trò' },
];
const roleLabels: Record<string, string> = {
  'KỸ THUẬT CAM / SX': 'ENGINEER',
  'THỦ KHO DAO / QC': 'TOOL_CRIB',
  QC: 'TOOL_CRIB',
  'VẬN HÀNH CNC': 'OPERATOR',
};

export async function previewEmployees(file: Express.Multer.File | undefined) {
  const records = (await readWorkbook(file, { allowFormattedText: true })).filter((record) =>
    Object.values(record).some((value) => String(value).trim()),
  );
  if (!records.length) throw invalid('Tệp Excel chưa có dữ liệu nhân viên');
  if (records.length > batchLimit) throw invalid(`Nhập tối đa ${batchLimit} nhân viên mỗi lần`);
  if (!records.some((record) => Object.hasOwn(record, 'Email') || Object.hasOwn(record, 'email')))
    throw invalid('Cần cột Email. Hãy kiểm tra lại tệp với mẫu Excel trên hệ thống.');

  return records.map((record) => {
    const row = Object.fromEntries(
      employeeColumns.map(({ key, label }) => [key, String(record[label] ?? record[key] ?? '').trim()]),
    );
    const role = row.role.toUpperCase();
    return { ...row, role: roleLabels[role] ?? role };
  });
}
