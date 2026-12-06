import { notFound } from 'next/navigation';
import SchoolForm from '@/components/SchoolForm';
import { isDemoMode } from '@/lib/config';
import { getAutoDraft, getSchool } from '@/lib/data';
import { fmtDate } from '@/lib/format';
import { schoolToPayload } from '@/lib/payload';
import { REGIONS, TAGS } from '@/lib/sample-data';
import { SCHOOL_TYPES } from '@/lib/school-types';
import { getSessionUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
// 교육과정 AI 요약이 1분 넘게 걸릴 수 있어 서버 처리 시간을 넉넉히 둡니다.
export const maxDuration = 120;
export const metadata = { title: '학교 정보 고치기', robots: { index: false, follow: false } };

export default async function FixPage({ params }: { params: Promise<{ slug: string }> }) {
  const s = await getSchool((await params).slug);
  if (!s) notFound();
  const { user } = await getSessionUser();
  const autoDraft = user ? await getAutoDraft(s.id) : null;
  const reason = isDemoMode ? '데모 모드라 저장되지 않습니다.' : !user ? '로그인 후 제출할 수 있습니다.' : '';
  const pubS = s.overrides?.total_students ? s.overrides.total_students.public : s.total_students;
  const pubC = s.overrides?.total_classes ? s.overrides.total_classes.public : s.total_classes;
  const hint = `공개자료 값: 학생 ${pubS ?? '—'}명, ${pubC ?? '—'}학급 (${s.stats_source || s.source}, 기준일 ${fmtDate(s.data_as_of)}). 실제와 다르면 고쳐 주세요. 공개 화면에 "학교 수정"으로 표시되고 공개자료 값도 함께 보입니다.`;
  return (
    <>
      <h1>{s.name} 정보 고치기</h1>
      <p>기본 통계는 학교알리미 공개자료에서 가져옵니다. 학교는 그 값을 고치거나 소개·대표 프로그램을 꾸밀 수 있습니다. 고친 내용은 관리자 검토 후 공개됩니다.</p>
      <SchoolForm initial={schoolToPayload(s)} mode="fix" targetSchoolId={s.id} publicHint={hint} regions={REGIONS} tags={TAGS} types={SCHOOL_TYPES} canSubmit={!reason} cannotSubmitReason={reason} autoDraft={autoDraft} demoHomepage={isDemoMode} />
    </>
  );
}
