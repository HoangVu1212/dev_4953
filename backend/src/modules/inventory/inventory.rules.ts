import { conflict, invalid } from '../../shared/errors';
import type { Balance, StockInput } from './inventory.model';

export function applyStock(before: Balance, type: StockInput['type'], quantity: number): Balance {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw invalid('Số lượng phải là số nguyên dương');
  const after = { ...before };
  if (type === 'IN') after.stockNew += quantity;
  if (type === 'OUT') {
    if (before.stockNew + before.stockUsed < quantity) throw conflict('Tồn khả dụng không đủ để xuất');
    const fresh = Math.min(before.stockNew, quantity);
    after.stockNew -= fresh;
    after.stockUsed -= quantity - fresh;
    after.stockInUse += quantity;
  }
  if (type === 'RETURN_USED') {
    if (before.stockInUse < quantity) throw conflict('Số lượng thu hồi vượt tồn đang sử dụng');
    after.stockInUse -= quantity;
    after.stockUsed += quantity;
  }
  if (type === 'SCRAP') {
    if (before.stockNew + before.stockUsed + before.stockInUse < quantity)
      throw conflict('Số lượng loại bỏ vượt tổng tồn');
    let remaining = quantity;
    for (const bucket of ['stockInUse', 'stockUsed', 'stockNew'] as const) {
      const take = Math.min(after[bucket], remaining);
      after[bucket] -= take;
      remaining -= take;
    }
  }
  if (Object.values(after).some((v) => !Number.isSafeInteger(v) || v < 0 || v > 1e9))
    throw invalid('Số dư kho vượt giới hạn');
  return after;
}
