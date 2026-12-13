import { useId, useRef, type KeyboardEvent } from 'react';
import { MoveHorizontal, Trash2 } from 'lucide-react';
import type { Row } from '../../shared/api/api';
import { text } from '../../shared/ui';
import styles from './Sheets.module.css';
export type ToolLine = Record<string, unknown> & { toolId?: string; t?: number; toolCode?: string };
type Column = {
  key: string;
  title: string;
  type?: 'int' | 'number' | 'tool' | 'group' | 'check' | 'readonly';
  suggestions?: string[];
};
export const columns: Column[] = [
  { key: 'n', title: 'N', type: 'readonly' },
  { key: 'workOffset', title: 'Gốc chi tiết', suggestions: ['G54', 'G55', 'G56', 'G57', 'G58', 'G59'] },
  { key: 'group', title: 'Nhóm dao', type: 'group' },
  { key: 'diameter', title: 'D (mm)', type: 'number' },
  { key: 'grade', title: 'Cấp', suggestions: ['R', 'F', 'R-F', 'SF'] },
  { key: 'toolId', title: 'Mã dao', type: 'tool' },
  { key: 'brand', title: 'Hãng', type: 'readonly' },
  { key: 'common', title: 'Dùng chung', type: 'check' },
  { key: 't', title: 'T', type: 'int' },
  { key: 'h', title: 'H' },
  { key: 'd', title: 'D' },
  { key: 'dValue', title: 'Giá trị D' },
  { key: 'length', title: 'L (mm)', type: 'number' },
  { key: 'feature', title: 'Kích thước GC' },
  { key: 'replaceQty', title: 'SL thay', type: 'int' },
  {
    key: 'cycle',
    title: 'Chu trình',
    suggestions: ['Face', 'Contour', 'Pocket', 'G81', 'G83', 'G84', 'Chamfer', 'Helix'],
  },
  { key: 'vc', title: 'Vc (m/p)', type: 'number' },
  { key: 'rpm', title: 'S (RPM)', type: 'number' },
  { key: 'feed', title: 'F (mm/p)', type: 'number' },
  { key: 'flutes', title: 'Z', type: 'int' },
  { key: 'fz', title: 'Fz (mm/răng)', type: 'number' },
  { key: 'fn', title: 'Fn (mm/vòng)', type: 'number' },
  { key: 'ae', title: 'Ae (mm)', type: 'number' },
  { key: 'ap', title: 'Ap (mm)', type: 'number' },
  { key: 'radialAxialNote', title: 'Q/P' },
  { key: 'holder', title: 'Cán – Collet' },
  { key: 'note', title: 'Ghi chú' },
];
export function SheetTable({
  rows,
  tools = [],
  groups = [],
  onChange,
}: {
  rows: ToolLine[];
  tools?: Row[];
  groups?: string[];
  onChange?: (rows: ToolLine[]) => void;
}) {
  const refs = useRef(new Map<string, HTMLInputElement | HTMLSelectElement>());
  const controlId = useId();
  const editable = Boolean(onChange);
  function go(event: KeyboardEvent<HTMLInputElement | HTMLSelectElement>, r: number, c: number) {
    const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'Enter';
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Tab';
    if (event.altKey && event.key === 'ArrowDown' && event.currentTarget instanceof HTMLSelectElement) {
      try {
        event.currentTarget.showPicker();
        event.preventDefault();
      } catch {
        /* native control fallback */
      }
      return;
    }
    if (!vertical && !horizontal) return;
    if (
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
      event.currentTarget instanceof HTMLInputElement &&
      event.currentTarget.type === 'text'
    ) {
      const el = event.currentTarget,
        start = el.selectionStart,
        end = el.selectionEnd;
      if (start !== end || (event.key === 'ArrowLeft' ? start !== 0 : end !== el.value.length)) return;
    }
    const delta = event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.shiftKey ? -1 : 1;
    let row = vertical ? r + delta : r,
      column = vertical ? c : c + delta;
    if (horizontal) {
      while (column >= 0 && column < columns.length && !refs.current.has(row + ':' + column)) column += delta;
      if (column < 0 || column >= columns.length) {
        row += delta;
        column = delta > 0 ? 0 : columns.length - 1;
        while (column >= 0 && column < columns.length && !refs.current.has(row + ':' + column))
          column += delta;
      }
    }
    const next = refs.current.get(row + ':' + column);
    if (next) {
      event.preventDefault();
      next.focus();
      if (next instanceof HTMLInputElement && next.type === 'text') next.select();
    }
  }
  const update = (i: number, key: string, value: unknown) => {
    const row = rows[i],
      draft = { ...row, [key]: value };
    if (key === 'group' && value !== row.group) {
      for (const k of [
        'toolId',
        'toolCode',
        'brand',
        'diameter',
        'length',
        'flutes',
        'holder',
        'unitPrice',
        'stdLifePcs',
        'location',
      ])
        delete draft[k];
    }
    if (key === 'toolId') {
      const tool = tools.find((t) => t._id === value);
      if (tool)
        Object.assign(draft, {
          toolCode: tool.code,
          group: tool.group,
          brand: tool.brand,
          diameter: tool.diameter,
          length: tool.length,
          flutes: tool.flutes,
          holder: tool.holder,
          unitPrice: tool.unitPrice,
          stdLifePcs: tool.stdLifePcs,
          location: tool.location,
        });
    }
    onChange?.(rows.map((r, index) => (index === i ? draft : r)));
  };
  const padded = editable ? rows : Array.from({ length: Math.max(9, rows.length) }, (_, i) => rows[i] ?? {});
  return (
    <>
      {rows.length === 0 ? (
        <p className={'no-print ' + styles.tableHint}>Chưa có dòng dao.</p>
      ) : (
        <p className={'no-print ' + styles.tableHint}>
          <MoveHorizontal size={15} aria-hidden="true" /> Cuộn ngang để xem các cột còn lại
        </p>
      )}
      <div
        className={`sheet-scroll ${styles.sheetScroll}`}
        tabIndex={0}
        role="region"
        aria-label="Bảng thông số dao cụ"
      >
        <table className={`sheet-grid ${styles.sheetGrid}${editable ? ' ' + styles.editableGrid : ''}`}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col">
                  {c.title}
                </th>
              ))}
              {editable && (
                <th className="no-print" scope="col">
                  Xóa
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {padded.map((line, r) => (
              <tr key={r} className={r >= rows.length ? styles.placeholderRow : undefined}>
                {columns.map((column, c) => {
                  if (column.key === 'n') return <td key={column.key}>{String(r + 1).padStart(2, '0')}</td>;
                  const value = line[column.key];
                  if (!editable || column.type === 'readonly') {
                    const out =
                      column.type === 'tool'
                        ? line.toolCode
                        : column.type === 'check'
                          ? value
                            ? 'O'
                            : ''
                          : value;
                    return (
                      <td key={column.key} className={column.type === 'tool' ? 'sheet-code' : undefined}>
                        {text(out, '')}
                      </td>
                    );
                  }
                  const key = r + ':' + c;
                  const controls = {
                    'aria-label': column.title + ' dòng ' + (r + 1),
                    onKeyDown: (e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => go(e, r, c),
                    ref: (el: HTMLInputElement | HTMLSelectElement | null) => {
                      if (el) refs.current.set(key, el);
                      else refs.current.delete(key);
                    },
                  };
                  const id = controlId + column.key;
                  return (
                    <td key={column.key} className={column.type === 'tool' ? 'sheet-code' : undefined}>
                      {column.type === 'tool' ? (
                        <select
                          {...controls}
                          value={text(value, '')}
                          onChange={(e) => update(r, 'toolId', e.target.value || undefined)}
                        >
                          <option value="">Chọn mã</option>
                          {typeof line.toolId === 'string' && !tools.some((t) => t._id === line.toolId) && (
                            <option value={line.toolId}>{line.toolCode}</option>
                          )}
                          {tools
                            .filter((t) => !line.group || t.group === line.group)
                            .map((t) => (
                              <option key={t._id} value={t._id}>
                                {text(t.code)}
                              </option>
                            ))}
                        </select>
                      ) : column.type === 'group' ? (
                        <select
                          {...controls}
                          value={text(value, '')}
                          onChange={(e) => update(r, 'group', e.target.value || undefined)}
                        >
                          <option value="">Chọn nhóm</option>
                          {groups.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      ) : column.type === 'check' ? (
                        <input
                          {...controls}
                          type="checkbox"
                          checked={Boolean(value)}
                          onChange={(e) => update(r, column.key, e.target.checked)}
                        />
                      ) : (
                        <>
                          <input
                            {...controls}
                            value={text(value, '')}
                            type={column.type === 'number' || column.type === 'int' ? 'number' : 'text'}
                            min={column.type === 'int' ? 1 : 0}
                            step={column.type === 'int' ? 1 : 'any'}
                            list={column.suggestions ? id : undefined}
                            onChange={(e) =>
                              update(
                                r,
                                column.key,
                                e.target.value === ''
                                  ? undefined
                                  : column.type === 'int' || column.type === 'number'
                                    ? Number(e.target.value)
                                    : e.target.value,
                              )
                            }
                          />
                          {r === 0 && column.suggestions && (
                            <datalist id={id}>
                              {[...new Set(column.suggestions)].map((x) => (
                                <option key={x} value={x} />
                              ))}
                            </datalist>
                          )}
                        </>
                      )}
                    </td>
                  );
                })}
                {editable && (
                  <td className="no-print">
                    <button
                      type="button"
                      className={'icon-button ' + styles.removeTool}
                      aria-label={'Xóa dòng ' + (r + 1)}
                      title={'Xóa dòng ' + (r + 1)}
                      onClick={() => onChange?.(rows.filter((_, i) => i !== r))}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function writableRows(rows: ToolLine[]) {
  const keys = new Set([...columns.filter((c) => c.type !== 'readonly').map((c) => c.key), 'toolId']);
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([key, value]) => keys.has(key) && value !== undefined)),
  );
}
