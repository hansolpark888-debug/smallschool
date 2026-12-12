import PolicyList from '@/components/PolicyList';
import { getPolicies, getSchools } from '@/lib/data';
import { AREAS } from '@/lib/regions';

export const dynamic = 'force-dynamic';
export const metadata = { title: '전학·정주 지원 정책', description: '작은학교로 전학·이사할 때 확인할 교육부·교육청·지자체 지원 (출처·확인일 표시)', alternates: { canonical: '/support' } };

export default async function SupportPage() {
  const [policies, schools] = await Promise.all([getPolicies(), getSchools()]);
  // 정책 명단에 있는 학교만 이름·주소를 넘김 (학교 화면 링크용)
  const used = new Set(policies.flatMap((p) => Object.keys(p.schools || {})));
  const schoolNames = Object.fromEntries(schools.filter((s) => used.has(s.id)).map((s) => [s.id, { name: s.name.replace(/등학교$/, ''), slug: s.slug, sigungu: s.region_sigungu }]));
  return (
    <>
      <h1>전학·정주 지원 정책</h1>
      <p className="lead-line">신청 전에 기관 공고를 꼭 확인해요. 지원 자격은 기관이 정해요.</p>
      <PolicyList policies={policies} regions={AREAS} schoolNames={schoolNames} />
    </>
  );
}
