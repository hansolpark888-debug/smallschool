import { perClass } from './format';
import { groupOf } from './regions';
import type { School } from './types';

export interface Prefs {
  area: string; sigungu: string; type: string; grade: string; class_size: string; tags: string[];
  commute: string; relocation: string; period: string; saved_at?: string;
}
export const CLASS_SIZES = [
  { v: '', l: '상관없음', test: (_: number | null) => false },
  { v: 'tiny', l: '학급당 5명 이하', test: (p: number | null) => p != null && p <= 5 },
  { v: 'small', l: '학급당 10명 이하', test: (p: number | null) => p != null && p <= 10 },
  { v: 'mid', l: '학급당 11~20명', test: (p: number | null) => p != null && p > 10 && p <= 20 }
];
/** 설명 가능한 조건 일치: 어떤 조건이 맞았는지 그대로 돌려줍니다. 학교를 평가하지 않습니다. */
export function matchPrefs(s: School, p: Prefs | null): string[] | null {
  if (!p) return null;
  const hits: string[] = [];
  if (p.sigungu && p.sigungu === s.region_sigungu) hits.push(`희망 지역(${p.sigungu})`);
  else if (!p.sigungu && p.area && groupOf(p.area) === groupOf(s.region_sido)) hits.push(`희망 시·도(${groupOf(p.area)})`);
  if (p.type && p.type === s.type) hits.push(`학교 유형(${p.type})`);
  (p.tags || []).forEach((t) => { if (s.tags.includes(t)) hits.push(t); });
  const cs = CLASS_SIZES.find((c) => c.v && c.v === p.class_size);
  if (cs && cs.test(perClass(s))) hits.push(cs.l);
  return hits;
}
