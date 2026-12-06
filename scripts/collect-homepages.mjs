#!/usr/bin/env node
/*
 * 학교 홈페이지 공개 글을 읽어 "특색 교육 분야" 초안을 만듭니다.
 *
 *   node scripts/collect-homepages.mjs [--in data/real-schools.json] [--out data/homepage-tags.json]
 *        [--only non-jne|jne|<주소 일부>] [--limit 20] [--resume] [--concurrency 4]
 *
 * 지키는 규칙 (lib/collect/homepage.ts 와 같은 원칙)
 *  - 공개 페이지만 읽습니다. 주소에 login/member/write 등이 있으면 열지 않습니다.
 *  - robots.txt 를 먼저 읽고 막힌 경로는 열지 않습니다. robots.txt 가 없거나(404) 응답이 없으면 "규칙 없음"으로 봅니다.
 *  - 학교 하나당 최대 6쪽, 요청 사이 최소 1초(robots 의 Crawl-delay 가 더 길면 그만큼).
 *  - 학교 홈페이지 사이트 안에서만 이동합니다.
 *  - 원문은 저장하지 않습니다. 분야별 낱말 횟수, 근거 문장 1개, 출처 주소·수집 시각만 남깁니다.
 *  - 휴대전화·이메일이 들어간 줄은 버립니다.
 *
 * 분석 방식: lib/curriculum/lexicon.json 낱말 사전으로 횟수를 셉니다(AI 아님).
 *  - 모든 쪽에 되풀이되는 메뉴 글자와 12자 미만 짧은 줄은 빼고 셉니다(메뉴 이름 "방과후학교" 등이 점수를 부풀리지 않도록).
 *  - 분야 낱말이 MIN_HITS 회 이상, 근거 문장이 있을 때만 분야 초안으로 붙입니다.
 *  - 결과는 "자동 작성 초안"입니다. 학교 확인 전까지 화면에 그렇게 표시합니다.
 *
 * 내려받기는 curl 을 씁니다(macOS·Windows 10 이상·리눅스에 기본 포함, 회사·클라우드 프록시 설정도 그대로 따름).
 */
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const LEXICON = JSON.parse(readFileSync(join(HERE, '../lib/curriculum/lexicon.json'), 'utf8'));
export const USER_AGENT = 'IeumBot/0.1 (small-school directory; respects robots.txt)';
const BOT_TOKEN = 'ieumbot';
const MAX_PAGES = 6, TIMEOUT_S = 15, MIN_DELAY_MS = 1000, MAX_DELAY_MS = 10000, MIN_HITS = 3, MAX_BYTES = 2 * 1024 * 1024;
const LINK_CUES = [[/특색|중점|역점|브랜드/, 6], [/교육과정|교육 과정/, 5], [/교육활동|교육 활동|특기적성|방과후|돌봄|혁신학교|추진 과제|프로그램 소개|유학/, 4], [/학교\s*소개|학교\s*안내|학교\s*현황|교육\s*목표|교육\s*방향|교육\s*비전/, 3], [/인사말/, 1]];
const SKIP_HREF = /login|logout|member|join|write|regist|signup|admin|mypage|search|survey|vote|\.(hwp|hwpx|docx?|xlsx?|pdf|zip|jpg|jpeg|png|gif|mp4)(\?|$)/i;
const PERSONAL_RE = /01[016789][-\s)]?\d{3,4}[-\s]?\d{4}|[\w.+-]+@[\w-]+\.[\w.]+/;
const HTTPS_ONLY = process.argv.includes('--https-only') || !!process.env.HTTPS_PROXY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- 내려받기 ---------- */
let TMP, SEQ = 0;
export function curlGet(url) {
  TMP ||= mkdtempSync(join(tmpdir(), 'ieum-hp-'));
  const file = join(TMP, 'page-' + (++SEQ));
  return new Promise((resolve) => {
    execFile('curl', ['-sS', '-L', '--max-redirs', '4', '-m', String(TIMEOUT_S), '--max-filesize', String(MAX_BYTES), '-A', USER_AGENT,
      '-H', 'Accept: text/html,application/xhtml+xml', '-o', file, '-w', '%{http_code}\t%{content_type}\t%{url_effective}', url],
    { timeout: (TIMEOUT_S + 5) * 1000 }, (err, stdout) => {
      const [code, type, finalUrl] = String(stdout || '').split('\t');
      let buf = Buffer.alloc(0);
      try { buf = readFileSync(file); rmSync(file); } catch { /* 없음 */ }
      resolve({ status: Number(code) || 0, type: type || '', url: finalUrl || url, buf, error: err ? String(err.message).split('\n').pop().slice(0, 120) : '' });
    });
  });
}
export function decode(buf, type) {
  const head = buf.subarray(0, 4096).toString('latin1');
  let cs = (type.match(/charset=([\w-]+)/i)?.[1] || head.match(/charset=["']?([\w-]+)/i)?.[1] || 'utf-8').toLowerCase();
  if (cs === 'ks_c_5601-1987' || cs === 'euc_kr' || cs === 'cp949') cs = 'euc-kr';
  try { return new TextDecoder(cs).decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}

/* ---------- robots.txt ---------- */
export function parseRobots(txt) {
  const groups = []; let cur = null, lastAgent = false;
  for (const line of String(txt).split(/\r?\n/)) {
    const m = line.replace(/#.*/, '').trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!cur || !lastAgent) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastAgent = true; continue; }
    lastAgent = false; if (!cur) continue;
    if (k === 'disallow' && v) cur.rules.push({ allow: false, path: v });
    else if (k === 'allow' && v) cur.rules.push({ allow: true, path: v });
    else if (k === 'crawl-delay' && !Number.isNaN(Number(v))) cur.delay = Number(v) * 1000;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && BOT_TOKEN.includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  const rules = chosen.flatMap((g) => g.rules);
  const toRe = (p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
  return {
    delayMs: Math.min(Math.max(MIN_DELAY_MS, ...chosen.map((g) => g.delay || 0)), MAX_DELAY_MS),
    allows(path) { let best = null; for (const r of rules) if (toRe(r.path).test(path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { allow: r.allow, len: r.path.length }; return best ? best.allow : true; }
  };
}

/* ---------- HTML → 글자 ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·' };
const decodeEntities = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : all; }
  return ENT[e.toLowerCase()] ?? all;
});
export function htmlToLines(html) {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim());
  // 교육청 공통 팝업(작은학교영화제·독서인문학교 모집 등)은 학교 고유 내용이 아니므로 뺍니다.
  html = html.replace(/<div[^>]*(?:id=["']popup|class=["'][^"']*(?:popupCookie|popupAll|popClick|layer_?pop))[\s\S]{0,6000}?(?:전체 닫음|하루동안 닫음|일주일간 닫음|오늘 하루|닫기)[\s\S]*?<\/div>/gi, ' ');
  let body = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|iframe|template|head|select)[\s\S]*?<\/\1>/gi, ' ').replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, ' ');
  body = body.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/td|\/th|\/section|\/article|\/a)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
  const lines = decodeEntities(body).split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter((l) => l.length > 1);
  return { title, lines };
}
export function extractLinks(html, base) {
  const out = [];
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = decodeEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    try { const u = new URL(decodeEntities(m[1]), base); if (u.protocol.startsWith('http')) out.push({ url: u, label }); } catch { /* 무시 */ }
  }
  return out;
}
const scoreLink = (label, href = '') => { const s = LINK_CUES.reduce((a, [re, w]) => (re.test(label) ? Math.max(a, w) : a), 0); return s && /cntntsView|page\.php|sub\/page/.test(href) ? s + 1 : s && /selectNttList|board\.php/.test(href) ? s - 1 : s; };

/* ---------- 낱말 분석 ---------- */
function countOcc(hay, word) {
  if (/^[A-Za-z]+$/.test(word)) return (hay.match(new RegExp(`(^|[^A-Za-z])${word}(?![A-Za-z])`, 'g')) || []).length;
  let n = 0, i = 0; while ((i = hay.indexOf(word, i)) >= 0) { n++; i += word.length; } return n;
}
/** pages: [{url, lines}] → 분야 초안. 여러 쪽에 되풀이되는 줄(메뉴)·짧은 줄·개인정보 줄은 뺍니다. */
export function analyzePages(pages) {
  const freq = new Map();
  for (const p of pages) for (const l of new Set(p.lines)) freq.set(l, (freq.get(l) || 0) + 1);
  const repeated = (l) => pages.length >= 2 && freq.get(l) >= 2;
  const content = pages.map((p) => ({ url: p.url, lines: p.lines.filter((l) => l.length >= 12 && l.length <= 300 && !repeated(l) && !PERSONAL_RE.test(l)) }));
  const tags = [];
  for (const [tag, words] of Object.entries(LEXICON)) {
    let score = 0, best = null;
    for (const p of content) for (const l of p.lines) {
      const c = words.reduce((a, w) => a + countOcc(l, w), 0);
      if (!c) continue;
      score += c;
      if (!best || c > best.c || (c === best.c && l.length > best.l.length)) best = { c, l, url: p.url };
    }
    if (score >= MIN_HITS && best) tags.push({ tag, score, evidence: best.l.length > 140 ? best.l.slice(0, 140) + '…' : best.l, url: best.url });
  }
  tags.sort((a, b) => b.score - a.score);
  const seen = new Set(); const highlights = [];
  for (const p of content) for (const l of p.lines) {
    if (highlights.length >= 3) break;
    if (/특색|중점|역점|브랜드|대표/.test(l) && l.length >= 15 && !seen.has(l.slice(0, 30))) { seen.add(l.slice(0, 30)); highlights.push({ text: l.length > 140 ? l.slice(0, 140) + '…' : l, url: p.url }); }
  }
  return { tags, highlights };
}

/* ---------- 학교 한 곳 ---------- */
const sameSite = (a, b) => a.replace(/^www\./, '') === b.replace(/^www\./, '');
export async function collectOne(homepage, { get: rawGet = curlGet, wait = sleep, now = () => new Date() } = {}) {
  // 일시적인 502·시간 초과는 3초 쉬고 한 번만 다시 시도합니다.
  const get = async (u) => { const r = await rawGet(u); if (r.status === 0 || r.status >= 500) { await wait(3000); return rawGet(u); } return r; };
  const out = { status: 'error', collected_at: now().toISOString(), pages: [], tags: [], highlights: [], error: '' };
  let start;
  try { start = new URL(/^https?:\/\//i.test(homepage) ? homepage : 'https://' + homepage); } catch { return { ...out, error: '주소 형식 오류' }; }
  // https 를 먼저 시도하고, 연결이 안 되면 http 로 한 번 더 시도합니다(클라우드 프록시는 https 만 되므로 --https-only).
  start.protocol = 'https:';
  let first = await get(start.href);
  if (!first.status && !HTTPS_ONLY) { start.protocol = 'http:'; await wait(MIN_DELAY_MS); first = await get(start.href); }
  const PROTO = new URL(first.url || start.href).protocol;
  if (!first.status) return { ...out, error: `접속 실패 (${first.error || '응답 없음'})` };
  if (first.status >= 400) return { ...out, error: `응답 ${first.status}` };
  // 첫 화면이 <meta refresh> 나 location.href 로 본 화면(main.php 등)에 넘기는 경우 따라갑니다(같은 사이트만, 2번까지).
  for (let hop = 0; hop < 3 && first.buf.length < 4000; hop++) {
    const h = decode(first.buf, first.type);
    const m = h.match(/http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url=([^"'>\s]+)/i) || h.match(/(?:location\.href|location\.replace\(|location)\s*=?\s*\(?["']([^"']+)["']/i);
    if (!m) break;
    let next; try { next = new URL(m[1], first.url); } catch { break; }
    // 학교 주소가 전남광주 통합 주소(○○.jge.es.kr)로 옮겨 간 경우도 따라갑니다.
    if (!sameSite(next.hostname, new URL(first.url).hostname) && !/\.jge\.es\.kr$/.test(next.hostname)) break;
    next.protocol = PROTO;
    await wait(MIN_DELAY_MS);
    const r = await get(next.href);
    if (r.status !== 200) break;
    first = r;
  }
  const site = new URL(first.url); // 주소가 옮겨 간 경우(리디렉트) 새 주소를 기준으로
  await wait(MIN_DELAY_MS);
  const rb = await get(new URL('/robots.txt', site).href);
  if (rb.status === 0 || rb.status >= 500) return { ...out, error: 'robots.txt 를 확인할 수 없어 읽지 않음(나중에 다시)' };
  const robots = rb.status === 200 && !/html/i.test(rb.type) ? parseRobots(decode(rb.buf, rb.type)) : parseRobots('');
  if (!robots.allows(site.pathname)) return { ...out, status: 'robots', error: 'robots.txt 가 수집을 허용하지 않음' };

  const pages = []; const seen = new Set(); const queue = [];
  const visit = (res, url) => {
    const html = decode(res.buf, res.type);
    const { title, lines } = htmlToLines(html);
    pages.push({ url, title, lines });
    for (const l of extractLinks(html, new URL(url))) {
      if (!sameSite(l.url.hostname, site.hostname)) continue;
      if (SKIP_HREF.test(l.url.pathname + l.url.search)) continue;
      const s = scoreLink(l.label, l.url.href); if (s > 0) queue.push({ url: l.url, score: s, label: l.label });
    }
  };
  seen.add(site.pathname + site.search);
  if (/html/i.test(first.type) || !first.type) visit(first, site.href);
  while (queue.length && pages.length < MAX_PAGES) {
    queue.sort((a, b) => b.score - a.score);
    const { url } = queue.shift(); url.protocol = PROTO;
    const key = url.pathname + url.search; if (seen.has(key)) continue; seen.add(key);
    if (!robots.allows(key)) continue;
    await wait(robots.delayMs);
    const r = await get(url.href);
    if (r.status === 200 && (/html/i.test(r.type) || !r.type) && sameSite(new URL(r.url).hostname, site.hostname)) visit(r, r.url);
  }
  const { tags, highlights } = analyzePages(pages);
  const chars = pages.reduce((a, p) => a + p.lines.join('').length, 0);
  return { ...out, status: chars >= 50 ? 'ok' : 'empty', site: site.origin, pages: pages.map((p) => ({ url: p.url, title: p.title.slice(0, 60) })), tags, highlights, error: chars >= 50 ? '' : '읽을 글이 거의 없음' };
}

/* ---------- 실행 ---------- */
const isMain = process.argv[1] && process.argv[1].endsWith('collect-homepages.mjs');
if (isMain) {
  const argv = process.argv.slice(2); const arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
  const inFile = arg('in', join(HERE, '../data/real-schools.json'));
  const outFile = arg('out', join(HERE, '../data/homepage-tags.json'));
  const only = arg('only', ''); const limit = Number(arg('limit', 0)) || Infinity;
  const data = JSON.parse(readFileSync(inFile, 'utf8'));
  const prev = arg('resume', false) && existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : null;
  const done = new Map((prev?.schools || []).filter((s) => s.status === 'ok' || s.status === 'robots' || s.status === 'empty').map((s) => [s.id, s]));
  let targets = data.schools.filter((s) => s.website);
  if (only === 'non-jne') targets = targets.filter((s) => !/\.jne\.kr/.test(s.website));
  else if (only === 'jne') targets = targets.filter((s) => /\.jne\.kr/.test(s.website));
  else if (only) targets = targets.filter((s) => s.website.includes(only));
  targets = targets.slice(0, limit);
  const results = [...done.values()];
  // 서로 다른 학교(사이트)는 동시에 최대 4곳까지 읽습니다. 한 사이트 안에서는 요청 사이 1초 이상 쉽니다.
  const conc = Math.max(1, Math.min(4, Number(arg('concurrency', 2)) || 2));
  const todo = targets.filter((s) => !done.has(s.id)); let i = targets.length - todo.length;
  const save = () => writeFileSync(outFile, JSON.stringify({ meta: { method: '학교 홈페이지 공개 글 낱말 분석 (scripts/collect-homepages.mjs)', min_hits: MIN_HITS, updated_at: new Date().toISOString() }, schools: results }, null, 1));
  await Promise.all(Array.from({ length: conc }, async () => {
    while (todo.length) {
      const s = todo.shift();
      const r = await collectOne(s.website);
      results.push({ id: s.id, name: s.name, homepage: s.website, ...r });
      console.log(`[${++i}/${targets.length}] ${s.name} ${r.status} ${r.tags.map((t) => t.tag + t.score).join(',') || r.error}`);
      save();
    }
  }));
  const ok = results.filter((r) => r.status === 'ok').length;
  console.log(`끝: 읽음 ${ok}곳 / 시도 ${results.length}곳 → ${outFile}`);
  if (TMP) rmSync(TMP, { recursive: true, force: true });
}
