// 전국 시도·시군구 목록.
// 자료(데이터베이스 region_area·정책 area)에는 광주·전남을 처음부터 써 온 '광주권'·'전남권'으로 그대로 두고,
// 화면에서는 하나의 지역 '전남광주'로 묶어 보여 줍니다(2026-12-06 사용자 요청: "광주와 전남은 합쳐야 해 전남광주로").
// 만들기: public/kr-map.json(시군구 경계) + 학교 자료의 시군구를 합침 (scripts/build-kr-map.py 참고)
import R from './kr-regions.json';

/** 자료 기준 목록(광주권·전남권 따로) — 학교 등록 양식처럼 실제 값을 고를 때 */
export const REGIONS: Record<string, string[]> = R;
export const JN = '전남광주';
const JN_PARTS = ['광주권', '전남권'];
export const isJeonnamGwangju = (s: string) => s === JN || JN_PARTS.includes(s);
/** 화면용 묶음: 광주권·전남권 → 전남광주 */
export const groupOf = (s: string) => (JN_PARTS.includes(s) ? JN : s);
/** 화면용 지역 목록(전남광주 하나로, 광주 구 다음 전남 시군) */
export const AREAS: Record<string, string[]> = Object.fromEntries(
  Object.entries(R).flatMap(([k, v]) => (k === '광주권' ? [[JN, [...v, ...R['전남권']]]] : k === '전남권' ? [] : [[k, v]]))
);
export const SIDO_ORDER = Object.keys(AREAS);
/** 화면 이름: 광주권·전남권도 '전남광주' */
export const sidoLabel = (s: string) => groupOf(s);
/** 소개·특색교육·학구 해설·지원 정책까지 정리된 지역 (나머지는 학교알리미 기본 정보만) */
export const DETAILED_SIDO = JN_PARTS;
/** 자료 값을 그대로 보여 줄 때(정책·등록 양식): '전남광주 · 광주권' */
export const partLabel = (s: string) => (JN_PARTS.includes(s) ? `${JN} · ${s}` : s);
