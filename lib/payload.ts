import type { School, SchoolPayload } from './types';

export const EMPTY_PAYLOAD: SchoolPayload = {
  name: '', region_sido: '', region_sigungu: '', type: '', official_phone: '', website: '', total_students: null, total_classes: null,
  data_as_of: '', grades: [null, null, null, null, null, null], tags: [], intro: '', slogan: '', programs: [], care: '', transport: '',
  catchment: '', consultation: '', submitter_role: '', youtube_url: '', youtube_title: '', curriculum_meta: null
};
export function schoolToPayload(s: School): SchoolPayload {
  return {
    name: s.name, region_sido: s.region_sido, region_sigungu: s.region_sigungu, type: s.type,
    official_phone: s.official_phone || '', website: s.website || '', total_students: s.total_students, total_classes: s.total_classes,
    data_as_of: s.data_as_of || '', grades: [1, 2, 3, 4, 5, 6].map((g) => s.grades.find((x) => x.grade === g)?.students ?? null),
    tags: [...s.tags], intro: s.intro || '', slogan: s.slogan || '', programs: (s.programs || []).map((p) => ({ ...p })),
    care: s.care || '', transport: s.transport || '', catchment: s.catchment || '', consultation: s.consultation || '', submitter_role: '',
    youtube_url: s.youtube_id ? `https://youtu.be/${s.youtube_id}` : '', youtube_title: s.youtube_title || '', curriculum_meta: null
  };
}

/** 관리자 항목별 승인에서 고를 수 있는 내용 항목. '지금 그대로 두기'를 고르면 승인 전에 제출 값을 지금 공개 값으로 바꿔 둠 */
export const PICKABLE: (keyof SchoolPayload)[] = ['tags', 'slogan', 'intro', 'programs', 'care', 'transport', 'catchment', 'consultation'];
