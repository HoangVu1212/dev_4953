export const INCH = 25.4;

export const toolMaterials = [
  'HSS',
  'HSS-Co',
  'Hợp kim không phủ',
  'Phủ thép AlTiN/TiAlN',
  'Phủ nhôm DLC/ZrN',
  'Phủ thép tôi AlCrN/nACo',
] as const;

type Speeds = readonly [number, number, number, number, number, number];
type MaterialData = {
  name: string;
  mill: Speeds;
  drill: Speeds;
  kfz: number;
  kfr: number;
  tap: number;
  kc: number;
};

export const workMaterials = {
  aluminum: {
    name: 'Nhôm 6061, 7075',
    mill: [90, 110, 300, 250, 400, 200],
    drill: [60, 70, 150, 130, 200, 110],
    kfz: 0.008,
    kfr: 0.022,
    tap: 20,
    kc: 700,
  },
  copper: {
    name: 'Đồng, đồng thau',
    mill: [45, 60, 150, 160, 220, 120],
    drill: [40, 45, 100, 100, 130, 80],
    kfz: 0.006,
    kfr: 0.018,
    tap: 15,
    kc: 1100,
  },
  carbon: {
    name: 'Thép carbon S45C, CT3',
    mill: [25, 32, 80, 150, 60, 130],
    drill: [25, 30, 70, 100, 45, 80],
    kfz: 0.005,
    kfr: 0.018,
    tap: 12,
    kc: 2000,
  },
  alloy: {
    name: 'Thép hợp kim SCM440, SKD11 ủ',
    mill: [18, 24, 60, 110, 45, 110],
    drill: [18, 22, 55, 80, 35, 70],
    kfz: 0.0045,
    kfr: 0.015,
    tap: 8,
    kc: 2300,
  },
  hardened: {
    name: 'Thép tôi 45–55 HRC',
    mill: [0, 8, 30, 50, 20, 70],
    drill: [0, 6, 20, 30, 15, 40],
    kfz: 0.0025,
    kfr: 0.006,
    tap: 3,
    kc: 3300,
  },
  stainless: {
    name: 'Inox 304, 316',
    mill: [12, 18, 50, 80, 40, 70],
    drill: [10, 15, 35, 55, 30, 45],
    kfz: 0.004,
    kfr: 0.012,
    tap: 6,
    kc: 2400,
  },
  castIron: {
    name: 'Gang xám FC250',
    mill: [20, 28, 80, 130, 60, 120],
    drill: [22, 28, 80, 100, 60, 90],
    kfz: 0.006,
    kfr: 0.022,
    tap: 12,
    kc: 1300,
  },
  plastic: {
    name: 'Nhựa POM, MC',
    mill: [80, 100, 200, 200, 300, 150],
    drill: [50, 60, 100, 100, 130, 80],
    kfz: 0.01,
    kfr: 0.025,
    tap: 15,
    kc: 300,
  },
} satisfies Record<string, MaterialData>;

export const millTypes = {
  slot: { name: 'Phay rãnh', ae: 1, ap: 0.5, vc: 0.85, fz: 0.8 },
  side: { name: 'Phay hông, phay thô', ae: 0.35, ap: 1, vc: 1, fz: 1 },
  wall: { name: 'Phay tinh thành', ae: 0.05, ap: 1.5, vc: 1.2, fz: 0.7 },
  highSpeed: { name: 'Phay xoắn ốc / tốc độ cao', ae: 0.1, ap: 2, vc: 1.35, fz: 1 },
  face: { name: 'Phay tinh mặt', ae: 0.6, ap: 0.05, vc: 1.15, fz: 0.7 },
  ball: { name: 'Phay 3D dao cầu', ae: 0.08, ap: 0.1, vc: 1.1, fz: 0.9 },
};

export const tapMaterials = {
  hss: { name: 'HSS-E', vc: 1 },
  pm: { name: 'HSS-E PM phủ', vc: 1.4 },
  carbide: { name: 'Carbide', vc: 2 },
};

export const tapTypes = {
  point: 'Mũi súng',
  spiral: 'Rãnh xoắn',
  straight: 'Rãnh thẳng',
  form: 'Taro nén',
};

export type Thread = { label: string; diameter: number; pitch: number; pilot?: number };
const metric = (prefix: string, sizes: [number, number][]): Thread[] =>
  sizes.map(([diameter, pitch]) => ({ label: `${prefix}${diameter}×${pitch}`, diameter, pitch }));
const inchThreads = (sizes: [string, number, number][]): Thread[] =>
  sizes.map(([size, diameter, tpi]) => ({
    label: `${size}-${tpi}`,
    diameter: diameter * INCH,
    pitch: INCH / tpi,
  }));
const pipeThreads = (prefix: string, sizes: [string, number, number, number][]): Thread[] =>
  sizes.map(([size, diameter, tpi, pilot]) => ({
    label: `${prefix} ${size} · ${tpi} TPI`,
    diameter,
    pitch: INCH / tpi,
    pilot,
  }));

export const threads = {
  M: {
    name: 'M thô',
    sizes: metric('M', [
      [3, 0.5],
      [4, 0.7],
      [5, 0.8],
      [6, 1],
      [8, 1.25],
      [10, 1.5],
      [12, 1.75],
      [14, 2],
      [16, 2],
      [18, 2.5],
      [20, 2.5],
      [22, 2.5],
      [24, 3],
      [27, 3],
      [30, 3.5],
    ]),
  },
  MF: {
    name: 'MF · Ren mét mịn',
    sizes: metric('M', [
      [6, 0.75],
      [8, 1],
      [10, 1],
      [10, 1.25],
      [12, 1.25],
      [12, 1.5],
      [14, 1.5],
      [16, 1.5],
      [18, 1.5],
      [20, 1.5],
      [24, 2],
    ]),
  },
  UNC: {
    name: 'UNC · Ren inch thô',
    sizes: inchThreads([
      ['#4', 0.112, 40],
      ['#6', 0.138, 32],
      ['#8', 0.164, 32],
      ['#10', 0.19, 24],
      ['1/4', 0.25, 20],
      ['5/16', 5 / 16, 18],
      ['3/8', 3 / 8, 16],
      ['7/16', 7 / 16, 14],
      ['1/2', 0.5, 13],
      ['5/8', 5 / 8, 11],
      ['3/4', 3 / 4, 10],
      ['1', 1, 8],
    ]),
  },
  UNF: {
    name: 'UNF · Ren inch mịn',
    sizes: inchThreads([
      ['#4', 0.112, 48],
      ['#6', 0.138, 40],
      ['#8', 0.164, 36],
      ['#10', 0.19, 32],
      ['1/4', 0.25, 28],
      ['5/16', 5 / 16, 24],
      ['3/8', 3 / 8, 24],
      ['7/16', 7 / 16, 20],
      ['1/2', 0.5, 20],
      ['5/8', 5 / 8, 18],
      ['3/4', 3 / 4, 16],
      ['1', 1, 12],
    ]),
  },
  G: {
    name: 'G · Ren ống trụ',
    sizes: pipeThreads('G', [
      ['1/8', 9.728, 28, 8.8],
      ['1/4', 13.157, 19, 11.8],
      ['3/8', 16.662, 19, 15.25],
      ['1/2', 20.955, 14, 19],
      ['3/4', 26.441, 14, 24.5],
      ['1', 33.249, 11, 30.75],
    ]),
  },
  NPT: {
    name: 'NPT · Ren ống côn',
    sizes: pipeThreads('NPT', [
      ['1/8', 10.287, 27, 8.6],
      ['1/4', 13.716, 18, 11.1],
      ['3/8', 17.145, 18, 14.7],
      ['1/2', 21.336, 14, 17.9],
      ['3/4', 26.67, 14, 23],
      ['1', 33.401, 11.5, 29],
    ]),
  },
};
