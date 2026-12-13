import { invalid } from '../../shared/errors';
import { calcInput, type CuttingInput } from './cutting.validation';

const rounded = (n: number, places: number) => Number(n.toFixed(places));
export function calculate(input: CuttingInput) {
  const v = calcInput.parse(input);
  const factor = v.machine === 'PHAY' ? v.flutes : 1;
  const rpm =
    v.speedMode === 'VC' ? Math.round((1000 * v.speed) / (Math.PI * v.diameter)) : Math.round(v.speed);
  const vc = v.speedMode === 'VC' ? v.speed : rounded((Math.PI * v.diameter * rpm) / 1000, 1);
  if (!Number.isSafeInteger(rpm)) throw invalid('Tốc độ tính được vượt giới hạn số học');
  if (v.feedMode === 'FEED' && v.feed > 0 && !rpm)
    throw invalid('Cần tốc độ trục chính khác 0 để đổi lượng chạy dao');
  const feed = v.feedMode === 'FEED' ? Math.round(v.feed) : Math.round(v.feed * factor * rpm);
  const perUnit = v.feedMode === 'FEED' ? (rpm ? rounded(feed / (factor * rpm), 4) : 0) : v.feed;
  const percent = v.override / 100,
    adjustedRpm = Math.round(rpm * percent),
    adjustedFeed = Math.round(feed * percent);
  const mrr = v.machine === 'PHAY' ? rounded((v.ap * v.ae * adjustedFeed) / 1000, 2) : null;
  if (
    !Number.isSafeInteger(adjustedRpm) ||
    !Number.isSafeInteger(adjustedFeed) ||
    (mrr !== null && !Number.isFinite(mrr))
  )
    throw invalid('Kết quả vượt giới hạn số học');
  return {
    vc: rounded(vc * percent, 1),
    rpm: adjustedRpm,
    feed: adjustedFeed,
    fz: v.machine === 'PHAY' ? perUnit : null,
    fn: v.machine === 'TIEN' ? perUnit : null,
    ap: v.ap,
    ae: v.ae,
    mrr,
  };
}
