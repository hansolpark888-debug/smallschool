// 전국 시도·시군구 목록. 광주·전남은 앱이 처음부터 써 온 권역 이름(광주권·전남권)을 값으로 그대로 씁니다
// (데이터베이스 region_area·정책 area 와 맞추기 위해). 화면에는 sidoLabel() 로 '광주'·'전남'처럼 보여 줍니다.
// 만들기: public/kr-map.json(시군구 경계) + 학교 자료의 시군구를 합침 (scripts/build-kr-map.py 참고)
import R from './kr-regions.json';

export const REGIONS: Record<string, string[]> = R;
export const SIDO_ORDER = Object.keys(R);
const LABEL: Record<string, string> = { 광주권: '광주', 전남권: '전남' };
export const sidoLabel = (s: string) => LABEL[s] || s;
/** 정책 '전역'(전남광주 전역)이 적용되는 시도 */
export const isJeonnamGwangju = (s: string) => s === '광주권' || s === '전남권';
/** 소개·특색교육·학구 해설·지원 정책까지 정리된 지역 (나머지는 학교알리미 기본 정보만) */
export const DETAILED_SIDO = ['광주권', '전남권'];
