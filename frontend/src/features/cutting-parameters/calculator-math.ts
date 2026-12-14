import {
  millTypes,
  tapMaterials,
  workMaterials,
  type tapTypes,
  type threads,
  type Thread,
} from './calculator-data';

export type WorkMaterial = keyof typeof workMaterials;
export type MillType = keyof typeof millTypes;
export type TapType = keyof typeof tapTypes;
export type ThreadSystem = keyof typeof threads;
export type Dimension = 'd' | 'ae' | 'ap' | 'length' | 'drill-d' | 'depth';
type Settings = { work: WorkMaterial; max: number; level: number };
type ToolSettings = Settings & { tool: number };
type CuttingNumbers = { speed: number; feed: number; vc: number };
export type MillResult = CuttingNumbers & {
  fz: number;
  effectiveD: number;
  thinning: number;
  ratio: number;
  q: number;
  power: number;
};
export type DrillResult = CuttingNumbers & { f: number; ratio: number; peck: number; time: number };
export type TapResult = CuttingNumbers & { pilot: number; pitch: number };
type Outcome<T> = { result?: T; warnings: string[] };

const positive = (value: number) => Number.isFinite(value) && value > 0;
const speedFactor = (level: number) => 1 - (1 - level) * 0.5;

function spindle(vc: number, diameter: number, max: number, warnings: string[]) {
  const target = (1000 * vc) / (Math.PI * diameter);
  if (target > max) warnings.push(`S đã bị giới hạn theo mức ${max} vòng/phút. F được tính theo S thực tế.`);
  return Math.min(Math.round(target), max);
}

function toolWarnings(work: WorkMaterial, tool: number) {
  const warnings: string[] = [];
  if (tool === 4 && !['aluminum', 'copper', 'plastic'].includes(work))
    warnings.push('Lớp phủ dành cho nhôm không phù hợp với vật liệu phôi này.');
  if ((tool === 3 || tool === 5) && work === 'aluminum')
    warnings.push(
      'Phay hoặc khoan nhôm với lớp phủ dành cho thép dễ bám phoi. Cân nhắc dao không phủ hoặc DLC/ZrN.',
    );
  if (work === 'hardened' && tool !== 5) warnings.push('Thép tôi nên dùng lớp phủ chuyên cho thép tôi.');
  return warnings;
}

export function suggestedDepths(diameter: number, type: MillType, work: WorkMaterial) {
  const operation = millTypes[type];
  let ae = operation.ae * diameter;
  let ap = operation.ap * diameter;
  if (work === 'hardened') {
    ae = type === 'slot' ? diameter : Math.min(ae, 0.08 * diameter);
    ap = type === 'slot' ? 0.1 * diameter : Math.min(ap, diameter);
  }
  if (type === 'face') ap = Math.min(ap, 1);
  return { ae, ap };
}

export function calculateMill({
  work,
  tool,
  max,
  level,
  d,
  teeth,
  type,
  ae,
  ap,
  length,
}: ToolSettings & {
  d: number;
  teeth: number;
  type: MillType;
  ae: number;
  ap: number;
  length: number;
}): Outcome<MillResult> {
  if (![d, ae, ap, length].every(positive))
    return { warnings: ['Nhập đường kính D, ae, ap và chiều dài dao thò ra L lớn hơn 0.'] };
  if (!Number.isInteger(teeth) || teeth < 1 || teeth > 6)
    return { warnings: ['Số me z phải là số nguyên từ 1 đến 6.'] };
  if (ae > d) return { warnings: ['Chiều rộng cắt ae không được lớn hơn đường kính dao D.'] };

  const material = workMaterials[work];
  const baseSpeed = material.mill[tool];
  if (!baseSpeed) return { warnings: ['Dao HSS không dùng để phay thép tôi theo bảng số liệu.'] };
  const warnings = toolWarnings(work, tool);
  const operation = millTypes[type];
  const ratio = length / d;
  const [lengthVc, lengthFz] =
    ratio > 5 ? [0.6, 0.5] : ratio > 4 ? [0.75, 0.7] : ratio > 3 ? [0.9, 0.85] : [1, 1];
  const effectiveD = type === 'ball' && ap < d / 2 ? 2 * Math.sqrt(ap * (d - ap)) : d;
  const targetVc = baseSpeed * operation.vc * lengthVc * speedFactor(level);
  const speed = spindle(targetVc, effectiveD, max, warnings);
  const thinning =
    (type === 'side' || type === 'highSpeed') && ae < d / 2
      ? Math.min(2, d / (2 * Math.sqrt(ae * (d - ae))))
      : 1;
  const fz =
    material.kfz * Math.min(d, 20) * operation.fz * lengthFz * level * (tool < 2 ? 0.8 : 1) * thinning;
  const feed = speed * teeth * fz;
  const q = (ae * ap * feed) / 1000;
  const power = (q * material.kc) / 60000 / 0.8;

  if (ratio > 4) warnings.push('L/D > 4. Dao thò dài, hệ số giảm Vc và fz đã được áp dụng.');
  if (type === 'slot' && ap > d) warnings.push('Phay rãnh có ap > D. Cân nhắc chia thành nhiều lớp cắt.');
  if (type === 'slot' && teeth > 4) warnings.push('Phay rãnh với hơn 4 me có thể khó thoát phoi.');
  if (type === 'face' && ap > 1) warnings.push('Phay tinh mặt có ap lớn hơn mức gợi ý tối đa 1 mm.');
  if (work === 'hardened' && type === 'slot' && (ae !== d || ap > 0.1 * d))
    warnings.push('Gợi ý phay rãnh thép tôi là ae = D và ap = 0,1D.');
  if (work === 'hardened' && type !== 'slot' && (ae > 0.08 * d || ap > d))
    warnings.push('Gợi ý phay thép tôi cho kiểu phay này là ae ≤ 0,08D và ap ≤ D.');

  if (!positive(speed) || ![feed, q, power].every(Number.isFinite))
    return { warnings: [...warnings, 'Không tính được với kích thước đã nhập. Hãy kiểm tra lại thông số.'] };
  return {
    result: {
      speed,
      feed,
      vc: (Math.PI * effectiveD * speed) / 1000,
      fz,
      effectiveD,
      thinning,
      ratio,
      q,
      power,
    },
    warnings,
  };
}

export function calculateDrill({
  work,
  tool,
  max,
  level,
  d,
  depth,
}: ToolSettings & { d: number; depth: number }): Outcome<DrillResult> {
  if (![d, depth].every(positive))
    return { warnings: ['Nhập đường kính mũi khoan D và chiều sâu lỗ H lớn hơn 0.'] };
  const material = workMaterials[work];
  const baseSpeed = material.drill[tool];
  if (!baseSpeed) return { warnings: ['Mũi khoan HSS không dùng được với thép tôi theo bảng số liệu.'] };
  const warnings = toolWarnings(work, tool);
  const ratio = depth / d;
  const depthFactor = ratio > 8 ? 0.65 : ratio > 5 ? 0.8 : ratio > 3 ? 0.9 : 1;
  const speed = spindle(baseSpeed * depthFactor * speedFactor(level), d, max, warnings);
  const f = material.kfr * Math.min(d, 20) * level * (tool < 2 ? 0.9 : 1);
  const feed = speed * f;
  const peck = ratio > 5 ? 0.5 * d : ratio > 3 ? d : 0;
  const time = ((depth + 0.3 * d) / feed) * 60;
  if (ratio > 5) warnings.push('H/D > 5. Kiểm tra khả năng thoát phoi khi khoan lỗ sâu.');
  if (!positive(speed) || ![feed, time].every(Number.isFinite))
    return { warnings: [...warnings, 'Không tính được với kích thước đã nhập. Hãy kiểm tra lại thông số.'] };
  return { result: { speed, feed, vc: (Math.PI * d * speed) / 1000, f, ratio, peck, time }, warnings };
}

export function calculateTap({
  work,
  max,
  level,
  system,
  thread,
  hole,
  material,
  type,
}: Settings & {
  system: ThreadSystem;
  thread: Thread;
  hole: 'through' | 'blind';
  material: keyof typeof tapMaterials;
  type: TapType;
}): Outcome<TapResult> {
  if (type === 'form' && (system === 'NPT' || ['castIron', 'hardened', 'plastic'].includes(work)))
    return { warnings: ['Không dùng taro nén với gang, thép tôi, nhựa hoặc ren NPT.'] };
  if (work === 'hardened' && material !== 'carbide')
    return { warnings: ['Thép tôi bắt buộc dùng taro Carbide.'] };

  const warnings: string[] = [];
  const { diameter, pitch } = thread;
  const targetVc =
    workMaterials[work].tap *
    tapMaterials[material].vc *
    (type === 'form' ? 1.3 : 1) *
    (system === 'NPT' ? 0.6 : 1) *
    speedFactor(level);
  const speed = spindle(targetVc, diameter, Math.min(3000, max), warnings);
  const feed = speed * pitch;
  const pilot =
    type === 'form' ? diameter - (system === 'G' ? 0.405 : 0.45) * pitch : (thread.pilot ?? diameter - pitch);
  if (hole === 'blind' && type === 'point')
    warnings.push('Mũi súng đẩy phoi về phía trước, không phù hợp với lỗ tịt. Chọn taro rãnh xoắn.');
  if (hole === 'through' && type === 'spiral')
    warnings.push('Lỗ thông ưu tiên taro mũi súng để đẩy phoi qua lỗ.');
  if (
    hole === 'blind' &&
    type === 'straight' &&
    !['castIron', 'copper', 'hardened', 'plastic'].includes(work)
  )
    warnings.push('Taro rãnh thẳng khó thoát phoi dài trong lỗ tịt.');
  if (!positive(speed))
    return { warnings: [...warnings, 'Tốc độ trục chính tính được nhỏ hơn 1 vòng/phút.'] };
  return { result: { speed, feed, vc: (Math.PI * diameter * speed) / 1000, pitch, pilot }, warnings };
}
