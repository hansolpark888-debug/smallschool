import Link from 'next/link';
import type { PolicyMatch } from '@/lib/data';
import PolicyTags from './PolicyTags';
import KindIcon, { KIND_LABEL, type Kind } from './KindIcon';

const STATUS: Record<string, string> = { official: '공식 공고 확인', press: '보도 기준', link: '문의처' };

function Item({ m, extra }: { m: PolicyMatch; extra?: string }) {
  const p = m.policy;
  return (
    <li>
      <span className="pline"><KindIcon kind={p.kind} /><Link className="pshort" href={`/support#policy-${p.id}`}>{p.short || p.title}</Link></span>
      <PolicyTags p={p} />
      {p.who ? <span className="meta fit-note">대상: {p.who}</span> : null}
      {extra ? <span className="meta fit-note fit-extra">{extra}</span> : null}
      <span className="meta fit-src">{p.title} · {STATUS[p.status] || ''}</span>
    </li>
  );
}

/** 학교 화면: 정책을 '이 학교에 오면 / 이 시·군에 이사 오면 / 확인 필요 / 해당 없음'으로 나눠 보여 줌 */
export default function SchoolPolicies({ matches, schoolName, sigungu }: { matches: PolicyMatch[]; schoolName: string; sigungu: string }) {
  const short = schoolName.replace(/등학교$/, '');
  const school = matches.filter((m) => m.fit === 'school');
  const regionAll = matches.filter((m) => m.fit === 'region');
  // 돈 지원 → 집 → 전학·통학 → 돌봄 순 (큰 혜택이 먼저 보이게)
  const rank = (m: PolicyMatch) => ['money', 'house', 'school', 'care'].indexOf(m.policy.kind || 'info') + 1 || 9;
  const region = regionAll.filter((m) => m.policy.kind !== 'info').sort((a, b) => rank(a) - rank(b));
  const info = regionAll.filter((m) => m.policy.kind === 'info');
  // 한눈 요약: 이 학교 대상 + 이 지역 혜택(안내 제외)을 종류별로 셈
  const counts = new Map<Kind, number>();
  for (const m of [...school, ...region]) { const k = (m.policy.kind || 'info') as Kind; if (k !== 'info') counts.set(k, (counts.get(k) || 0) + 1); }
  const order: Kind[] = ['money', 'house', 'school', 'care'];
  const check = matches.filter((m) => m.fit === 'check');
  const not = matches.filter((m) => m.fit === 'not');
  return (
    <div className="fit-groups">
      {counts.size ? (
        <div className="fit-summary" aria-label="한눈 요약">
          <p className="fit-summary-title">{short}로 오면 확인할 지원</p>
          <ul>{order.filter((k) => counts.get(k)).map((k) => <li key={k}><KindIcon kind={k} size={20} /><span>{KIND_LABEL[k]}</span><b>{counts.get(k)}</b></li>)}</ul>
          {(() => { const n = school.filter((m) => m.policy.kind !== 'info').length; return n ? <p className="meta">이 중 {n}건은 {short}가 명단에 있는 지원이에요.</p> : null; })()}
        </div>
      ) : null}
      {school.length ? (
        <div className="fit-group">
          <h3><span className="badge fit-yes">{short} 대상</span> {short}에 오면 받을 수 있어요</h3>
          <p className="meta">교육청·시군 명단에 {short}가 들어 있어요.</p>
          <ul className="pol-mini">{school.map((m) => <Item key={m.policy.id} m={m} extra={[m.note, m.policy.school_list?.label && `명단: ${m.policy.school_list.label}`].filter(Boolean).join(' · ')} />)}</ul>
        </div>
      ) : null}
      {region.length ? (
        <div className="fit-group">
          <h3><span className="badge fit-area">{sigungu} 공통</span> {sigungu}에 이사 오면 (학교 상관없이)</h3>
          <ul className="pol-mini">{region.map((m) => <Item key={m.policy.id} m={m} />)}</ul>
        </div>
      ) : null}
      {info.length ? (
        <details className="fit-not">
          <summary>알아두면 좋은 안내 {info.length}건</summary>
          <ul className="pol-mini">{info.map((m) => <Item key={m.policy.id} m={m} />)}</ul>
        </details>
      ) : null}
      {check.length ? (
        <div className="fit-group">
          <h3><span className="badge fit-check">확인 필요</span> {short}도 되는지 물어보세요</h3>
          <ul className="pol-mini">{check.map((m) => <Item key={m.policy.id} m={m} extra={`우리가 찾은 명단(${m.note || '일부'})에는 ${short}가 없어요`} />)}</ul>
        </div>
      ) : null}
      {not.length ? (
        <details className="fit-not">
          <summary>{short}는 해당하지 않는 지원 {not.length}건</summary>
          <ul className="pol-mini">{not.map((m) => <Item key={m.policy.id} m={m} extra={m.policy.school_list?.kind === 'sigungu' ? m.note : `${m.note || '학교 명단'}에 ${short}가 없어요`} />)}</ul>
        </details>
      ) : null}
    </div>
  );
}
