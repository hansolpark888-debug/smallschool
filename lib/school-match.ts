// 학교 이름으로 이미 들어 있는 학교 찾기 (2026-12-11).
// 학교 담당자가 이미 있는 학교를 '새 학교'로 다시 등록하는 일이 잦아서, 먼저 찾아 '정보 고치기'로 이끌고
// 같은 이름·같은 시·군·구의 새 학교 제출은 막습니다. 앱 안 학교 목록(REAL_SCHOOLS)만 씁니다.
import { REAL_SCHOOLS } from './real-schools';
import { normSchoolName } from './school-name';
export { normSchoolName };

export type SchoolHit = { name: string; slug: string; region_sido: string; region_sigungu: string; total_students: number | null };
const INDEX = REAL_SCHOOLS.map((s) => ({ key: normSchoolName(s.name), hit: { name: s.name, slug: s.slug, region_sido: s.region_sido, region_sigungu: s.region_sigungu, total_students: s.total_students ?? null } as SchoolHit }));

/** 검색어가 들어간 학교 (정확히 같은 이름 먼저). 두 글자 미만이면 빈 목록. */
export function searchSchoolsByName(q: string, limit = 12): SchoolHit[] {
  const k = normSchoolName(q);
  if (k.length < 1 || q.trim().length < 2) return [];
  const exact = INDEX.filter((x) => x.key === k);
  const part = INDEX.filter((x) => x.key !== k && x.key.includes(k));
  return [...exact, ...part].slice(0, limit).map((x) => x.hit);
}

/** 이름이 같은 학교들. sigungu 를 주면 같은 시·군·구만. */
export function findSameNameSchools(name: string, sigungu?: string | null): SchoolHit[] {
  const k = normSchoolName(name);
  if (!k) return [];
  return INDEX.filter((x) => x.key === k && (!sigungu || x.hit.region_sigungu === sigungu)).map((x) => x.hit);
}
