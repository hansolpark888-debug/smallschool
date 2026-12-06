import PolicyList from '@/components/PolicyList';
import { getPolicies } from '@/lib/data';
import { REGIONS } from '@/lib/sample-data';

export const dynamic = 'force-dynamic';
export const metadata = { title: '전학·정주 지원 정책', description: '전남광주로 전학·이사할 때 확인할 교육청·지자체 지원 (출처·확인일 표시)' };

export default async function SupportPage() {
  const policies = await getPolicies();
  return (
    <>
      <h1>전학·정주 지원 정책</h1>
      <p className="meta warn-text">신청 전 기관 공고 확인 · 지원 자격은 기관이 판단</p>
      <PolicyList policies={policies} regions={REGIONS} />
    </>
  );
}
