import PolicyList from '@/components/PolicyList';
import { getPolicies } from '@/lib/data';
import { AREAS } from '@/lib/regions';

export const dynamic = 'force-dynamic';
export const metadata = { title: '전학·정주 지원 정책', description: '작은학교로 전학·이사할 때 확인할 교육부·교육청·지자체 지원 (출처·확인일 표시)', alternates: { canonical: '/support' } };

export default async function SupportPage() {
  const policies = await getPolicies();
  return (
    <>
      <h1>전학·정주 지원 정책</h1>
      <p className="meta warn-text">신청 전 기관 공고 확인 · 지원 자격은 기관이 판단</p>
      <p className="meta">교육부·시·도 교육청·시·군 공고와 조례를 먼저 찾고, 공식 원문을 못 찾은 것은 &lsquo;언론 보도 확인&rsquo;으로 따로 표시했어요. 시·군 지원은 아직 다 모으지 못한 지역이 많아요.</p>
      <PolicyList policies={policies} regions={AREAS} />
    </>
  );
}
