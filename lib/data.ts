import 'server-only';
import { cache } from 'react';
import { supabaseServer } from './supabase/server';
import { SAMPLE_SCHOOLS } from './sample-data';
import POLICY_DATA from '../data/policies.json';
import { REAL_SCHOOLS } from './real-schools';
import { useSampleSchools } from './config';
import { isJeonnamGwangju } from './regions';
const DEMO_SCHOOLS = useSampleSchools ? SAMPLE_SCHOOLS : REAL_SCHOOLS;
import type { AutoDraft, Policy, School, Submission } from './types';
import type { NewsItem, PromoSchool, NewsKind } from './news';

/* eslint-disable @typescript-eslint/no-explicit-any */
// 앱 안의 기본 자료(소개글·분야·학구 등). 데이터베이스를 연결해도 이 자료를 바탕으로 쓰고,
// 학교가 고쳐서 관리자가 승인한 내용(school_profiles.school_edited_at 있음)과 학교가 고친 통계만 위에 덮어씁니다.
const BASE_BY_SLUG = new Map(REAL_SCHOOLS.map((s) => [s.slug, s]));
const has = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== '');

function mapRow(r: any): School {
  const base = BASE_BY_SLUG.get(r.slug);
  return base ? mergeWithBase(base, r) : mapRowOnly(r);
}

function mergeWithBase(base: School, r: any): School {
  const p = r.school_profiles || {};
  const s: School = { ...base, id: r.id, public_id: base.id, verification_status: r.verification_status || base.verification_status };
  // 앱 안 자료에 학교가 직접 알려 준 값(data/support/school-overrides.json, school_edited_at)이 있으면,
  // 데이터베이스 쪽 수정이 그보다 '뒤 날짜'일 때만 덮습니다. 같은 날이거나 더 오래된 DB 값(처음 넣은 공시 전화·홈페이지 등)은 무시.
  const baseEdited = base.school_edited_at ? String(base.school_edited_at).slice(0, 10) : '';
  const dbEdited = p.school_edited_at ? String(p.school_edited_at).slice(0, 10) : '';
  const dbWins = !baseEdited || (!!dbEdited && dbEdited > baseEdited);
  if (p.school_edited_at && dbWins) {
    s.school_edited_at = p.school_edited_at;
    if (has(p.introduction) && p.introduction !== base.intro) { s.intro = p.introduction; s.intro_title = undefined; }
    if (has(p.education_tags)) s.tags = p.education_tags;
    if (has(p.care)) s.care = p.care;
    if (has(p.transport)) s.transport = p.transport;
    if (has(p.consultation_guide)) s.consultation = p.consultation_guide;
    if (has(p.housing_note)) s.housing_note = p.housing_note;
    if (has(p.catchment_policy) && p.catchment_policy !== base.catchment) s.catchment = p.catchment_policy;
    if (has(p.slogan)) s.slogan = p.slogan;
    if (has(p.programs)) s.programs = p.programs;
  }
  if (dbWins && has(r.official_phone)) s.official_phone = r.official_phone;
  s.youtube_id = r.youtube_id ?? null; s.youtube_title = r.youtube_title ?? null;
  s.promotion_until = r.promotion_until ?? null; s.last_verified_at = r.last_verified_at ?? null;
  if (dbWins && has(r.website)) s.website = r.website;
  const overrides: School['overrides'] = { ...(base.overrides || {}) };
  let changed = false;
  for (const o of dbWins ? r.school_stat_overrides || [] : []) {
    if (o.field === 'total_students' || o.field === 'total_classes') {
      const f = o.field as 'total_students' | 'total_classes';
      overrides[f] = { public: base.overrides?.[f]?.public ?? base[f], school: o.value };
      (s as any)[f] = o.value; changed = true;
    } else if (o.field === 'grades') {
      overrides.grades = { public: base.overrides?.grades?.public ?? base.grades, school: o.value };
      s.grades = o.value; changed = true;
    }
  }
  if (changed || base.overrides) s.overrides = overrides;
  return s;
}

function mapRowOnly(r: any): School {
  const p = r.school_profiles || {};
  const grades = (r.grade_stats || []).map((g: any) => ({ grade: g.grade, students: g.students })).sort((a: any, b: any) => a.grade - b.grade);
  const school: School = {
    id: r.id, slug: r.slug, name: r.name, region_sido: r.region_area, region_sigungu: r.region_sigungu, type: r.type,
    lat: r.latitude, lng: r.longitude, website: r.website, official_phone: r.official_phone,
    total_students: r.total_students, total_classes: r.total_classes, grades, data_as_of: r.data_as_of,
    stats_source: r.stats_source, synced_at: r.synced_at,
    tags: p.education_tags || [], intro: p.introduction || '', care: p.care, transport: p.transport,
    consultation: p.consultation_guide, housing_note: p.housing_note, catchment: p.catchment_policy,
    slogan: p.slogan, programs: p.programs || [], last_checked: r.last_checked,
    verification_status: r.verification_status, source: r.source, school_edited_at: p.school_edited_at,
    youtube_id: r.youtube_id ?? null, youtube_title: r.youtube_title ?? null, promotion_until: r.promotion_until ?? null, last_verified_at: r.last_verified_at ?? null
  };
  // 학교가 고친 통계값: 화면에는 학교 값을 보여 주고 공개자료 값을 함께 남김
  const overrides: School['overrides'] = {};
  for (const o of r.school_stat_overrides || []) {
    if (o.field === 'total_students' || o.field === 'total_classes') {
      overrides[o.field as 'total_students'] = { public: school[o.field as 'total_students'], school: o.value };
      (school as any)[o.field] = o.value;
    } else if (o.field === 'grades') {
      overrides.grades = { public: school.grades, school: o.value };
      school.grades = o.value;
    }
  }
  if (Object.keys(overrides).length) school.overrides = overrides;
  return school;
}

const SELECT = '*, school_profiles(*), grade_stats(grade,students), school_stat_overrides(field,value)';

export const getSchools = cache(async (): Promise<School[]> => {
  const sb = await supabaseServer();
  if (!sb) return DEMO_SCHOOLS;
  const { data, error } = await sb.from('schools').select(SELECT).eq('is_published', true).order('name');
  if (error) { console.error('[ieum] 학교 목록 DB 오류, 앱 안 자료로 대신 보여 줌:', error.message); return DEMO_SCHOOLS; }
  // 앱 안 기본 자료(전국 1,731곳)를 바탕으로, 데이터베이스에 있는 학교(승인된 수정·새로 등록한 학교)만 덮거나 더함.
  // 그래서 데이터베이스에 전국 학교를 다 넣지 않아도 됩니다(서버는 꼭 필요한 곳에만, 사용자 원칙).
  const rows = (data || []) as any[];
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const merged = REAL_SCHOOLS.map((b) => (bySlug.has(b.slug) ? mergeWithBase(b, bySlug.get(b.slug)) : b));
  const extra = rows.filter((r) => !BASE_BY_SLUG.has(r.slug)).map(mapRowOnly);
  return [...merged, ...extra];
});

export const getSchool = cache(async (slug: string): Promise<School | null> => {
  const sb = await supabaseServer();
  if (!sb) return DEMO_SCHOOLS.find((s) => s.slug === slug) || null;
  const { data, error } = await sb.from('schools').select(SELECT).eq('slug', slug).maybeSingle();
  if (error) { console.error('[ieum] 학교 DB 오류, 앱 안 자료로 대신 보여 줌:', error.message); return DEMO_SCHOOLS.find((s) => s.slug === slug) || null; }
  return data ? mapRow(data) : BASE_BY_SLUG.get(slug) || null;
});

/** 지원 정책: 앱 안 자료(data/policies.json, 전국 조사 결과)가 기본. DB에는 앱 자료에 없는 정책만 더해 보여 줌 */
const POLICIES = POLICY_DATA as Policy[];
export const getPolicies = cache(async (): Promise<Policy[]> => {
  const sb = await supabaseServer();
  if (!sb) return POLICIES;
  const { data, error } = await sb.from('policies').select('*').order('sort_order');
  if (error) { console.error('[ieum] 정책 DB 오류, 앱 안 자료로 대신 보여 줌:', error.message); return POLICIES; }
  const ids = new Set(POLICIES.map((p) => p.id));
  return [...POLICIES, ...((data || []) as Policy[]).filter((p) => !ids.has(p.id))];
});

export type PolicyFit = 'school' | 'region' | 'check' | 'not';
export interface PolicyMatch { policy: Policy; fit: PolicyFit; note: string }

/** 학교 하나에 대한 정책 해당 여부.
 *  school = 공식 명단 등에 이 학교가 있음 / region = 이 지역에 사는 가족이면 받을 수 있음(조건은 정책마다)
 *  check = 학교 명단이 있지만 다 확인하지 못함(이 학교는 명단에 안 보임) / not = 명단·대상 시군에 없음 */
export function policyMatches(all: Policy[], s: Pick<School, 'id' | 'region_sido' | 'region_sigungu'>): PolicyMatch[] {
  const key = `${s.region_sido}|${s.region_sigungu}`;
  const out: PolicyMatch[] = [];
  for (const p of all) {
    // '전국' 공통 제도는 대상 시·군 명단(sigungu_list)이 있을 때만 그 시·군 학교에 붙임
    const inArea = p.area === '전국'
      ? false
      : (p.area === '전역' && isJeonnamGwangju(s.region_sido)) || (p.area === s.region_sido && (!p.sigungu || p.sigungu === s.region_sigungu));
    if (p.sigungu_list) {
      if (p.sigungu_list.includes(key)) out.push({ policy: p, fit: 'region', note: '' });
      else if (inArea) out.push({ policy: p, fit: 'not', note: `대상 시·군에 ${s.region_sigungu}이 없어요` });
      continue;
    }
    if (!inArea) continue;
    if (p.schools) {
      if (s.id in p.schools) out.push({ policy: p, fit: 'school', note: p.schools[s.id] });
      else out.push({ policy: p, fit: p.school_list?.complete ? 'not' : 'check', note: p.school_list?.label || '' });
    } else out.push({ policy: p, fit: 'region', note: '' });
  }
  return out;
}

/** 이 학교에 해당하거나 확인해 볼 만한 정책 (명단 밖 'not' 제외) */
export function policiesFor(all: Policy[], s: Pick<School, 'id' | 'region_sido' | 'region_sigungu'>) {
  return policyMatches(all, s).filter((m) => m.fit !== 'not').map((m) => m.policy);
}

export async function getMySubmissions(): Promise<Submission[]> {
  const sb = await supabaseServer();
  if (!sb) return [];
  const { data } = await sb.from('school_submissions').select('*').order('created_at', { ascending: false });
  return (data || []) as Submission[];
}

/** 학교 홈페이지 자동 초안. 공개 화면에는 published 만, 양식에는 draft 도 (RLS 가 걸러 줌) */
export async function getAutoDraft(schoolId: string, opts: { publishedOnly?: boolean } = {}): Promise<AutoDraft | null> {
  const sb = await supabaseServer();
  if (!sb) return null;
  let q = sb.from('school_auto_drafts').select('*').eq('school_id', schoolId);
  q = opts.publishedOnly ? q.eq('status', 'published') : q.neq('status', 'hidden');
  const { data } = await q.maybeSingle();
  return (data as AutoDraft) || null;
}

// ---------- 소식피드·선한 광고 ----------

/** 최근 학교 소식(공개). 표가 아직 없거나 오류면 빈 목록 — 지어낸 소식은 보여 주지 않음 */
export const getNews = cache(async (limit = 120): Promise<NewsItem[]> => {
  const sb = await supabaseServer();
  if (!sb) return [];
  const { data, error } = await sb.from('school_news').select('id, school_id, kind, title, summary, tags, created_at, schools(slug, name, region_area, region_sigungu)').eq('is_public', true).order('created_at', { ascending: false }).limit(limit);
  if (error) { console.error('[ieum] 소식 DB 오류:', error.message); return []; }
  return (data || []).map((r: any) => ({ ...r, school: r.schools ? { slug: r.schools.slug, name: BASE_BY_SLUG.get(r.schools.slug)?.name || r.schools.name, region_sido: r.schools.region_area, region_sigungu: r.schools.region_sigungu } : null })).filter((n) => n.school);
});

/** 묻고 답하기(0011): 운영자가 공개한 질문. 소식 목록에 섞음. 답변한 시각 기준으로 정렬 */
export const getQuestions = cache(async (limit = 40): Promise<NewsItem[]> => {
  const sb = await supabaseServer();
  if (!sb) return [];
  const { data, error } = await sb.from('site_questions').select('id, nickname, body, answer, answered_at, created_at').eq('status', 'public').order('created_at', { ascending: false }).limit(limit);
  if (error) { if (!/site_questions/.test(error.message)) console.error('[ieum] 질문 DB 오류:', error.message); return []; }
  return (data || []).map((r: any) => ({ id: 'qna-' + r.id, school_id: '', kind: 'qna' as const, title: r.body, summary: '', tags: [], created_at: r.answered_at || r.created_at, school: null, qna: { nickname: r.nickname, answer: r.answer } }));
});

/** 선한 광고 후보: 광고 기간이 남은 학교. 기간 계산은 조회할 때 날짜 비교로만(예약 작업 없음) */
export const getPromos = cache(async (): Promise<PromoSchool[]> => {
  const sb = await supabaseServer();
  if (!sb) return [];
  const { data, error } = await sb.from('schools').select('id, slug, promotion_until').eq('is_published', true).gt('promotion_until', new Date().toISOString()).limit(200);
  if (error || !data?.length) { if (error) console.error('[ieum] 광고 DB 오류:', error.message); return []; }
  const { data: kinds } = await sb.from('school_news').select('school_id, kind, created_at').in('school_id', data.map((r: any) => r.id)).order('created_at', { ascending: false });
  const lastKind = new Map<string, NewsKind>();
  (kinds || []).forEach((k: any) => { if (!lastKind.has(k.school_id)) lastKind.set(k.school_id, k.kind); });
  const all = await getSchools();
  const bySlug = new Map(all.map((s) => [s.slug, s]));
  return data.flatMap((r: any) => {
    const s = bySlug.get(r.slug);
    if (!s) return [];
    return [{ slug: s.slug, name: s.name, region_sido: s.region_sido, region_sigungu: s.region_sigungu, slogan: s.slogan, tags: s.tags, programs: s.programs, total_students: s.total_students, promotion_until: r.promotion_until, last_kind: lastKind.get(r.id) || null }];
  });
});
