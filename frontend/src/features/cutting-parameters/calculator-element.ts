import {
  INCH,
  millTypes,
  tapMaterials,
  tapTypes,
  threads,
  toolMaterials,
  workMaterials,
} from './calculator-data';
import {
  calculateDrill,
  calculateMill,
  calculateTap,
  suggestedDepths,
  type Dimension,
  type MillType,
  type TapType,
  type ThreadSystem,
  type WorkMaterial,
} from './calculator-math';
import { calculatorMarkup } from './calculator-markup';
import styles from './calculator.css?inline';

const modes = { mill: 'Phay', drill: 'Khoan', tap: 'Taro' };
type Mode = keyof typeof modes;
type Unit = 'mm' | 'inch';
type View = {
  speed?: number;
  feed?: number;
  rows?: [string, string][];
  code?: string;
  context?: string;
  warnings: string[];
};
type NumericInput = HTMLInputElement | HTMLSelectElement;
const format = (value: number, digits = 0) =>
  value.toLocaleString('vi-VN', { maximumFractionDigits: digits });
const codeNumber = (value: number, digits = 5) => Number(value.toFixed(digits)).toString();

function setOptions(field: HTMLSelectElement, choices: [string, string][], value: string) {
  field.replaceChildren(...choices.map(([key, label]) => new Option(label, key)));
  field.value = value;
}

const namedOptions = (items: Record<string, { name: string }>): [string, string][] =>
  Object.entries(items).map(([id, item]) => [id, item.name]);

class CncCuttingCalculator extends HTMLElement {
  private readonly root = this.attachShadow({ mode: 'open' });
  private readonly dimensions: Record<Dimension, number> = {
    d: 10,
    ...suggestedDepths(10, 'side', 'carbon'),
    length: 30,
    'drill-d': 8,
    depth: 25,
  };
  private mode: Mode = 'mill';
  private unit: Unit = 'mm';
  private copyText = '';

  constructor() {
    super();
    const stylesheet = document.createElement('style');
    stylesheet.textContent = styles;
    const template = document.createElement('template');
    template.innerHTML = calculatorMarkup;
    this.root.append(stylesheet, template.content.cloneNode(true));
    this.setup();
  }

  private control<T extends HTMLElement = HTMLElement>(id: string) {
    return this.root.getElementById(id) as T;
  }

  private value(id: string) {
    return this.control<NumericInput>(id).value;
  }

  private setup() {
    const select = (id: string) => this.control<HTMLSelectElement>(id);
    setOptions(select('work'), namedOptions(workMaterials), 'carbon');
    setOptions(
      select('tool'),
      toolMaterials.map((name, index) => [String(index), name]),
      '3',
    );
    setOptions(select('mill-type'), namedOptions(millTypes), 'side');
    setOptions(select('system'), namedOptions(threads), 'M');
    setOptions(select('tap-material'), namedOptions(tapMaterials), 'pm');
    setOptions(select('tap-type'), Object.entries(tapTypes), 'point');
    this.fillThreadSizes();
    this.paintDimensions();

    const form = this.root.querySelector<HTMLFormElement>('form')!;
    form.addEventListener('submit', (event) => event.preventDefault());
    form.addEventListener('input', (event) => {
      if (event.target instanceof HTMLInputElement) this.updateInput(event.target);
    });
    form.addEventListener('change', (event) => {
      if (event.target instanceof HTMLSelectElement) this.updateInput(event.target);
    });
    const tabs = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-mode]'));
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => this.switchMode(tab.dataset.mode as Mode));
      tab.addEventListener('keydown', (event) => {
        const target: Record<string, number | undefined> = {
          ArrowLeft: (index + tabs.length - 1) % tabs.length,
          ArrowRight: (index + 1) % tabs.length,
          Home: 0,
          End: tabs.length - 1,
        };
        const next = target[event.key];
        if (next === undefined) return;
        event.preventDefault();
        this.switchMode(tabs[next].dataset.mode as Mode);
        tabs[next].focus();
      });
    });
    this.control('suggest').addEventListener('click', () => {
      const d = this.dimensions.d;
      if (Number.isFinite(d) && d > 0) {
        const result = suggestedDepths(
          d,
          this.value('mill-type') as MillType,
          this.value('work') as WorkMaterial,
        );
        Object.assign(this.dimensions, result);
        this.paintDimensions();
      }
      this.render();
    });
    this.control('copy').addEventListener('click', () => void this.copy());
    this.render();
  }

  private fillThreadSizes() {
    const system = this.value('system') as ThreadSystem;
    const options: [string, string][] = threads[system].sizes.map((thread, i) => [String(i), thread.label]);
    setOptions(this.control<HTMLSelectElement>('thread'), options, system === 'M' ? '4' : '0');
  }

  private switchMode(mode: Mode) {
    this.mode = mode;
    for (const tab of this.root.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      const active = tab.dataset.mode === mode;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    this.control('parameters').setAttribute('aria-labelledby', 'tab-' + mode);
    for (const section of this.root.querySelectorAll<HTMLElement>('[data-modes]')) {
      section.hidden = !section.dataset.modes?.split(' ').includes(mode);
    }
    this.render();
  }

  private get scale() {
    return this.unit === 'inch' ? INCH : 1;
  }

  private paintDimensions() {
    for (const [id, mm] of Object.entries(this.dimensions)) {
      const converted = Number((mm / this.scale).toPrecision(13));
      this.control<HTMLInputElement>(id).value = Number.isFinite(converted) ? String(converted) : '';
    }
    for (const label of this.root.querySelectorAll('[data-unit]')) label.textContent = this.unit;
  }

  private updateInput(field: NumericInput) {
    if (Object.hasOwn(this.dimensions, field.id) && field instanceof HTMLInputElement) {
      this.dimensions[field.id as Dimension] = field.valueAsNumber * this.scale;
    } else if (field.id === 'unit') {
      this.unit = field.value as Unit;
      this.paintDimensions();
    } else if (field.id === 'system') {
      this.fillThreadSizes();
    } else if (field.id === 'hole') {
      this.control<HTMLSelectElement>('tap-type').value = field.value === 'blind' ? 'spiral' : 'point';
    }
    this.render();
  }

  private length(mm: number, digits = 3) {
    return format(mm / this.scale, this.unit === 'inch' ? digits + 2 : digits) + ' ' + this.unit;
  }

  private vc(value: number) {
    return this.unit === 'inch' ? format(value / 0.3048, 2) + ' SFM' : format(value, 2) + ' m/ph';
  }

  private view(): View {
    const max = Number(this.value('max'));
    if (!Number.isSafeInteger(max) || max < 1)
      return { warnings: ['Nhập tốc độ tối đa là số nguyên dương.'] };
    const work = this.value('work') as WorkMaterial;
    const common = { work, max, level: Number(this.value('level')) / 100 };
    const tool = Number(this.value('tool'));
    const unitsCode = this.unit === 'inch' ? 'G20 G94' : 'G21 G94';

    if (this.mode === 'mill') {
      const { d, ae, ap, length } = this.dimensions;
      const teeth = Number(this.value('teeth'));
      const type = this.value('mill-type') as MillType;
      const { result, warnings } = calculateMill({ ...common, tool, d, ae, ap, length, teeth, type });
      if (!result) return { warnings };
      const { speed, feed, vc, fz, q, power, effectiveD, thinning, ratio } = result;
      const rows: [string, string][] = [
        ['Tốc độ cắt Vc thực', this.vc(vc)],
        ['Lượng chạy dao fz', this.length(fz, 4) + '/me'],
        ['Thể tích phoi Q', format(q, 2) + ' cm³/ph'],
        ['Công suất ước tính', format(power, 3) + ' kW'],
        ['Tỷ lệ dao thò L/D', format(ratio, 2)],
      ];
      if (effectiveD < d) rows.push(['Đường kính cắt De', this.length(effectiveD)]);
      if (thinning > 1) rows.push(['Hệ số bù mỏng phoi', '×' + format(thinning, 3)]);
      return {
        speed,
        feed,
        rows,
        warnings,
        code: `${unitsCode}\nS${speed} M03\nG01 F${codeNumber(feed / this.scale)}`,
        context: `${millTypes[type].name} · D ${this.length(d)} · z = ${teeth}\nae = ${this.length(ae)} · ap = ${this.length(ap)} · L = ${this.length(length)}`,
      };
    }
    if (this.mode === 'drill') {
      const { 'drill-d': d, depth } = this.dimensions;
      const { result, warnings } = calculateDrill({ ...common, tool, d, depth });
      if (!result) return { warnings };
      const { speed, feed, vc, f, ratio, peck, time } = result;
      const cycle = peck ? 'G83' : 'G81';
      const q = peck ? ' Q' + codeNumber(peck / this.scale) : '';
      return {
        speed,
        feed,
        warnings,
        rows: [
          ['Tốc độ cắt Vc thực', this.vc(vc)],
          ['Lượng chạy dao f', this.length(f, 4) + '/vòng'],
          ['Tỷ lệ sâu H/D', format(ratio, 2)],
          ['Khoan nhấp Q', peck ? this.length(peck) : 'Không cần'],
          ['Chu trình', cycle],
          ['Thời gian một lỗ', format(time, 2) + ' giây'],
        ],
        code: `${unitsCode}\nS${speed} M03\n${cycle} Z-${codeNumber(depth / this.scale)} R__${q} F${codeNumber(feed / this.scale)}\nG80`,
        context: `Khoan D ${this.length(d)} · H = ${this.length(depth)}`,
      };
    }

    const system = this.value('system') as ThreadSystem;
    const thread = threads[system].sizes[Number(this.value('thread'))];
    const hole = this.value('hole') as 'blind' | 'through';
    const type = this.value('tap-type') as TapType;
    const material = this.value('tap-material') as keyof typeof tapMaterials;
    const { result, warnings } = calculateTap({ ...common, system, thread, hole, type, material });
    if (!result) return { warnings };
    const { speed, feed, vc, pitch, pilot } = result;
    return {
      speed,
      feed,
      warnings,
      rows: [
        ['Tốc độ cắt Vc thực', this.vc(vc)],
        ['Bước ren P', this.length(pitch)],
        ['Đường kính lỗ mồi', 'Ø ' + this.length(pilot, 4)],
        ['Chu trình', 'G84'],
      ],
      code: `${unitsCode}\nS${speed}\nG84 Z-__ R__ F${codeNumber(feed / this.scale, 6)}\nG80`,
      context: `${thread.label} · ${tapTypes[type]} · ${hole === 'blind' ? 'Lỗ tịt' : 'Lỗ thông'}`,
    };
  }

  private render() {
    const { speed, feed, context, rows = [], code = '', warnings } = this.view();
    const feedUnit = this.unit + '/ph';
    const displayedSpeed = speed === undefined ? '—' : format(speed);
    const displayedFeed =
      feed === undefined
        ? '—'
        : format(feed / this.scale, this.unit === 'inch' ? 5 : this.mode === 'tap' ? 1 : 0);
    this.control('level-value').textContent = this.value('level') + '%';
    this.control('speed').textContent = displayedSpeed;
    this.control('feed').textContent = displayedFeed;
    this.control('feed-unit').textContent = feedUnit;
    this.control('details').replaceChildren(
      ...rows.map(([name, value]) => {
        const group = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = name;
        dd.textContent = value;
        group.append(dt, dd);
        return group;
      }),
    );
    this.control('code').textContent = code;
    this.control('sample').hidden = !code;
    this.control('code-note').hidden = !code.includes('__');
    this.control('warnings').replaceChildren(
      ...(warnings.length ? warnings : ['Không có cảnh báo cho thông số đã nhập.']).map((warning) => {
        const item = document.createElement('li');
        item.textContent = warning;
        return item;
      }),
    );
    this.control<HTMLButtonElement>('copy').disabled = speed === undefined;
    this.control('copy-status').hidden = true;
    this.control('copy-fallback').hidden = true;
    const tooling =
      this.mode === 'tap'
        ? tapMaterials[this.value('tap-material') as keyof typeof tapMaterials].name
        : toolMaterials[Number(this.value('tool'))];
    this.copyText =
      speed === undefined
        ? ''
        : [
            `Máy tính tốc độ cắt CNC · ${modes[this.mode]}`,
            context,
            'Phôi: ' + workMaterials[this.value('work') as WorkMaterial].name,
            'Dao: ' + tooling,
            'Mức cắt: ' + this.value('level') + '%',
            `S = ${displayedSpeed} vòng/phút`,
            `F = ${displayedFeed} ${feedUnit}`,
            ...rows.map(([name, value]) => `${name}: ${value}`),
            ...warnings.map((warning) => 'Cảnh báo: ' + warning),
            code && '\nG-code mẫu\n' + code,
          ]
            .filter(Boolean)
            .join('\n');
  }

  private async copy() {
    const text = this.copyText;
    if (!text) return;
    const status = this.control('copy-status');
    try {
      await navigator.clipboard.writeText(text);
      if (this.copyText !== text) return;
      status.textContent = 'Đã chép kết quả.';
    } catch {
      if (this.copyText !== text) return;
      const field = this.control<HTMLTextAreaElement>('copy-text');
      this.control('copy-fallback').hidden = false;
      field.value = text;
      field.focus();
      field.select();
      status.textContent = 'Nội dung đã được chọn. Nhấn Ctrl+C hoặc dùng lệnh sao chép.';
    }
    status.hidden = false;
  }
}

if (!customElements.get('cnc-cutting-calculator')) {
  customElements.define('cnc-cutting-calculator', CncCuttingCalculator);
}
