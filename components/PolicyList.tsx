'use client';
import { useEffect, useMemo, useState } from 'react';
import { areaOfSigungu, fmtDate } from '@/lib/format';
import { sidoLabel } from '@/lib/regions';
import type { Policy } from '@/lib/types';
import { PolicyBadge } from './Badge';

const CATS = ['농산어촌유학', '전입·정주', '교육비', '학구·전학'];

export default function PolicyList({ policies, regions }: { policies: Policy[]; regions: Record<string, string[]> }) {
  const [area, setArea] = useState('');
  const [sg, setSg] = useState('');
  const [cat, setCat] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    const h = decodeURIComponent(window.location.hash.replace(/^#policy-/, ''));
    if (h && policies.some((p) => p.id === h)) {
      setOpenId(h);
      setTimeout(() => document.getElementById('policy-' + h)?.scrollIntoView({ block: 'start' }), 50);
    }
  }, [policies]);
  const list = useMemo(() => policies.filter((p) => {
    if (cat && p.category !== cat) return false;
    const a = area || areaOfSigungu(regions, sg);
    if (a && p.area !== '전역' && p.area !== a) return false;
    if (sg && p.sigungu && p.sigungu !== sg) return false;
    return true;
  }), [policies, area, sg, cat, regions]);
  const sgList = area ? regions[area] || [] : Object.values(regions).flat();
  return (
    <>
      <form id="pol-form" className="filters" onSubmit={(e) => e.preventDefault()}>
        <div><label htmlFor="pf-area">지역</label><select id="pf-area" value={area} onChange={(e) => { setArea(e.target.value); setSg(''); }}><option value="">전체</option>{Object.keys(regions).map((a) => <option key={a} value={a}>{sidoLabel(a)}</option>)}</select></div>
        <div><label htmlFor="pf-sg">시·군·구</label><select id="pf-sg" value={sg} onChange={(e) => setSg(e.target.value)}><option value="">전체</option>{sgList.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label htmlFor="pf-cat">분류</label><select id="pf-cat" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">전체 분류</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
      </form>
      <p className="count" aria-live="polite">정책 {list.length}건</p>
      <div className="stack">
        {list.length === 0 ? <div className="empty"><p>조건에 맞는 정책이 없습니다.</p></div> : list.map((p) => (
          <article className="policy" id={`policy-${p.id}`} key={p.id}>
            <div className="row" style={{ gap: 6 }}><span className="badge cat">{p.category}</span><PolicyBadge status={p.status} /><span className="meta">{p.area === '전역' ? '전남광주 전역' : sidoLabel(p.area) + (p.sigungu ? ' · ' + p.sigungu : '')} · {p.year}</span></div>
            <h2>{p.title}</h2>
            <dl className="kv"><dt>주관</dt><dd>{p.agency}</dd><dt>대상</dt><dd>{p.target}</dd></dl>
            <p>{p.summary}</p>
            {p.details.length ? <details open={openId === p.id}><summary>자세히 보기</summary><ul>{p.details.map((d, i) => <li key={i}>{d}</li>)}</ul></details> : null}
            {p.caution ? <p className="caution">{p.caution}</p> : null}
            <div className="sources"><p className="meta"><b>출처</b> (확인일 {fmtDate(p.checked_at || '2026-11-30')})</p>
              <ul>{p.sources.map((s, i) => <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> <span className="meta">{s.publisher}{s.date ? ' · ' + fmtDate(s.date) : ''}</span></li>)}</ul>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
