// 인스타그램 카드뉴스(1080×1350, 여러 장) 만들기 (2026-12-09~)
// 사용법: cd /tmp && node /mnt/project-files/blog/art/cardnews.mjs <spec.json> <저장폴더>
// spec: { "date": "YYYY-MM-DD", "slides": [ ... ] }  slide 종류:
//   { "type":"cover", "img":"<썸네일 1080x1350 경로>" }                  ← 1장: thumb.mjs 결과 그대로
//   { "type":"text", "kicker":"작은 글", "title":"큰 글(\n 줄바꿈)", "body":["줄", ...], "img":"<주제 그림 경로(선택)>", "hl":"강조어" }
//   { "type":"school", "no":1, "name":"강림초등학교", "region":"강원 횡성", "students":17, "title":"한 줄 제목", "points":["사실", ...] }
//   { "type":"end", "title":"...", "body":["..."], "cta":"프로필 링크에서 작은학교.kr" }
// 결과: <저장폴더>/<날짜>-card-01.png … (모두 1080×1350). 글꼴 Noto Sans KR(fonts/), 자간 좁게. 사실은 초안·material 에 있는 것만.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { readFileSync, mkdirSync } from 'node:fs';
const [specPath, outDir] = process.argv.slice(2);
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const here = path.dirname(fileURLToPath(import.meta.url));
const font = (w) => readFileSync(path.join(here, 'fonts', `noto-sans-kr-korean-${w}-normal.woff2`)).toString('base64');
const img = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const mark = (t, hl) => { let s = esc(t).replace(/\n/g, '<br>'); if (hl) s = s.split(esc(hl)).join(`<em>${esc(hl)}</em>`); return s; };
const N = spec.slides.length;
const CSS = `@font-face{font-family:K;font-weight:700;src:url(data:font/woff2;base64,${font(700)}) format('woff2')}
@font-face{font-family:K;font-weight:900;src:url(data:font/woff2;base64,${font(900)}) format('woff2')}
*{box-sizing:border-box}html,body{margin:0;width:1080px;height:1350px;overflow:hidden;font-family:K,sans-serif;color:#17213f;letter-spacing:-.045em;word-break:keep-all}
.pg{position:absolute;inset:0;background:#fffaf0}
em{font-style:normal;background:linear-gradient(transparent 58%,#ffd45c 58%);padding:0 .05em}
.top{position:absolute;left:80px;right:80px;top:70px;display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:30px;color:#1b3a8c}
.num{background:#1b3a8c;color:#fff;border-radius:999px;padding:8px 22px;font-size:26px;letter-spacing:0}
.foot{position:absolute;left:0;right:0;bottom:60px;text-align:center;font-weight:700;font-size:28px;color:#1b3a8c;letter-spacing:-.02em}
.kick{font-weight:700;font-size:38px;color:#1b3a8c}
.title{font-weight:900;font-size:84px;line-height:1.16;color:#1b3a8c;letter-spacing:-.06em}
.body{font-weight:700;font-size:44px;line-height:1.5}
.pic{position:absolute;left:80px;right:80px;bottom:130px;height:440px;border-radius:40px;background-size:cover;background-position:center;border:6px solid #1b3a8c}
.badge{display:inline-block;background:#ffd45c;color:#1b3a8c;font-weight:900;font-size:36px;border-radius:999px;padding:10px 28px;letter-spacing:-.03em}
.big{font-weight:900;font-size:136px;line-height:1;color:#1b3a8c;letter-spacing:-.06em}
.pt{display:flex;gap:24px;align-items:flex-start;font-weight:700;font-size:43px;line-height:1.4;margin-top:30px}
.pt b{flex:none;width:46px;height:46px;border-radius:50%;background:#1b3a8c;color:#fff;font-size:26px;display:flex;align-items:center;justify-content:center;margin-top:6px;letter-spacing:0}
.tip{margin-top:54px;background:#eef3ff;border-radius:28px;padding:30px 36px;font-weight:700;font-size:38px;color:#1b3a8c;text-align:center}
.cta{display:inline-block;background:#1b3a8c;color:#fff;font-weight:900;font-size:46px;border-radius:999px;padding:26px 54px;letter-spacing:-.04em}`;
const top = (i) => `<div class="top"><span>작은학교 이음</span><span class="num">${i + 1}/${N}</span></div>`;
const foot = `<div class="foot">작은학교.kr</div>`;
function html(s, i) {
  if (s.type === 'cover') return `<div class="pg" style="background:url(${img(s.img)}) center/cover"></div>`;
  if (s.type === 'text') return `<div class="pg">${top(i)}<div style="position:absolute;left:80px;right:80px;top:200px">
    ${s.kicker ? `<div class="kick">${esc(s.kicker)}</div>` : ''}<div class="title" style="margin-top:24px">${mark(s.title, s.hl)}</div>
    <div class="body" style="margin-top:40px">${(s.body || []).map((b) => mark(b, s.hl)).join('<br>')}</div></div>
    ${s.img ? `<div class="pic" style="background-image:url(${img(s.img)})"></div>` : ''}${foot}</div>`;
  if (s.type === 'school') return `<div class="pg">${top(i)}<div style="position:absolute;left:80px;right:80px;top:165px">
    <span class="badge">${String(s.no).padStart(2, '0')} · ${esc(s.region)}</span>
    <div class="title" style="margin-top:34px;font-size:96px">${esc(s.name)}</div>
    <div style="margin-top:26px;display:flex;align-items:baseline;gap:18px"><span class="body" style="font-size:40px">전교생</span><span class="big">${esc(s.students)}</span><span class="title" style="font-size:64px">명</span><span class="body" style="font-size:30px;color:#5a6488">(2026 공시)</span></div>
    <div class="title" style="font-size:58px;margin-top:44px;line-height:1.26;color:#17213f">${mark(s.title, s.hl)}</div>
    <div style="margin-top:20px">${(s.points || []).map((p, k) => `<div class="pt"><b>${k + 1}</b><span>${esc(p)}</span></div>`).join('')}</div>
    <div class="tip">👉 작은학교.kr 에서 '${esc(s.name.replace(/등학교$/, ''))}' 검색</div></div>${foot}</div>`;
  if (s.type === 'end') return `<div class="pg" style="background:#1b3a8c;color:#fff"><div style="position:absolute;left:80px;right:80px;top:250px;text-align:center">
    <div class="title" style="color:#fff">${mark(s.title, s.hl).replace(/<em>/g, '<em style="color:#1b3a8c;background:#ffd45c;border-radius:12px;padding:0 .12em">')}</div>
    <div class="body" style="margin-top:50px;color:#fff">${(s.body || []).map((b) => esc(b)).join('<br>')}</div>
    <div style="margin-top:70px"><span class="cta" style="background:#ffd45c;color:#1b3a8c">${esc(s.cta || '프로필 링크에서 작은학교.kr')}</span></div></div>
    <div class="foot" style="color:#ffd45c">작은학교 이음 · 작은학교.kr</div></div>`;
  throw new Error('slide type? ' + s.type);
}
mkdirSync(outDir, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
for (const [i, s] of spec.slides.entries()) {
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html(s, i)}</body></html>`);
  await p.evaluate(() => document.fonts.ready);
  const f = path.join(outDir, `${spec.date}-card-${String(i + 1).padStart(2, '0')}.png`);
  await p.screenshot({ path: f }); console.log(f);
}
await b.close();
