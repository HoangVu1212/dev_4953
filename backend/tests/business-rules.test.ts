import { calculate } from '../src/modules/cutting-parameters/cutting.calculator';
import type { CuttingInput } from '../src/modules/cutting-parameters/cutting.validation';
import { applyStock } from '../src/modules/inventory/inventory.rules';

describe('Quy tắc CNC chạy độc lập với API và MongoDB', () => {
  const milling = {
    machine: 'PHAY',
    diameter: 10,
    flutes: 4,
    speedMode: 'VC',
    speed: 100,
    feedMode: 'FZ',
    feed: 0.05,
    ap: 2,
    ae: 3,
  } satisfies CuttingInput;

  test('tính tốc độ, bước tiến, MRR và hiệu chỉnh theo đơn vị phay', () => {
    expect(calculate(milling)).toMatchObject({ rpm: 3183, feed: 637, mrr: 3.82, fz: 0.05 });
    expect(calculate({ ...milling, override: 50 })).toMatchObject({
      rpm: 1592,
      feed: 319,
      mrr: 1.91,
      fz: 0.05,
    });
  });

  test('từ chối đường kính bằng 0 và đơn vị chạy dao sai', () => {
    expect(() => calculate({ ...milling, diameter: 0 })).toThrow();
    expect(() => calculate({ ...milling, feedMode: 'FN' })).toThrow();
  });

  test('ưu tiên dùng dao mới và giữ nguyên số dư đầu vào', () => {
    const before = { stockNew: 2, stockUsed: 5, stockInUse: 1 };
    expect(applyStock(before, 'OUT', 4)).toEqual({ stockNew: 0, stockUsed: 3, stockInUse: 5 });
    expect(before).toEqual({ stockNew: 2, stockUsed: 5, stockInUse: 1 });
  });

  test('từ chối số lượng không hợp lệ hoặc vượt tồn', () => {
    const before = { stockNew: 1, stockUsed: 1, stockInUse: 0 };
    expect(() => applyStock(before, 'OUT', 3)).toThrow();
    expect(() => applyStock(before, 'IN', 0)).toThrow();
    expect(() => applyStock(before, 'OUT', -1)).toThrow();
  });
});
