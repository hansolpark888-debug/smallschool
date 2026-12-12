import V from '@/data/village.json';

// 전남광주 시·군·구 '이 마을에서 살면' 자료 (scripts/build-village.py 로 만듦, 공공데이터 원본 기준)
export interface Near { name: string; where: string; km: number; night?: boolean }
export interface Village {
  population: number; kids0_6: number; kids7_12: number; eupmyeon: number;
  clinics: number; clinic_kinds: Record<string, number>;
  health: number; health_kinds: Record<string, number>;
  pharmacies: number; ped: number; birth: number; schools: number;
}
type Data = { as_of: { population: string; medical: string; birth: string }; sources: Record<string, { title: string; url: string }>; sigungu: Record<string, Village>; schools: Record<string, { ped: Near; birth: Near }> };
const D = V as unknown as Data;

export const villageAsOf = D.as_of;
export const villageSources = D.sources;
export const getVillage = (sigungu: string): Village | null => D.sigungu[sigungu] || null;
export const getSchoolNear = (id: string) => D.schools[id] || null;
export const hasVillage = (sido: string, sigungu: string) => (sido === '전남권' || sido === '광주권') && !!D.sigungu[sigungu];
export const villagePath = (sigungu: string) => `/regions/${encodeURIComponent('전남광주')}/${encodeURIComponent(sigungu)}`;
export const n = (x: number) => x.toLocaleString('ko-KR');
