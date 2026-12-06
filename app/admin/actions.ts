'use server';
import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/supabase/server';

type Result = { ok: true } | { ok: false; error: string };

/** 관리자 검토. 실제 권한 확인은 DB 함수(approve_submission / review_submission)가 다시 합니다. */
export async function reviewSubmission(id: string, decision: 'approve' | 'needs_changes' | 'rejected', note: string): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user) return { ok: false, error: '로그인이 필요합니다.' };
  if (role !== 'admin') return { ok: false, error: '관리자만 검토할 수 있습니다.' };
  const memo = note.trim();
  if (decision !== 'approve' && !memo) return { ok: false, error: '수정 요청·반려에는 학교가 볼 사유를 적어 주세요.' };
  const { error } = decision === 'approve'
    ? await sb.rpc('approve_submission', { sub_id: id, note: memo || null })
    : await sb.rpc('review_submission', { sub_id: id, new_status: decision, note: memo });
  if (error) return { ok: false, error: error.message };
  revalidatePath('/admin');
  revalidatePath('/schools', 'layout');
  revalidatePath('/');
  return { ok: true };
}

/** 학교 홈페이지 공개 페이지를 모아 소개 초안을 만듭니다(관리자). 결과는 '검토 전' 상태로 저장됩니다. */
export async function collectHomepageDraft(schoolId: string): Promise<{ ok: true; pages: number; skipped: number } | { ok: false; error: string }> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user || role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };
  const { data: school } = await sb.from('schools').select('id, name, website').eq('id', schoolId).maybeSingle();
  if (!school?.website) return { ok: false, error: '등록된 학교 홈페이지 주소가 없습니다.' };
  const { collectSchoolHomepage } = await import('@/lib/collect/homepage');
  const got = await collectSchoolHomepage(school.website);
  if (!got.ok) return { ok: false, error: `${school.name}: ${got.error}` };
  const { analyzeByKeywords } = await import('@/lib/curriculum/keyword');
  const { analyzeWithClaude } = await import('@/lib/curriculum/ai');
  let analysis = analyzeByKeywords(got.text);
  if (process.env.ANTHROPIC_API_KEY) {
    try { analysis = (await analyzeWithClaude(got.text.slice(0, 200_000))) || analysis; }
    catch (e) { analysis = { ...analysis, method_note: analysis.method_note + ` (AI 요약 실패로 단어 분석 사용: ${(e as Error).message})` }; }
  }
  const { error } = await sb.from('school_auto_drafts').upsert({
    school_id: school.id, status: 'draft', method: analysis.method, analysis,
    sources: got.pages.map(({ url, title, fetched_at }) => ({ url, title, fetched_at })), attachments: got.attachments,
    collected_at: new Date().toISOString(), reviewed_by: null, reviewed_at: null
  });
  if (error) return { ok: false, error: error.message };
  await sb.from('audit_logs').insert({ actor_id: user.id, action: 'collect_homepage', target_table: 'school_auto_drafts', target_id: school.id, diff: { pages: got.pages.map((p) => p.url), skipped: got.skipped } });
  revalidatePath('/admin');
  return { ok: true, pages: got.pages.length, skipped: got.skipped.length };
}

/** 자동 초안 공개·숨김 */
export async function setAutoDraftStatus(schoolId: string, status: 'published' | 'hidden' | 'draft'): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user || role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };
  const { error } = await sb.from('school_auto_drafts').update({ status, reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq('school_id', schoolId);
  if (error) return { ok: false, error: error.message };
  await sb.from('audit_logs').insert({ actor_id: user.id, action: 'auto_draft_' + status, target_table: 'school_auto_drafts', target_id: schoolId });
  revalidatePath('/admin'); revalidatePath('/schools', 'layout');
  return { ok: true };
}
