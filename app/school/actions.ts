'use server';
import { revalidatePath } from 'next/cache';
import { analyzeByKeywords } from '@/lib/curriculum/keyword';
import { isDemoMode } from '@/lib/config';
import { getSessionUser } from '@/lib/supabase/server';
import type { CurriculumAnalysis, SchoolPayload } from '@/lib/types';
import { PayloadSchema } from '@/lib/validate';

type Result<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * 교육과정 분석 (2026-12-09 바뀜): 단어 세기로는 '교육 분야 후보'만 찾고, 소개 초안·프로그램 후보는 만들지 않습니다.
 * (단어로 이어 붙인 초안이 사람이 다듬은 글보다 나빠지는 문제.) 소개글은 관리자가 PDF와 지금 글을 함께 보고 다듬습니다.
 */
export async function analyzeCurriculum(text: string): Promise<Result<CurriculumAnalysis>> {
  if (!text || text.replace(/\s/g, '').length < 50) return { ok: false, error: '글자를 거의 읽지 못했습니다. 스캔한 이미지 PDF라도 그대로 제출하면 관리자가 원본을 보고 다듬어 드려요.' };
  const k = analyzeByKeywords(text);
  return { ok: true, data: { ...k, programs: [], intro_draft: '', slogan_candidates: [], care: null, transport: null, method_note: '단어 분석으로 교육 분야 후보만 찾았습니다.' } };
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
