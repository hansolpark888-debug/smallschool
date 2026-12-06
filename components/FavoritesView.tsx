'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { perClass, fmtDate } from '@/lib/format';
import type { School } from '@/lib/types';
import { SchoolBadge } from './Badge';
import { K, lsGet } from './local';
import SchoolCard from './SchoolCard';
import { sidoLabel } from '@/lib/regions';

export default function FavoritesView({ schools, policyCount }: { schools: School[]; policyCount: Record<string, number> }) {
  const [favs, setFavs] = useState<string[] | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => { const f = lsGet<string[]>(K.fav, []); setFavs(f); setPicks((p) => p.length ? p.filter((x) => f.includes(x)) : f.slice(0, 3)); };
    sync(); window.addEventListener('ieum-store', sync);
    return () => window.removeEventListener('ieum-store', sync);
  }, []);
  if (favs === null) return <p className="meta">불러오는 중…</p>;
  const mine = favs.map((slug) => schools.find((s) => s.slug === slug)).filter(Boolean) as School[];
  if (!mine.length) return <div className="empty"><p>하트를 누른 학교가 여기 모입니다.</p><Link className="btn" href="/schools">학교 찾기</Link></div>;
  const sel = picks.map((p) => mine.find((s) => s.slug === p)).filter(Boolean) as School[];
  const rows: [string, (s: School) => React.ReactNode][] = [
    ['지역', (s) => `${s.region_sigungu} (${sidoLabel(s.region_sido)})`], ['유형', (s) => s.type], ['정보 상태', (s) => <SchoolBadge s={s} />],
    ['전체 학생', (s) => `${s.total_students ?? '—'}명`], ['학급 수', (s) => s.total_classes ?? '—'],
    ['학급당 평균', (s) => { const p = perClass(s); return p != null ? `${p}명` : '—'; }], ['교육 분야', (s) => s.tags.join(', ')],
    ['돌봄', (s) => s.care || '—'], ['통학', (s) => s.transport || '—'], ['관련 지원정책', (s) => `${policyCount[s.slug] || 0}건`], ['기준일', (s) => fmtDate(s.data_as_of)]
  ];
  return (
    <>
      <section className="section"><h2>나란히 보기</h2><p className="meta">2~3곳 선택</p>
        <div className="checks">{mine.map((s) => <label className="check" key={s.slug}><input type="checkbox" checked={picks.includes(s.slug)} onChange={(e) => setPicks(e.target.checked ? [...picks, s.slug] : picks.filter((x) => x !== s.slug))} /> {s.name}</label>)}</div>
        {sel.length > 3 ? <p className="meta">최대 3곳까지 비교할 수 있습니다. 하나를 해제해 주세요.</p> : sel.length < 2 ? <p className="meta">비교하려면 2곳 이상 선택해 주세요.</p> : (
          <div className="table-scroll"><table className="compare"><thead><tr><th scope="col">항목</th>{sel.map((s) => <th scope="col" key={s.slug}><Link href={`/schools/${s.slug}`}>{s.name}</Link></th>)}</tr></thead>
            <tbody>{rows.map(([l, f]) => <tr key={l}><th scope="row">{l}</th>{sel.map((s) => <td key={s.slug}>{f(s)}</td>)}</tr>)}</tbody></table></div>)}
      </section>
      <section className="section"><h2>저장한 학교</h2><div className="list">{mine.map((s) => <SchoolCard key={s.slug} s={s} />)}</div></section>
    </>
  );
}
