'use client';
/* 우리 아이 맞춤 학교 찾기 (2026-12-15, 첫 화면 입구). 다섯 가지 질문 → 잘 어울리는 작은학교 세 곳 + 그 학교에서 보내는 하루.
   - 자료: public/match/schools.json (scripts/build-match-schools.py). 하루 이야기는 학교 소개글 문장·공시 특색사업 제목·돌봄 공시만 씀(지어내지 않음).
   - 순위·점수는 보여 주지 않음. 같은 답이면 같은 결과(공유용). 답은 어디에도 저장하지 않음(주소 # 뒤 숫자로만 공유).
   - 3D 장면: public/vendor/match3d.js (첫 화면·블로그 그림과 같은 캐릭터). 질문마다 아이가 학교에 한 걸음씩. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { SIDO_ORDER } from '@/lib/regions';

type Ev = { p?: string; s?: string; c?: string };
type S = { n: string; g: string; d: string; u: string; y: string; st: number | null; la: number | null; lo: number | null; tg: string[]; ti: string; ev: Record<string, Ev>; pr: string[]; tr: boolean };
type Ans = { q1: number[]; q2: number | null; sd: string; sg: string; q4: number | null; q5: number[] };
type Ranked = { s: S; sc: number; hit: string[]; ph: string[]; nh: string[] };
type Api = { set: (m: string, k?: number) => void; stop: () => void };
declare global { interface Window { THREE?: unknown; Quiz3D?: (c: HTMLCanvasElement) => Api | null; __match3dLoad?: Promise<void> } }

const ic = (p: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I: Record<string, string> = {
  music: ic('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  art: ic('<path d="M12 3a9 9 0 0 0 0 18c1.4 0 2-1 1.6-2.2-.5-1.3.4-2.8 1.9-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>'),
  stage: ic('<path d="M3 5h18v3a9 9 0 0 1-18 0z"/><path d="M8.5 10h.01M15.5 10h.01M9 14q3 2 6 0"/>'),
  book: ic('<path d="M2 5q5-2 10 1v14q-5-3-10-1zM22 5q-5-2-10 1v14q5-3 10-1z"/>'),
  leaf: ic('<path d="M5 20c0-9 6-15 15-15 0 9-6 15-15 15z"/><path d="M5 20l8-8"/>'),
  sea: ic('<path d="M2 12q2.5-3 5 0t5 0 5 0 5 0M2 18q2.5-3 5 0t5 0 5 0 5 0"/><circle cx="17" cy="5" r="2"/>'),
  ball: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4 3-1.5 4.5h-5L8 10.5z"/>'),
  robot: ic('<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 13h.01M15 13h.01M9 17h6"/>'),
  globe: ic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  town: ic('<path d="M3 21V11l5-4 5 4v10M13 21V8l4-3 4 3v13M2 21h20M7 21v-4h2v4"/>'),
  lead: ic('<path d="M6 21V4"/><path d="M6 4h12l-3 4 3 4H6"/>'),
  heart: ic('<path d="M12 20s-8-5-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15 12 20 12 20z"/>'),
  step: ic('<path d="M3 20h5v-5h5v-5h5V5h3"/>'),
  why: ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>'),
  any: ic('<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>'),
  home: ic('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M10 21v-6h4v6"/>'),
  bus: ic('<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 21v-3M16 21v-3M8 15h.01M16 15h.01"/>'),
  care: ic('<circle cx="12" cy="7" r="3"/><path d="M6 21v-2a6 6 0 0 1 12 0v2"/><path d="M3 13q9 6 18 0"/>'),
  move: ic('<path d="M2 6h11v10H2zM13 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'),
  none: ic('<path d="M5 12l5 5 9-10"/>')
};
type Opt = { i: string; b: string; s?: string; t?: string[] };
const Q1: Opt[] = [
  { i: 'music', b: '노래하고 악기 치기', t: ['음악·오케스트라', '국악·전통'] },
  { i: 'art', b: '그리고 만들기', t: ['미술·공예', '영화·영상제작'] },
  { i: 'stage', b: '무대에서 표현하기', s: '연극·춤', t: ['연극·뮤지컬', '무용·댄스'] },
  { i: 'book', b: '책과 이야기', t: ['독서·토론', '글쓰기·책 만들기', '그림책'] },
  { i: 'leaf', b: '흙·숲·생물', t: ['숲·생태', '텃밭·농사', '기후·환경'] },
  { i: 'sea', b: '물놀이·바다', t: ['바다·해양', '수영'] },
  { i: 'ball', b: '뛰고 달리기', t: ['체육·놀이', '자전거·도전활동', '골프·승마·스키'] },
  { i: 'robot', b: '기계·컴퓨터', t: ['코딩·로봇', 'AI·디지털'] },
  { i: 'globe', b: '다른 나라 말·문화', t: ['영어·외국어', '다문화·세계시민'] },
  { i: 'town', b: '동네 탐험·옛이야기', t: ['마을연계', '역사·문화유산'] }
];
const Q2: Opt[] = [
  { i: 'lead', b: '앞장서서 의견 내는 아이', t: ['학생자치', '진로'] },
  { i: 'heart', b: '마음이 여리고 섬세한 아이', t: ['인성·마음', '그림책'] },
  { i: 'step', b: '자기 속도로 차근차근 배우는 아이', t: ['기초학력·맞춤'] },
  { i: 'why', b: '궁금한 게 끝없는 아이', t: ['숲·생태', '코딩·로봇', '독서·토론'] },
  { i: 'any', b: '아직 잘 모르겠어요', t: [] }
];
const Q4: Opt[] = [
  { i: 'home', b: '지금 사는 곳에서 다닐래요', s: '고른 시·군·구와 그 둘레 약 30km' },
  { i: 'move', b: '같은 시·도 안이면 이사도 괜찮아요' },
  { i: 'any', b: '아이와 함께라면 어디든 좋아요', s: '농산어촌유학도 생각해요' }
];
const Q5: (Opt & { k: string | null })[] = [
  { i: 'care', b: '방과후 돌봄', k: '돌봄' },
  { i: 'bus', b: '통학 차량', k: '통학지원' },
  { i: 'move', b: '살 집 지원', k: '주거지원' },
  { i: 'globe', b: '농산어촌유학', s: '가족·아이가 한동안 와서 지내기', k: '농산어촌유학' },
  { i: 'none', b: '특별히 없어요', k: null }
];
const SLOT: [string, string[]][] = [
  ['아침 등교', ['통학지원']],
  ['아침 시간', ['그림책']],
  ['오전 수업', ['독서·토론', '글쓰기·책 만들기', '영어·외국어', '다문화·세계시민', '코딩·로봇', 'AI·디지털', '기초학력·맞춤', '역사·문화유산', '진로']],
  ['중간놀이', ['체육·놀이', '자전거·도전활동']],
  ['점심 뒤', ['숲·생태', '텃밭·농사', '기후·환경', '바다·해양', '마을연계', '수영', '골프·승마·스키']],
  ['오후 수업', ['음악·오케스트라', '국악·전통', '미술·공예', '연극·뮤지컬', '무용·댄스', '영화·영상제작']],
  ['다 같이', ['학생자치', '인성·마음']],
  ['방과후', ['돌봄']]
];
const slotOf = (t: string) => SLOT.findIndex((s) => s[1].includes(t));
const km = (a: number, b: number, c: number, d: number) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * 6371; };
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const EMPTY: Ans = { q1: [], q2: null, sd: '', sg: '', q4: null, q5: [] };
const SIDO = SIDO_ORDER.filter((d) => d !== '광주권' && d !== '전남권');

function loadScript(src: string) {
  return new Promise<void>((ok, fail) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => ok(); s.onerror = () => fail(new Error(src)); document.head.appendChild(s); });
}

function rank(S: S[], A: Ans) {
  const want = new Set(A.q1.flatMap((k) => Q1[k].t || [])), pers = new Set(A.q2 != null ? Q2[A.q2].t : []), need = A.q5.map((k) => Q5[k].k).filter(Boolean) as string[];
  const key = JSON.stringify(A);
  let pool = S, center: [number, number] | null = null, widened = '';
  if (A.sd) {
    const inS = S.filter((s) => s.d === A.sd);
    if (A.q4 === 0 && A.sg) {
      const g = inS.filter((s) => s.u === A.sg && s.la != null);
      center = g.length ? [g.reduce((a, s) => a + (s.la as number), 0) / g.length, g.reduce((a, s) => a + (s.lo as number), 0) / g.length] : null;
      const near = (r: number) => (s: S) => !!center && s.la != null && s.lo != null && km(center[0], center[1], s.la, s.lo) <= r;
      pool = S.filter((s) => (s.d === A.sd && s.u === A.sg) || near(30)(s));
      if (pool.length < 6 && center) { pool = S.filter(near(50)); widened = '가까운 학교가 적어서 약 50km까지 넓혀 찾았어요.'; }
      if (pool.length < 3) { pool = inS; widened = `가까운 학교가 적어서 ${A.sd} 전체에서 찾았어요.`; }
    } else if (A.q4 !== 2) pool = inS;
  }
  let list: Ranked[] = pool.map((s) => {
    let sc = 0; const hit: string[] = [], ph: string[] = [], nh: string[] = [];
    for (const t of s.tg) { if (want.has(t)) { sc += 3 + (s.ev[t] ? 1 : 0); hit.push(t); } if (pers.has(t) && !want.has(t)) { sc += 1.5; ph.push(t); } }
    for (const t of need) if (s.tg.includes(t)) { sc += 2.5; nh.push(t); }
    if (A.q4 === 2 && s.tg.includes('농산어촌유학')) sc += 1;
    if (A.q4 === 2 && A.sd && s.d === A.sd) sc += 1;
    if (s.pr.length) sc += 0.5;
    return { s, sc: sc + hash(key + s.g) * 0.9, hit, ph, nh };
  }).sort((a, b) => b.sc - a.sc);
  // 같은 시·군·구가 몰리지 않게
  if (A.q4 !== 0) { const out: Ranked[] = [], rest: Ranked[] = [], seen = new Set<string>(); for (const r of list) { const k = r.s.d + r.s.u; if (!seen.has(k) && out.length < 30) { seen.add(k); out.push(r); } else rest.push(r); } list = [...out, ...rest]; }
  return { list, center, widened };
}

function Day({ r }: { r: Ranked }) {
  const s = r.s, used = new Set<string>(), slots: { i: number; t: string; e: Ev }[] = [];
  for (const t of [...r.hit, ...r.nh, ...r.ph, ...s.tg]) {
    if (used.has(t) || !s.ev[t]) continue; const i = slotOf(t); if (i < 0 || slots.some((x) => x.i === i)) continue;
    used.add(t); slots.push({ i, t, e: s.ev[t] }); if (slots.length >= 4) break;
  }
  if (!slots.length) return null;
  slots.sort((a, b) => a.i - b.i);
  return (
    <div className="mq-day">
      <h3>{s.n.replace(/초등학교/, '초')}에서 보내는 하루</h3>
      {slots.map((x) => {
        let h = x.e.p || (x.t === '돌봄' && x.e.c ? x.e.c : x.t); const d = x.e.s || '';
        if (h.length > 38) h = h.slice(0, 36).replace(/[\s(·,]+\S*$/, '') + '…';
        return <div className="mq-slot" key={x.i}><div className="mq-t">{SLOT[x.i][0]}</div><div><div className="mq-h">{h}</div>{d && d !== h ? <div className="mq-d">{d}</div> : null}</div></div>;
      })}
      <p className="mq-src">학교 소개글과 학교알리미 공시에 나온 활동을 하루 흐름에 놓아 봤어요. 실제 시간표·요일은 학교마다 달라요.</p>
    </div>
  );
}

function OptBtn({ o, on, onClick }: { o: Opt; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className="mq-opt" aria-pressed={on} onClick={onClick}>
      <span className="mq-ic" dangerouslySetInnerHTML={{ __html: I[o.i] }} />
      <span className="mq-lb"><b>{o.b}</b>{o.s ? <small>{o.s}</small> : null}</span>
      <i className="mq-ck" />
    </button>
  );
}

export default function MatchQuiz() {
  const [S, setS] = useState<S[] | null>(null);
  const [err, setErr] = useState(false);
  const [view, setView] = useState<'start' | 'q' | 'r'>('start');
  const [step, setStep] = useState(0);
  const [A, setA] = useState<Ans>(EMPTY);
  const [page, setPage] = useState(0);
  const [toast, setToast] = useState('');
  const cv = useRef<HTMLCanvasElement>(null);
  const api = useRef<Api | null>(null);
  const [has3d, setHas3d] = useState(false);

  useEffect(() => {
    fetch('/match/schools.json').then((r) => r.json()).then((d: S[]) => {
      setS(d);
      const a = readHash(d); if (a) { setA(a); setView('r'); }
    }).catch(() => setErr(true));
  }, []);
  useEffect(() => {
    let dead = false;
    window.__match3dLoad ??= (window.THREE ? Promise.resolve() : loadScript('/vendor/three.min.js')).then(() => loadScript('/vendor/match3d.js'));
    window.__match3dLoad.then(() => { if (dead || !cv.current || !window.Quiz3D) return; api.current = window.Quiz3D(cv.current); if (api.current) setHas3d(true); }).catch(() => {});
    return () => { dead = true; api.current?.stop(); api.current = null; };
  }, []);
  useEffect(() => { api.current?.set(view === 'start' ? 'start' : view === 'q' ? 'quiz' : 'result', (step / 4) * 0.85); }, [view, step, has3d]);

  const sgg = useMemo(() => (S && A.sd ? [...new Set(S.filter((s) => s.d === A.sd).map((s) => s.u))].sort((a, b) => a.localeCompare(b, 'ko')) : []), [S, A.sd]);
  const sidoList = useMemo(() => (S ? SIDO.filter((d) => S.some((s) => s.d === d)) : []), [S]);
  const R = useMemo(() => (S && view === 'r' ? rank(S, A) : null), [S, A, view]);

  function readHash(d: S[]): Ans | null {
    const m = location.hash.match(/^#r-([0-9x]+)-([0-9x])-(\d+|x)-(\d+|x)-([0-9x])-([0-9x]+)$/); if (!m) return null;
    const n = (v: string) => (v === 'x' ? null : +v);
    const sl = SIDO.filter((x) => d.some((s) => s.d === x)), sd = m[3] === 'x' ? '' : sl[+m[3]] || '';
    const sg = sd && m[4] !== 'x' ? [...new Set(d.filter((s) => s.d === sd).map((s) => s.u))].sort((a, b) => a.localeCompare(b, 'ko'))[+m[4]] || '' : '';
    const a = { q1: m[1] === 'x' ? [] : [...m[1]].map(Number).slice(0, 3), q2: n(m[2]), sd, sg, q4: n(m[5]), q5: m[6] === 'x' ? [] : [...m[6]].map(Number) };
    return a.q1.length ? a : null;
  }
  useEffect(() => {
    if (view !== 'r' || !S) return;
    const sd = sidoList.indexOf(A.sd), sg = A.sd ? sgg.indexOf(A.sg) : -1;
    const h = ['r', A.q1.join('') || 'x', A.q2 ?? 'x', sd < 0 ? 'x' : sd, sg < 0 ? 'x' : sg, A.q4 ?? 'x', A.q5.join('') || 'x'].join('-');
    history.replaceState(null, '', '#' + h);
  }, [view, A, S, sidoList, sgg]);

  const go = (v: 'start' | 'q' | 'r') => { setView(v); window.scrollTo(0, 0); };
  const restart = () => { history.replaceState(null, '', location.pathname); setA(EMPTY); setStep(0); setPage(0); go('start'); };
  const say = (t: string) => { setToast(t); setTimeout(() => setToast(''), 1800); };

  const ok = [A.q1.length > 0, A.q2 !== null, true, A.q4 !== null, A.q5.length > 0][step];
  const next = () => { if (step < 4) { const s = step + 1; if (s === 3 && !A.sd) setA((a) => ({ ...a, q4: 2 })); setStep(s); } else { setPage(0); go('r'); } };
  const pickAuto = (patch: Partial<Ans>) => { setA((a) => ({ ...a, ...patch })); setTimeout(() => setStep((s) => s + 1), 220); };

  const Q = [
    { t: '아이 눈이 반짝이는 순간은 언제인가요?', s: '세 개까지 고를 수 있어요.',
      body: <div className="mq-opts">{Q1.map((o, k) => <OptBtn key={k} o={o} on={A.q1.includes(k)} onClick={() => setA((a) => { const q = a.q1.includes(k) ? a.q1.filter((x) => x !== k) : [...a.q1, k].slice(-3); return { ...a, q1: q }; })} />)}</div> },
    { t: '우리 아이는 어떤 아이에 가까운가요?', s: '하나만 골라 주세요.',
      body: <div className="mq-opts one">{Q2.map((o, k) => <OptBtn key={k} o={o} on={A.q2 === k} onClick={() => pickAuto({ q2: k })} />)}</div> },
    { t: '어느 지역에서 찾아볼까요?', s: '지금 사는 곳이나 옮겨 갈 곳을 골라 주세요. 아직 모르면 비워 두세요.',
      body: <div className="mq-sel">
        <label htmlFor="mq-sd">시·도</label>
        <select id="mq-sd" value={A.sd} onChange={(e) => setA((a) => ({ ...a, sd: e.target.value, sg: '', q4: e.target.value ? a.q4 : 2 }))}>
          <option value="">아직 정하지 않았어요 (전국)</option>{sidoList.map((d) => <option key={d}>{d}</option>)}
        </select>
        {A.sd ? <><label htmlFor="mq-sg">시·군·구</label><select id="mq-sg" value={A.sg} onChange={(e) => setA((a) => ({ ...a, sg: e.target.value }))}><option value="">시·도 전체</option>{sgg.map((u) => <option key={u}>{u}</option>)}</select></> : null}
      </div> },
    { t: '학교까지는 어떻게 다닐 생각인가요?', s: '',
      body: <div className="mq-opts one">{Q4.map((o, k) => <OptBtn key={k} o={o} on={A.q4 === k} onClick={() => pickAuto({ q4: k })} />)}</div> },
    { t: '꼭 있었으면 하는 것이 있나요?', s: '여러 개 골라도 돼요.',
      body: <div className="mq-opts one">{Q5.map((o, k) => <OptBtn key={k} o={o} on={A.q5.includes(k)} onClick={() => setA((a) => ({ ...a, q5: k === 4 ? [4] : a.q5.includes(k) ? a.q5.filter((x) => x !== k) : [...a.q5.filter((x) => x !== 4), k] }))} />)}</div> }
  ][step];

  const list = R ? R.list.slice(page * 3, page * 3 + 3) : [];
  const place = A.sd ? (A.sg && A.q4 === 0 ? `${A.sd} ${A.sg} 가까이` : A.q4 === 2 ? '전국' : A.sd) : '전국';
  const chips = [...A.q1.map((k) => Q1[k].b), A.q2 != null && A.q2 < 4 ? Q2[A.q2].b : null, ...A.q5.filter((k) => k < 4).map((k) => Q5[k].b)].filter(Boolean) as string[];
  const copy = async () => {
    const txt = `우리 아이와 잘 맞는 작은학교: ${list.map((r) => r.s.n).join(', ')}\n${location.href}`;
    try { await navigator.clipboard.writeText(txt); say('복사했어요. 가족에게 붙여 넣어 보내세요.'); } catch { say('복사가 안 돼요. 주소창의 주소를 직접 복사해 주세요.'); }
  };

  return (
    <div className={'mq mq-' + view}>
      <div className="mq-stage"><canvas ref={cv} role="img" aria-label="아이와 강아지가 길을 따라 남색 지붕 학교로 걸어가는 3D 장면" /></div>

      {view === 'start' ? (
        <section className="mq-start">
          <h1>우리 아이와 꼭 맞는 작은학교, 찾아볼까요?</h1>
          <p className="lead-line">질문 다섯 개면 돼요. 답할 때마다 아이가 학교에 한 걸음씩 가까워져요. 아이가 좋아하는 것과 지낼 곳을 고르면 잘 어울리는 학교 세 곳과 그 학교에서 보내는 하루를 보여 드려요.</p>
          <button type="button" className="btn mq-big" disabled={!S} onClick={() => { setA(EMPTY); setStep(0); go('q'); }}>{S ? '시작하기' : err ? '학교 자료를 불러오지 못했어요' : '학교 자료를 불러오는 중이에요…'}</button>
          <a className="btn secondary mq-full mq-skip" href="/schools">질문 없이 지도·목록으로 보기</a>
          <p className="mq-fine">답한 내용은 어디에도 저장하지 않아요. 전국 전교생 60명 이하 초등학교 1,731곳 중에서 찾아요(학교알리미 2026년 공시 기준).</p>
        </section>
      ) : null}

      {view === 'q' && Q ? (
        <section className="mq-q">
          <div className="mq-prog"><i style={{ width: `${((step + 1) / 5) * 100}%` }} /></div>
          <div className="mq-meta">질문 {step + 1} / 5</div>
          <h1>{Q.t}</h1>
          {Q.s ? <p className="lead-line">{Q.s}</p> : null}
          {Q.body}
          <div className="mq-row">
            <button type="button" className="btn secondary" onClick={() => (step > 0 ? setStep(step - 1) : go('start'))}>이전</button>
            <button type="button" className="btn mq-grow" disabled={!ok} onClick={next}>{step === 4 ? '결과 보기' : '다음'}</button>
          </div>
        </section>
      ) : null}

      {view === 'r' && R ? (
        <section className="mq-r">
          <div className="mq-meta">{place}에서 찾았어요</div>
          <h1>이런 아이에게 잘 어울리는 작은학교 세 곳</h1>
          {R.widened ? <p className="lead-line">{R.widened}</p> : null}
          <div className="tags mq-tags">{chips.map((t) => <span className="tag" key={t}>{t}</span>)}</div>
          {list.length ? list.map((r) => {
            const s = r.s, c = R.center, dist = c && s.la != null && s.lo != null ? Math.round(km(c[0], c[1], s.la, s.lo)) : null;
            const why = [...r.hit, ...r.nh, ...r.ph], others = s.tg.filter((t) => !why.includes(t));
            return (
              <article className="mq-school" key={s.g}>
                <div className="mq-meta">{s.u} · {s.d} · {s.y}{dist != null ? ` · 약 ${dist}km` : ''}</div>
                <h2>{s.n}</h2>
                {s.ti ? <p className="mq-ti">{s.ti}</p> : null}
                <dl className="mq-kv">
                  {s.st ? <><dt>학생</dt><dd><b>{s.st}명</b><span className="mq-dots" aria-hidden="true">{Array.from({ length: s.st }, (_, i) => <i key={i} />)}</span></dd></> : null}
                  <dt>닿은 점</dt>
                  <dd><span className="tags">{why.map((t) => <span className="tag mq-hit" key={t}>{t}</span>)}{others.slice(0, 3).map((t) => <span className="tag" key={t}>{t}</span>)}{others.length > 3 ? <span className="tag tag-more">+{others.length - 3}</span> : null}</span></dd>
                </dl>
                <Day r={r} />
                <a className="btn secondary mq-full" href={`/schools/${encodeURIComponent(s.g)}`}>학교 소개 더 보기</a>
              </article>
            );
          }) : <article className="mq-school"><p className="lead-line">조건에 맞는 학교를 찾지 못했어요. 지역을 넓혀 다시 해 보세요.</p></article>}
          <div className="mq-share">
            <div className="notice">
              <b className="notice-title">가족과 같이 보기</b>
              <p>고른 답이 담긴 주소를 복사해요. 받은 사람도 같은 세 학교를 보게 돼요.</p>
              <button type="button" className="btn mq-full" onClick={copy}>결과 주소 복사하기</button>
              <div className="mq-row">
                <button type="button" className="btn secondary mq-grow" onClick={() => { setPage((p) => (p + 1) % Math.max(1, Math.ceil(Math.min(R.list.length, 30) / 3))); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>다른 세 곳 더 보기</button>
                <button type="button" className="btn secondary mq-grow" onClick={restart}>다시 해 보기</button>
              </div>
              <a className="mq-all" href="/schools">지도·목록으로 모든 학교 보기 ›</a>
            </div>
          </div>
        </section>
      ) : null}
      {toast ? <div className="mq-toast" role="status">{toast}</div> : null}
    </div>
  );
}
