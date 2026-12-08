// 사용법: node scripts/blog/art/render.mjs <장면이름> <저장폴더> <날짜>
// 결과: <날짜>-wide.png(966x644), <날짜>-square.png(966x966) — 2배로 그려서 줄여 저장(계단 현상 없음)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const [scene, outDir, date] = process.argv.slice(2);
const here = path.dirname(fileURLToPath(import.meta.url));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
for (const [name, w, h, cam] of [['wide', 966, 644, 'wideCam'], ['square', 966, 966, 'cam']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => console.error(e.message));
  await p.goto('file://' + path.join(here, 'render.html') + `?scene=${scene}&w=${w}&h=${h}&cam=${cam}`);
  await p.waitForFunction(() => window.DONE, null, { timeout: 60000 });
  const f = path.join(outDir, `${date}-${name}.png`);
  await p.locator('#cv').screenshot({ path: f, scale: 'css' }); console.log(f);
}
await b.close();
