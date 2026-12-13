import ExcelJS from 'exceljs';
import type { Response } from 'express';
import { invalid } from './errors';
export const excelType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
type Column = { key: string; label: string; width?: number; numberFormat?: string };
export async function workbook(
  res: Response,
  fileName: string,
  title: string,
  columns: Column[],
  rows: object[],
) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(title.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map(({ key, label, width, numberFormat }) => ({
    key,
    header: label,
    width: width ?? 24,
    style: numberFormat ? { numFmt: numberFormat } : undefined,
  }));
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF23272E' } };
  for (const row of rows) {
    const source = row as Record<string, unknown>;
    sheet.addRow(
      Object.fromEntries(
        columns.map(({ key }) => {
          const value = source[key];
          return [
            key,
            typeof value === 'number' ||
            typeof value === 'string' ||
            typeof value === 'boolean' ||
            value instanceof Date
              ? value
              : value == null
                ? ''
                : String(value),
          ];
        }),
      ),
    );
  }
  const output = await book.xlsx.writeBuffer();
  res
    .attachment(fileName + '.xlsx')
    .type(excelType)
    .send(Buffer.from(output));
}
export async function readWorkbook(
  file: Express.Multer.File | undefined,
  { allowFormattedText = false } = {},
) {
  if (!file || file.mimetype !== excelType || file.buffer.toString('hex', 0, 4) !== '504b0304')
    throw invalid('Chọn tệp Excel .xlsx hợp lệ');
  // Bound expanded XML size before ExcelJS inflates untrusted workbook data.
  let expanded = 0,
    files = 0;
  const buffer = file.buffer;
  let eocd = buffer.length - 22;
  while (eocd >= Math.max(0, buffer.length - 65557) && buffer.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0 || buffer.readUInt32LE(eocd) !== 0x06054b50) throw invalid('Cấu trúc Excel không hợp lệ');
  const count = buffer.readUInt16LE(eocd + 10);
  let pos = buffer.readUInt32LE(eocd + 16);
  for (let index = 0; index < count; index++) {
    if (pos + 46 > eocd || buffer.readUInt32LE(pos) !== 0x02014b50)
      throw invalid('Cấu trúc Excel không hợp lệ');
    expanded += buffer.readUInt32LE(pos + 24);
    files++;
    if (expanded > 40_000_000 || files > 200) throw invalid('Tệp Excel quá lớn sau khi giải nén');
    pos += 46 + buffer.readUInt16LE(pos + 28) + buffer.readUInt16LE(pos + 30) + buffer.readUInt16LE(pos + 32);
  }
  const book = new ExcelJS.Workbook();
  try {
    await book.xlsx.load(file.buffer as unknown as Parameters<typeof book.xlsx.load>[0]);
  } catch {
    throw invalid('Không thể đọc workbook Excel');
  }
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount > 1001 || sheet.columnCount > 60)
    throw invalid('Tệp Excel phải có tối đa 1.000 dòng dữ liệu và 60 cột');
  const rows: Array<Record<string, unknown>> = [];
  const headers = (sheet.getRow(1).values as ExcelJS.CellValue[]).map((v) =>
    typeof v === 'string' ? v.trim() : '',
  );
  sheet.eachRow((row, n) => {
    if (n === 1) return;
    const entry: Record<string, unknown> = Object.create(null);
    row.eachCell((cell, index) => {
      const key = headers[index];
      if (!key || cell.value === null) return;
      const isFormattedText =
        cell.type === ExcelJS.ValueType.Hyperlink || cell.type === ExcelJS.ValueType.RichText;
      const value = allowFormattedText && isFormattedText ? cell.text : cell.value;
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
        const name = `Ô ${cell.address} (${key})`;
        if (cell.type === ExcelJS.ValueType.Formula)
          throw invalid(`${name} chứa công thức. Hãy dán kết quả dưới dạng Giá trị.`);
        throw invalid(`${name} cần chứa văn bản, số hoặc giá trị đúng/sai.`);
      }
      entry[key] = value;
    });
    rows.push(entry);
  });
  return rows;
}
export function csv(res: Response, fileName: string, columns: Column[], rows: object[]) {
  const quote = (value: unknown) => {
    const valueText = String(value ?? '');
    const safe = typeof value === 'string' && /^\s*[=+\-@\t\r]/.test(valueText) ? "'" + valueText : valueText;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const content = [
    columns.map((c) => quote(c.label)).join(','),
    ...rows.map((row) => columns.map((c) => quote((row as Record<string, unknown>)[c.key])).join(',')),
  ].join('\r\n');
  res
    .attachment(fileName + '.csv')
    .type('text/csv; charset=utf-8')
    .send('\uFEFF' + content);
}
