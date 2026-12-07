'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { perClass, fmtDate } from '@/lib/format';
import type { School } from '@/lib/types';
import { K, lsGet } from './local';
import SchoolCard from './SchoolCard';
import { sidoLabel } from '@/lib/regions';

const ZONE: Record<string, string> = { limited: '이사 없이 가능', shared: '이웃 학교와 학구 공유', own: '학구 안 이사 필요' };

export default function FavoritesView({ schools, policyCount, zones = {} }: { schools: School[]; policyCount: Record<string, number>; zones?: Record<string, string> }) {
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
    ['지역', (s) => `${sidoLabel(s.region_sido)} ${s.region_sigungu}`],
    ['전체 학생', (s) => s.total_students != null ? `${s.total_students}명` : '—'],
    ['학급당 평균', (s) => { const p = perClass(s); return p != null ? `${p}명` : '—'; }],
    ['돌봄', (s) => s.care ? '돌봄교실 있음' : '확인 필요'],
    ['통학', (s) => s.transport || '확인 필요'],
    ['전학', (s) => ZONE[zones[s.slug]] || '교육지원청 확인'],
    ['확인할 지원', (s) => `${policyCount[s.slug] || 0}건`],
    ['교육 분야', (s) => s.tags.filter((t) => t !== '돌봄').slice(0, 4).join(', ') || '—'],
    ['기준', (s) => `${fmtDate(s.data_as_of)} 공시`]
  ];
  return (
    <>
      <section className="section"><h2>나란히 비교하기</h2><p className="meta">2~3곳 고르기</p>
        <div className="checks">{mine.map((s) => <label className="check" key={s.slug}><input type="checkbox" checked={picks.includes(s.slug)} onChange={(e) => setPicks(e.target.checked ? [...picks, s.slug] : picks.filter((x) => x !== s.slug))} /> {s.name}</label>)}</div>
        {sel.length > 3 ? <p className="meta">최대 3곳까지 비교할 수 있습니다. 하나를 해제해 주세요.</p> : sel.length < 2 ? <p className="meta">비교하려면 2곳 이상 선택해 주세요.</p> : (
          <div className="cmp" style={{ ['--n' as string]: sel.length }}>
            <div className="cmp-row cmp-head"><span className="cmp-l">학교</span><div className="cmp-v">{sel.map((s) => <Link key={s.slug} href={`/schools/${s.slug}`}>{s.name.replace(/등학교$/, '')}</Link>)}</div></div>
            {rows.map(([l, f]) => <div className="cmp-row" key={l}><span className="cmp-l">{l}</span><div className="cmp-v">{sel.map((s) => <span key={s.slug}>{f(s)}</span>)}</div></div>)}
          </div>)}
      </section>
      <section className="section"><h2>저장한 학교</h2><div className="list">{mine.map((s) => <SchoolCard key={s.slug} s={s} />)}</div></section>
    </>
  );
}
