import SchoolForm from '@/components/SchoolForm';
import { isDemoMode } from '@/lib/config';
import { EMPTY_PAYLOAD } from '@/lib/payload';
import { REGIONS, TAGS } from '@/lib/sample-data';
import { SCHOOL_TYPES } from '@/lib/school-types';
import { getSessionUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
// 교육과정 AI 요약이 1분 넘게 걸릴 수 있어 서버 처리 시간을 넉넉히 둡니다.
export const maxDuration = 120;
export const metadata = { title: '학교 정보 등록', robots: { index: false, follow: false } };

export default async function RegisterPage() {
  const { user } = await getSessionUser();
  const reason = isDemoMode ? '데모 모드라 저장되지 않습니다.' : !user ? '로그인 후 제출할 수 있습니다.' : '';
  return (
    <>
      <h1>학교 정보 등록</h1>
      <p>교육과정 파일을 올리면 소개 초안을 자동으로 채워 드립니다. 10분 안팎이면 작성할 수 있도록 꼭 필요한 항목만 받습니다.</p>
      <SchoolForm demoHomepage={isDemoMode} initial={EMPTY_PAYLOAD} mode="new" regions={REGIONS} tags={TAGS} types={SCHOOL_TYPES} canSubmit={!reason} cannotSubmitReason={reason} />
    </>
  );
}
