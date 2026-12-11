import SchoolForm from '@/components/SchoolForm';
import { isDemoMode } from '@/lib/config';
import { EMPTY_PAYLOAD } from '@/lib/payload';
import { REGIONS, TAGS } from '@/lib/sample-data';
import { SCHOOL_TYPES } from '@/lib/school-types';
import { getSessionUser } from '@/lib/supabase/server';
import { REAL_META } from '@/lib/real-schools';

export const dynamic = 'force-dynamic';
// 교육과정 AI 요약이 1분 넘게 걸릴 수 있어 서버 처리 시간을 넉넉히 둡니다.
export const maxDuration = 120;
export const metadata = { title: '목록에 없는 학교 등록', robots: { index: false, follow: false } };

export default async function RegisterPage() {
  const { user } = await getSessionUser();
  const reason = isDemoMode ? '데모 모드라 저장되지 않습니다.' : !user ? '로그인 후 제출할 수 있습니다.' : '';
  return (
    <>
      <h1>목록에 없는 학교 등록</h1>
      <div className="notice warn"><p className="notice-title">먼저 우리 학교가 이미 있는지 찾아 주세요</p>
        <p>전국 전교생 60명 이하 초등학교 {REAL_META.count.toLocaleString('ko-KR')}곳은 이미 들어 있어요. 이미 있는 학교를 여기서 새로 등록하면 같은 학교가 두 번 생겨서 승인되지 않아요. 그런 학교는 &lsquo;정보 고치기&rsquo;로 내 주세요.</p>
        <form method="get" action="/school" className="row"><label className="sr-only" htmlFor="rg-q">학교 이름</label><input id="rg-q" name="q" type="search" placeholder="학교 이름 (예: 금반초)" autoComplete="off" /><button className="btn small" type="submit">우리 학교 찾기</button></form></div>
      <p>찾아도 없는 학교만 아래 양식을 써 주세요. 학교명을 쓰면 이미 있는 학교인지 바로 알려 드려요. 10분 안팎이면 작성할 수 있도록 꼭 필요한 항목만 받습니다.</p>
      <SchoolForm demoHomepage={isDemoMode} initial={EMPTY_PAYLOAD} mode="new" regions={REGIONS} tags={TAGS} types={SCHOOL_TYPES} canSubmit={!reason} cannotSubmitReason={reason} />
    </>
  );
}
