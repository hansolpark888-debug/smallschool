'use server';
import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/supabase/server';
import { getSchool } from '@/lib/data';
import { PICKABLE, schoolToPayload } from '@/lib/payload';
import { effectsOf, nextPromotionUntil, type Before } from '@/lib/news';
import type { SchoolPayload } from '@/lib/types';

type Result = { ok: true } | { ok: false; error: string };

/** 관리자 검토. 실제 권한 확인은 DB 함수(approve_submission / review_submission)가 다시 합니다. */
export async function reviewSubmission(id: string, decision: 'approve' | 'needs_changes' | 'rejected', note: string, keep: string[] = []): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user) return { ok: false, error: '로그인이 필요합니다.' };
  if (role !== 'admin') return { ok: false, error: '관리자만 검토할 수 있습니다.' };
  const memo = note.trim();
  if (decision !== 'approve' && !memo) return { ok: false, error: '수정 요청·반려에는 학교가 볼 사유를 적어 주세요.' };
  if (decision !== 'approve') {
    const { error } = await sb.rpc('review_submission', { sub_id: id, new_status: decision, note: memo });
    if (error) return { ok: false, error: error.message };
  } else {
    // 승인 전 공개 화면 값을 기억해 두었다가, 승인 뒤 비교해서 소식·선한 광고를 만듦
    const { data: sub } = await sb.from('school_submissions').select('kind, target_school_id, payload').eq('id', id).maybeSingle();
    const before = sub?.kind === 'edit' && sub.target_school_id ? await beforeOf(sb, sub.target_school_id) : null;
    const kept = before ? keep.filter((k) => (PICKABLE as string[]).includes(k)) : [];
    const cm = (sub?.payload as SchoolPayload | undefined)?.curriculum_meta;
    if (sub && (kept.length || cm?.text)) {
      const patched = { ...(sub.payload as SchoolPayload) } as Record<string, unknown>;
      for (const k of kept) patched[k] = (before as Record<string, unknown>)[k];
      // 발췌 글자는 검토용이라 공개 표(school_profiles)에 남기지 않음
      if (cm?.text) patched.curriculum_meta = { ...cm, text: null };
      const { error: pe } = await sb.rpc('admin_set_submission_payload', { sub_id: id, new_payload: patched });
      if (pe) return { ok: false, error: '항목별 승인을 준비하지 못했습니다(0011 SQL 실행 필요): ' + pe.message };
      sub.payload = patched;
    }
    const { data: sid, error } = await sb.rpc('approve_submission', { sub_id: id, note: memo || null });
    if (error) return { ok: false, error: error.message };
    // 소식·광고가 실패해도 승인은 그대로 둠(소식 표가 아직 없을 때 등)
    if (sub && sid) await applyNewsEffects(sb, String(sid), before, sub.payload as SchoolPayload).catch((e) => console.error('[ieum] 소식 만들기 실패:', (e as Error).message));
  }
  revalidatePath('/admin');
  revalidatePath('/schools', 'layout');
  revalidatePath('/');
  return { ok: true };
}

/** 다듬은 글(Claude·ChatGPT 결과)을 제출 내용에 넣기. 승인 전이라 공개 화면은 안 바뀌고, 아래 비교표에서 항목별로 골라 승인 */
export async function applyPolished(id: string, fields: { slogan?: string; tags?: string[]; intro?: string; programs?: { title: string; desc: string }[] }): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user || role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };
  const { data: sub } = await sb.from('school_submissions').select('payload').eq('id', id).maybeSingle();
  if (!sub) return { ok: false, error: '제출을 찾을 수 없습니다.' };
  const next: Record<string, unknown> = { ...(sub.payload as SchoolPayload) };
  if (fields.slogan) next.slogan = fields.slogan.slice(0, 40);
  if (fields.tags?.length) next.tags = fields.tags;
  if (fields.intro) next.intro = fields.intro.slice(0, 3000);
  if (fields.programs?.length) next.programs = fields.programs.slice(0, 5).map((p) => ({ title: p.title.slice(0, 30), desc: p.desc.slice(0, 200) }));
  const { error } = await sb.rpc('admin_set_submission_payload', { sub_id: id, new_payload: next });
  if (error) return { ok: false, error: '넣지 못했습니다(0011 SQL 실행 필요): ' + error.message };
  revalidatePath('/admin');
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

type SB = NonNullable<Awaited<ReturnType<typeof getSessionUser>>['sb']>;

async function beforeOf(sb: SB, schoolId: string): Promise<(Before & { promotion_until?: string | null; last_verified_at?: string | null }) | null> {
  const { data } = await sb.from('schools').select('slug').eq('id', schoolId).maybeSingle();
  const s = data?.slug ? await getSchool(data.slug) : null;
  if (!s) return null;
  const p = schoolToPayload(s);
  return { ...p, youtube_id: s.youtube_id ?? null, youtube_title: s.youtube_title ?? null, promotion_until: s.promotion_until ?? null, last_verified_at: s.last_verified_at ?? null };
}

/** 승인된 학교 수정 → 소식 1건(24시간 안이면 합침) + 선한 광고 기간 + 대표 영상 */
async function applyNewsEffects(sb: SB, schoolId: string, before: Awaited<ReturnType<typeof beforeOf>>, payload: SchoolPayload) {
  const now = new Date();
  const e = effectsOf(before, payload, { lastVerifiedAt: before?.last_verified_at, now });
  const patch: Record<string, unknown> = { last_verified_at: now.toISOString() };
  if (e.promoDays) patch.promotion_until = nextPromotionUntil(before?.promotion_until, e.promoDays, now);
  if (e.youtube !== 'unchanged') { patch.youtube_id = e.youtube.id; patch.youtube_title = e.youtube.title; }
  const up = await sb.from('schools').update(patch).eq('id', schoolId);
  if (up.error) throw up.error;
  if (!e.news) return;
  const since = new Date(now.getTime() - 24 * 3600_000).toISOString();
  const { data: recent } = await sb.from('school_news').select('id').eq('school_id', schoolId).gte('created_at', since).order('created_at', { ascending: false }).limit(1);
  const row = { ...e.news, updated_at: now.toISOString() };
  const r = recent?.length ? await sb.from('school_news').update(row).eq('id', recent[0].id) : await sb.from('school_news').insert({ ...row, school_id: schoolId });
  if (r.error) throw r.error;
  revalidatePath('/news');
}

/** 소식 숨기기·다시 보이기(신고 처리) */
export async function setNewsPublic(id: string, isPublic: boolean): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user || role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };
  const { error } = await sb.from('school_news').update({ is_public: isPublic }).eq('id', id);
  if (error) return { ok: false, error: error.message };
  await sb.from('audit_logs').insert({ actor_id: user.id, action: isPublic ? 'news_show' : 'news_hide', target_table: 'school_news', target_id: id });
  revalidatePath('/admin'); revalidatePath('/news'); revalidatePath('/');
  return { ok: true };
}

/** 학교 대표 영상 내리기(비공개·삭제·권리 침해 신고) */
export async function removeVideo(schoolId: string): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user || role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };
  const { error } = await sb.from('schools').update({ youtube_id: null, youtube_title: null }).eq('id', schoolId);
  if (error) return { ok: false, error: error.message };
  await sb.from('school_news').update({ is_public: false }).eq('school_id', schoolId).eq('kind', 'video');
  await sb.from('audit_logs').insert({ actor_id: user.id, action: 'video_remove', target_table: 'schools', target_id: schoolId });
  revalidatePath('/admin'); revalidatePath('/news'); revalidatePath('/schools', 'layout');
  return { ok: true };
}

/** 묻고 답하기(0012): 답변 달기·공개·숨기기·지우기 */
export async function answerQuestion(id: string, answer: string, status: 'public' | 'hidden' | 'pending'): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user || role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };
  const a = answer.trim().slice(0, 2000);
  const { error } = await sb.from('site_questions').update({ answer: a || null, answered_at: a ? new Date().toISOString() : null, status }).eq('id', id);
  if (error) return { ok: false, error: error.message };
  await sb.from('audit_logs').insert({ actor_id: user.id, action: 'question_' + status, target_table: 'site_questions', target_id: id });
  revalidatePath('/admin'); revalidatePath('/news');
  return { ok: true };
}
export async function deleteQuestion(id: string): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user || role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };
  const { error } = await sb.from('site_questions').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  await sb.from('audit_logs').insert({ actor_id: user.id, action: 'question_delete', target_table: 'site_questions', target_id: id });
  revalidatePath('/admin'); revalidatePath('/news');
  return { ok: true };
}

/** 보기 전용 숫자 PIN 정하기(관리자만). 실제 확인·저장은 DB 함수 admin_set_view_pin 이 합니다. */
export async function setViewPin(pin: string): Promise<Result> {
  const { sb, user, role } = await getSessionUser();
  if (!sb || !user || role !== 'admin') return { ok: false, error: '관리자만 PIN 을 정할 수 있습니다.' };
  if (!/^[0-9]{6}$/.test(pin)) return { ok: false, error: 'PIN 은 숫자 6자리로 정해 주세요.' };
  const { error } = await sb.rpc('admin_set_view_pin', { pin });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
