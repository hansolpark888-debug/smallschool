'use server';
import { revalidatePath } from 'next/cache';
import { analyzeByKeywords } from '@/lib/curriculum/keyword';
import { AI_MAX_CHARS, analyzeWithClaude } from '@/lib/curriculum/ai';
import { isDemoMode } from '@/lib/config';
import { getSessionUser } from '@/lib/supabase/server';
import type { CurriculumAnalysis, SchoolPayload } from '@/lib/types';
import { PayloadSchema } from '@/lib/validate';

type Result<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** 교육과정 텍스트 분석. 로그인한 담당자만 AI 를 쓸 수 있고, 키가 없거나 데모 모드면 단어 분석. */
export async function analyzeCurriculum(text: string): Promise<Result<CurriculumAnalysis>> {
  if (!text || text.replace(/\s/g, '').length < 50) return { ok: false, error: '글자를 거의 읽지 못했습니다. 스캔한 이미지 PDF는 분석할 수 없습니다.' };
  if (text.length > AI_MAX_CHARS) return { ok: false, error: `문서가 너무 깁니다(${text.length.toLocaleString()}자). ${AI_MAX_CHARS.toLocaleString()}자 이하가 되도록 교육과정의 학교 특색·중점 부분만 PDF로 나눠 올려 주세요.` };
  const keyword = analyzeByKeywords(text);
  if (isDemoMode) return { ok: true, data: { ...keyword, method_note: keyword.method_note + ' (데모 모드에서는 AI 요약을 쓰지 않습니다.)' } };
  const { sb, user } = await getSessionUser();
  if (!sb || !user) return { ok: false, error: '로그인 후 이용할 수 있습니다.' };
  if (!process.env.ANTHROPIC_API_KEY) return { ok: true, data: { ...keyword, method_note: keyword.method_note + ' (AI 키가 설정되지 않아 단어 분석을 사용했습니다.)' } };
  // 비용 보호: 한 사람당 하루 AI_DAILY_LIMIT 회(기본 10회)
  const limit = Number(process.env.AI_DAILY_LIMIT || 10);
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await sb.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('at', since);
  if ((count ?? 0) >= limit) return { ok: true, data: { ...keyword, method_note: keyword.method_note + ` (AI 요약은 하루 ${limit}회까지라 단어 분석을 사용했습니다.)` } };
  await sb.from('ai_usage').insert({ user_id: user.id, chars: text.length });
  try {
    const ai = await analyzeWithClaude(text);
    return { ok: true, data: ai || keyword };
  } catch (e) {
    console.error('curriculum AI error', e);
    return { ok: true, data: { ...keyword, method_note: keyword.method_note + ` (AI 요약에 실패해 단어 분석으로 대신했습니다: ${(e as Error).message})` } };
  }
}

/** 학교 등록·고치기 제출 → school_submissions (관리자 승인 전에는 공개되지 않음) */
export async function submitSchool(payload: SchoolPayload, opts: { targetSchoolId?: string | null; submissionId?: string | null }): Promise<Result<{ id: string }>> {
  if (isDemoMode) return { ok: false, error: '데모 모드에서는 저장되지 않습니다. 데이터베이스(Supabase)를 연결하면 제출할 수 있습니다.' };
  const parsed = PayloadSchema.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    parsed.error.issues.forEach((i) => { const k = String(i.path[0] ?? 'form'); if (!fieldErrors[k]) fieldErrors[k] = i.message; });
    return { ok: false, error: `확인이 필요한 항목이 ${Object.keys(fieldErrors).length}개 있습니다.`, fieldErrors };
  }
  const { sb, user } = await getSessionUser();
  if (!sb || !user) return { ok: false, error: '로그인 후 제출할 수 있습니다.' };
  if (opts.submissionId) {
    const { error } = await sb.from('school_submissions').update({ payload: parsed.data, status: 'pending', review_note: null, updated_at: new Date().toISOString() })
      .eq('id', opts.submissionId).eq('submitted_by', user.id);
    if (error) return { ok: false, error: '다시 제출하지 못했습니다: ' + error.message };
    revalidatePath('/school');
    return { ok: true, data: { id: opts.submissionId } };
  }
  const { data, error } = await sb.from('school_submissions').insert({
    kind: opts.targetSchoolId ? 'edit' : 'new', target_school_id: opts.targetSchoolId || null, submitted_by: user.id, payload: parsed.data
  }).select('id').single();
  if (error) return { ok: false, error: '제출하지 못했습니다: ' + error.message };
  revalidatePath('/school');
  return { ok: true, data: { id: data.id } };
}

/** 데모 모드: 가상 홈페이지 예시 글로 자동 초안을 만들어 봅니다. 실제 홈페이지를 읽지 않습니다. */
export async function demoHomepageDraft(): Promise<Result<{ analysis: CurriculumAnalysis; sources: { url: string; title: string; fetched_at: string }[] }>> {
  const { DEMO_TEXT, DEMO_SOURCES } = await import('@/lib/collect/demo');
  const a = analyzeByKeywords(DEMO_TEXT);
  return { ok: true, data: { analysis: { ...a, method_note: '데모: 실제 학교 홈페이지가 아니라 가상 예시 페이지 글로 만든 초안입니다. ' + a.method_note }, sources: DEMO_SOURCES } };
}
