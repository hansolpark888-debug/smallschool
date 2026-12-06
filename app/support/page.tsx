import PolicyList from '@/components/PolicyList';
import { getPolicies } from '@/lib/data';
import { REGIONS } from '@/lib/regions';

export const dynamic = 'force-dynamic';
export const metadata = { title: '전학·정주 지원 정책', description: '전남광주로 전학·이사할 때 확인할 교육청·지자체 지원 (출처·확인일 표시)', alternates: { canonical: '/support' } };

export default async function SupportPage() {
  const policies = await getPolicies();
  return (
    <>
      <h1>전학·정주 지원 정책</h1>
      <p className="meta warn-text">신청 전 기관 공고 확인 · 지원 자격은 기관이 판단</p>
      <p className="meta">지금은 전남·광주 정책을 정리해 두었어요. 다른 지역은 차례로 더할게요.</p>
      {/* 정책이 정리된 지역(광주·전남)만 고르기에 보여 줌 */}
      <PolicyList policies={policies} regions={{ 광주권: REGIONS['광주권'], 전남권: REGIONS['전남권'] }} />
    </>
  );
}
