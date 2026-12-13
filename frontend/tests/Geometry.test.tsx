import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Geometry } from '../src/features/tools/Geometry';

afterEach(cleanup);

it('cập nhật hình học và kích thước khi đổi nhóm hoặc đường kính', () => {
  const { rerender } = render(
    <Geometry value={{ group: 'BEM', diameter: 10, length: 60, cutLength: 18, shank: 10 }} />,
  );
  const original = screen.getByRole('img', { name: 'Hình học BEM' });
  expect(within(original).getByText(/ØD = 10 mm/)).toBeTruthy();
  expect(original.querySelector('path[d*=" A "]')).toBeTruthy();
  rerender(<Geometry value={{ group: 'RSN', diameter: 6, length: 50, cutLength: 14, shank: 8 }} />);
  const updated = screen.getByRole('img', { name: 'Hình học RSN' });
  expect(within(updated).getByText(/ØD = 6 mm.*90°/)).toBeTruthy();
  expect(updated.querySelector('path[d*=" A "]')).toBeNull();
});
