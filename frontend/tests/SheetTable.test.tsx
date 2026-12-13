import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SheetTable, writableRows } from '../src/features/tool-sheets/SheetTable';
afterEach(cleanup);
describe('Bảng dao tác nghiệp', () => {
  it('hiển thị hàng in và mã dao từ snapshot', () => {
    render(<SheetTable rows={[{ t: 1, toolCode: 'EM-10', common: true }]} />);
    expect(screen.getByText('EM-10')).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(10);
  });
  it('di chuyển giữa các ô khi nhấn Enter', () => {
    render(<SheetTable rows={[{ t: 1 }, { t: 2 }]} onChange={vi.fn()} />);
    const first = screen.getByLabelText('T dòng 1');
    first.focus();
    fireEvent.keyDown(first, { key: 'Enter' });
    expect(document.activeElement).toBe(screen.getByLabelText('T dòng 2'));
  });
  it('tự điền thuộc tính danh mục và loại snapshot khỏi request', () => {
    const update = vi.fn();
    render(
      <SheetTable
        rows={[{ t: 1 }]}
        tools={[{ _id: 'tool', code: 'EM-10', diameter: 10, group: 'EM', flutes: 4 }]}
        onChange={update}
      />,
    );
    fireEvent.change(screen.getByLabelText('Mã dao dòng 1'), { target: { value: 'tool' } });
    expect(update).toHaveBeenCalledWith([
      expect.objectContaining({ toolId: 'tool', toolCode: 'EM-10', diameter: 10, flutes: 4 }),
    ]);
    expect(writableRows(update.mock.calls[0][0])).toEqual([
      { toolId: 'tool', t: 1, group: 'EM', diameter: 10, flutes: 4 },
    ]);
  });
});
