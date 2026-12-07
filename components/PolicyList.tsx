'use client';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { areaOfSigungu, fmtDate } from '@/lib/format';
import { groupOf, JN } from '@/lib/regions';
import type { Policy } from '@/lib/types';
import { PolicyBadge } from './Badge';
import PolicyTags from './PolicyTags';
import KindIcon from './KindIcon';
import GamePromo from './GamePromo';

const CATS = ['농산어촌유학', '전입·정주', '교육비', '학구·전학'];

/** 정책 자료의 area('전국'·'전역'·광주권·전남권·시도)를 화면 이름으로 */
function where(p: Policy) {
  if (p.area === '전국') return '전국 공통';
  if (p.area === '전역') return JN + ' 전역';
  return groupOf(p.area) + (p.sigungu ? ' · ' + p.sigungu : '');
}

// regions: 화면용 지역 묶음(전남광주 하나로). 정책이 정리된 시·도에 건수를 붙여 보여 줌
type SchoolName = { name: string; slug: string; sigungu: string };

/** 정책에 붙은 학교 명단·대상 시군 */
function Targets({ p, names }: { p: Policy; names: Record<string, SchoolName> }) {
  if (p.sigungu_list) return <p className="meta"><b>대상 시·군</b> {p.sigungu_list.map((k) => k.split('|')[1]).join(' · ')}</p>;
  const ids = Object.keys(p.schools || {}).filter((id) => names[id]);
  if (!ids.length) return null;
  const list = ids.map((id) => names[id]).sort((a, b) => (a.sigungu + a.name).localeCompare(b.sigungu + b.name, 'ko'));
  return (
    <details className="pol-schools">
      <summary>이 명단의 작은학교 {list.length}곳 보기</summary>
      <p className="meta">{p.school_list?.label}{p.school_list?.complete ? '' : ' · 명단이 다 확인되지 않았어요'} · 전교생 60명 이하 학교만 보여요</p>
      <p className="school-chips">{list.map((s) => <a key={s.slug} href={`/schools/${s.slug}`}>{s.sigungu} {s.name}</a>)}</p>
    </details>
  );
}

export default function PolicyList({ policies, regions, schoolNames = {} }: { policies: Policy[]; regions: Record<string, string[]>; schoolNames?: Record<string, SchoolName> }) {
  const [area, setArea] = useState('');
  const [officialOnly, setOfficialOnly] = useState(false);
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
  // 시·도를 고르면 그 지역 정책을 먼저, 전국 공통은 뒤에
  const list = useMemo(() => policies.filter((p) => {
    if (cat && p.category !== cat) return false;
    if (officialOnly && p.status !== 'official') return false;
    const a = area || areaOfSigungu(regions, sg);
    if (a && p.area !== '전국' && !(p.area === '전역' ? a === JN : groupOf(p.area) === a)) return false;
    if (sg && p.sigungu && p.sigungu !== sg) return false;
    return true;
  }).sort((x, y) => (area || sg ? Number(x.area === '전국') - Number(y.area === '전국') : 0)), [policies, area, sg, cat, officialOnly, regions]);
  const countBy = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of policies) { const g = p.area === '전역' ? JN : groupOf(p.area); c[g] = (c[g] || 0) + 1; }
    return c;
  }, [policies]);
  const official = list.filter((p) => p.status === 'official').length;
  const sgList = area ? regions[area] || [] : Object.values(regions).flat();
  return (
    <>
      <form id="pol-form" className="filters" onSubmit={(e) => e.preventDefault()}>
        <div><label htmlFor="pf-area">지역</label><select id="pf-area" value={area} onChange={(e) => { setArea(e.target.value); setSg(''); }}><option value="">전체</option>{Object.keys(regions).map((a) => <option key={a} value={a}>{a}{countBy[a] ? ` (${countBy[a]})` : ' (정리 전)'}</option>)}</select></div>
        <div><label htmlFor="pf-sg">시·군·구</label><select id="pf-sg" value={sg} onChange={(e) => setSg(e.target.value)}><option value="">전체</option>{sgList.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label htmlFor="pf-cat">분류</label><select id="pf-cat" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">전체 분류</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
      </form>
      <label className="check" style={{ margin: '10px 0 0' }}><input type="checkbox" checked={officialOnly} onChange={(e) => setOfficialOnly(e.target.checked)} /> 공식 공고·조례로 확인한 것만 보기</label>
      <p className="count" aria-live="polite">정책 {list.length}건 <span className="meta">(공식 공고 확인 {official}건{area ? ' · 전국 공통 포함' : ''})</span></p>
      <div className="stack">
        {list.length === 0 ? <div className="empty"><p>조건에 맞는 정책이 없습니다.</p></div> : list.map((p, pi) => (
          <Fragment key={p.id}>{pi === 4 || pi === 24 ? <GamePromo inline /> : null}<article className="policy" id={`policy-${p.id}`}>
            <div className="row" style={{ gap: 6 }}><span className="badge cat">{p.category}</span><PolicyBadge status={p.status} /><span className="meta">{where(p)} · {p.year}</span></div>
            {p.short ? <p className="pshort-lg pline"><KindIcon kind={p.kind} size={20} />{p.short}</p> : null}
            <PolicyTags p={p} />
            <h2 className={p.short ? 'ptitle-sub' : undefined}>{p.title}</h2>
            <dl className="kv"><dt>주관</dt><dd>{p.agency}</dd><dt>대상</dt><dd>{p.who ? <><b>{p.who}</b><br /></> : null}{p.target}</dd></dl>
            <p>{p.summary}</p>
            {p.details.length ? <details open={openId === p.id}><summary>자세히 보기</summary><ul>{p.details.map((d, i) => <li key={i}>{d}</li>)}</ul></details> : null}
            <Targets p={p} names={schoolNames} />
            {p.caution ? <p className="caution">{p.caution}</p> : null}
            <div className="sources"><p className="meta"><b>출처</b> (확인일 {fmtDate(p.checked_at || '2026-11-30')})</p>
              <ul>{p.sources.map((s, i) => <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> <span className="meta">{s.publisher}{s.date ? ' · ' + fmtDate(s.date) : ''}</span></li>)}</ul>
            </div>
          </article></Fragment>
        ))}
      </div>
    </>
  );
}
