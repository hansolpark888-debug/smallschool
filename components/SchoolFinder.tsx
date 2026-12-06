'use client';
import Link from 'next/link';
import { TAG_GROUPS } from '@/lib/tags';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { areaOfSigungu } from '@/lib/format';
import { matchPrefs, type Prefs } from '@/lib/match';
import type { School } from '@/lib/types';
import { K, lsGet, lsSet } from './local';
import KrMap from './KrMap';
import { groupOf } from '@/lib/regions';
import SchoolCard from './SchoolCard';

const SIZE = [
  { v: '', l: '전체 학생 수', t: (_: number) => true },
  { v: 'le10', l: '10명 이하', t: (n: number) => n <= 10 },
  { v: '11to30', l: '11~30명', t: (n: number) => n > 10 && n <= 30 },
  { v: '31to60', l: '31~60명', t: (n: number) => n > 30 && n <= 60 }
];
interface F { q: string; area: string; sigungu: string; type: string; size: string; tags: string[]; view: 'list' | 'map' }
const empty: F = { q: '', area: '', sigungu: '', type: '', size: '', tags: [], view: 'map' };
const PAGE = 40; // 전국 1,731곳이라 목록은 40곳씩 더 보기

export default function SchoolFinder({ schools, regions, tags, types, stats }: { schools: School[]; regions: Record<string, string[]>; tags: readonly string[]; types: string[]; stats?: string }) {
  const params = useSearchParams();
  const [f, setF] = useState<F>(empty);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [favs, setFavs] = useState<string[]>([]);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => {
    // 주소의 ?tag= ?sigungu= ?q= 를 우선, 없으면 지난 필터
    const fromUrl: Partial<F> = {};
    if (params.get('tag')) fromUrl.tags = [params.get('tag')!];
    if (params.get('area')) fromUrl.area = groupOf(params.get('area')!);
    if (params.get('sigungu')) { fromUrl.sigungu = params.get('sigungu')!; fromUrl.area = fromUrl.area || areaOfSigungu(regions, fromUrl.sigungu); }
    if (params.get('q')) fromUrl.q = params.get('q')!;
    const saved = lsGet<F | null>(K.filters, null);
    setF(Object.keys(fromUrl).length ? { ...empty, view: saved?.view || 'map', ...fromUrl } : { ...empty, ...(saved || {}), area: groupOf(saved?.area || '') });
    setPrefs(lsGet<Prefs | null>(K.prefs, null));
    setFavs(lsGet<string[]>(K.fav, []));
  }, [params, regions]);
  function update(p: Partial<F>) { setShown(PAGE); const n = { ...f, ...p }; if (p.area !== undefined && n.sigungu && !(regions[n.area] || []).includes(n.sigungu) && n.area) n.sigungu = ''; setF(n); lsSet(K.filters, n); }

  const list = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const sz = SIZE.find((s) => s.v === f.size)!;
    return schools.filter((s) => {
      if (f.area && groupOf(s.region_sido) !== f.area) return false;
      if (f.sigungu && s.region_sigungu !== f.sigungu) return false;
      if (f.type && s.type !== f.type) return false;
      if (f.size && !(s.total_students != null && sz.t(s.total_students))) return false;
      if (f.tags.some((t) => !s.tags.includes(t))) return false;
      if (q && ![s.name, groupOf(s.region_sido), s.region_sigungu, s.type, s.intro_title, s.slogan, s.tags.join(' '), (s.activities || []).join(' '), (s.special_programs || []).map((x) => x.title).join(' ')].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [f, schools]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const s of schools) { const g = groupOf(s.region_sido); c[g] = (c[g] || 0) + 1; } return c; }, [schools]);
  const sgList = f.area ? regions[f.area] || [] : [];

  return (
    <>
      <div className="toolbar find-head">
        <h1>학교 찾기</h1>
        <div className="seg" role="group" aria-label="보기 방식">
          <button type="button" data-view="map" aria-pressed={f.view === 'map'} onClick={() => update({ view: 'map' })}>지도</button>
          <button type="button" data-view="list" aria-pressed={f.view !== 'map'} onClick={() => update({ view: 'list' })}>목록</button>
        </div>
      </div>
      {stats ? <p className="meta find-stats">{stats} · <Link href="/prefs">나의 조건</Link></p> : null}
      {f.view === 'map' ? <div id="map-slot"><KrMap schools={list} favs={favs} area={f.area} sel={f.sigungu} onPick={(p) => update({ area: p.area, sigungu: p.sigungu || '' })} />{f.area ? <button type="button" className="btn ghost small map-back" onClick={() => update({ area: '', sigungu: '' })}>← 전국 보기</button> : null}</div> : null}
      <form id="filter-form" className="stack" role="search" style={{ gap: 10 }} onSubmit={(e) => e.preventDefault()}>
        <div className="search">
          <input id="f-q" type="search" aria-label="학교 검색" placeholder="학교, 지역, 활동(승마·오케스트라…)으로 검색" value={f.q} onChange={(e) => update({ q: e.target.value })} />
        </div>
        <div className="filters">
          <div><label htmlFor="f-area">시·도</label><select id="f-area" value={f.area} onChange={(e) => update({ area: e.target.value, sigungu: '' })}><option value="">전국</option>{Object.keys(regions).filter((a) => counts[a]).map((a) => <option key={a} value={a}>{a} ({counts[a]})</option>)}</select></div>
          <div><label htmlFor="f-sigungu">시·군·구</label><select id="f-sigungu" value={f.sigungu} onChange={(e) => update({ sigungu: e.target.value, area: f.area || areaOfSigungu(regions, e.target.value) })}><option value="">{f.area ? '전체 시·군·구' : '시·도를 먼저 고르세요'}</option>{sgList.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><label htmlFor="f-type">학교 유형</label><select id="f-type" value={f.type} onChange={(e) => update({ type: e.target.value })}><option value="">전체 유형</option>{types.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label htmlFor="f-size">학생 수</label><select id="f-size" value={f.size} onChange={(e) => update({ size: e.target.value })}>{SIZE.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}</select></div>
        </div>
        <details className="tag-fold" open={f.tags.length > 0 || undefined}>
        <summary>관심 분야 {f.tags.length ? <><span className="chip-n">{f.tags.length}</span> <span className="meta">{f.tags.join(', ')}</span></> : <span className="meta">눌러서 고르기</span>}</summary>
        <div className="tag-groups" role="group" aria-label="교육 분야 (모두 포함하는 학교만 표시)">
          {TAG_GROUPS.map((g) => <div className="tag-group" key={g.name}><span className="tg-name">{g.name}</span><div className="chips">
            {g.tags.filter((t) => tags.includes(t)).map((t) => <button key={t} type="button" className="chip" data-tag={t} aria-pressed={f.tags.includes(t)} onClick={() => update({ tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] })}>{t}</button>)}
          </div></div>)}
        </div>
        </details>
      </form>
      <div className="toolbar">
        <p className="count" id="result-count" aria-live="polite">조건에 맞는 학교 {list.length}곳</p>
        <button type="button" className="btn ghost small" id="reset-filters" onClick={() => update({ ...empty, view: f.view })}>필터 초기화</button>
      </div>
      {prefs ? <p className="meta">나의 조건과 맞는 항목 표시 중 · <a href="/prefs">조건</a></p> : null}
      {list.length === 0
        ? <div className="empty"><p>조건에 맞는 학교가 없습니다. 필터를 줄이거나 다른 지역을 선택해 보세요.</p><button type="button" className="btn secondary" onClick={() => update({ ...empty, view: f.view })}>필터 초기화</button></div>
        : <>
          <div className="list">{list.slice(0, shown).map((s) => <SchoolCard key={s.slug} s={s} hits={prefs ? matchPrefs(s, prefs) : null} />)}</div>
          {list.length > shown ? <div className="more-row"><button type="button" className="btn secondary" onClick={() => setShown(shown + PAGE)}>{Math.min(PAGE, list.length - shown)}곳 더 보기 <span className="meta">({shown}/{list.length})</span></button></div> : null}
        </>}
    </>
  );
}
