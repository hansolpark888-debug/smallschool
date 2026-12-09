// 데모 모드 스모크 테스트: npm run build && npm run test:e2e
// (Supabase 환경변수 없이 실행 — 가상 학교·실제 정책, 로그인·저장 꺼짐)
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = process.env.PORT || '3123';
const BASE = `http://localhost:${PORT}`;
const env = { ...process.env, PORT, IEUM_DEMO_DATA: 'sample' };   // 흐름 시험은 가상 예시 학교로
for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'ANTHROPIC_API_KEY']) delete env[k];
const server = spawn('npx', ['next', 'start', '-p', PORT], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let serverLog = ''; server.stdout.on('data', (d) => (serverLog += d)); server.stderr.on('data', (d) => (serverLog += d));
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* 대기 */ } await new Promise((r) => setTimeout(r, 500)); }

let pass = 0; const fails = [];
async function check(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fails.push(name); const st = await page.locator('#r-file-status').textContent({ timeout: 500 }).catch(() => ''); console.log('  ✗ ' + name + '\n    ' + String(e.message).split('\n')[0] + (st ? '\n    상태: ' + st : '')); }
}
const hydrated = (sel) => page.waitForFunction((s) => { const el = document.querySelector(s); return !!el && Object.keys(el).some((k) => k.startsWith('__reactProps')); }, sel);
const ok = (c, m) => { if (!c) throw new Error(m || '조건 불일치'); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
// 파일 이름은 실제 사용처럼 한글로. (경로로 넘기면 이 시험 환경의 로캘 때문에 한글 이름 파일이 빠지는 경우가 있어 내용으로 넘김)
const upload = (name, mimeType, buffer) => ({ name, mimeType, buffer: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer) });

try {
  await check('홈: 데모 안내와 하단 탭 6개', async () => {
    await page.goto(BASE + '/');
    ok(await page.getByText('데모', { exact: false }).first().isVisible(), '데모 안내 없음');
    ok((await page.locator('nav.tabbar a, .tabbar a').count()) === 6, '탭 수');
  });
  await check('홈: 입구 두 개(학교 찾기 /schools, 학교 홍보 /school)', async () => {
    ok((await page.locator('.bridge-side[href="/schools"]').count()) === 1, '학교 찾기 입구');
    ok((await page.locator('.bridge-side[href="/school"]').count()) === 1, '학교 홍보 입구');
  });
  await check('휴대폰 폭 가로 스크롤 없음 (홈·학교·정책)', async () => {
    for (const p of ['/', '/schools', '/support']) {
      await page.goto(BASE + p);
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      ok(w <= 375, `${p} 폭 ${w}`);
    }
  });
  await check('학교 찾기: 10곳, 구례군 1곳', async () => {
    await page.goto(BASE + '/schools');
    await page.waitForSelector('#result-count');
    ok((await page.textContent('#result-count')).includes('10곳'), '전체 수');
    await page.selectOption('#f-area', '전남광주');   // 전국판: 시·도를 먼저 고름(광주·전남은 '전남광주' 하나)
    await page.selectOption('#f-sigungu', '구례군');
    await page.waitForFunction(() => document.querySelector('#result-count')?.textContent?.includes('1곳'));
  });
  await check('지역 링크로 바로 열기 (/schools?sigungu=구례군)', async () => {
    await page.goto(BASE + '/schools?sigungu=' + encodeURIComponent('구례군'));
    await page.waitForFunction(() => document.querySelector('#result-count')?.textContent?.includes('1곳'));
  });
  await check('학교 상세: 가상 표시·공유 주소·지역 정책', async () => {
    await page.goto(BASE + '/schools/sanuldeul');
    ok(await page.getByText('가상', { exact: false }).first().isVisible(), '가상 배지');
    ok((await page.locator('a[href*="/support#policy-gurye"]').count()) > 0, '구례 정책 링크');
    const title = await page.title(); ok(title.includes('산울들'), title);
  });
  await check('정책 링크 → 해당 항목 펼침', async () => {
    await page.locator('a[href*="/support#policy-gurye"]').first().click();
    await page.waitForURL(/support/);
    await page.waitForFunction(() => document.querySelector('details#policy-gurye')?.hasAttribute('open'));
  });
  await check('지원정책: 전국 자료, 시·도 고르기, 공식만 보기, 출처·확인일', async () => {
    const { readFileSync } = await import('node:fs');
    const all = JSON.parse(readFileSync(new URL('../data/policies.json', import.meta.url), 'utf8'));
    await page.goto(BASE + '/support');
    // 처음엔 전국 공통만, '전체 보기'를 누르면 모두 (2026-12-07 점검 나1)
    ok((await page.locator('details.policy').count()) === all.filter((p) => p.area === '전국').length, '전국 공통 수');
    await page.getByRole('button', { name: /전체 \d+건 보기/ }).click();
    ok((await page.locator('details.policy').count()) === all.length, '정책 수');
    // 전북을 고르면 전북 정책 + 전국 공통
    const jb = all.filter((p) => p.area === '전북' || p.area === '전국').length;
    await page.selectOption('#pf-area', '전북');
    await page.waitForFunction((n) => document.querySelectorAll('details.policy').length === n, jb);
    const off = all.filter((p) => (p.area === '전북' || p.area === '전국') && p.status === 'official').length;
    await page.getByLabel('공식 공고·조례로 확인한 것만 보기').check();
    await page.waitForFunction((n) => document.querySelectorAll('details.policy').length === n, off);
    const t = await page.locator('details.policy').first().textContent();
    ok(/확인/.test(t) && /출처/.test(t), '출처·확인일');
  });
  await check('없는 학교 주소 → 404 안내', async () => {
    const r = await page.goto(BASE + '/schools/no-such');
    ok(r.status() === 404, String(r.status()));
  });
  await check('관심학교 추가 → 관심학교 화면에 표시 → 새로고침 후 유지', async () => {
    await page.goto(BASE + '/schools/garam');
    await page.locator('[data-fav="garam"]').first().click();
    await page.goto(BASE + '/favorites');
    await page.getByText('가람초등학교').first().waitFor();
    await page.reload();
    await page.getByText('가람초등학교').first().waitFor();
  });
  await check('담당자 화면: 데모 모드라 로그인·제출 꺼짐 안내', async () => {
    await page.goto(BASE + '/school');
    ok(await page.getByText('데모 모드').first().isVisible());
  });
  await check('관리자 화면: 데모 모드 안내', async () => {
    await page.goto(BASE + '/admin');
    ok(await page.getByText('데모 모드에서는 관리자 화면', { exact: false }).isVisible());
  });

  const txt = upload('교육과정.txt', 'text/plain', [
    '우리 학교는 생태환경 교육을 중점으로 운영합니다. 학교 숲과 텃밭에서 생태 관찰을 합니다.',
    '생태 체험과 환경 동아리, 기후 행동 프로젝트를 학년별로 운영합니다.',
    '문화예술 교육으로 국악 오케스트라와 연극 수업을 운영합니다. 예술 강사와 함께 합니다.',
    '방과후 돌봄교실을 저녁 7시까지 운영합니다.',
    '담당 교사 연락처 010-1234-5678 로 문의 바랍니다.',
    '1인 1악기 국악 오케스트라 활동은 전교생이 참여합니다.'
  ].join('\n'));
  await check('교육과정 TXT 분석 → 분야 제안(단어 분석), 휴대전화 줄은 근거에서 제외', async () => {
    await page.goto(BASE + '/school/register'); await hydrated('#r-analyze');
    await page.setInputFiles('#r-file', txt);
    await page.click('#r-analyze');
    await page.waitForFunction(() => /분석 완료|못|없|실패|먼저/.test(document.querySelector('#r-file-status')?.textContent || ''), null, { timeout: 15000 });
    const st = await page.textContent('#r-file-status'); ok(st.includes('분석 완료'), st);
    const body = await page.textContent('main');
    ok(body.includes('단어 분석'), '방식 표시');
    ok(body.includes('생태환경'), '생태환경 제안');
    ok(!body.includes('010-1234-5678'), '휴대전화 노출');
    ok((await page.locator('#apply-intro').count()) === 0, '단어 분석으로 소개 초안을 만들지 않음');
  });
  await check('교육과정 PDF 분석 (pdf.js 워커 로컬 제공)', async () => {
    const p2 = await ctx.newPage();
    await p2.setContent(`<html><body style="font-family:sans-serif"><p>${'생태환경 교육 학교 숲 생태 관찰 환경 동아리 기후 행동. '.repeat(6)}</p><p>국악 오케스트라 예술 연극 문화예술 수업.</p></body></html>`);
    const pdf = upload('교육과정.pdf', 'application/pdf', await p2.pdf()); await p2.close();
    await page.goto(BASE + '/school/register'); await hydrated('#r-analyze');
    await page.setInputFiles('#r-file', pdf);
    await page.click('#r-analyze');
    await page.waitForFunction(() => /분석 완료|못|없|실패|먼저/.test(document.querySelector('#r-file-status')?.textContent || ''), null, { timeout: 20000 });
    const st = await page.textContent('#r-file-status'); ok(st.includes('분석 완료'), st);
    ok((await page.textContent('main')).includes('생태환경'));
  });
  await check('HWP 업로드 → PDF로 저장 안내', async () => {
    await page.goto(BASE + '/school/register'); await hydrated('#r-analyze');
    await page.setInputFiles('#r-file', upload('교육과정.hwp', 'application/octet-stream', 'x'));
    await page.click('#r-analyze');
    await page.waitForFunction(() => (document.querySelector('#r-file-status')?.textContent || '').includes('PDF로 저장'));
  });
  await check('데모 모드 제출 → 저장 안 됨 안내', async () => {
    await page.goto(BASE + '/school/fix/garam');
    await page.locator('button[type="submit"]').click();
    ok(await page.getByText('데모 모드', { exact: false }).first().isVisible());
  });
  await check('홈페이지 자동 초안 체험(데모): 가상 예시라고 밝히고 출처·수집일 표시', async () => {
    await page.goto(BASE + '/school/fix/garam'); await hydrated('#load-auto');
    await page.click('#load-auto');
    await page.waitForFunction(() => (document.querySelector('#r-file-status')?.textContent || '').includes('불러왔습니다'));
    const t = await page.textContent('.analysis');
    ok(t.includes('데모') && t.includes('가상 예시'), '데모 표시');
    ok(t.includes('example.org') || (await page.locator('.analysis a[href*="example.org"]').count()) > 0, '출처');
    ok(t.includes('생태환경'), '분야 제안');
  });
  await check('나의 조건 화면 열림', async () => {
    await page.goto(BASE + '/prefs');
    ok((await page.locator('main').textContent()).length > 50);
  });
  await check('다크 모드에서 글자·배경 대비', async () => {
    const dark = await browser.newContext({ colorScheme: 'dark', viewport: { width: 375, height: 800 } });
    const p = await dark.newPage(); await p.goto(BASE + '/');
    const [fg, bg] = await p.evaluate(() => { const s = getComputedStyle(document.body); return [s.color, s.backgroundColor]; });
    const lum = (c) => { const [r, g, b] = c.match(/\d+/g).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    ok(ratio >= 7, '대비 ' + ratio.toFixed(1)); await dark.close();
  });
  await check('페이지 스크립트 오류 없음', async () => { ok(!errors.length, errors.join(' | ')); });
} finally {
  await browser.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill(); }
}
console.log(`\n${pass}개 통과, ${fails.length}개 실패`);
if (fails.length) { console.log(serverLog.slice(-2000)); process.exit(1); }
