import Link from 'next/link';
import type { PolicyMatch } from '@/lib/data';

const STATUS: Record<string, string> = { official: '공식 공고 확인', press: '보도 기준', link: '문의처' };

function Item({ m, reason }: { m: PolicyMatch; reason?: string }) {
  const p = m.policy;
  return (
    <li>
      <Link href={`/support#policy-${p.id}`}>{p.title}</Link>{' '}
      <span className="meta">{p.category} · {STATUS[p.status] || ''}</span>
      {m.note || reason ? <span className="meta fit-note">{reason ?? m.note}</span> : null}
    </li>
  );
}

/** 학교 화면: 정책을 '이 학교 대상 / 이 지역 / 확인 필요 / 해당 없음'으로 나눠 보여 줌 */
export default function SchoolPolicies({ matches }: { matches: PolicyMatch[] }) {
  const school = matches.filter((m) => m.fit === 'school');
  const region = matches.filter((m) => m.fit === 'region');
  const check = matches.filter((m) => m.fit === 'check');
  const not = matches.filter((m) => m.fit === 'not');
  return (
    <div className="fit-groups">
      {school.length ? (
        <div className="fit-group">
          <h3><span className="badge fit-yes">이 학교 대상</span> 학교 명단에 이 학교가 있어요</h3>
          <ul className="pol-mini">{school.map((m) => <Item key={m.policy.id} m={m} reason={[m.note, m.policy.school_list?.label].filter(Boolean).join(' · ')} />)}</ul>
        </div>
      ) : null}
      {region.length ? (
        <div className="fit-group">
          <h3><span className="badge fit-area">지역 공통</span> 학교와 상관없이 이 지역에 적용돼요</h3>
          <ul className="pol-mini">{region.map((m) => <Item key={m.policy.id} m={m} />)}</ul>
          <p className="meta">학교 명단 없이 시·도나 시·군 전체에 적용되는 정책이에요. 전입·거주 기간 같은 조건은 정책마다 달라요.</p>
        </div>
      ) : null}
      {check.length ? (
        <div className="fit-group">
          <h3><span className="badge fit-check">확인 필요</span> 학교 명단을 다 확인하지 못했어요</h3>
          <ul className="pol-mini">{check.map((m) => <Item key={m.policy.id} m={m} reason={`우리가 찾은 명단(${m.note || '일부'})에는 이 학교가 없어요. 기관에 물어보세요.`} />)}</ul>
        </div>
      ) : null}
      {not.length ? (
        <details className="fit-not">
          <summary>이 학교는 해당하지 않는 지원 {not.length}건</summary>
          <ul className="pol-mini">{not.map((m) => <Item key={m.policy.id} m={m} reason={m.policy.school_list?.kind === 'sigungu' ? m.note : `${m.note || '학교 명단'}에 이 학교가 없어요`} />)}</ul>
        </details>
      ) : null}
    </div>
  );
}
