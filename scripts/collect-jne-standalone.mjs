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
import { join } from 'node:path';

export const LEXICON = { "문화예술": ["예술", "음악", "미술", "연극", "뮤지컬", "국악", "오케스트라", "합창", "밴드", "무용", "공연", "전시", "문화예술", "영상 제작"], "생태환경": ["생태", "환경", "텃밭", "숲", "기후", "탄소", "갯벌", "습지", "자연", "농사", "모내기", "탐조", "업사이클", "지속가능"], "AI·SW": ["인공지능", "AI", "코딩", "소프트웨어", "SW", "디지털", "메이커", "로봇", "피지컬 컴퓨팅", "에듀테크", "스마트기기"], "독서·인문": ["독서", "책 읽기", "책읽기", "온작품", "인문", "글쓰기", "토론", "그림책", "시 쓰기"], "체육·건강": ["체육", "스포츠", "체력", "줄넘기", "수영", "축구", "육상", "뉴스포츠", "티볼", "중간놀이"], "맞춤교육": ["개별화", "맞춤형", "기초학력", "1:1", "일대일", "학습 코칭", "수준별", "책임교육", "협력교사"], "돌봄": ["돌봄", "늘봄", "방과후", "저녁돌봄", "아침돌봄"], "통학지원": ["통학버스", "통학 버스", "통학차량", "통학 차량", "스쿨버스"], "주거지원": ["임대주택", "주거 지원", "주거지원", "빈집", "유학센터", "홈스테이"], "농산어촌유학": ["농산어촌유학", "농산어촌 유학", "농촌유학", "유학생", "가족체류형"], "소인수학급": ["소인수", "복식학급", "복식 학급", "소규모 학교", "작은학교", "작은 학교"] } ;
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

/* ---------- 실행 (전남 학교 287곳) ---------- */
const T = [["si-S140000348","gjdong.es.jne.kr"],["si-S140000352","geasan.es.jne.kr"],["si-S140000353","gundong.es.jne.kr"],["si-S140000354","daegu.es.jne.kr"],["si-S140000356","gj-doam.es.jne.kr"],["si-S140000359","byeongyeong.es.jne.kr"],["si-S140000360","seongjeon.es.jne.kr"],["si-S140000362","sinjeon.es.jne.kr"],["si-S140000363","omchen.es.jne.kr"],["si-S140000364","jakchoen.es.jne.kr"],["si-S140000367","chillyang.es.jne.kr"],["si-S140000410","gwayeok.es.jne.kr"],["si-S140000416","gh-geumsan.es.jne.kr"],["si-S140000420","gh-namyang.es.jne.kr"],["si-S140003684","nokdong.es.jne.kr/user/indexSub.action?codyMenuSeq=200642&siteId=nokdong_es&menuUIType=top"],["si-S140000430","gh-daeseo.es.jne.kr"],["si-S140000433","gh-dodeok.es.jne.kr"],["si-S140000435","dowha.es.jne.kr"],["si-S140000439","donggang9.es.jne.kr"],["si-S140000443","duwon.es.kr"],["si-S140000445","ghby.es.jne.kr"],["si-S140000446","bongnae.es.jne.kr"],["si-S140000452","yeongnam.es.jne.kr"],["si-S140000454","jeomam.es.jne.kr"],["si-S140000457","podu.es.jne.kr"],["si-S140000459","pungnam.es.jne.kr"],["si-S140000461","pungyang.es.jne.kr"],["si-S140000507","godal.es.jne.kr"],["si-S140000512","gs-samgi.es.jne.kr/user/indexMain.action?siteId=gs_samgi_es"],["si-S140000514","seokgok.es.jne.kr"],["si-S140000519","osan7.es.jne.kr"],["si-S140000522","ipmyeon.es.jne.kr"],["si-S140000523","jukgok.es.jne.kr"],["si-S140000562","gydong.es.jne.kr"],["si-S140000564","gybuk.es.jne.kr"],["si-S140000573","daap.es.jne.kr"],["si-S140000574","bgang.es.jne.kr"],["si-S140000577","sepung.jge.es.kr"],["si-S140000578","okgok.es.jne.kr"],["si-S140000579","orbuk.es.jne.kr"],["si-S140000580","gyok.es.jne.kr"],["si-S140000582","jinsang.es.jne.kr"],["si-S140000590","jinwol.ms.jne.kr"],["si-S140000591","gy-taein.es.jne.kr"],["si-S140000640","ganmun.es.jne.kr"],["si-S140000643","gwangui.es.jne.kr"],["si-S140000645","grjungang.es.jne.kr"],["si-S140000647","muncheok.es.jne.kr"],["si-S140000649","yongbang.es.jne.kr"],["si-S140000650","gr-wonchon.es.jne.kr"],["si-S140000652","gr-jungdong.es.jne.kr"],["si-S140000653","chengchen.es.jne.kr"],["si-S140000654","toji.es.jne.kr"],["si-S140000690","nj-gongsan.es.jne.kr"],["si-S140000695","najubuk.es.jne.kr"],["si-S140000703","noannam.es.jne.kr"],["si-S140000705","najunoan.es.jne.kr"],["si-S140000708","najudado.es.jne.kr"],["si-S140000711","najudasi.es.jne.kr"],["si-S140000715","donggang.es.jne.kr"],["si-S140000718","munpyeong.es.jne.kr"],["si-S140000719","bannam.es.jne.kr"],["si-S140000722","bonghwang.es.jne.kr"],["si-S140000726","najusanpo.es.jne.kr"],["si-S140000731","najuseji.es.jne.kr"],["si-S140000732","najuyangsan.es.jne.kr"],["si-S140000736","njwanggok.es.jne.kr"],["si-S140000786","dy-nammyeon.es.jne.kr"],["si-S140000783","goseo.es.jne.kr"],["si-S140000785","ks.es.jne.kr"],["si-S140000790","damju.es.jne.kr"],["si-S140000791","manduk.es.jne.kr"],["si-S140000793","mujeong.es.jne.kr"],["si-S140000795","bongsan6.es.jne.kr"],["si-S140000799","yongmyeon.es.jne.kr"],["si-S140000801","wolsan.es.jne.kr"],["si-S140000803","changpyeong.es.jne.kr"],["si-S140000805","hanjae.es.jne.kr"],["si-S140000846","mokponam.es.jne.kr"],["si-S140000851","mokpobukkyo.es.jne.kr"],["si-S140000852","mpsanjeong.es.jne.kr/user/indexMain.action?siteId=mpsanjeong_es"],["si-S140000854","mokposangdong.es.jne.kr"],["si-S140000856","mokposeosan.es.jne.kr"],["si-S140000860","mokpoyeondong.es.jne.kr"],["si-S140000864","mokpoyudal.es.jne.kr"],["si-S140000868","mokpoimsung.es.jne.kr"],["si-S140000869","mokpojungang.es.jne.kr"],["si-S140000934","mangun.es.jne.kr"],["si-S140000938","mongtan.es.jne.kr"],["si-S140000941","samhyangdong.es.jne.kr"],["si-S140000942","sambuk.es.jne.kr"],["si-S140000946","unnam.es.jne.kr"],["si-S140000948","illodong.es.jne.kr"],["si-S140003272","illo.es.jne.kr"],["si-S140000953","cheonggyenam.es.jne.kr"],["si-S140000954","cheonggyebuk.es.jne.kr"],["si-S140000956","cheonggye.jge.es.kr"],["si-S140000958","haejenam.es.jne.kr"],["si-S140000963","haeje.es.jne.kr"],["si-S140000966","hyeongyeongbuk.es.jne.kr"],["si-S140000967","hyeongyeong.es.jne.kr"],["si-S140001015","gyeombaek.es.jne.kr"],["si-S140001017","nakseong.es.jne.kr"],["si-S140001018","nodong.es.jne.kr"],["si-S140001020","deukryangnam.es.jne.kr"],["si-S140001022","bsmundeok.es.jne.kr"],["si-S140001024","miryeok.es.jne.kr"],["si-S140001030","beoljung.es.jne.kr"],["si-S140001038","boknae.es.jne.kr"],["si-S140001041","yedang.es.jne.kr"],["si-S140001044","yuleo.es.jne.kr"],["si-S140001048","joseongnam.es.jne.kr"],["si-S140001050","joseong.es.jne.kr"],["si-S140001053","hoecheon.es.jne.kr"],["si-S140001108","nagan.es.jne.kr"],["si-S140001113","byeollyang.es.jne.kr"],["si-S140001117","sangsa.es.jne.kr"],["si-S140003279","scsongsan.es.jne.kr"],["si-S140001142","suncheoninan.es.jne.kr"],["si-S140004891","hlkids.es.jne.kr"],["si-S140001145","seungju.es.jne.kr"],["si-S140001148","sc-oeseo.es.jne.kr/user/indexMain.action?siteId=sc-oeseo_es"],["si-S140001150","woldeung.es.jne.kr"],["si-S140001151","juam.es.jne.kr"],["si-S140001153","changchoncho.es.jne.kr"],["si-S140001157","hrong.es.jne.kr"],["si-S140001162","hwangjeon.es.jne.kr"],["si-S140001241","gageodo.es.jne.kr"],["si-S140001248","docho.es.jne.kr"],["si-S140001251","bidong.es.jne.kr"],["si-S140001253","sa-bigeum.es.jne.kr"],["si-S140001257","sinui.es.jne.kr"],["si-S140001263","anjwa.es.jne.kr"],["si-S140001271","amtae.es.jne.kr"],["si-S140001274","aphaedong.es.jne.kr"],["si-S140001276","ahseo.es.jne.kr"],["si-S140001277","aphae.es.jne.kr"],["si-S140001282","imjanam.es.jne.kr"],["si-S140001284","imja.es.jne.kr"],["si-S140001288","sa-jaeun.es.jne.kr"],["si-S140001291","jangsan.es.jne.kr"],["si-S140001295","jeungdo.es.jne.kr/community/index.action?siteId=jeungdo_es&communityId=byungpung1"],["si-S140001301","jido.es.jne.kr"],["si-S140001310","palgeum.es.jne.kr"],["si-S140001314","haui.es.jne.kr"],["si-S140001317","heuksan.es.jne.kr"],["si-S140003946","heuksan.es.jne.kr"],["si-S140003479","heuksan.es.jne.kr"],["si-S140001388","ys-geomun.es.jne.kr"],["si-S140001392","gyeongho.jge.es.kr"],["si-S140001395","najin.es.jne.kr"],["si-S140001399","dolsan.es.jne.kr"],["si-S140003461","dolsan.es.jne.kr"],["si-S140001405","baekcho.es.jne.kr"],["si-S140001407","bongdeok.es.jne.kr"],["si-S140001408","ys-sangam.es.jne.kr"],["si-S140001403","myodo.es.kr"],["si-S140005331","yssungsan.es.jne.kr"],["si-S140001410","sora.es.jne.kr"],["si-S140003675","sora.es.jne.kr"],["si-S140003453","www.sola.es.kr"],["si-S140004138","ys-shinpung.es.jne.kr"],["si-S140001421","ys-anil.es.jne.kr"],["si-S140003455","ys-anil.es.kr"],["si-S140004140","ys-yeonam.es.jne.kr"],["si-S140001428","ysgb.es.jne.kr"],["si-S140001429","yeosunamsan.es.jne.kr"],["si-S140001434","yeosubs.es.jne.kr"],["si-S140001436","ysbuk.es.jne.kr"],["si-S140001437","yeosuseo.es.jne.kr"],["si-S140001445","jinnam.es.jne.kr"],["si-S140001462","ys-hwayang.es.jne.kr"],["si-S140001463","hwajeong.es.jne.kr"],["si-S140001665","gunnam.es.jne.kr"],["si-S140001667","gunseo.es.jne.kr"],["si-S140001670","daema.es.jne.kr"],["si-S140003499","myjungang.es.jne.kr"],["si-S140001676","beaksu.es.jne.kr"],["si-S140001681","beobseongpo.es.jne.kr"],["si-S140001685","bulgap.es.jne.kr"],["si-S140001689","yeomsan.es.jne.kr"],["si-S140001668","www.nakwol.es.kr"],["si-S140001700","hongnongsu.es.jne.kr"],["si-S140001744","gurim.es.jne.kr"],["si-S140001748","geumjeong.ms.jne.kr"],["si-S140001752","deokjin.es.jne.kr"],["si-S140001753","dopocho.es.jne.kr"],["si-S140001757","dokcheon.es.jne.kr"],["si-S140001760","miam.es.jne.kr"],["si-S140001763","ya-seochang.es.jne.kr"],["si-S140001765","sijong.es.jne.kr"],["si-S140001769","ya-sinbuk.es.jne.kr"],["si-S140001773","ya-yongdang.es.jne.kr"],["si-S140001775","jangseo.ms.jne.kr"],["si-S140001777","ya-haksan.es.jne.kr"],["si-S140001816","gogeum.es.jne.kr"],["si-S140001824","gunoe.es.jne.kr"],["si-S140001829","kumdang.ms.jne.kr"],["si-S140001832","geumildong.es.jne.kr"],["si-S140001835","geumil.es.jne.kr"],["si-S140001840","nepdo.es.jne.kr"],["si-S140003962","nepdo.es.jne.kr"],["si-S140001844","nohwabuk.es.jne.kr"],["si-S140001846","nohwa.es.jne.kr"],["si-S140001849","bogildong.es.jne.kr"],["si-S140001852","bogil.es.jne.kr"],["si-S140001853","sangyong.es.jne.kr"],["si-S140001855","soan.es.jne.kr"],["si-S140001859","shinjidong.es.jne.kr"],["si-S140001860","shinji.es.jne.kr"],["si-S140001863","yagsan.es.jne.kr"],["si-S140001874","wd-cheongsan.ms.jne.kr"],["si-S140001878","cheonghae.es.jne.kr"],["si-S140001882","hwaheung.es.jne.kr"],["si-S140001921","donghwa.es.jne.kr"],["si-S140001922","buki.es.jne.kr"],["si-S140001924","bukil.es.jne.kr"],["si-S140001925","bunhyang.es.jne.kr"],["si-S140001929","samseo.es.jne.kr"],["si-S140001930","seosam.es.jne.kr"],["si-S140001931","js-yaksu.es.jne.kr"],["si-S140001935","jss4u.es.jne.kr"],["si-S140001937","jinwondong.es.jne.kr"],["si-S140001968","gwansannam.jge.es.kr"],["si-S140001970","jh-gwansan.es.jne.kr"],["si-S140001974","jh-daedeok.es.jne.kr"],["si-S140001975","md.es.jne.kr"],["si-S140001977","busan.es.jne.kr"],["si-S140001980","jh-anyang.es.jne.kr"],["si-S140001981","yongsan.ms.jne.kr"],["si-S140001982","yuchi.ms.jne.kr"],["si-S140001985","jh-jangdong.es.jne.kr"],["si-S140001988","jangpyungcho.es.jne.kr"],["si-S140001991","jangheungnam.es.jne.kr"],["si-S140001993","jangheung-seo.es.jne.kr"],["si-S140001995","hoejin.es.jne.kr"],["si-S140002022","jn-goseong.es.jne.kr"],["si-S140002027","gunnaebuk.es.jne.kr"],["si-S140002029","jdgs.es.jne.kr"],["si-S140002036","seokkyo.es.jne.kr"],["si-S140002040","osan21.es.jne.kr"],["si-S140002045","uisin.es.jne.kr"],["si-S140003256","uisin.es.jne.kr"],["si-S140002050","jodo.es.jne.kr"],["si-S140002064","jisanele.es.jne.kr"],["si-S140002066","jindoseo.es.jne.kr"],["si-S140003492","jindoseo.es.jne.kr"],["si-S140002102","gisan.es.jne.kr"],["si-S140002103","ns.es.jne.kr"],["si-S140002125","ddhyanggyo.es.jne.kr"],["si-S140002109","sbs.es.jne.kr"],["si-S140002110","sonbul.es.jne.kr"],["si-S140002112","sing.es.jne.kr"],["si-S140002113","eomda.es.jne.kr"],["si-S140002116","wy.es.jne.kr"],["si-S140002117","hja.es.jne.kr"],["si-S140002124","haebo.jge.es.kr"],["si-S140002159","geagog.es.jne.kr"],["si-S140002162","hmasan.es.jne.kr"],["si-S140003926","hmasan.es.jne.kr"],["si-S140002166","bugil.es.jne.kr"],["si-S140002171","bukpyeong.es.jne.kr"],["si-S140002173","saniseo.es.jne.kr"],["si-S140002175","sani.es.jne.kr"],["si-S140002178","hsamsan.es.jne.kr"],["si-S140003463","seojung.es.jne.kr"],["si-S140002183","hn-songho.es.jne.kr"],["si-S140002185","eoranjin.es.jne.kr"],["si-S140002189","okcheon.es.jne.kr"],["si-S140002190","usuyeong.es.jne.kr"],["si-S140002199","hyeonsan.es.jne.kr"],["si-S140002203","hwasan.es.jne.kr"],["si-S140002204","wha.es.jne.kr"],["si-S140002211","hoangsan.es.jne.kr"],["si-S140002270","neungju.es.jne.kr"],["si-S140002271","dogokjung-ang.es.jne.kr"],["si-S140002272","hs-dogok.es.jne.kr"],["si-S140002273","dongmyeon.es.jne.kr"],["si-S140002274","dongbok.es.jne.kr"],["si-S140002277","sapyeong.es.jne.kr"],["si-S140002279","asan.es.jne.kr"],["si-S140002285","iyang.es.jne.kr"],["si-S140002288","cheontae.es.jne.kr"],["si-S140002291","cped.es.jne.kr"],["si-S140002292","choonyang.es.jne.kr"],["si-S140002293","hs-hancheon.es.jne.kr"],["si-S140002282","hwasun.es.jne.kr"]];
const OUT = 'result2.json'; // 2차: 팝업 제거·주소 이전 따라가기·재시도 적용, 전체 다시
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
const done = new Set(prev.filter((r) => r.status !== 'error').map((r) => r.id));
const results = prev.filter((r) => done.has(r.id));
const todo = T.filter(([id]) => !done.has(id)); let n = T.length - todo.length;
await Promise.all(Array.from({ length: 2 }, async () => {
  while (todo.length) {
    const [id, site] = todo.shift();
    const r = await collectOne('https://' + site);
    results.push({ id, homepage: site, status: r.status, collected_at: r.collected_at, site: r.site, error: r.error, tags: r.tags, highlights: r.highlights.slice(0, 2) });
    console.log('[' + (++n) + '/' + T.length + '] ' + site + ' ' + r.status + ' ' + (r.tags.map((t) => t.tag + t.score).join(',') || r.error));
    writeFileSync(OUT, JSON.stringify(results));
  }
}));
// 결과를 50KB 이하 조각으로 나눕니다 (result-part-1.json ...)
const parts = []; let cur = [];
for (const r of results) { cur.push(r); if (JSON.stringify(cur).length > 45000) { parts.push(cur); cur = []; } }
if (cur.length) parts.push(cur);
parts.forEach((p, i) => writeFileSync('result2-part-' + (i + 1) + '.json', JSON.stringify(p)));
console.log('끝: ' + results.filter((r) => r.status === 'ok').length + '곳 읽음 / ' + results.length + '곳, 조각 ' + parts.length + '개');
if (TMP) rmSync(TMP, { recursive: true, force: true });
