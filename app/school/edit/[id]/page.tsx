import { notFound, redirect } from 'next/navigation';
import SchoolForm from '@/components/SchoolForm';
import { REGIONS, TAGS } from '@/lib/sample-data';
import { SCHOOL_TYPES } from '@/lib/school-types';
import { getSessionUser } from '@/lib/supabase/server';
import type { Submission } from '@/lib/types';

export const dynamic = 'force-dynamic';
// 교육과정 AI 요약이 1분 넘게 걸릴 수 있어 서버 처리 시간을 넉넉히 둡니다.
export const maxDuration = 120;
export const metadata = { title: '제출 내용 수정', robots: { index: false, follow: false } };

export default async function EditSubmission({ params }: { params: Promise<{ id: string }> }) {
  const { sb, user } = await getSessionUser();
  if (!sb) redirect('/school');
  if (!user) redirect('/login?next=/school');
  const { data } = await sb.from('school_submissions').select('*').eq('id', (await params).id).maybeSingle();
  if (!data) notFound();
  const sub = data as Submission;
  return (
    <>
      <h1>제출 내용 수정</h1>
      <SchoolForm initial={sub.payload} mode="resubmit" submissionId={sub.id} targetSchoolId={sub.target_school_id} reviewNote={sub.review_note} regions={REGIONS} tags={TAGS} types={SCHOOL_TYPES} canSubmit={sub.status !== 'approved'} cannotSubmitReason="이미 승인된 제출입니다. 학교 상세 화면에서 새로 고치기를 요청해 주세요." />
    </>
  );
}
