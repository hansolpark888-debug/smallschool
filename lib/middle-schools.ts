// 작은 중학교: 학교알리미 2026 공시 전교생 60명 이하(0명 제외) 중학교 575곳 (2026-12-18 사용자 결정: 초등과 같은 기준, 고등학교는 나중에)
//  - data/middle/middle-schools.json: 공시 기본 정보 (scripts/import-middle.mjs). 소개·특색교육은 지역별로 정리할 때까지 비어 있음
//  - data/middle/middle-zones.json: 학교군·중학구와 그 구역의 작은 초등학교 (scripts/build-middle-zones.py, 학구도 공공데이터 2026.9)
//  - data/hakgu/elem-to-middle.json: 작은 초등학교 → 졸업하면 이어지는 중학교(초등학교 좌표가 든 학교군·중학구)
// 초등학교 목록·통계(getSchools, 1,731곳)에는 넣지 않고 따로 씁니다.
import raw from '@/data/middle/middle-schools.json';
import zonesRaw from '@/data/middle/middle-zones.json';
import e2mRaw from '@/data/hakgu/elem-to-middle.json';
import type { School } from './types';

type Raw = Omit<School, 'intro' | 'care' | 'transport' | 'consultation' | 'catchment'> & { intro: string; care: string; transport: string; consultation: string; catchment: string };
const data = raw as unknown as { meta: { year: string; downloaded: string; max_students: number; count: number }; schools: Raw[] };

export const MIDDLE_META = data.meta;
export const MIDDLE_SCHOOLS: School[] = data.schools.map((s) => ({
  ...s,
  level: 'middle' as const,
  intro: s.intro || null, care: s.care || null, transport: s.transport || null, consultation: s.consultation || null, catchment: s.catchment || null
}));
export const MIDDLE_BY_SLUG = new Map(MIDDLE_SCHOOLS.map((s) => [s.slug, s]));

export type Feeder = { id: string; name: string; students: number | null; km: number | null };
export type NextMiddle = { name: string; students: number | null; km: number | null; id: string | null };
type ZoneName = { name: string; shared: boolean };
const ZONES = (zonesRaw as unknown as { schools: Record<string, { zones: ZoneName[]; feeders: Feeder[] }> }).schools;
const E2M = (e2mRaw as unknown as { schools: Record<string, { zones: ZoneName[]; middle: NextMiddle[]; middle_count: number }> }).schools;

/** 작은 중학교 구역(학교군·중학구) 안의 작은 초등학교 */
export const feedersOf = (id: string): Feeder[] => ZONES[id]?.feeders || [];
/** 작은 초등학교를 졸업하면 이어지는 중학교(학교군·중학구 기준) */
export const nextMiddleOf = (id: string) => E2M[id] || null;
