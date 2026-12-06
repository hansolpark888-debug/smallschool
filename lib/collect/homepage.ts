// 학교 홈페이지의 공개 페이지에서 "학교 소개·특색 교육과정" 글을 모읍니다. (서버 전용)
// 지키는 규칙
//  - 공개 페이지만: 로그인·게시판 글쓰기 등은 열지 않고, 주소에 login/member/write 등이 있으면 건너뜀
//  - robots.txt 를 먼저 읽고 막힌 경로는 열지 않음 (Crawl-delay 도 지킴, 최대 10초)
//  - 학교 하나당 최대 6쪽, 요청 사이 최소 1초, 한 쪽 2MB·10초 제한
//  - 같은 사이트 안에서만 이동, 사설망·로컬 주소 거부(SSRF 방지)
//  - 원문 전체는 저장하지 않음: 분석용 글자만 메모리에서 쓰고, 출처 URL·제목·수집 시각만 남김
// 이 파일은 다른 앱 모듈을 가져오지 않습니다(단위 시험에서 바로 불러 쓰기 위해).

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export const USER_AGENT = 'IeumBot/0.1 (small-school directory; respects robots.txt)';
export const BOT_TOKEN = 'ieumbot';
const MAX_PAGES = 6;
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MIN_DELAY_MS = 1000;
const MAX_DELAY_MS = 10_000;

/** 학교 소개·특색 교육과정이 있을 법한 링크 글자 (점수 높을수록 먼저) */
export const LINK_CUES: [RegExp, number][] = [
  [/특색|중점|역점|브랜드/, 6],
  [/교육과정|교육 과정/, 5],
  [/교육활동|교육 활동|특기적성|방과후|돌봄/, 4],
  [/학교\s*소개|학교\s*안내|학교\s*현황|학교\s*연혁|교육\s*목표|교육\s*비전|학교\s*상징/, 3],
  [/교장|인사말/, 1]
];
const SKIP_HREF = /login|logout|member|join|write|regist|signup|admin|mypage|search|\.(hwp|hwpx|docx?|xlsx?|zip|jpg|jpeg|png|gif|mp4)(\?|$)/i;

export interface CollectedPage { url: string; title: string; fetched_at: string; chars: number }
export interface CollectResult {
  ok: boolean;
  pages: CollectedPage[];
  text: string;                       // 분석용 글자 (저장하지 않음)
  attachments: { url: string; label: string }[];   // 교육과정 첨부(PDF·HWP) 링크 — 아직 자동 분석 안 함
  skipped: { url: string; reason: string }[];
  error?: string;
}

export interface Deps {
  fetch: typeof fetch;
  resolve: (host: string) => Promise<string[]>;
  sleep: (ms: number) => Promise<void>;
  now: () => Date;
}
export const defaultDeps: Deps = {
  fetch: (...a) => fetch(...a),
  resolve: async (host) => (await lookup(host, { all: true })).map((r) => r.address),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => new Date()
};

/* ---------- 주소 안전 검사 ---------- */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:');
}

export async function checkUrl(raw: string, deps: Deps, opts: { allowPrivate?: boolean } = {}): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error('주소 형식이 올바르지 않습니다.'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('http(s) 주소만 열 수 있습니다.');
  if (u.username || u.password) throw new Error('계정 정보가 든 주소는 열지 않습니다.');
  if (u.port && !['80', '443'].includes(u.port) && !opts.allowPrivate) throw new Error('표준 포트가 아닌 주소는 열지 않습니다.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!opts.allowPrivate) {
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('내부 주소는 열지 않습니다.');
    const ips = isIP(host) ? [host] : await deps.resolve(host);
    if (!ips.length || ips.some(isPrivateAddress)) throw new Error('내부망 주소로 연결되는 사이트는 열지 않습니다.');
  }
  return u;
}

/* ---------- robots.txt ---------- */
export interface Robots { allows: (path: string) => boolean; delayMs: number }
export function parseRobots(txt: string, token = BOT_TOKEN): Robots {
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[]; delay?: number };
  const groups: Group[] = []; let cur: Group | null = null; let lastWasAgent = false;
  for (const line of txt.split(/\r?\n/)) {
    const m = line.replace(/#.*/, '').trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase()); lastWasAgent = true; continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'disallow' && val) cur.rules.push({ allow: false, path: val });
    else if (key === 'allow' && val) cur.rules.push({ allow: true, path: val });
    else if (key === 'crawl-delay' && !Number.isNaN(Number(val))) cur.delay = Number(val) * 1000;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  const rules = chosen.flatMap((g) => g.rules);
  const delay = Math.max(MIN_DELAY_MS, ...chosen.map((g) => g.delay || 0));
  const toRe = (p: string) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
  return {
    delayMs: Math.min(delay, MAX_DELAY_MS),
    allows(path: string) {
      let best: { allow: boolean; len: number } | null = null;
      for (const r of rules) {
        if (toRe(r.path).test(path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { allow: r.allow, len: r.path.length };
      }
      return best ? best.allow : true;
    }
  };
}

/* ---------- HTML → 글자 ---------- */
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·' };
export function decodeEntities(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : all; }
    return ENT[e.toLowerCase()] ?? all;
  });
}
export function htmlToText(html: string): { title: string; text: string } {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim());
  let body = html.replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe|template|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, ' ');
  body = body.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/td|\/th|\/section|\/article)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
  const text = decodeEntities(body).split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter((l) => l.length > 1).join('\n');
  return { title, text };
}
export function extractLinks(html: string, base: URL): { url: URL; label: string }[] {
  const out: { url: URL; label: string }[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = decodeEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    try { const u = new URL(decodeEntities(m[1]), base); if (u.protocol.startsWith('http')) out.push({ url: u, label }); } catch { /* 잘못된 링크 무시 */ }
  }
  return out;
}
export function scoreLink(label: string, href: string) {
  let s = 0;
  for (const [re, w] of LINK_CUES) if (re.test(label)) s = Math.max(s, w);
  return s;
}

/* ---------- 내려받기 (리디렉트도 같은 사이트·안전 검사) ---------- */
async function getPage(url: URL, deps: Deps, opts: { allowPrivate?: boolean }): Promise<{ url: URL; html: string; type: string }> {
  let cur = url;
  for (let hop = 0; hop < 4; hop++) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res: Response;
    try {
      res = await deps.fetch(cur, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' } });
    } finally { clearTimeout(t); }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      const next = new URL(res.headers.get('location')!, cur);
      await checkUrl(next.href, deps, opts);
      cur = next; continue;
    }
    if (!res.ok) throw new Error(`응답 ${res.status}`);
    const type = res.headers.get('content-type') || '';
    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_BYTES) throw new Error('페이지가 너무 큽니다');
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw new Error('페이지가 너무 큽니다');
    const charset = (type.match(/charset=([\w-]+)/i)?.[1] || new TextDecoder('latin1').decode(buf.slice(0, 2048)).match(/charset=["']?([\w-]+)/i)?.[1] || 'utf-8').toLowerCase();
    let html: string;
    try { html = new TextDecoder(charset === 'ks_c_5601-1987' ? 'euc-kr' : charset).decode(buf); } catch { html = new TextDecoder('utf-8').decode(buf); }
    return { url: cur, html, type };
  }
  throw new Error('리디렉트가 너무 많습니다');
}

/** 학교 홈페이지 한 곳에서 소개·특색 교육과정 글을 모읍니다. */
export async function collectSchoolHomepage(homepage: string, deps: Deps = defaultDeps, opts: { allowPrivate?: boolean; maxPages?: number } = {}): Promise<CollectResult> {
  const result: CollectResult = { ok: false, pages: [], text: '', attachments: [], skipped: [] };
  let start: URL;
  try { start = await checkUrl(homepage, deps, opts); } catch (e) { return { ...result, error: (e as Error).message }; }

  // robots.txt (못 읽으면 404 는 허용, 그 밖의 오류는 보수적으로 중단)
  let robots = parseRobots('');
  try {
    const r = await deps.fetch(new URL('/robots.txt', start), { headers: { 'user-agent': USER_AGENT } });
    if (r.ok) robots = parseRobots(await r.text());
    else if (r.status >= 500) return { ...result, error: `robots.txt 를 확인할 수 없어 수집하지 않았습니다(응답 ${r.status}).` };
  } catch { return { ...result, error: 'robots.txt 를 확인할 수 없어 수집하지 않았습니다(연결 실패).' }; }
  if (!robots.allows(start.pathname)) return { ...result, error: 'robots.txt 가 첫 화면 수집을 허용하지 않습니다.' };

  const max = Math.min(opts.maxPages || MAX_PAGES, MAX_PAGES);
  const queue: { url: URL; score: number }[] = [{ url: start, score: 100 }];
  const seen = new Set<string>(); const texts: string[] = [];
  while (queue.length && result.pages.length < max) {
    queue.sort((a, b) => b.score - a.score);
    const { url } = queue.shift()!;
    const key = url.origin + url.pathname + url.search;
    if (seen.has(key)) continue; seen.add(key);
    if (!robots.allows(url.pathname + url.search)) { result.skipped.push({ url: url.href, reason: 'robots.txt 가 막음' }); continue; }
    if (seen.size > 1) await deps.sleep(robots.delayMs);
    try {
      const page = await getPage(url, deps, opts);
      if (!/html/i.test(page.type) && page.type) { result.skipped.push({ url: url.href, reason: 'HTML 이 아님' }); continue; }
      const { title, text } = htmlToText(page.html);
      result.pages.push({ url: page.url.href, title: title || url.pathname, fetched_at: deps.now().toISOString(), chars: text.length });
      texts.push(text);
      for (const l of extractLinks(page.html, page.url)) {
        if (l.url.hostname !== start.hostname) continue;
        if (/\.(pdf|hwp|hwpx)(\?|$)/i.test(l.url.pathname) && /교육과정|특색|운영계획/.test(l.label)) {
          if (!result.attachments.some((a) => a.url === l.url.href)) result.attachments.push({ url: l.url.href, label: l.label.slice(0, 60) });
          continue;
        }
        if (SKIP_HREF.test(l.url.pathname + l.url.search)) continue;
        const s = scoreLink(l.label, l.url.href);
        if (s > 0) queue.push({ url: l.url, score: s });
      }
    } catch (e) { result.skipped.push({ url: url.href, reason: (e as Error).message }); }
  }
  result.text = texts.join('\n\n');
  result.ok = result.pages.length > 0 && result.text.replace(/\s/g, '').length >= 50;
  if (!result.ok && !result.error) result.error = result.pages.length ? '읽을 수 있는 글이 거의 없었습니다(이미지·첨부파일 위주일 수 있음).' : '열 수 있는 페이지가 없었습니다.';
  return result;
}
