// 제목 넣은 썸네일(인스타·페북·블로그) 만들기 (2026-12-09~)
// 사용법: node thumb.mjs <장면이름> <저장폴더> <날짜> "<첫 줄(크게)>" "<둘째 줄>" ["<강조 낱말>"]
// 결과: <날짜>-thumb-1080x1080.png(인스타 정사각), -1080x1350(인스타 4:5), -1200x630(페북·링크 미리보기), -966x644(블로그 본문)
// 그림 속 글자는 이 썸네일에서만 씀(기본 주제 그림 wide/square 는 글자 없는 원본으로 남김). 글꼴 Noto Sans KR(OFL, fonts/).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { readFileSync } from 'node:fs';
const [scene, outDir, date, line1, line2, hl = ''] = process.argv.slice(2);
const here = path.dirname(fileURLToPath(import.meta.url));
const font = (w) => readFileSync(path.join(here, 'fonts', `noto-sans-kr-korean-${w}-normal.woff2`)).toString('base64');
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const mark = (t) => (hl && t.includes(hl) ? esc(t).replace(esc(hl), `<em>${esc(hl)}</em>`) : esc(t));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
for (const [w, h, cam] of [[1080, 1080, 'cam'], [1080, 1350, 'tallCam'], [1200, 630, 'wideCam'], [966, 644, 'wideCam']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => console.error(e.message));
  await p.goto('file://' + path.join(here, 'render.html') + `?scene=${scene}&w=${w}&h=${h}&cam=${cam}`);
  await p.waitForFunction(() => window.DONE, null, { timeout: 60000 });
  const bg = (await p.locator('#cv').screenshot({ scale: 'device' })).toString('base64');
  const u = Math.min(w, h * 1.25) / 100; // 글자 크기 단위
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face{font-family:K;font-weight:700;src:url(data:font/woff2;base64,${font(700)}) format('woff2')}
    @font-face{font-family:K;font-weight:900;src:url(data:font/woff2;base64,${font(900)}) format('woff2')}
    html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:K,sans-serif}
    .bg{position:absolute;inset:0;background:url(data:image/png;base64,${bg}) center/cover}
    .shade{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(255,255,255,.55) 0%,rgba(255,255,255,0) 62%)}
    .box{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:${w > h * 1.3 ? 78 : 86}%;box-sizing:border-box;
      background:rgba(255,255,255,.9);border-radius:${u * 3.2}px;padding:${u * 4}px ${u * 4.2}px ${u * 3.6}px;text-align:center;
      box-shadow:0 ${u * 1.2}px ${u * 4}px rgba(27,58,140,.28);border:${u * 0.6}px solid #1b3a8c}
    .l1{font-weight:900;color:#1b3a8c;font-size:${u * 8.4}px;line-height:1.18;letter-spacing:-.055em;word-break:keep-all}
    .l2{margin-top:${u * 2}px;font-weight:700;color:#17213f;font-size:${u * 4.6}px;line-height:1.35;letter-spacing:-.045em;word-break:keep-all}
    em{font-style:normal;background:linear-gradient(transparent 58%,#ffd45c 58%);padding:0 .06em}
    .tag{position:absolute;left:50%;transform:translateX(-50%);bottom:${u * 3}px;background:#1b3a8c;color:#fff;font-weight:700;
      font-size:${u * 3.4}px;padding:${u * 1.1}px ${u * 3}px;border-radius:999px;letter-spacing:-.01em;white-space:nowrap}
  </style></head><body><div class="bg"></div>
  <div class="box"><div class="l1">${mark(line1)}</div><div class="l2">${mark(line2)}</div></div>
  <div class="tag">작은학교.kr</div></body></html>`);
  await p.evaluate(() => document.fonts.ready);
  const f = path.join(outDir, `${date}-thumb-${w}x${h}.png`);
  await p.screenshot({ path: f, scale: 'css' }); console.log(f);
  await p.close();
}
await b.close();
