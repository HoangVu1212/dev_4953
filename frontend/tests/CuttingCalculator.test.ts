import { describe, expect, it } from 'vitest';
import { threads } from '../src/features/cutting-parameters/calculator-data';
import {
  calculateDrill,
  calculateMill,
  calculateTap,
  suggestedDepths,
} from '../src/features/cutting-parameters/calculator-math';

const defaults = { work: 'carbon', tool: 3, max: 8000, level: 0.9 } as const;
const mill = { ...defaults, d: 10, teeth: 4, type: 'side', ae: 3.5, ap: 10, length: 30 } as const;
const tap = {
  ...defaults,
  system: 'M',
  thread: threads.M.sizes[4],
  hole: 'through',
  material: 'pm',
  type: 'point',
} as const;

describe('Máy tính tốc độ cắt CNC', () => {
  it('khớp cả ba kết quả mặc định', () => {
    const milling = calculateMill(mill).result!;
    const drilling = calculateDrill({ ...defaults, d: 8, depth: 25 }).result!;
    const tapping = calculateTap(tap).result!;
    expect([milling.speed, Math.round(milling.feed)]).toEqual([4536, 856]);
    expect([drilling.speed, Math.round(drilling.feed)]).toEqual([3402, 441]);
    expect([tapping.speed, tapping.feed.toFixed(1)]).toEqual([635, '793.8']);
  });

  it('tính Q, công suất và fz từ tốc độ máy đã giới hạn', () => {
    const { result, warnings } = calculateMill({ ...mill, max: 2000, ae: 1, length: 45 });
    const item = result!;
    expect(item.speed).toBe(2000);
    expect(item.fz).toBeCloseTo(0.005 * 10 * 0.7 * 0.9 * (10 / (2 * Math.sqrt(9))));
    expect(item.q).toBeCloseTo((1 * 10 * item.feed) / 1000);
    expect(item.power).toBeCloseTo((item.q * 2000) / 60000 / 0.8);
    expect(warnings.join(' ')).toMatch(/giới hạn.*L\/D > 4/);
  });

  it('dùng De của dao cầu và cho gợi ý riêng đối với thép tôi hoặc phay tinh mặt', () => {
    const ball = calculateMill({ ...mill, type: 'ball', ap: 1 }).result!;
    expect(ball.effectiveD).toBe(6);
    expect(ball.thinning).toBe(1);
    expect(suggestedDepths(10, 'slot', 'hardened')).toEqual({ ae: 10, ap: 1 });
    expect(suggestedDepths(10, 'highSpeed', 'hardened')).toEqual({ ae: 0.8, ap: 10 });
    expect(suggestedDepths(30, 'face', 'carbon').ap).toBe(1);
    expect(calculateMill({ ...mill, ae: 10.1 }).result).toBeUndefined();
  });

  it('chọn Q theo đúng mốc H/D và dùng F để tính thời gian khoan', () => {
    const calculate = (depth: number) => calculateDrill({ ...defaults, d: 8, depth }).result!;
    expect([24, 25, 40, 41].map((depth) => calculate(depth).peck)).toEqual([0, 8, 8, 4]);
    expect(calculate(64).speed).toBe(3024);
    expect(calculate(65).speed).toBe(2457);
    const deep = calculate(65);
    expect(deep.time).toBeCloseTo(((65 + 0.3 * 8) / deep.feed) * 60);
  });

  it('giữ lỗ mồi ren G/NPT theo bảng và áp dụng hệ số lỗ mồi taro nén', () => {
    const g = threads.G.sizes[0];
    const npt = threads.NPT.sizes[0];
    expect(calculateTap({ ...tap, system: 'G', thread: g }).result?.pilot).toBe(8.8);
    expect(calculateTap({ ...tap, system: 'NPT', thread: npt }).result?.pilot).toBe(8.6);
    expect(calculateTap({ ...tap, system: 'G', thread: g, type: 'form' }).result?.pilot).toBeCloseTo(
      g.diameter - 0.405 * g.pitch,
    );
    expect(calculateTap({ ...tap, type: 'form' }).result?.pilot).toBeCloseTo(8 - 0.45 * 1.25);
  });

  it('chặn taro nén với vật liệu bị cấm và buộc Carbide với thép tôi', () => {
    expect(calculateTap({ ...tap, system: 'NPT', type: 'form' }).result).toBeUndefined();
    for (const work of ['castIron', 'hardened', 'plastic'] as const)
      expect(calculateTap({ ...tap, work, type: 'form' }).result).toBeUndefined();
    expect(calculateTap({ ...tap, work: 'hardened' }).result).toBeUndefined();
    expect(calculateTap({ ...tap, work: 'hardened', material: 'carbide' }).result).toBeDefined();
    expect(
      calculateTap({
        ...tap,
        work: 'aluminum',
        material: 'carbide',
        type: 'form',
        thread: threads.M.sizes[0],
      }).result?.speed,
    ).toBe(3000);
  });
});
