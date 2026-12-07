'use client';
// 전국 지도: 시도 경계(전체 보기) → 시도를 고르면 그 시도의 시군구 경계로 확대. 학교는 공시 좌표에 점으로 찍습니다.
// 경계 자료: public/kr-map.json (통계청 행정구역 경계 2025.1, vuski/admdongkor 가공본을 합쳐 단순화, scripts/build-kr-map.py)
// 터치(2026-12-07): 두 손가락 확대·축소, 끌어서 이동, 두 번 탭 확대, 시·도 탭 → 부드럽게 확대, 점 탭 → 학교 카드.
// 외부 지도 서비스 없이 SVG viewBox 만 움직입니다. '동작 줄이기' 설정이면 애니메이션 없이 바로 이동합니다.
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { sidoLabel } from '@/lib/regions';
import type { School } from '@/lib/types';
import { distKm, type LatLng } from '@/lib/geo';

type Shape = { d: string; cx: number; cy: number; bbox: [number, number, number, number] };
type MapData = { w: number; h: number; lng0: number; lat1: number; kx: number; s: number; sido: (Shape & { sido: string })[]; sigungu: (Shape & { sido: string; name: string; dx?: number })[] };
type V = [number, number, number, number]; // viewBox x, y, w, h
type Pin = Pick<School, 'slug' | 'name' | 'lat' | 'lng' | 'region_sido' | 'region_sigungu'> & Partial<Pick<School, 'total_students' | 'type'>>;
let cache: Promise<MapData> | null = null;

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
    const nearest = me ? placed.map((s) => ({ slug: s.slug, d: distKm(me, { lat: s.lat!, lng: s.lng! }) })).sort((a, b) => a.d - b.d) : [];
    let vb: V;
    if (me) {
      const km = Math.min(60, Math.max(6, (nearest[Math.min(4, nearest.length - 1)]?.d ?? 20) * 1.3));
      const r = km * M.s / 111.2;
      vb = [x(me.lng) - r, y(me.lat) - r * 0.9, r * 2, r * 1.8];
    } else if (sd) {
      let [x0, y0, x1, y1] = sd.bbox;
      for (const r of sgg) if (r.dx) { x1 = Math.max(x1, r.bbox[0] + r.dx + Math.min(r.bbox[2] - r.bbox[0], 16) + 2); y0 = Math.min(y0, r.bbox[1] - 2); y1 = Math.max(y1, r.bbox[3] + 2); }
      let w = x1 - x0, h = y1 - y0;
      const pad = Math.max(w, h) * 0.06 + 1; x0 -= pad; y0 -= pad; w += pad * 2; h += pad * 2;
      if (h / w < 0.75) { y0 -= (w * 0.75 - h) / 2; h = w * 0.75; } else if (h / w > 1.1) { x0 -= (h / 1.1 - w) / 2; w = h / 1.1; }
      vb = [x0, y0, w, h];
    } else vb = [8, 0, M.w - 8, M.h];
    const nat: V = [8, 0, M.w - 8, M.h];
    return { x, y, sd, sgg, dxOf, placed, nearest, vb, nat, k: vb[2] / 560 };
  }, [M, schools, area, me]);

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

  function onDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stop();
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
      G.moved = Math.max(G.moved, 99);
    } else if (list.length === 1) {
      const c = list[0];
      const dist = Math.hypot(c.x - G.p.x, c.y - G.p.y);
      G.moved = Math.max(G.moved, dist);
      if (G.moved < 6) return; // 살짝 떨린 건 탭으로 봄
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
  function tap(cx: number, cy: number, target: Element | null) {
    if (!g || !view.current) return;
    const v = view.current, base = baseRef.current;
    const detail = !!(me || g.sd || v[2] < base[2] * 0.6);
    if (detail) {
      const { s } = geom(v); const p = toMap(v, cx, cy);
      let best: Pin | null = null, bd = 22 / s; // 손가락 기준 22px 안
      for (const sc of g.placed) {
        const d = Math.hypot(g.x(sc.lng!) + g.dxOf(sc.region_sigungu) - p.x, g.y(sc.lat!) - p.y);
        if (d < bd) { bd = d; best = sc; }
      }
      if (best) { setCard(best.slug); return; }
    }
    const el = target?.closest?.('[data-sido],[data-sg]') as SVGElement | null;
    if (card) { setCard(null); if (detail) return; }
    if (!el || !onPick) return;
    if (el.dataset.sido && !g.sd && !me) { onPick({ area: el.dataset.sido }); return; }
    if (el.dataset.sg && g.sd) {
      const name = el.dataset.sg, off = name === sel;
      onPick({ area, sigungu: off ? '' : name });
      const sh = g.sgg.find((r) => r.name === name);
      if (off || !sh) animateTo(baseRef.current);
      else { const dx = sh.dx || 0; animateTo(clamp(fit([sh.bbox[0] + dx, sh.bbox[1], sh.bbox[2] + dx, sh.bbox[3]], base[3] / base[2], 0.25))); }
    }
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
  const { x, y, sd, sgg, dxOf, placed, nearest, vb, k } = g;
  const labelled: { x: number; y: number }[] = []; // 이름표가 겹치지 않게
  const inView = (cx: number, cy: number) => cx > vb[0] && cx < vb[0] + vb[2] && cy > vb[1] && cy < vb[1] + vb[3];
  const dotR = me ? 6 : area ? 3 : 2.7;
  const cs = card ? placed.find((s) => s.slug === card) : null;

  return (
    <figure className={'map-box kmap' + (zoomed ? ' zoomed' : '')} style={{ margin: 0 }}>
      <svg ref={svgRef} role="img" aria-label={(me ? '내 위치 주변' : area ? sidoLabel(area) : '전국') + ' 작은학교 위치 지도. 두 손가락으로 확대, 끌어서 이동할 수 있어요.'}
        style={{ aspectRatio: `${vb[2]} / ${vb[3]}` }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onClickCapture={(e) => { if (e.detail !== 0 || suppressClick.current) { e.preventDefault(); e.stopPropagation(); } suppressClick.current = false; }}>
        {M.sido.map((r) => (
          <path key={r.sido} data-sido={!sd && !me ? r.sido : undefined} className={'map-rg' + (sd && r.sido !== area ? ' dim' : '') + (!sd && !me ? ' pick' : '')} d={r.d} vectorEffect="non-scaling-stroke"><title>{sidoLabel(r.sido)}</title></path>
        ))}
        {sgg.map((r) => (
          <path key={r.sido + r.name} data-sg={me ? undefined : r.name} className={'map-rg sg' + (me ? '' : ' pick') + (!me && r.name === sel ? ' on' : '')} d={r.d} vectorEffect="non-scaling-stroke" transform={sd && r.dx ? `translate(${r.dx} 0)` : undefined}><title>{r.name}</title></path>
        ))}
        {sd ? sgg.filter((r) => r.dx).map((r) => <rect key={'inset' + r.name} className="map-inset" x={r.bbox[0] + r.dx! - 2} y={r.bbox[1] - 2} width={Math.min(r.bbox[2] - r.bbox[0], 16) + 4} height={r.bbox[3] - r.bbox[1] + 4} rx={2} vectorEffect="non-scaling-stroke" />) : null}
        {placed.map((s) => (
          <Link key={s.slug} href={`/schools/${s.slug}`} className={'pin' + (favs.includes(s.slug) ? ' fav' : '') + (s.slug === card ? ' on' : '')} aria-label={s.name}>
            <circle cx={(x(s.lng!) + dxOf(s.region_sigungu)).toFixed(2)} cy={y(s.lat!).toFixed(2)} style={{ r: `calc(var(--kd, ${k}) * ${dotR}px)` } as React.CSSProperties} vectorEffect="non-scaling-stroke"><title>{s.name}</title></circle>
          </Link>
        ))}
        {(me ? sgg.filter((r) => inView(r.cx, r.cy)).map((r) => ({ key: r.sido + r.name, t: r.name, cx: r.cx, cy: r.cy }))
          : sd ? sgg.map((r) => ({ key: r.name, t: r.name.length > 2 ? r.name.replace(/(시|군)$/, '') : r.name, cx: r.cx + (r.dx || 0), cy: r.cy }))
          : M.sido.map((r) => ({ key: r.sido, t: sidoLabel(r.sido), cx: r.cx, cy: r.cy })))
          .map((l) => <text key={l.key} className={'map-name' + (me ? ' faint' : '')} x={l.cx} y={l.cy} style={{ fontSize: `calc(var(--k, ${k}) * ${me ? 16 : sd ? 12 : 13}px)`, strokeWidth: `calc(var(--k, ${k}) * 3px)` }}>{l.t}</text>)}
        {me ? nearest.slice(0, 6).map((n) => placed.find((s) => s.slug === n.slug)!).filter((s) => {
          const p = { x: x(s.lng!), y: y(s.lat!) };
          if (labelled.some((q) => Math.abs(q.x - p.x) < 90 * k && Math.abs(q.y - p.y) < 22 * k)) return false;
          labelled.push(p); return true;
        }).map((s) => (
          <text key={'n' + s.slug} className="map-school" {...(x(s.lng!) > vb[0] + vb[2] * 0.62 ? { x: x(s.lng!) - 9 * k, textAnchor: 'end' as const } : { x: x(s.lng!) + 9 * k })} y={y(s.lat!) + 6 * k} style={{ fontSize: `${19 * k}px`, strokeWidth: `${5 * k}px` }}>{s.name.replace(/초등학교/, '초').replace(/분교장$/, '분교')}</text>
        )) : null}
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
            <span>{sidoLabel(cs.region_sido)} {cs.region_sigungu}{cs.total_students != null ? ` · 학생 ${cs.total_students}명` : ''}</span>
          </div>
          <Link href={`/schools/${cs.slug}`} className="btn small map-card-go">학교 보기</Link>
          <button type="button" className="map-card-x" aria-label="닫기" onClick={() => setCard(null)}>×</button>
        </div>
      ) : !touched && !me ? <p className="map-hint" aria-hidden="true">{area ? '점을 누르면 학교가 보여요 · 두 손가락으로 확대' : '지역을 누르거나 두 손가락으로 확대해 보세요'}</p>
        : <figcaption className="map-src">경계: 통계청(2025) · 위치는 대략값</figcaption>}
    </figure>
  );
}
