import { Fragment, useId, type ReactNode } from 'react';
import { Definition, text } from '../../shared/ui';
import styles from './Tools.module.css';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const steps = (from: number, to: number, by: number) =>
  Array.from({ length: Math.max(0, Math.ceil((to - from) / by)) }, (_, i) => from + i * by);
const ink = '#1e293b',
  steel = '#cbd5e1',
  cutting = '#64748b',
  neck = '#94a3b8',
  edge = '#475569',
  insert = '#eab308';
const polygon = (coords: number[]) => coords.join(' ');
export function Geometry({ value }: { value: Record<string, unknown> }) {
  const gridId = useId(),
    group = text(value.group, 'EM').toUpperCase();
  const diameter = Number(value.diameter) || 0,
    length = Number(value.length) || 0,
    cutLength = Number(value.cutLength) || 0,
    shank = Number(value.shank) || diameter;
  const corner = Number(value.radius),
    drawD = diameter || 10,
    drawL = length || Math.max(drawD * 5, 50);
  const drawLc = cutLength || Math.min(drawL * 0.45, Math.max(drawD * 2.5, 12));
  const drawShank = shank || drawD;
  const center = 165,
    top = 26,
    height = clamp(68 + (drawL / Math.max(drawD, 1)) * 9, 68, 142),
    bottom = top + height;
  const cutHeight = Math.round(height * clamp(drawLc / Math.max(drawL, 1), 0.18, 0.72)),
    cutTop = bottom - cutHeight;
  const scale = 76 / Math.max(drawD, drawShank, 1),
    toolWidth = clamp(drawD * scale, 16, 126),
    baseShank = clamp(drawShank * scale, 16, 96);
  const face = ['FM', 'SEM', 'T-SLOT'].includes(group),
    centerDrill = ['RSN', 'CD'].includes(group);
  const cutWidth = face ? Math.max(toolWidth, 96) : centerDrill ? Math.min(toolWidth * 0.55, 28) : toolWidth;
  const shankWidth = face ? Math.min(baseShank, 48) : centerDrill ? Math.max(baseShank, 52) : baseShank;
  const xS1 = center - shankWidth / 2,
    xS2 = center + shankWidth / 2,
    xC1 = center - cutWidth / 2,
    xC2 = center + cutWidth / 2;
  const neckY = Math.max(top + 18, cutTop - 10);
  const body = (end: number) => (
    <rect x={xS1} y={top} width={shankWidth} height={Math.max(0, end - top)} fill={steel} />
  );
  const flutes = (start: number, end: number, pitch: number, rough = false) =>
    steps(start, end - 5, pitch).map((y) => (
      <Fragment key={y}>
        <line x1={xC1} y1={y} x2={xC2} y2={Math.min(y + 13, end)} />
        {rough && (
          <line
            x1={xC1}
            y1={y}
            x2={xC2}
            y2={Math.min(y + 13, end)}
            stroke="#f8fafc"
            strokeWidth="1.3"
            strokeDasharray="3,3"
          />
        )}
      </Fragment>
    ));
  let shape: ReactNode,
    annotation = '';
  if (group === 'FM' || group === 'SEM') {
    const t = bottom - Math.max(34, cutHeight),
      w = Math.min(18, cutWidth * 0.2),
      h = Math.min(16, (bottom - t) * 0.45);
    shape = (
      <>
        {body(t)}
        <polygon
          points={polygon([
            xC1,
            t,
            xC2,
            t,
            xC2,
            bottom - 8,
            xC2 - 8,
            bottom,
            xC1 + 8,
            bottom,
            xC1,
            bottom - 8,
          ])}
          fill={edge}
        />
        {[
          [-1, xC1],
          [1, xC2],
        ].map(([side, x]) => (
          <Fragment key={side}>
            <line
              x1={center + side * cutWidth * 0.2}
              y1={t}
              x2={center + side * cutWidth * 0.2}
              y2={bottom}
            />
            <polygon
              points={polygon([
                x + side * 2,
                bottom - h - 4,
                x - side * w,
                bottom - h - 4,
                x - side * w,
                bottom,
                x - side * 5,
                bottom,
                x + side * 2,
                bottom - 7,
              ])}
              fill={insert}
            />
            <circle cx={x - side * w * 0.55} cy={bottom - h * 0.55} r="2.2" fill={ink} />
          </Fragment>
        ))}
      </>
    );
  } else if (group === 'T-SLOT') {
    const disc = clamp(cutHeight * 0.45, 14, 24),
      shaft = Math.max(14, shankWidth * 0.65),
      discTop = bottom - disc;
    shape = (
      <>
        {body(cutTop)}
        <rect
          x={center - shaft / 2}
          y={cutTop}
          width={shaft}
          height={Math.max(0, discTop - cutTop)}
          fill={neck}
        />
        <rect x={xC1} y={discTop} width={cutWidth} height={disc} fill={edge} />
        <rect x={xC1} y={discTop} width="12" height={disc} fill={insert} />
        <rect x={xC2 - 12} y={discTop} width="12" height={disc} fill={insert} />
      </>
    );
  } else if (group === 'BEM') {
    const radius = cutWidth / 2,
      base = bottom - radius,
      t = Math.min(cutTop, base - 6);
    shape = (
      <>
        <path
          d={[
            'M',
            xS1,
            top,
            'H',
            xS2,
            'V',
            neckY,
            'L',
            xC2,
            t,
            'V',
            base,
            'A',
            radius,
            radius,
            0,
            0,
            1,
            xC1,
            base,
            'V',
            t,
            'L',
            xS1,
            neckY,
            'Z',
          ].join(' ')}
          fill={cutting}
        />
        {body(neckY)}
        {flutes(t + 6, base, 14)}
        <path
          d={['M', xC1, base, 'Q', center, bottom - radius * 0.2, center, bottom].join(' ')}
          fill="none"
        />
      </>
    );
    annotation = 'R = ' + (corner > 0 ? corner : drawD / 2).toFixed(2);
  } else if (centerDrill) {
    const w = Math.max(8, cutWidth * 0.45) / 2,
      pilot = Math.max(10, cutHeight * 0.38),
      t = bottom - pilot - Math.max(12, cutHeight * 0.42),
      b = bottom - pilot;
    shape = (
      <>
        {body(t)}
        <polygon points={polygon([xS1, t, xS2, t, center + w, b, center - w, b])} fill={cutting} />
        <polygon
          points={polygon([
            center - w,
            b,
            center + w,
            b,
            center + w,
            bottom - 4,
            center,
            bottom,
            center - w,
            bottom - 4,
          ])}
          fill={edge}
        />
      </>
    );
    annotation = 'Góc ' + (group === 'RSN' ? '90°' : '120°');
  } else if (group === 'AEM') {
    const half = Math.max(10, cutWidth * 0.45) / 2;
    shape = (
      <>
        {body(neckY)}
        <rect
          x={center - half}
          y={neckY}
          width={half * 2}
          height={Math.max(0, bottom - 18 - neckY)}
          fill={neck}
        />
        <polygon
          points={polygon([
            center - half,
            bottom - 18,
            center + half,
            bottom - 18,
            xC2,
            bottom - 6,
            xC2,
            bottom,
            xC1,
            bottom,
            xC1,
            bottom - 6,
          ])}
          fill={edge}
        />
      </>
    );
  } else if (['VEM', 'CEM', 'SVEM'].includes(group)) {
    const tip = bottom - Math.min(cutHeight * 0.65, cutWidth * 0.55);
    shape = (
      <>
        {body(neckY)}
        <polygon
          points={polygon([
            xS1,
            neckY,
            xS2,
            neckY,
            xC2,
            cutTop,
            xC2,
            tip,
            center + 2,
            bottom,
            center - 2,
            bottom,
            xC1,
            tip,
            xC1,
            cutTop,
          ])}
          fill={cutting}
        />
        <line x1={xC1} y1={cutTop + 5} x2={xC2} y2={tip} />
      </>
    );
    annotation = 'Vát ' + text(value.corner, '90°');
  } else if (group.startsWith('TAP') || group === 'MT') {
    const square = shankWidth * 0.76,
      shaft = Math.min(shankWidth, cutWidth) * 0.78;
    shape = (
      <>
        <rect x={center - square / 2} y={top} width={square} height="12" fill={neck} />
        <rect x={xS1} y={top + 12} width={shankWidth} height={Math.max(0, neckY - top - 12)} fill={steel} />
        <rect
          x={center - shaft / 2}
          y={neckY}
          width={shaft}
          height={Math.max(0, cutTop - neckY)}
          fill={neck}
        />
        <polygon
          points={polygon([
            xC1,
            cutTop,
            xC2,
            cutTop,
            xC2,
            bottom - 8,
            xC2 - 4,
            bottom,
            xC1 + 4,
            bottom,
            xC1,
            bottom - 8,
          ])}
          fill={cutting}
        />
        {steps(cutTop + 4, bottom - 4, 6).map((y) => (
          <Fragment key={y}>
            <polyline points={polygon([xC1, y, xC1 - 2.5, y + 3, xC1, y + 6])} fill="none" />
            <polyline points={polygon([xC2, y, xC2 + 2.5, y + 3, xC2, y + 6])} fill="none" />
          </Fragment>
        ))}
        {group === 'TAP XOAN' ? (
          <path
            d={['M', xC1 + 3, cutTop, 'Q', center, (cutTop + bottom) / 2, xC2 - 3, bottom].join(' ')}
            fill="none"
          />
        ) : (
          [-1, 1].map((side) => (
            <line
              key={side}
              x1={center + side * cutWidth * 0.18}
              y1={cutTop}
              x2={center + side * cutWidth * 0.18}
              y2={bottom}
            />
          ))
        )}
      </>
    );
  } else if (group === 'DF') {
    const half = cutWidth * 0.31,
      mid = cutTop + cutHeight * 0.55;
    shape = (
      <>
        {body(neckY)}
        <polygon
          points={polygon([
            xS1,
            neckY,
            xS2,
            neckY,
            xC2,
            cutTop,
            xC2,
            mid,
            center + half,
            mid + 4,
            center + half,
            bottom - 8,
            center,
            bottom,
            center - half,
            bottom - 8,
            center - half,
            mid + 4,
            xC1,
            mid,
            xC1,
            cutTop,
          ])}
          fill={cutting}
        />
      </>
    );
  } else if (['D', 'D-H', 'DEM', 'MD', 'UD'].includes(group)) {
    const tip = group === 'DEM' ? bottom : bottom - Math.min(14, cutWidth * 0.36);
    shape = (
      <>
        {body(neckY)}
        <polygon
          points={polygon([
            xS1,
            neckY,
            xS2,
            neckY,
            xC2,
            cutTop,
            xC2,
            tip,
            center,
            bottom,
            xC1,
            tip,
            xC1,
            cutTop,
          ])}
          fill={cutting}
        />
        {flutes(cutTop + 6, tip, 15)}
      </>
    );
  } else if (group.includes('RHOMBIC') || group.includes('GROOVING')) {
    shape = (
      <>
        <rect x={center - 18} y={top} width="36" height={height - 22} fill={edge} />
        <polygon
          points={
            group.includes('GROOVING')
              ? polygon([
                  center - 19,
                  bottom - 22,
                  center + 19,
                  bottom - 22,
                  center + 19,
                  bottom,
                  center - 19,
                  bottom,
                ])
              : polygon([
                  center - 18,
                  bottom - 22,
                  center + 18,
                  bottom - 22,
                  center + 26,
                  bottom - 8,
                  center,
                  bottom + 4,
                  center - 26,
                  bottom - 8,
                ])
          }
          fill={insert}
        />
        <circle cx={center} cy={bottom - 10} r="3.5" fill={ink} />
      </>
    );
  } else {
    shape = (
      <>
        {body(neckY)}
        <polygon
          points={polygon([xS1, neckY, xS2, neckY, xC2, cutTop, xC2, bottom, xC1, bottom, xC1, cutTop])}
          fill={cutting}
        />
        {flutes(cutTop + 5, bottom, 14, group === 'REM')}
        <line x1={xC1} y1={bottom - 3} x2={xC2} y2={bottom - 3} />
      </>
    );
    if (group === 'CRC' || corner > 0)
      annotation = 'R = ' + text(value.radius, value.corner as string | undefined);
  }
  const dim = (n: number) => (n ? ' = ' + n + ' mm' : ' —');
  return (
    <>
      <figure className={styles.drawing}>
        <svg viewBox="0 0 340 212" role="img" aria-label={'Hình học ' + group}>
          <defs>
            <pattern id={gridId} width="16" height="16" patternUnits="userSpaceOnUse">
              <path d="M 16 0 H 0 V 16" fill="none" stroke="#d8e2e7" />
            </pattern>
          </defs>
          <rect width="340" height="212" fill={'url(#' + gridId + ')'} />
          <line x1={center} y1="10" x2={center} y2={bottom + 14} stroke="#da4c3f" strokeDasharray="8,3,2,3" />
          <g stroke={ink} strokeWidth="1.55">
            {shape}
          </g>
          <g stroke="#003366" fill="none" strokeWidth="1.2">
            <path
              d={[
                'M',
                xS1,
                top,
                'V',
                top - 11,
                'M',
                xS2,
                top,
                'V',
                top - 11,
                'M',
                xS1,
                top - 8,
                'H',
                xS2,
              ].join(' ')}
            />
            <path
              d={[
                'M',
                xC1,
                bottom,
                'V',
                bottom + 14,
                'M',
                xC2,
                bottom,
                'V',
                bottom + 14,
                'M',
                xC1,
                bottom + 10,
                'H',
                xC2,
              ].join(' ')}
            />
            <path
              d={'M32 ' + top + ' V' + bottom + ' M26 ' + top + ' H' + xS1 + ' M26 ' + bottom + ' H' + xC1}
            />
            <path
              stroke="#166534"
              d={
                'M290 ' +
                cutTop +
                ' V' +
                bottom +
                ' M' +
                xC2 +
                ' ' +
                cutTop +
                ' H296 M' +
                xC2 +
                ' ' +
                bottom +
                ' H296'
              }
            />
          </g>
          <g fill="#003366" fontSize="11" fontWeight="bold">
            <text x={center} y="13" textAnchor="middle">
              Ød{dim(shank)}
            </text>
            <text x="5" y={(top + bottom) / 2 + 4}>
              L{length ? '=' + length : ' —'}
            </text>
            <text x="295" y={(cutTop + bottom) / 2 + 4} fill="#166534">
              ℓ{cutLength ? '=' + cutLength : ' —'}
            </text>
            <text x={center} y={bottom + 25} textAnchor="middle">
              ØD{dim(diameter)}
              {annotation ? ' (' + annotation + ')' : ''}
            </text>
          </g>
        </svg>
        <figcaption>Sơ đồ tham khảo · không theo tỷ lệ</figcaption>
      </figure>
      <Definition
        row={{
          diameter: diameter || undefined,
          length: length || undefined,
          cutLength: cutLength || undefined,
          shank: shank || undefined,
          ratio: diameter && cutLength ? (cutLength / diameter).toFixed(2) : undefined,
          corner: value.radius ?? value.corner,
        }}
        fields={[
          ['diameter', 'Đường kính D (mm)'],
          ['length', 'Chiều dài L (mm)'],
          ['cutLength', 'Chiều dài me (mm)'],
          ['shank', 'Đường kính cán (mm)'],
          ['ratio', 'Tỷ lệ ℓ / D'],
          ['corner', 'Góc / bán kính'],
        ]}
      />
      {diameter > 0 && cutLength / diameter > 4 && (
        <div className="feedback warning">
          Tỷ lệ vươn ℓ / D lớn. Kiểm tra độ cứng vững trước khi gia công.
        </div>
      )}
    </>
  );
}
