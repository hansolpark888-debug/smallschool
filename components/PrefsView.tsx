'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { areaOfSigungu } from '@/lib/format';
import { groupOf, isJeonnamGwangju, sidoLabel, REGIONS as REGIONS_RAW } from '@/lib/regions';
import { CLASS_SIZES, matchPrefs, type Prefs } from '@/lib/match';
import type { Policy, School } from '@/lib/types';
import { K, lsGet, lsRemove, lsSet } from './local';
import SchoolCard from './SchoolCard';
import { toast } from './Toast';

const EMPTY: Prefs = { area: '', sigungu: '', type: '', grade: '', class_size: '', tags: [], commute: '', relocation: '', period: '' };

export default function PrefsView({ schools, policies, regions, tags, types }: { schools: School[]; policies: Policy[]; regions: Record<string, string[]>; tags: readonly string[]; types: string[] }) {
  const [p, setP] = useState<Prefs>(EMPTY);
  const [saved, setSaved] = useState<Prefs | null>(null);
  useEffect(() => { const s = lsGet<Prefs | null>(K.prefs, null); setSaved(s); if (s) setP({ ...EMPTY, ...s }); }, []);
  const set = (x: Partial<Prefs>) => setP({ ...p, ...x });
  const sgList = p.area ? regions[p.area] || [] : [];
  const results = saved ? schools.map((s) => ({ s, hits: matchPrefs(s, saved) || [] })).filter((x) => x.hits.length).sort((a, b) => b.hits.length - a.hits.length) : [];
  const polArea = saved ? saved.area || areaOfSigungu(regions, saved.sigungu) : '';
  // 전남광주를 고르면 광주권·전남권 정책 모두
  const pols = saved ? policies.filter((pp) => {
    if (saved.relocation === '이사 없이 통학' && pp.category === '농산어촌유학') return false;
    if (pp.area === '전국') return true; // 전국 공통 제도
    if (polArea && pp.area !== '전역' && groupOf(pp.area) !== groupOf(polArea)) return false;
    if (saved.sigungu && isJeonnamGwangju(polArea) && pp.area !== '전역' && !pp.sigungu && !(REGIONS_RAW[pp.area] || []).includes(saved.sigungu)) return false;
    if (polArea && pp.area === '전역' && !isJeonnamGwangju(polArea)) return false;
    if (saved.sigungu && pp.sigungu && pp.sigungu !== saved.sigungu) return false;
    if (saved.relocation === '이사 없이 통학' && pp.category === '농산어촌유학') return false;
    return true;
  }) : [];
  const sel = (id: string, label: string, value: string, opts: [string, string][], onChange: (v: string) => void, hint?: string) => (
    <div className="field"><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>{hint ? <span className="hint">{hint}</span> : null}</div>
  );
  return (
    <>
      <p className="meta">이 기기에만 저장돼요.</p>
      <form className="stack" id="prefs-form" onSubmit={(e) => { e.preventDefault(); const v = { ...p, saved_at: new Date().toISOString() }; lsSet(K.prefs, v); setSaved(v); toast('조건을 이 브라우저에 저장했어요.'); setTimeout(() => document.getElementById('p-results')?.scrollIntoView({ behavior: 'smooth' }), 50); }}>
        <div className="grid-2">
          {sel('p-area', '희망 시·도', p.area, [['', '상관없음'], ...Object.keys(regions).map((a) => [a, sidoLabel(a)] as [string, string])], (v) => set({ area: v, sigungu: '' }))}
          {sel('p-sg', '희망 시·군·구', p.sigungu, [['', '상관없음'], ...sgList.map((s) => [s, s] as [string, string])], (v) => set({ sigungu: v }))}
          {sel('p-type', '학교 유형', p.type, [['', '상관없음'], ...types.map((t) => [t, t] as [string, string])], (v) => set({ type: v }))}
          {sel('p-size', '희망 학급 규모', p.class_size, CLASS_SIZES.map((c) => [c.v, c.l] as [string, string]), (v) => set({ class_size: v }))}
          {sel('p-grade', '자녀가 다닐 학년', p.grade, [['', '선택 안 함'], ...[1, 2, 3, 4, 5, 6].map((g) => [String(g), `${g}학년`] as [string, string])], (v) => set({ grade: v }), '유학 유형별 대상 학년을 볼 때 참고용이에요.')}
        </div>
        <fieldset><legend>관심 교육 분야</legend><div className="checks">{tags.map((t, i) => <label className="check" key={t}><input type="checkbox" id={`p-tag-${i}`} checked={p.tags.includes(t)} onChange={(e) => set({ tags: e.target.checked ? [...p.tags, t] : p.tags.filter((x) => x !== t) })} /> {t}</label>)}</div></fieldset>
        <div className="grid-2">
          {sel('p-commute', '통학 범위', p.commute, ['', '도보 15분 이내', '차량 20분 이내', '차량 40분 이내', '이사 고려'].map((x) => [x, x || '선택 안 함'] as [string, string]), (v) => set({ commute: v }), '통학 거리 계산은 실제 지도 연동 후 보여 드릴 예정이에요. 지금은 결과에 반영되지 않아요.')}
          {sel('p-reloc', '이사 계획', p.relocation, ['', '이사 없이 통학', '가족 함께 이사 고려', '아이만 유학(홈스테이) 고려', '이사 확정'].map((x) => [x, x || '선택 안 함'] as [string, string]), (v) => set({ relocation: v }))}
          {sel('p-period', '희망 시기', p.period, ['', '이번 학기 중', '다음 학기', '1년 이내', '아직 정하지 않음'].map((x) => [x, x || '선택 안 함'] as [string, string]), (v) => set({ period: v }))}
        </div>
        <div className="row"><button className="btn" type="submit">조건 저장하고 학교 보기</button><button className="btn ghost" type="button" id="p-clear" onClick={() => { lsRemove(K.prefs); setSaved(null); setP(EMPTY); toast('저장한 조건을 지웠어요.'); }}>조건 지우기</button></div>
      </form>
      {saved ? (
        <section className="section" id="p-results">
          <h2>조건과 맞는 항목이 있는 학교 {results.length}곳</h2>
          <p className="meta">맞는 조건 많은 순 · 추천 순위 아님</p>
          {results.length ? <div className="list">{results.map((x) => <SchoolCard key={x.s.slug} s={x.s} hits={x.hits} />)}</div> : <div className="empty"><p>맞는 항목이 있는 학교가 없어요. 조건을 넓혀 보세요.</p></div>}
          <h2>함께 확인할 지원정책 {pols.length}건</h2>
          <ul className="pol-mini">{pols.map((pp) => <li key={pp.id}><Link href={`/support#policy-${pp.id}`}>{pp.title}</Link> <span className="meta">{pp.category} · {pp.year}</span></li>)}</ul>
        </section>) : null}
    </>
  );
}
