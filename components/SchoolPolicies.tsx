import Link from 'next/link';
import type { PolicyMatch } from '@/lib/data';
import PolicyTags from './PolicyTags';

const STATUS: Record<string, string> = { official: '공식 공고 확인', press: '보도 기준', link: '문의처' };

function Item({ m, extra }: { m: PolicyMatch; extra?: string }) {
  const p = m.policy;
  return (
    <li>
      <Link className="pshort" href={`/support#policy-${p.id}`}>{p.short || p.title}</Link>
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
  const region = matches.filter((m) => m.fit === 'region');
  const check = matches.filter((m) => m.fit === 'check');
  const not = matches.filter((m) => m.fit === 'not');
  return (
    <div className="fit-groups">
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
