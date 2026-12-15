// 소식피드·선한 광고 규칙 (데이터베이스 없이도 시험할 수 있는 순수 함수만 모음)
// - 소식은 관리자가 학교 수정을 승인할 때만 만들어짐. 문구는 고정 틀(AI 안 씀).
// - 오탈자 수준의 수정은 소식으로 만들지 않음. 같은 학교의 24시간 안 소식은 하나로 합침.
// - 선한 광고는 순번제(2026-12-11 사용자 결정): 모든 학교가 차례로 한 번씩 소개됨(todaysTurn). 정보를 고친 학교는 소식에만 올라가고 광고 기간은 따로 없음.
import type { SchoolPayload } from './types';

export type NewsKind = 'new' | 'program' | 'profile' | 'care' | 'consult' | 'stats' | 'video';

export interface NewsItem {
  id: string;
  school_id: string;
  kind: NewsKind | 'policy' | 'intro' | 'collection' | 'qna' | 'cards';
  title: string;
  summary: string;
  tags: string[];
  created_at: string;
  school?: { slug: string; name: string; region_sido: string; region_sigungu: string } | null;
  href?: string; // 정책 소식처럼 학교가 아닌 곳으로 가는 경우
  qna?: { nickname: string; answer: string | null }; // 묻고 답하기: title = 질문, qna.answer = 운영자 답변
  cards?: { src: string; alt: string }[]; // 카드뉴스: 옆으로 넘겨 보는 그림들(lib/cardnews.ts)
  link_label?: string; // 카드뉴스 아래 링크 글자
}

export interface PromoSchool {
  slug: string;
  name: string;
  region_sido: string;
  region_sigungu: string;
  slogan?: string | null;
  tags: string[];
  programs?: { title: string; desc: string }[];
  total_students: number | null;
  intro_title?: string | null;
  last_kind?: NewsKind | null;
}

/** 학교가 고치기 전의 값(공개 화면에 보이던 값). payload 와 같은 모양으로 비교 */
export type Before = Pick<SchoolPayload, 'tags' | 'intro' | 'slogan' | 'programs' | 'care' | 'transport' | 'consultation' | 'total_students' | 'total_classes' | 'grades'> & { youtube_id?: string | null; youtube_title?: string | null };

const norm = (t: string | null | undefined) => (t || '').replace(/\s+/g, ' ').trim();
/** 두 글이 얼마나 비슷한지(0~1). 글자 두 개씩 묶어 비교(Dice). 짧은 오탈자 수정은 0.9 이상이 나옴 */
export function similarity(a: string, b: string) {
  const x = norm(a), y = norm(b);
  if (x === y) return 1;
  if (!x || !y) return 0;
  const grams = (s: string) => { const m = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
  const A = grams(x), B = grams(y);
  let inter = 0;
  A.forEach((n, g) => { inter += Math.min(n, B.get(g) || 0); });
  return (2 * inter) / Math.max(1, x.length - 1 + y.length - 1);
}
/** 실질적으로 바뀌었는지: 비어 있다가 생겼거나, 내용이 크게 바뀜(오탈자·띄어쓰기 수정은 제외) */
export function changed(a: string | null | undefined, b: string | null | undefined) {
  const x = norm(a), y = norm(b);
  if (x === y) return false;
  if (!x || !y) return (x || y).length >= 5;
  const sim = similarity(x, y);
  return sim < 0.85 && (1 - sim) * Math.max(x.length, y.length) >= 10;
}

/** YouTube 주소에서 영상 ID(11자)만 꺼냄. 유튜브 주소가 아니면 null */
export function youtubeId(url: string | null | undefined): string | null {
  const v = (url || '').trim();
  if (!v) return null;
  let u: URL;
  try { u = new URL(v); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/); id = m ? m[1] : null; }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export interface Effects {
  news: { kind: NewsKind; title: string; summary: string; tags: string[] } | null;
  youtube: { id: string | null; title: string | null } | 'unchanged';
}

const TITLES: Record<NewsKind, string> = {
  new: '작은학교 이음에 새로운 학교가 함께합니다',
  program: '새로운 특색교육을 소개합니다',
  profile: '우리 학교의 새로운 이야기를 만나보세요',
  care: '돌봄·방과후 운영 정보가 새로워졌어요',
  consult: '우리 학교로 전학 오는 방법을 알려드려요',
  stats: '우리 학교의 최신 학생 현황을 만나보세요',
  video: '영상으로 우리 학교를 만나보세요'
};

/** 승인된 제출과 그 전 값을 비교해 소식·영상 변화를 정함 */
export function effectsOf(before: Before | null, p: SchoolPayload & { youtube_url?: string; youtube_title?: string }, opts: { lastVerifiedAt?: string | null; now?: Date } = {}): Effects {
  const now = opts.now || new Date();
  const yid = youtubeId(p.youtube_url);
  const ytitle = norm(p.youtube_title).slice(0, 60) || null;
  const prevId = before?.youtube_id || null;
  const youtube: Effects['youtube'] = yid !== prevId || (yid && ytitle !== (before?.youtube_title || null)) ? { id: yid, title: yid ? ytitle : null } : 'unchanged';
  const newVideo = !!yid && yid !== prevId;
  if (!before) {
    return { news: { kind: 'new', title: TITLES.new, summary: clip(norm(p.slogan) || firstLine(p.intro)), tags: p.tags.slice(0, 3) }, youtube };
  }
  const parts: { kind: NewsKind; label: string }[] = [];
  const addedTags = p.tags.filter((t) => !before.tags.includes(t));
  const progTitles = (x: { title: string }[]) => x.map((q) => norm(q.title)).filter(Boolean);
  const newProgs = progTitles(p.programs).filter((t) => !progTitles(before.programs).includes(t));
  if (addedTags.length || newProgs.length) parts.push({ kind: 'program', label: '특색교육' });
  if (changed(before.intro, p.intro) || changed(before.slogan, p.slogan)) parts.push({ kind: 'profile', label: '학교 소개' });
  if (changed(before.care, p.care)) parts.push({ kind: 'care', label: '돌봄·방과후' });
  if (changed(before.transport, p.transport)) parts.push({ kind: 'care', label: '통학' });
  if (changed(before.consultation, p.consultation)) parts.push({ kind: 'consult', label: '방문·상담 안내' });
  const gradesChanged = JSON.stringify(before.grades) !== JSON.stringify(p.grades) && p.grades.some((g) => g != null);
  if (before.total_students !== p.total_students || before.total_classes !== p.total_classes || gradesChanged) parts.push({ kind: 'stats', label: '학생 현황' });
  if (newVideo) parts.push({ kind: 'video', label: '홍보영상' });

  if (!parts.length) {
    // 바뀐 것 없이 다시 확인: 소식은 만들지 않음(확인 날짜만 새로)
    return { news: null, youtube };
  }
  // 소식 제목은 가장 눈에 띄는 변화 하나(영상 > 특색교육 > 상담 > 소개 > 돌봄 > 학생 현황), 요약에 바뀐 항목을 모두 적음
  const order: NewsKind[] = ['video', 'program', 'consult', 'profile', 'care', 'stats'];
  const kind = order.find((k) => parts.some((x) => x.kind === k))!;
  const labels = [...new Set(parts.map((x) => x.label))];
  let summary = `${labels.join(' · ')} 정보가 새로워졌어요.`;
  if (kind === 'program') summary = `${[...newProgs, ...addedTags].slice(0, 4).join(', ')} · ` + summary;
  if (kind === 'video' && ytitle) summary = `${ytitle} · ` + summary;
  return { news: { kind, title: TITLES[kind], summary: clip(summary), tags: (addedTags.length ? addedTags : p.tags).slice(0, 3) }, youtube };
}

const firstLine = (t: string) => norm((t || '').split(/(?<=[.!?다요])\s+/)[0]);
const clip = (t: string, n = 120) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

// ---------- 선한 광고 템플릿 3종 (글자·아이콘만) ----------
export type AdTemplate = 'program' | 'invite' | 'general';
export interface Ad { template: AdTemplate; school: PromoSchool; headline: string; sub: string }

/** 학교 자료로 광고 문구를 고름. 지어내지 않고 학교가 쓴 한 줄 소개·대표 프로그램·분야만 씀 */
export function adFor(s: PromoSchool): Ad {
  const prog = s.programs?.find((p) => p.title);
  if (s.last_kind === 'consult') return { template: 'invite', school: s, headline: '새로운 친구를 기다립니다', sub: '방문·상담 안내가 새로 올라왔어요' };
  if (prog) return { template: 'program', school: s, headline: prog.title, sub: s.tags.slice(0, 3).join(' · ') || '특색교육' };
  return { template: 'general', school: s, headline: s.slogan || s.intro_title || '우리 아이의 새로운 학교', sub: [s.region_sigungu, s.total_students != null ? `전교생 ${s.total_students}명` : ''].filter(Boolean).join(' · ') };
}

/** 소식 사이에 광고 끼우기: 일반 소식 4개마다 1개, 같은 학교 광고는 한 화면에 한 번, 바로 앞 소식과 같은 학교는 피함 */
export function interleave<T extends { school?: { slug: string } | null }>(items: T[], ads: Ad[], every = 4): (T | Ad)[] {
  const out: (T | Ad)[] = [];
  const pool = [...ads];
  items.forEach((it, i) => {
    out.push(it);
    if ((i + 1) % every === 0 && pool.length) {
      const prev = it.school?.slug;
      const k = pool.findIndex((a) => a.school.slug !== prev);
      if (k >= 0) out.push(pool.splice(k, 1)[0]);
    }
  });
  if (!items.length && pool.length) out.push(pool[0]);
  return out;
}
export const isAd = (x: unknown): x is Ad => !!x && typeof x === 'object' && 'template' in (x as object) && 'headline' in (x as object);

/** 무작위 섞기(광고 후보) */
export function shuffle<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

// ---------- 선한 광고 순번제 (2026-12-11 사용자 결정) ----------
// 모든 학교를 학교 주소(slug)로 섞은 고정 순서로 한 줄로 세우고, 날마다(한국 시간) TURN_PER_DAY 곳씩 차례로 소개함.
// 정보를 고쳤는지와 상관없이 모든 학교에 같은 차례가 돌아옴(학교에 일을 더 만들지 않게). 예약 작업·DB 없이 날짜 계산만.
export const TURN_START = '2026-12-11';
export const TURN_PER_DAY = 8;
const dayNo = (day: string) => Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(TURN_START + 'T00:00:00Z')) / 86400_000);
/** 순번 줄(늘 같은 순서) */
export function turnOrder<T extends { slug: string }>(schools: T[]): T[] { return [...schools].sort((a, b) => hash('turn:' + a.slug) - hash('turn:' + b.slug) || (a.slug < b.slug ? -1 : 1)); }
/** 그날 차례인 학교들 */
export function todaysTurn<T extends { slug: string }>(schools: T[], day = kstDay(), per = TURN_PER_DAY): T[] {
  const o = turnOrder(schools), n = o.length;
  if (!n) return [];
  const start = (((dayNo(day) * per) % n) + n) % n;
  return Array.from({ length: Math.min(per, n) }, (_, i) => o[(start + i) % n]);
}
/** 이 학교 차례가 오는 날(오늘 포함, 'YYYY-MM-DD'). 목록에 없으면 null */
export function nextTurnDay<T extends { slug: string }>(schools: T[], slug: string, day = kstDay(), per = TURN_PER_DAY): string | null {
  const o = turnOrder(schools), n = o.length, at = o.findIndex((s) => s.slug === slug);
  if (at < 0) return null;
  const d0 = dayNo(day);
  for (let d = d0; d <= d0 + Math.ceil(n / per) + 1; d++) {
    const start = (((d * per) % n) + n) % n;
    if ((at - start + n) % n < Math.min(per, n)) return new Date(Date.parse(TURN_START + 'T00:00:00Z') + d * 86400_000).toISOString().slice(0, 10);
  }
  return null;
}

// ---------- 오늘의 작은학교 (학교가 아직 고치지 않아도 보이는 기본 소식) ----------
// 이미 정리해 둔 학교 소개글(학교알리미 공시·학교 홈페이지 바탕, 문장마다 원문 대조)에서 날마다 몇 곳씩 골라 보여 줌.
// 새로 지어내는 문장은 없고, 소개글 제목·첫 부분·관심 분야만 그대로 씀. 날짜(한국 시간)가 같으면 같은 학교가 나옴.
export interface IntroSource { slug: string; name: string; region_sido: string; region_sigungu: string; intro: string | null; intro_title?: string; tags: string[] }

/** 한국 시간 날짜 'YYYY-MM-DD' */
export const kstDay = (now = new Date()) => new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

/** 날짜마다 늘 같은 순서로 섞기 */
export function rotate<T>(list: T[], day: string, key: (x: T) => string) { return [...list].sort((a, b) => hash(day + key(a)) - hash(day + key(b))); }

function hash(t: string) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** 지역(groupKey)마다 perGroup 곳씩, 날마다 돌아가며 고름. 소개글이 넉넉한(200자 이상) 학교만 */
export function dailyIntros(schools: IntroSource[], groupKey: (sido: string) => string, opts: { day?: string; perGroup?: number; skip?: Set<string> } = {}): NewsItem[] {
  const day = opts.day || kstDay(), per = opts.perGroup ?? 2, skip = opts.skip || new Set<string>();
  const groups = new Map<string, IntroSource[]>();
  for (const s of schools) {
    if (!s.intro || s.intro.trim().length < 200 || skip.has(s.slug)) continue;
    const g = groupKey(s.region_sido);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(s);
  }
  const picked: IntroSource[] = [];
  groups.forEach((list) => { picked.push(...[...list].sort((a, b) => hash(day + a.slug) - hash(day + b.slug)).slice(0, per)); });
  // 지역이 한쪽으로 몰리지 않게 섞음(날짜 기준으로 늘 같은 순서)
  picked.sort((a, b) => hash(day + '#' + a.slug) - hash(day + '#' + b.slug));
  const at = day + 'T00:00:00+09:00';
  return picked.map((s) => ({
    id: `intro-${day}-${s.slug}`, school_id: '', kind: 'intro' as const,
    title: (s.intro_title || '').trim() || `${s.name}를 소개합니다`,
    summary: clip(norm(s.intro!), 110),
    tags: s.tags.slice(0, 3), created_at: at,
    school: { slug: s.slug, name: s.name, region_sido: s.region_sido, region_sigungu: s.region_sigungu }
  }));
}

/** 학교 소개 2곳마다 모아보기 1개, 6개마다 지원정책 1개를 끼움 */
export function mixDaily(intros: NewsItem[], lists: NewsItem[], extra: NewsItem[] = []) {
  const out: NewsItem[] = []; let j = 0;
  intros.forEach((n, i) => { if (i % 2 === 0 && j < lists.length) out.push(lists[j++]); out.push(n); });
  const base = [...out, ...lists.slice(j)];
  const res: NewsItem[] = []; let k = 0;
  base.forEach((n, i) => { res.push(n); if ((i + 1) % 6 === 0 && k < extra.length) res.push(extra[k++]); });
  return [...res, ...extra.slice(k)];
}

/** 소식 순서(2026-12-15 사용자: "소식이 매일 바뀌어야 하는데 안 바뀐다" → 맨 위가 날마다 바뀌게):
 *  1) 이틀 안에 올라온 새 소식(학교 소식·카드뉴스·묻고 답하기)
 *  2) 오늘의 작은학교·모아보기(날마다 바뀜) 사이사이에 3~14일 된 소식을 2개마다 1개씩 끼움
 *  3) 그보다 오래된 소식 */
export function withDailyIntros(items: NewsItem[], intros: NewsItem[], now = new Date()) {
  const t = now.getTime(), fresh = t - 2 * 86400_000, cut = t - 14 * 86400_000;
  const sorted = [...items].sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
  const at = (n: NewsItem) => Date.parse(n.created_at);
  const top = sorted.filter((n) => at(n) >= fresh);
  const recent = sorted.filter((n) => at(n) < fresh && at(n) >= cut);
  const old = sorted.filter((n) => at(n) < cut);
  const mid: NewsItem[] = []; let r = 0;
  intros.forEach((n, i) => { mid.push(n); if (i % 2 === 1 && r < recent.length) mid.push(recent[r++]); });
  return [...top, ...mid, ...recent.slice(r), ...old];
}
