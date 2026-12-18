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
import { distKm, inKorea, type LatLng } from '@/lib/geo';

const SIZE = [
  { v: '', l: '전체 학생 수', t: (_: number) => true },
  { v: 'le10', l: '10명 이하', t: (n: number) => n <= 10 },
  { v: '11to30', l: '11~30명', t: (n: number) => n > 10 && n <= 30 },
  { v: '31to60', l: '31~60명', t: (n: number) => n > 30 && n <= 60 }
];
interface F { q: string; area: string; sigungu: string; type: string; size: string; tags: string[]; view: 'list' | 'map' }
const empty: F = { q: '', area: '', sigungu: '', type: '', size: '', tags: [], view: 'map' };
const PAGE = 40; // 전국 1,731곳이라 목록은 40곳씩 더 보기

// storeKey: 지난 필터를 기억하는 칸(작은 중학교 화면은 따로 씀). extraLinks=false 면 초등 전용 링크(나의 조건·질문으로 찾기)를 숨김
export default function SchoolFinder({ schools, regions, tags, types, stats, storeKey = K.filters, extraLinks = true, title = '학교 찾기' }: { schools: School[]; regions: Record<string, string[]>; tags: readonly string[]; types: string[]; stats?: string; storeKey?: string; extraLinks?: boolean; title?: string }) {
  const params = useSearchParams();
  const [f, setF] = useState<F>(empty);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [favs, setFavs] = useState<string[]>([]);
  const [shown, setShown] = useState(PAGE);
  // 내 위치: 버튼을 눌렀을 때만 브라우저에 묻고, 이 화면의 메모리에만 둡니다(서버 전송·저장·기록 없음, 새로고침하면 사라짐).
  const [me, setMe] = useState<LatLng | null>(null);
  const [geo, setGeo] = useState<'' | 'wait' | string>('');
  useEffect(() => {
    // 주소의 ?tag= ?sigungu= ?q= 를 우선, 없으면 지난 필터
    const fromUrl: Partial<F> = {};
    if (params.get('tag')) fromUrl.tags = [params.get('tag')!];
    if (params.get('area')) fromUrl.area = groupOf(params.get('area')!);
    if (params.get('sigungu')) { fromUrl.sigungu = params.get('sigungu')!; fromUrl.area = fromUrl.area || areaOfSigungu(regions, fromUrl.sigungu); }
    if (params.get('q')) fromUrl.q = params.get('q')!;
    const saved = lsGet<F | null>(storeKey, null);
    setF(Object.keys(fromUrl).length ? { ...empty, view: saved?.view || 'map', ...fromUrl } : { ...empty, ...(saved || {}), area: groupOf(saved?.area || '') });
    setPrefs(extraLinks ? lsGet<Prefs | null>(K.prefs, null) : null);
    setFavs(lsGet<string[]>(K.fav, []));
  }, [params, regions, storeKey, extraLinks]);
  function findMe() {
    if (!('geolocation' in navigator)) { setGeo('이 브라우저에서는 위치 기능을 쓸 수 없어요. 시·도를 골라 찾아 주세요.'); return; }
    setGeo('wait');
    navigator.geolocation.getCurrentPosition((pos) => {
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (!inKorea(p)) { setGeo('지금 위치가 국내가 아니라서 가까운 학교를 보여 드릴 수 없어요.'); return; }
      setMe(p); setGeo(''); setShown(PAGE);
      if (f.area || f.sigungu) update({ area: '', sigungu: '' }); // 시·도 경계 너머 가까운 학교도 보이게
    }, (err) => {
      setGeo(err.code === 1 ? '위치 사용이 허용되지 않았어요. 주소창 옆 자물쇠(또는 설정)에서 위치를 허용한 뒤 다시 눌러 주세요.'
        : err.code === 3 ? '위치를 찾는 데 시간이 오래 걸려요. 잠시 뒤 다시 눌러 주세요.' : '지금은 위치를 찾을 수 없어요. 잠시 뒤 다시 눌러 주세요.');
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
  }
  function update(p: Partial<F>) { setShown(PAGE); if (p.area) setMe(null); const n = { ...f, ...p }; if (p.area !== undefined && n.sigungu && !(regions[n.area] || []).includes(n.sigungu) && n.area) n.sigungu = ''; setF(n); lsSet(storeKey, n); }

  // 지도에는 시·군·구 선택과 상관없이 같은 시·도 학교를 모두(고른 곳 밖은 흐리게) 보여 줌
  const mapList = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const sz = SIZE.find((s) => s.v === f.size)!;
    return schools.filter((s) => {
      if (f.area && groupOf(s.region_sido) !== f.area) return false;
      if (f.type && s.type !== f.type) return false;
      if (f.size && !(s.total_students != null && sz.t(s.total_students))) return false;
      if (f.tags.some((t) => !s.tags.includes(t))) return false;
      if (q && ![s.name, groupOf(s.region_sido), s.region_sigungu, s.type, s.intro_title, s.slogan, s.tags.join(' '), (s.activities || []).join(' '), (s.special_programs || []).map((x) => x.title).join(' ')].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [f.q, f.size, f.area, f.type, f.tags, schools]);
  const list = useMemo(() => f.sigungu ? mapList.filter((s) => s.region_sigungu === f.sigungu) : mapList, [mapList, f.sigungu]);
  // 내 위치를 켜면 가까운 순으로 정렬(좌표 없는 학교는 맨 뒤)
  const dist = useMemo(() => {
    if (!me) return null;
    const m: Record<string, number> = {};
    for (const s of list) if (s.lat != null && s.lng != null) m[s.slug] = distKm(me, { lat: s.lat, lng: s.lng });
    return m;
  }, [me, list]);
  const sorted = useMemo(() => dist ? [...list].sort((a, b) => (dist[a.slug] ?? 1e9) - (dist[b.slug] ?? 1e9)) : list, [list, dist]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const s of schools) { const g = groupOf(s.region_sido); c[g] = (c[g] || 0) + 1; } return c; }, [schools]);
  const sgList = f.area ? regions[f.area] || [] : [];

  return (
    <>
      <div className="toolbar find-head">
        <h1>{title}</h1>
        <div className="seg" role="group" aria-label="보기 방식">
          <button type="button" data-view="map" aria-pressed={f.view === 'map'} onClick={() => update({ view: 'map' })}>지도</button>
          <button type="button" data-view="list" aria-pressed={f.view !== 'map'} onClick={() => update({ view: 'list' })}>목록</button>
        </div>
      </div>
      {stats ? <p className="meta find-stats">{stats}{extraLinks ? <> · <Link href="/prefs">나의 조건</Link> · <Link href="/match">질문으로 찾기</Link></> : null}</p> : null}
      <div className="search find-search" role="search">
        <input id="f-q" type="search" aria-label="학교 검색" placeholder="학교 이름·지역·활동(승마 등)" value={f.q} onChange={(e) => update({ q: e.target.value })} />
      </div>
      {f.view === 'map' ? <div id="map-slot"><KrMap schools={me ? list : mapList} favs={favs} area={f.area} sel={f.sigungu} me={me} onPick={(p) => update({ area: p.area, sigungu: p.sigungu || '' })} />
        {f.area || me ? <nav className="map-crumb" aria-label="지도 위치">
          <button type="button" onClick={() => { setMe(null); update({ area: '', sigungu: '' }); }}>전국</button>
          {me ? <><i aria-hidden="true">›</i><b>내 위치 주변</b></> : null}
          {f.area ? <><i aria-hidden="true">›</i>{f.sigungu ? <button type="button" onClick={() => update({ sigungu: '' })}>{f.area}</button> : <b>{f.area}</b>}</> : null}
          {f.sigungu ? <><i aria-hidden="true">›</i><b>{f.sigungu}</b></> : null}
        </nav> : null}</div> : null}
      <div className="near-row">
        {me
          ? <><span className="near-on">내 위치에서 가까운 순으로 보는 중</span><button type="button" className="btn ghost small" onClick={() => setMe(null)}>내 위치 끄기</button></>
          : <button type="button" className="btn secondary small near-btn" onClick={findMe} disabled={geo === 'wait'} aria-describedby="near-note">{geo === 'wait' ? '위치 찾는 중…' : <><span aria-hidden="true">◎</span> 내 위치 주변 학교 보기</>}</button>}
        <p className="meta near-note" id="near-note">{geo && geo !== 'wait' ? <span role="alert">{geo}</span> : '위치는 저장하지 않아요.'}</p>
      </div>
      <form id="filter-form" className="stack" style={{ gap: 10 }} onSubmit={(e) => e.preventDefault()}>
        <div className="filters">
          <div><label htmlFor="f-area">시·도</label><select id="f-area" value={f.area} onChange={(e) => update({ area: e.target.value, sigungu: '' })}><option value="">전국</option>{Object.keys(regions).filter((a) => counts[a]).map((a) => <option key={a} value={a}>{a} ({counts[a]})</option>)}</select></div>
          <div><label htmlFor="f-sigungu">시·군·구</label><select id="f-sigungu" value={f.sigungu} onChange={(e) => update({ sigungu: e.target.value, area: f.area || areaOfSigungu(regions, e.target.value) })}><option value="">{f.area ? '전체 시·군·구' : '시·도를 먼저 고르세요'}</option>{sgList.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><label htmlFor="f-type">학교 유형</label><select id="f-type" value={f.type} onChange={(e) => update({ type: e.target.value })}><option value="">전체 유형</option>{types.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label htmlFor="f-size">학생 수</label><select id="f-size" value={f.size} onChange={(e) => update({ size: e.target.value })}>{SIZE.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}</select></div>
        </div>
        {tags.length ? <details className="tag-fold" open={f.tags.length > 0 || undefined}>
        <summary>관심 분야 {f.tags.length ? <><span className="chip-n">{f.tags.length}</span> <span className="meta">{f.tags.join(', ')}</span></> : <span className="meta">눌러서 고르기</span>}</summary>
        <div className="tag-groups" role="group" aria-label="교육 분야 (모두 포함하는 학교만 표시)">
          {TAG_GROUPS.map((g) => <div className="tag-group" key={g.name}><span className="tg-name">{g.name}</span><div className="chips">
            {g.tags.filter((t) => tags.includes(t)).map((t) => <button key={t} type="button" className="chip" data-tag={t} aria-pressed={f.tags.includes(t)} onClick={() => update({ tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] })}>{t}</button>)}
          </div></div>)}
        </div>
        </details> : null}
      </form>
      <div className="toolbar">
        <p className="count" id="result-count" aria-live="polite">조건에 맞는 학교 {list.length}곳{me ? ' · 가까운 순' : ' · 순서는 무작위'}</p>
        <button type="button" className="btn ghost small" id="reset-filters" onClick={() => { setMe(null); update({ ...empty, view: f.view }); }}>필터 초기화</button>
      </div>
      {prefs ? <p className="meta">나의 조건과 맞는 항목 표시 중 · <a href="/prefs">조건</a></p> : null}
      {list.length === 0
        ? <div className="empty"><p>조건에 맞는 학교가 없어요. 필터를 줄이거나 다른 지역을 선택해 보세요.</p><button type="button" className="btn secondary" onClick={() => update({ ...empty, view: f.view })}>필터 초기화</button></div>
        : <>
          <div className="list">{sorted.slice(0, shown).map((s) => <SchoolCard key={s.slug} s={s} hits={prefs ? matchPrefs(s, prefs) : null} km={dist?.[s.slug]} />)}</div>
          {list.length > shown ? <div className="more-row"><button type="button" className="btn secondary" onClick={() => setShown(shown + PAGE)}>{Math.min(PAGE, list.length - shown)}곳 더 보기 <span className="meta">({shown}/{list.length})</span></button></div> : null}
        </>}
    </>
  );
}
