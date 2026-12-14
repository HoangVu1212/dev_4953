import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundles = await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: {
    lib: {
      entry: fileURLToPath(
        new URL('../src/features/cutting-parameters/calculator-element.ts', import.meta.url),
      ),
      name: 'CncCuttingCalculator',
      formats: ['iife'],
    },
    write: false,
    minify: false,
  },
});
const script = bundles.flatMap(({ output }) => output).find((item) => item.type === 'chunk');
if (!script) throw new Error('Không tạo được mã JavaScript của máy tính CNC.');

const directory = new URL('../public/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(
  new URL('may-tinh-toc-do-cat-cnc.html', directory),
  `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f3f6f9">
  <title>Máy tính tốc độ cắt CNC</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; background: #f3f6f9; color: #162334; font: 1rem/1.5 Inter, "Segoe UI", system-ui, sans-serif; }
    main { max-width: 74rem; margin-inline: auto; padding: clamp(1rem, 4vw, 2.75rem); }
    h1 { margin: 0 0 1.2rem; font-size: clamp(1.5rem, 4vw, 2.4rem); line-height: 1.15; letter-spacing: -0.035em; }
  </style>
</head>
<body>
  <main>
    <h1>MÁY TÍNH TỐC ĐỘ CẮT CNC</h1>
    <cnc-cutting-calculator></cnc-cutting-calculator>
  </main>
  <script>
${script.code.replace(/<\/script/gi, '<\\/script')}
  </script>
</body>
</html>
`,
);
