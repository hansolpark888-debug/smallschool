// node --test tests/collect.test.mjs — 홈페이지 수집기 시험 (가상 홈페이지를 로컬에서 띄움)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectSchoolHomepage, parseRobots, checkUrl, isPrivateAddress, defaultDeps } from '../lib/collect/homepage.ts';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/homepage');
const hits = [];
const server = http.createServer((req, res) => {
  hits.push({ path: req.url, ua: req.headers['user-agent'] });
  if (req.url === '/old') { res.writeHead(301, { location: '/intro.html' }); return res.end(); }
  if (req.url === '/evil') { res.writeHead(302, { location: 'http://169.254.169.254/latest' }); return res.end(); }
  const f = path.join(dir, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!f.startsWith(dir) || !existsSync(f)) { res.writeHead(404); return res.end('no'); }
  const type = f.endsWith('.txt') ? 'text/plain' : f.endsWith('special.html') ? 'text/html' : 'text/html; charset=utf-8';
  res.writeHead(200, { 'content-type': type }); res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const deps = { ...defaultDeps, sleep: async () => {}, now: () => new Date('2026-11-30T00:00:00Z') };
test.after(() => server.close());

test('공개 페이지에서 소개·특색 글을 모으고 robots.txt·외부 링크·로그인은 건너뛴다', async () => {
  const r = await collectSchoolHomepage(BASE + '/', deps, { allowPrivate: true });
  assert.equal(r.ok, true, r.error);
  const paths = r.pages.map((p) => new URL(p.url).pathname);
  assert.deepEqual(paths.slice(0, 2), ['/', '/special.html'], '특색 페이지를 먼저 감');
  assert.ok(paths.includes('/intro.html') && paths.includes('/activity.html'));
  assert.ok(!hits.some((h) => h.path.startsWith('/private')), 'robots.txt 로 막힌 경로를 열면 안 됨');
  assert.ok(!hits.some((h) => h.path.startsWith('/member')), '로그인 페이지를 열면 안 됨');
  assert.ok(hits.every((h) => h.ua.startsWith('IeumBot')), '봇 이름을 밝혀야 함');
  assert.match(r.text, /국악 오케스트라/, 'EUC-KR 페이지 글자 읽기');
  assert.doesNotMatch(r.text, /var x/, '스크립트 제외');
  assert.equal(r.attachments.length, 2, '교육과정 첨부 링크 기록');
  assert.equal(r.pages[0].fetched_at, '2026-11-30T00:00:00.000Z');
});

test('robots.txt 가 전체를 막으면 아무 페이지도 열지 않는다', async () => {
  const fake = { ...deps, fetch: async (u) => new URL(u).pathname === '/robots.txt' ? new Response('User-agent: *\nDisallow: /') : assert.fail('열면 안 됨') };
  const r = await collectSchoolHomepage('https://school.example.kr/', { ...fake, resolve: async () => ['203.0.113.5'] });
  assert.equal(r.ok, false); assert.match(r.error, /robots/);
});

test('robots.txt 규칙 해석 (전용 그룹 우선, 긴 규칙 우선, Allow)', () => {
  const r = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: IeumBot\nDisallow: /board\nAllow: /board/notice\nCrawl-delay: 3');
  assert.equal(r.allows('/intro'), true);
  assert.equal(r.allows('/board/free'), false);
  assert.equal(r.allows('/board/notice/1'), true);
  assert.equal(r.delayMs, 3000);
  assert.equal(parseRobots('User-agent: *\nDisallow: /').allows('/x'), false);
});

test('내부망·로컬 주소와 그쪽으로 가는 리디렉트는 거부한다', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '169.254.169.254', '::1', 'fd00::1']) assert.ok(isPrivateAddress(ip), ip);
  assert.ok(!isPrivateAddress('203.0.113.5'));
  await assert.rejects(checkUrl('http://localhost/', deps), /내부/);
  await assert.rejects(checkUrl('https://evil.example.kr/', { ...deps, resolve: async () => ['10.0.0.8'] }), /내부망/);
  await assert.rejects(checkUrl('file:///etc/passwd', deps), /http/);
  const r = await collectSchoolHomepage(BASE + '/evil', { ...deps }, { allowPrivate: false }).catch((e) => ({ error: e.message }));
  assert.ok(r.error, '로컬 시험 서버 자체도 거부되어야 함');
});
