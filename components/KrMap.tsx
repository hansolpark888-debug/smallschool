'use client';
// 전국 지도: 시도 경계(전체 보기) → 시도를 고르면 그 시도의 시군구 경계로 확대. 학교는 공시 좌표에 점으로 찍습니다.
// 경계 자료: public/kr-map.json (통계청 행정구역 경계 2025.1, vuski/admdongkor 가공본을 합쳐 단순화, scripts/build-kr-map.py)
// 터치(2026-12-07): 두 손가락 확대·축소, 끌어서 이동, 두 번 탭 확대, 시·도 탭 → 부드럽게 확대, 점 탭 → 학교 카드.
// 외부 지도 서비스 없이 SVG viewBox 만 움직입니다. '동작 줄이기' 설정이면 애니메이션 없이 바로 이동합니다.
// 쉬운 지도(2026-12-10, 사용자 피드백 "광역 경계라 위치 찾기 어려움"):
//  - 처음부터 시·군·구 경계를 그리고, 작은학교 수만큼 노랗게(많을수록 진하게) 칠함. 시·도 경계는 굵은 선.
//  - 전국 보기에선 점 대신 색으로, 확대하면 점·시군구 이름이 나타남.
//  - 시·도 → 시·군·구 순서로 누르면 그 시·군·구로 확대하고 학교 이름표·'N곳 목록 보기' 판을 보여 줌.
//  - 손가락이 닿는 순간 그 지역이 바로 밝아져서(누름 반응) 무엇을 눌렀는지 알 수 있음.
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { groupOf, sidoLabel } from '@/lib/regions';
import type { School } from '@/lib/types';
import { distKm, type LatLng } from '@/lib/geo';
import { LANG_KEY } from '@/lib/i18n/langs';

type Shape = { d: string; cx: number; cy: number; bbox: [number, number, number, number] };
type MapData = { w: number; h: number; lng0: number; lat1: number; kx: number; s: number; sido: (Shape & { sido: string })[]; sigungu: (Shape & { sido: string; name: string; dx?: number })[] };
type V = [number, number, number, number]; // viewBox x, y, w, h
type Pin = Pick<School, 'slug' | 'name' | 'lat' | 'lng' | 'region_sido' | 'region_sigungu'> & Partial<Pick<School, 'total_students' | 'type'>>;
let cache: Promise<MapData> | null = null;

// 작은학교 수 색 단계(0 / 1~4 / 5~9 / 10~14 / 15곳 이상). 남색 점이 잘 보이도록 노랑~주황 한 계열
export const STEPS = [
  { min: 0, label: '0', c: '#eef2f8' },
  { min: 1, label: '1~4', c: '#fff3c7' },
  { min: 5, label: '5~9', c: '#ffe08c' },
  { min: 10, label: '10~14', c: '#ffc94f' },
  { min: 15, label: '15+', c: '#f6a72a' }
];
const stepOf = (n: number) => { let i = 0; for (let j = 0; j < STEPS.length; j++) if (n >= STEPS[j].min) i = j; return i; };
// 경계 자료(2025.1)와 학교 자료(2026) 이름이 다른 곳: 인천 중구 → 2026.7 영종구 출범
const SG_ALIAS: Record<string, string> = { '인천|중구': '영종구' };
const sgOf = (sido: string, name: string) => SG_ALIAS[sido + '|' + name] || name;
const short = (n: string) => (n.length > 2 ? n.replace(/(시|군)$/, '') : n);
const schoolShort = (n: string) => n.replace(/초등학교/, '초').replace(/분교장$/, '분교');
// 광역시·특별시처럼 작은 시도는 전국 보기에서 이름을 숨겼다가 확대하면 보여 줌
const MINI = new Set(['서울', '인천', '대전', '세종', '대구', '울산', '부산']);

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// 상자(bbox)를 화면 비율(aspect = 세로/가로)에 맞춰 여백과 함께 감싸는 보기
function fit([x0, y0, x1, y1]: [number, number, number, number], aspect: number, padRatio = 0.12): V {
  let w = x1 - x0, h = y1 - y0;
  const pad = Math.max(w, h) * padRatio + 1; x0 -= pad; y0 -= pad; w += pad * 2; h += pad * 2;
  if (h / w < aspect) { y0 -= (w * aspect - h) / 2; h = w * aspect; } else { x0 -= (h / aspect - w) / 2; w = h / aspect; }
  return [x0, y0, w, h];
}

// me: '내 위치' 버튼으로 받은 현재 위치. 화면(브라우저) 안에서 지도를 옮기는 데만 쓰고 어디에도 보내거나 저장하지 않습니다.
export default function KrMap({ schools, favs = [], area = '', sel = '', onPick, me = null }: {
  schools: Pin[]; favs?: string[]; area?: string; sel?: string;
  onPick?: (p: { area: string; sigungu?: string }) => void; me?: LatLng | null;
}) {
  const [M, setM] = useState<MapData | null>(null);
  // 외국어 보기면 이름표가 길어지니(Hwasan ES 등) 겹침 판정을 넓게
  const [wide, setWide] = useState(1);
  useEffect(() => { try { const l = localStorage.getItem(LANG_KEY); if (l && l !== 'ko') setWide(1.8); } catch { /* 저장소 막힘 */ } }, []);
  useEffect(() => { cache = cache || fetch('/kr-map.json').then((r) => r.json()); cache.then(setM).catch(() => { cache = null; }); }, []);

  // ---- 바탕 보기(전국 / 시도 / 내 위치) 계산 ----
  const g = useMemo(() => {
    if (!M) return null;
    const x = (lng: number) => (lng - M.lng0) * M.kx * M.s;
    const y = (lat: number) => (M.lat1 - lat) * M.s;
    const sd = !me && area ? M.sido.find((r) => r.sido === area) || null : null;
    const sgg = me ? M.sigungu : sd ? M.sigungu.filter((r) => r.sido === area) : [];
    // 멀리 떨어진 섬 군(울릉군)은 시도를 확대할 때 본토 옆으로 옮겨 그림
    const shift: Record<string, number> = {}; for (const r of sgg) if (r.dx) shift[r.name] = r.dx;
    const dxOf = (sg: string) => (sd && shift[sg]) || 0;
    const placed = schools.filter((s) => s.lat != null && s.lng != null);
    // 시군구·시도별 작은학교 수 (지금 필터에 맞는 학교 기준)
    const cnt: Record<string, number> = {}, sidoCnt: Record<string, number> = {};
    for (const s of schools) { const a = groupOf(s.region_sido); cnt[a + '|' + s.region_sigungu] = (cnt[a + '|' + s.region_sigungu] || 0) + 1; sidoCnt[a] = (sidoCnt[a] || 0) + 1; }
    const nOf = (sido: string, name: string) => cnt[sido + '|' + sgOf(sido, name)] || 0;
    const selShape = sd && sel ? sgg.find((r) => sgOf(r.sido, r.name) === sel) || null : null;
    const nearest = me ? placed.map((s) => ({ slug: s.slug, d: distKm(me, { lat: s.lat!, lng: s.lng! }) })).sort((a, b) => a.d - b.d) : [];
    let vb: V;
    if (me) {
      const km = Math.min(60, Math.max(6, (nearest[Math.min(4, nearest.length - 1)]?.d ?? 20) * 1.3));
      const r = km * M.s / 111.2;
      vb = [x(me.lng) - r, y(me.lat) - r * 0.9, r * 2, r * 1.8];
    } else if (selShape) {
      const dx = selShape.dx || 0;
      const [bx0, by0, bx1, by1] = selShape.bbox;
      // 아래쪽 안내판(N곳 목록 보기)에 가리지 않게 아래 여백을 더 둠
      vb = fit([bx0 + dx, by0 - (by1 - by0) * 0.08, bx1 + dx, by1 + (by1 - by0) * 0.38], 0.95, 0.1);
    } else if (sd) {
      let [x0, y0, x1, y1] = sd.bbox;
      for (const r of sgg) if (r.dx) { x1 = Math.max(x1, r.bbox[0] + r.dx + Math.min(r.bbox[2] - r.bbox[0], 16) + 2); y0 = Math.min(y0, r.bbox[1] - 2); y1 = Math.max(y1, r.bbox[3] + 2); }
      let w = x1 - x0, h = y1 - y0;
      const pad = Math.max(w, h) * 0.06 + 1; x0 -= pad; y0 -= pad; w += pad * 2; h += pad * 2;
      if (h / w < 0.75) { y0 -= (w * 0.75 - h) / 2; h = w * 0.75; } else if (h / w > 1.1) { x0 -= (h / 1.1 - w) / 2; w = h / 1.1; }
      vb = [x0, y0, w, h];
    } else vb = [8, 0, M.w - 8, M.h];
    const nat: V = [8, 0, M.w - 8, M.h];
    return { x, y, sd, sgg, dxOf, placed, nearest, vb, nat, k: vb[2] / 560, nOf, sidoCnt, selShape };
  }, [M, schools, area, sel, me]);

  // ---- 화면 이동 상태 (React 다시 그리기 없이 viewBox 만 바꿈) ----
  const svgRef = useRef<SVGSVGElement>(null);
  const view = useRef<V | null>(null);
  const baseRef = useRef<V>([0, 0, 1, 1]);
  const natRef = useRef<V>([0, 0, 1, 1]);
  const raf = useRef(0);
  const [zoomed, setZoomed] = useState(false);
  const [card, setCard] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const apply = useCallback((v: V) => {
    view.current = v;
    const svg = svgRef.current; if (!svg) return;
    svg.setAttribute('viewBox', v.map((n) => n.toFixed(2)).join(' '));
    const base = baseRef.current;
    const kz = v[2] / 560; // 글자·점이 화면에서 늘 비슷한 크기로 보이게
    const boost = Math.min(2.4, Math.max(1, Math.pow(base[2] / v[2], 0.45))); // 확대할수록 점은 조금씩 크게
    svg.style.setProperty('--k', kz.toFixed(4));
    svg.style.setProperty('--kd', (kz * boost).toFixed(4));
    const ratio = v[2] / base[2]; // 확대 정도에 따라 점·이름 보이기
    svg.classList.toggle('z1', ratio < 0.55);
    svg.classList.toggle('z2', ratio < 0.3);
    setZoomed(v[2] < base[2] * 0.97);
  }, []);

  // 화면 비율·범위 안으로 맞추기
  const clamp = useCallback((v: V): V => {
    const base = baseRef.current, nat = natRef.current;
    const aspect = base[3] / base[2];
    const maxW = Math.max(base[2], nat[2]);
    const minW = base[2] / (me ? 4 : area ? 10 : 24);
    const cx0 = v[0] + v[2] / 2, cy0 = v[1] + v[3] / 2;
    const w = Math.min(maxW, Math.max(minW, v[2])), h = w * aspect;
    const bx0 = Math.min(base[0], nat[0]), by0 = Math.min(base[1], nat[1]);
    const bx1 = Math.max(base[0] + base[2], nat[0] + nat[2]), by1 = Math.max(base[1] + base[3], nat[1] + nat[3]);
    const cx = Math.min(bx1, Math.max(bx0, cx0)), cy = Math.min(by1, Math.max(by0, cy0));
    return [cx - w / 2, cy - h / 2, w, h];
  }, [me, area]);

  const stop = () => { if (raf.current) cancelAnimationFrame(raf.current); raf.current = 0; };
  const animateTo = useCallback((to: V, ms = 460) => {
    stop();
    const from = view.current;
    if (!from || reduced() || ms <= 0) { apply(to); return; }
    const t0 = performance.now();
    const fc = [from[0] + from[2] / 2, from[1] + from[3] / 2], tc = [to[0] + to[2] / 2, to[1] + to[3] / 2];
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms), e = ease(t);
      const w = Math.exp(Math.log(from[2]) * (1 - e) + Math.log(to[2]) * e);
      const h = Math.exp(Math.log(from[3]) * (1 - e) + Math.log(to[3]) * e);
      const cx = fc[0] + (tc[0] - fc[0]) * e, cy = fc[1] + (tc[1] - fc[1]) * e;
      apply([cx - w / 2, cy - h / 2, w, h]);
      raf.current = t < 1 ? requestAnimationFrame(step) : 0;
    };
    raf.current = requestAnimationFrame(step);
  }, [apply]);

  // 바탕 보기가 바뀌면(시도 선택·전국 보기·내 위치) 부드럽게 옮겨 감
  const baseKey = g ? g.vb.map((n) => n.toFixed(1)).join(' ') : '';
  useLayoutEffect(() => {
    if (!g) return;
    baseRef.current = g.vb; natRef.current = g.nat;
    setCard(null);
    if (!view.current) apply(g.vb); else animateTo(g.vb, 560);
  }, [baseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stop(), []);

  // 화면 좌표 ↔ 지도 좌표 (preserveAspectRatio: xMidYMid meet)
  const geom = (v: V) => {
    const r = svgRef.current!.getBoundingClientRect();
    const s = Math.min(r.width / v[2], r.height / v[3]);
    return { r, s, ox: (r.width - v[2] * s) / 2, oy: (r.height - v[3] * s) / 2 };
  };
  const toMap = (v: V, cx: number, cy: number) => { const { r, s, ox, oy } = geom(v); return { x: v[0] + (cx - r.left - ox) / s, y: v[1] + (cy - r.top - oy) / s }; };
  // 지도 점 (mx,my) 이 화면 (cx,cy) 에 오도록, 너비 w 인 보기
  const viewAt = (mx: number, my: number, cx: number, cy: number, w: number): V => {
    const base = baseRef.current; const h = w * (base[3] / base[2]);
    const { r } = geom([0, 0, w, h]); const s = Math.min(r.width / w, r.height / h);
    const ox = (r.width - w * s) / 2, oy = (r.height - h * s) / 2;
    return [mx - (cx - r.left - ox) / s, my - (cy - r.top - oy) / s, w, h];
  };
  const zoomBy = (f: number, cx?: number, cy?: number, ms = 320) => {
    const v = view.current; if (!v) return;
    const r = svgRef.current!.getBoundingClientRect();
    const px = cx ?? r.left + r.width / 2, py = cy ?? r.top + r.height / 2;
    const p = toMap(v, px, py);
    animateTo(clamp(viewAt(p.x, p.y, px, py, v[2] / f)), ms);
  };

  // ---- 손가락·마우스 ----
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const gest = useRef<{ v: V; p: { x: number; y: number }; d?: number; mid?: { x: number; y: number }; moved: number; multi: boolean; t0: number; target: Element | null; vel: { x: number; y: number; t: number }[] } | null>(null);
  const lastTap = useRef<{ x: number; y: number; t: number } | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClick = useRef(false);

  const startFrom = (multi: boolean, target: Element | null, moved = 0) => {
    const list = [...pts.current.values()];
    const v = view.current!;
    if (list.length >= 2) {
      const [a, b] = list;
      gest.current = { v, p: a, d: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, moved, multi: true, t0: performance.now(), target, vel: [] };
    } else if (list.length === 1) {
      gest.current = { v, p: list[0], moved, multi, t0: performance.now(), target, vel: [] };
    } else gest.current = null;
  };

  // 누름 반응: 손가락이 닿은 지역(전국 보기면 그 시·도 전체)을 바로 밝게
  const pressed = useRef<Element[]>([]);
  const unpress = () => { for (const el of pressed.current) el.classList.remove('press'); pressed.current = []; };
  const press = (target: Element | null) => {
    unpress();
    const el = target?.closest?.('[data-sg],[data-sido]') as SVGElement | null; if (!el || !svgRef.current) return;
    const els: Element[] = [el];
    if (!g?.sd && !me && el.dataset.sido) { const o = svgRef.current.querySelector(`[data-o="${el.dataset.sido}"]`); if (o) els.push(o); }
    for (const x of els) x.classList.add('press');
    pressed.current = els;
  };

  function onDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stop();
    if (pts.current.size === 0) press(e.target as Element); else unpress();
    if (!touched) setTouched(true);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 일부 브라우저 */ }
    const prev = gest.current;
    startFrom(pts.current.size > 1 || !!prev?.multi, prev?.target ?? (e.target as Element), prev?.moved ?? 0);
  }
  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const G = gest.current; if (!G || !view.current) return;
    const list = [...pts.current.values()];
    if (list.length >= 2 && G.d && G.mid) {
      const [a, b] = list;
      const d = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const p = toMap(G.v, G.mid.x, G.mid.y);
      apply(clamp(viewAt(p.x, p.y, mid.x, mid.y, G.v[2] * (G.d / Math.max(d, 1)))));
      G.moved = Math.max(G.moved, 99); unpress();
    } else if (list.length === 1) {
      const c = list[0];
      const dist = Math.hypot(c.x - G.p.x, c.y - G.p.y);
      G.moved = Math.max(G.moved, dist);
      if (G.moved < 6) return; // 살짝 떨린 건 탭으로 봄
      unpress();
      const p = toMap(G.v, G.p.x, G.p.y);
      apply(clamp(viewAt(p.x, p.y, c.x, c.y, G.v[2])));
      G.vel.push({ x: c.x, y: c.y, t: performance.now() }); if (G.vel.length > 5) G.vel.shift();
    }
  }
  function onUp(e: React.PointerEvent<SVGSVGElement>) {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.delete(e.pointerId);
    const G = gest.current;
    if (pts.current.size > 0) { startFrom(true, G?.target ?? null, G?.moved ?? 99); return; }
    gest.current = null;
    setTimeout(unpress, 180);
    if (!G || e.type === 'pointercancel') return;
    if (G.moved >= 6 || G.multi) {
      suppressClick.current = true;
      // 손을 떼도 살짝 미끄러지게(관성)
      const vs = G.vel; if (G.multi || vs.length < 2 || reduced()) return;
      const a = vs[0], b = vs[vs.length - 1], dt = b.t - a.t;
      if (dt <= 0 || performance.now() - b.t > 80) return;
      let vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt; // px/ms
      if (Math.hypot(vx, vy) < 0.25) return;
      let last = performance.now();
      const step = (now: number) => {
        const dtt = now - last; last = now;
        const v = view.current!; const { s } = geom(v);
        apply(clamp([v[0] - (vx * dtt) / s, v[1] - (vy * dtt) / s, v[2], v[3]]));
        const decay = Math.pow(0.994, dtt); vx *= decay; vy *= decay;
        raf.current = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
      };
      raf.current = requestAnimationFrame(step);
      return;
    }
    // 탭: 두 번 탭이면 확대, 아니면 잠깐 기다렸다가 한 번 탭 동작
    suppressClick.current = true;
    const now = performance.now(), L = lastTap.current;
    if (L && now - L.t < 300 && Math.hypot(L.x - e.clientX, L.y - e.clientY) < 32) {
      lastTap.current = null;
      if (tapTimer.current) clearTimeout(tapTimer.current);
      zoomBy(2.2, e.clientX, e.clientY);
      return;
    }
    lastTap.current = { x: e.clientX, y: e.clientY, t: now };
    const cx = e.clientX, cy = e.clientY, target = G.target;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => tap(cx, cy, target), 260);
  }

  // 한 번 탭: 가까이에 학교 점이 있으면 학교 카드, 아니면 시도/시군구 고르기
  // 시·도 화면에선 먼저 시·군·구를 고르게 하고(점이 촘촘해 잘못 눌리기 쉬움), 시·군·구를 고른 뒤나 크게 확대했을 때만 점을 누를 수 있음
  function tap(cx: number, cy: number, target: Element | null) {
    if (!g || !view.current) return;
    const v = view.current, base = baseRef.current;
    const ratio = v[2] / base[2];
    const dotsOk = !!(me || g.selShape || ratio < (g.sd ? 0.5 : 0.55));
    if (dotsOk) {
      const { s } = geom(v); const p = toMap(v, cx, cy);
      let best: Pin | null = null, bd = 22 / s; // 손가락 기준 22px 안
      for (const sc of g.placed) {
        if (g.selShape && ratio > 0.5 && sc.region_sigungu !== sel) continue; // 고른 시군구 안의 학교만
        const d = Math.hypot(g.x(sc.lng!) + g.dxOf(sc.region_sigungu) - p.x, g.y(sc.lat!) - p.y);
        if (d < bd) { bd = d; best = sc; }
      }
      if (best) { setCard(best.slug); return; }
    }
    const el = target?.closest?.('[data-sido],[data-sg]') as SVGElement | null;
    if (card) { setCard(null); return; }
    if (!el || !onPick || me) return;
    if (!g.sd) {
      // 전국 보기: 그냥 누르면 시·도로, 많이 확대한 상태면 바로 그 시·군·구로
      if (!el.dataset.sido) return;
      if (ratio < 0.3 && el.dataset.sg) onPick({ area: el.dataset.sido, sigungu: el.dataset.sg });
      else onPick({ area: el.dataset.sido });
      return;
    }
    if (el.dataset.sg) { if (el.dataset.sg !== sel) onPick({ area, sigungu: el.dataset.sg }); return; }
    if (el.dataset.sido && el.dataset.sido !== area) onPick({ area: el.dataset.sido }); // 옆 시·도를 누르면 그쪽으로
  }

  // 트랙패드 핀치(ctrl+휠)로 확대 — 일반 휠은 페이지 스크롤 그대로
  useEffect(() => {
    const svg = svgRef.current; if (!svg) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault(); stop();
      const v = view.current; if (!v) return;
      const p = toMap(v, e.clientX, e.clientY);
      apply(clamp(viewAt(p.x, p.y, e.clientX, e.clientY, v[2] * Math.exp(e.deltaY * 0.01))));
    };
    svg.addEventListener('wheel', wheel, { passive: false });
    return () => svg.removeEventListener('wheel', wheel);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (!M || !g) return <figure className="map-box kmap" style={{ margin: 0, aspectRatio: '1 / 1' }} aria-busy="true" />;
  const { x, y, sd, sgg, dxOf, placed, nearest, vb, k, nOf, sidoCnt, selShape } = g;
  const nat = !sd && !me;
  const inView = (cx: number, cy: number) => cx > vb[0] && cx < vb[0] + vb[2] && cy > vb[1] && cy < vb[1] + vb[3];
  const dotR = me ? 6 : selShape ? 6.5 : area ? 3.4 : 2.7;
  const cs = card ? placed.find((s) => s.slug === card) : null;
  const selN = selShape ? nOf(selShape.sido, selShape.name) : 0;
  // 이름표가 겹치지 않게 (화면 기준 크기 k 로 비교)
  const labelled: { x: number; y: number }[] = [];
  const free = (px: number, py: number, w: number, h: number) => {
    if (labelled.some((q) => Math.abs(q.x - px) < w && Math.abs(q.y - py) < h)) return false;
    labelled.push({ x: px, y: py }); return true;
  };
  const nameSchoolsFree = () => { labelled.length = 0; return true; };
  const nameSchools: Pin[] = me
    ? nearest.slice(0, 6).map((n) => placed.find((s) => s.slug === n.slug)!)
    : selShape ? placed.filter((s) => s.region_sigungu === sel).sort((a, b) => (+(b.slug === card) - +(a.slug === card)) || (a.lat! - b.lat!) || (a.lng! - b.lng!)) : [];
  const fillOf = (sido: string, name: string) => STEPS[stepOf(nOf(sido, name))].c;

  return (
    <figure className={'map-box kmap' + (zoomed ? ' zoomed' : '') + (nat ? ' nat' : '') + (selShape ? ' has-sel' : '')} style={{ margin: 0 }}>
      <svg ref={svgRef} role="img" aria-label={(me ? '내 위치 주변' : sel ? `${sidoLabel(area)} ${sel}` : area ? sidoLabel(area) : '전국') + ' 작은학교 위치 지도. 색이 진할수록 작은학교가 많아요. 두 손가락으로 확대, 끌어서 이동할 수 있어요.'}
        style={{ aspectRatio: `${vb[2]} / ${vb[3]}` }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onClickCapture={(e) => { if (e.detail !== 0 || suppressClick.current) { e.preventDefault(); e.stopPropagation(); } suppressClick.current = false; }}>
        {/* 1) 바탕: 전국 보기는 모든 시군구, 시도 보기는 다른 시도를 흐리게 */}
        {nat ? M.sigungu.map((r) => (
          <path key={r.sido + r.name} data-sido={r.sido} data-sg={sgOf(r.sido, r.name)} className="map-rg sgn" d={r.d} vectorEffect="non-scaling-stroke" style={{ fill: fillOf(r.sido, r.name) }}><title>{`${r.sido} ${sgOf(r.sido, r.name)} · 작은학교 ${nOf(r.sido, r.name)}곳`}</title></path>
        )) : M.sido.map((r) => (
          <path key={r.sido} data-sido={sd && r.sido !== area ? r.sido : undefined} className={'map-rg' + (sd && r.sido !== area ? ' dim' : '')} d={r.d} vectorEffect="non-scaling-stroke"><title>{sidoLabel(r.sido)}</title></path>
        ))}
        {/* 2) 시도 보기·내 위치: 시군구 */}
        {sgg.map((r) => {
          const nm = sgOf(r.sido, r.name), n = nOf(r.sido, r.name);
          return <path key={r.sido + r.name} data-sg={me ? undefined : nm} className={'map-rg sg' + (me ? '' : ' pick') + (!me && nm === sel ? ' on' : '') + (selShape && nm !== sel ? ' off' : '')} d={r.d} vectorEffect="non-scaling-stroke" transform={sd && r.dx ? `translate(${r.dx} 0)` : undefined} style={me ? undefined : { fill: fillOf(r.sido, r.name) }}><title>{`${nm} · 작은학교 ${n}곳`}</title></path>;
        })}
        {/* 3) 시도 경계 굵은 선(전국 보기) — 누름 반응 때 시도 전체를 밝힘 */}
        {nat ? M.sido.map((r) => <path key={'o' + r.sido} data-o={r.sido} className="map-sido-line" d={r.d} vectorEffect="non-scaling-stroke" />) : null}
        {selShape ? <path className="map-sel-line" d={selShape.d} vectorEffect="non-scaling-stroke" transform={selShape.dx ? `translate(${selShape.dx} 0)` : undefined} /> : null}
        {sd ? sgg.filter((r) => r.dx).map((r) => <rect key={'inset' + r.name} className="map-inset" x={r.bbox[0] + r.dx! - 2} y={r.bbox[1] - 2} width={Math.min(r.bbox[2] - r.bbox[0], 16) + 4} height={r.bbox[3] - r.bbox[1] + 4} rx={2} vectorEffect="non-scaling-stroke" />) : null}
        {/* 4) 학교 점 */}
        {placed.map((s) => (
          <Link key={s.slug} href={`/schools/${s.slug}`} className={'pin' + (favs.includes(s.slug) ? ' fav' : '') + (s.slug === card ? ' on' : '') + (selShape && s.region_sigungu !== sel ? ' out' : '')} aria-label={s.name}>
            <circle cx={(x(s.lng!) + dxOf(s.region_sigungu)).toFixed(2)} cy={y(s.lat!).toFixed(2)} style={{ r: `calc(var(--kd, ${k}) * ${dotR}px)` } as React.CSSProperties} vectorEffect="non-scaling-stroke"><title>{s.name}</title></circle>
          </Link>
        ))}
        {/* 5) 이름표 */}
        {nat ? M.sigungu.map((r) => <text key={'l' + r.sido + r.name} className="map-name sgl" x={r.cx} y={r.cy} style={{ fontSize: `calc(var(--k, ${k}) * 14px)`, strokeWidth: `calc(var(--k, ${k}) * 3.5px)` }}>{short(sgOf(r.sido, r.name))}</text>) : null}
        {nat ? M.sido.map((r) => (
          <text key={r.sido} className={'map-name sido' + (MINI.has(r.sido) ? ' mini' : '')} x={r.cx} y={r.cy} style={{ fontSize: `calc(var(--k, ${k}) * 15px)`, strokeWidth: `calc(var(--k, ${k}) * 4px)` }}>
            {sidoLabel(r.sido)}<tspan className="map-n">{' ' + (sidoCnt[r.sido] || 0)}</tspan>
          </text>
        )) : null}
        {sd && !selShape ? [...sgg].sort((a, b) => nOf(b.sido, b.name) - nOf(a.sido, a.name)).filter((r) => free(r.cx + (r.dx || 0), r.cy, 34 * k * wide, 13 * k)).map((r) => {
          const nm = sgOf(r.sido, r.name), n = nOf(r.sido, r.name);
          return <text key={'l' + r.name} className={'map-name sgv' + (n ? '' : ' zero')} x={r.cx + (r.dx || 0)} y={r.cy} style={{ fontSize: `calc(var(--k, ${k}) * 12.5px)`, strokeWidth: `calc(var(--k, ${k}) * 3.5px)` }}>
            {short(nm)}{n ? <tspan className="map-n">{' ' + n}</tspan> : null}
          </text>;
        }) : null}
        {me ? sgg.filter((r) => inView(r.cx, r.cy)).map((r) => <text key={'m' + r.sido + r.name} className="map-name faint" x={r.cx} y={r.cy} style={{ fontSize: `calc(var(--k, ${k}) * 16px)`, strokeWidth: `calc(var(--k, ${k}) * 3px)` }}>{r.name}</text>) : null}
        {nameSchoolsFree() && nameSchools.filter((s) => free(x(s.lng!), y(s.lat!), 80 * k * wide, 20 * k)).slice(0, me ? 6 : 24).map((s) => {
          const sx = x(s.lng!) + dxOf(s.region_sigungu), right = sx > vb[0] + vb[2] * 0.62;
          return <text key={'n' + s.slug} className={'map-school' + (s.slug === card ? ' on' : '')} {...(right ? { x: sx - 10 * k, textAnchor: 'end' as const } : { x: sx + 10 * k })} y={y(s.lat!) + 5 * k} style={{ fontSize: `${(me ? 19 : 15) * k}px`, strokeWidth: `${5 * k}px` }}>{schoolShort(s.name)}</text>;
        })}
        {me ? <g className="me-dot" aria-label="내 위치">
          <circle className="me-halo" cx={x(me.lng)} cy={y(me.lat)} r={(22 * k).toFixed(2)} />
          <circle className="me-core" cx={x(me.lng)} cy={y(me.lat)} r={(9 * k).toFixed(2)} vectorEffect="non-scaling-stroke"><title>내 위치</title></circle>
        </g> : null}
      </svg>
      <div className="map-zoom" role="group" aria-label="지도 확대·축소">
        <button type="button" aria-label="확대" onClick={() => zoomBy(1.8)}>+</button>
        <button type="button" aria-label="축소" onClick={() => zoomBy(1 / 1.8)} disabled={!zoomed}>−</button>
        {zoomed ? <button type="button" className="map-reset" aria-label="처음 크기로" onClick={() => { setCard(null); animateTo(baseRef.current); }}>⟲</button> : null}
      </div>
      {cs ? (
        <div className="map-card" role="dialog" aria-label={cs.name} key={cs.slug}>
          <div className="map-card-txt">
            <b>{cs.name}</b>
            <span>{sidoLabel(cs.region_sido)} {cs.region_sigungu}{cs.total_students != null ? <> · {`학생 ${cs.total_students}명`}</> : null}</span>
          </div>
          <Link href={`/schools/${cs.slug}`} className="btn small map-card-go">학교 보기</Link>
          <button type="button" className="map-card-x" aria-label="닫기" onClick={() => setCard(null)}>×</button>
        </div>
      ) : selShape ? (
        <div className="map-card map-sel" key={'sel' + sel}>
          <div className="map-card-txt">
            <b>{sel} <em>{`작은학교 ${selN}곳`}</em></b>
            <span>{selN ? '점을 누르면 학교 이름과 학생 수가 보여요' : '지금 조건에 맞는 학교가 없어요'}</span>
          </div>
          {selN ? <button type="button" className="btn small map-card-go" onClick={() => document.getElementById('result-count')?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' })}>목록 보기</button> : null}
          <button type="button" className="map-card-x" aria-label="선택 풀기" onClick={() => onPick?.({ area, sigungu: '' })}>×</button>
        </div>
      ) : !touched && !me && !zoomed ? <p className="map-hint" aria-hidden="true">{area ? '시·군·구를 눌러 보세요' : '시·도를 누르면 시·군·구가 크게 보여요'}</p> : null}
      {!me ? (
        <figcaption className="map-foot">
          <span className="map-legend" aria-label="색이 진할수록 작은학교가 많아요">
            <span className="ml-t">작은학교</span>
            {STEPS.map((st) => <span key={st.label} className="ml-c"><i style={{ background: st.c }} />{st.label}</span>)}
          </span>
          <span className="map-src">경계: 통계청(2025)</span>
        </figcaption>
      ) : <figcaption className="map-foot"><span className="map-src">경계: 통계청(2025) · 위치는 대략값</span></figcaption>}
    </figure>
  );
}
