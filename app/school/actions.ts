'use server';
import { revalidatePath } from 'next/cache';
import { analyzeByKeywords } from '@/lib/curriculum/keyword';
import { AI_MAX_CHARS, PDF_MAX_BYTES, polishWithClaude, type PolishBase } from '@/lib/curriculum/ai';
import { isDemoMode } from '@/lib/config';
import { getSessionUser } from '@/lib/supabase/server';
import type { CurriculumAnalysis, SchoolPayload } from '@/lib/types';
import { PayloadSchema } from '@/lib/validate';

type Result<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** 한국 시간 오늘 0시 (하루 1번 제한 기준) */
function kstTodayStart(): string {
  const now = new Date(Date.now() + 9 * 3600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 9 * 3600_000).toISOString();
}

/**
 * 교육과정으로 소개글 다듬기 (2026-12-09 새 방식).
 * - PDF는 브라우저가 비공개 보관함(curriculum)에 먼저 올리고 path 만 넘김. 너무 크면 뽑은 글자(text)를 넘김.
 * - AI가 PDF와 '지금 양식에 있는 글(사이트 공개 글 + 학교가 고친 값)'을 한 번에 읽어 다듬은 글을 돌려줌.
 * - 학교당 하루 1번(한국 시간). 같은 날 다시 누르면 아까 만든 결과를 다시 보여 줌(돈 안 듦).
 * - AI 키가 없거나 데모 모드면 단어 분석으로 '교육 분야 후보'만 보여 줌(소개 초안은 만들지 않음).
 */
export async function polishCurriculum(input: { path?: string | null; text?: string | null; filename: string; targetSchoolId?: string | null; base: PolishBase }): Promise<Result<CurriculumAnalysis>> {
  const text = input.text || '';
  if (!input.path && text.replace(/\s/g, '').length < 50) return { ok: false, error: '글자를 거의 읽지 못했습니다. 스캔한 이미지 PDF라면 20MB 이하로 줄여 올려 주세요.' };
  if (text.length > AI_MAX_CHARS) return { ok: false, error: `문서가 너무 깁니다(${text.length.toLocaleString()}자). 교육과정의 학교 특색·중점 부분만 PDF로 나눠 올려 주세요.` };
  const keywordOnly = (note: string): Result<CurriculumAnalysis> => {
    if (!text) return { ok: false, error: note };
    const k = analyzeByKeywords(text);
    return { ok: true, data: { ...k, programs: [], intro_draft: '', slogan_candidates: [], care: null, transport: null, method_note: `단어 분석으로 교육 분야 후보만 찾았습니다. ${note}` } };
  };
  if (isDemoMode) return keywordOnly('(데모 모드에서는 AI 다듬기를 쓰지 않습니다.)');
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user) return { ok: false, error: '로그인 후 이용할 수 있습니다.' };
  if (!process.env.ANTHROPIC_API_KEY) return keywordOnly('(AI 키가 아직 설정되지 않았습니다.)');

  const schoolKey = input.targetSchoolId ? `school:${input.targetSchoolId}` : `new:${user.id}`;
  if (role !== 'admin') {
    // 같은 날 내가 만든 결과가 있으면 그대로 다시 보여 줌
    const { data: mine } = await sb.from('ai_usage').select('result').eq('user_id', user.id).eq('school_key', schoolKey)
      .gte('at', kstTodayStart()).not('result', 'is', null).order('at', { ascending: false }).limit(1);
    if (mine?.[0]?.result) {
      const r = mine[0].result as CurriculumAnalysis;
      return { ok: true, data: { ...r, method_note: '오늘 이미 AI 다듬기를 써서, 아까 만든 결과를 다시 불러왔습니다. 내일 다시 쓸 수 있어요. ' + r.method_note } };
    }
    const { data: used, error: usedErr } = await sb.rpc('ai_school_used_today', { key: schoolKey });
    if (usedErr) return keywordOnly('(AI 사용 기록 표가 준비되지 않았습니다: 0011 SQL 실행 필요)');
    if (used) return { ok: false, error: '이 학교는 오늘 이미 AI 다듬기를 썼어요. 내일(한국 시간 자정 이후) 다시 쓸 수 있어요.' };
  }

  let pdfBase64: string | undefined;
  if (input.path) {
    if (!input.path.startsWith(user.id + '/')) return { ok: false, error: '올린 파일을 찾을 수 없습니다.' };
    const { data: blob, error } = await sb.storage.from('curriculum').download(input.path);
    if (error || !blob) return { ok: false, error: '올린 PDF를 읽지 못했습니다: ' + (error?.message || '파일 없음') };
    if (blob.size > PDF_MAX_BYTES) return { ok: false, error: 'PDF가 20MB보다 큽니다.' };
    pdfBase64 = Buffer.from(await blob.arrayBuffer()).toString('base64');
  }

  const { data: row, error: insErr } = await sb.from('ai_usage').insert({ user_id: user.id, chars: text.length, school_key: schoolKey }).select('id').single();
  if (insErr) return keywordOnly('(AI 사용 기록을 남기지 못했습니다: ' + insErr.message + ')');
  try {
    const ai = await polishWithClaude({ base: input.base, pdfBase64, text: pdfBase64 ? undefined : text });
    if (!ai) throw new Error('AI 키가 없습니다.');
    await sb.from('ai_usage').update({ result: ai }).eq('id', row.id);
    return { ok: true, data: ai };
  } catch (e) {
    console.error('curriculum AI error', e);
    await sb.from('ai_usage').delete().eq('id', row.id); // 실패한 시도는 하루 1번에 세지 않음
    return keywordOnly(`(AI 다듬기에 실패했습니다: ${(e as Error).message} 잠시 뒤 다시 눌러 주세요.)`);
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
