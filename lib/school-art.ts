// 실제 사진이 없는 학교에 보여 줄 '학교 유형 그림'을 고릅니다.
// 그림은 public/school-art/*.svg (scripts/make-school-art.mjs 로 직접 그린 것, 외부 이미지 아님).
// 유형은 확인된 근거로만 나눕니다.
//  - 동·읍·면: 학교알리미 도로명 주소의 행정구역 이름
//  - 산촌·어촌·섬: 공식 명단으로 확인한 학교만 data/school-art-types.json 에 근거와 함께 적음 (지금은 비어 있음)
//  - 근거가 없으면 공통 그림
import verified from '@/data/school-art-types.json';
import type { School } from './types';

export type ArtKind = 'city' | 'town' | 'village' | 'mountain' | 'fishing' | 'island' | 'common';
export const ART_LABEL: Record<ArtKind, string> = {
  city: '동 지역 학교', town: '읍내 학교', village: '면 지역 마을 학교',
  mountain: '산촌 학교', fishing: '바닷가 마을 학교', island: '섬 학교', common: '작은학교'
};
type Verified = { kind: ArtKind; basis: string; url?: string; checked?: string };
const VERIFIED = (verified as { schools: Record<string, Verified> }).schools;

/** 주소 앞부분(시·군·구 다음 행정구역)에서 읍·면 이름을 찾습니다. 도로명(…로·…길) 앞까지만 봅니다. */
export function adminArea(address: string | null | undefined): { kind: 'town' | 'village' | 'city'; name: string } | null {
  if (!address) return null;
  const toks = address.replace(/\(.*?\)/g, ' ').split(/[\s,]+/).filter(Boolean);
  for (const t of toks.slice(1, 5)) {
    if (/(로|길)(\d+번길)?$/.test(t) || /^\d/.test(t)) break;
    if (/.+읍$/.test(t)) return { kind: 'town', name: t };
    if (/.+면$/.test(t)) return { kind: 'village', name: t };
  }
  // 도로명 주소 끝 괄호 안에 읍·면이 적힌 경우: "… 송삼로 165 (가남읍)"
  const paren = (address.match(/\(([^)]*)\)/)?.[1] || '').split(/[\s,]+/);
  const p = paren.find((t) => /.+[읍면]$/.test(t));
  if (p) return { kind: p.endsWith('읍') ? 'town' : 'village', name: p };
  return { kind: 'city', name: '' };
}

export function artFor(s: Pick<School, 'address' | 'type' | 'public_id' | 'id'>): { kind: ArtKind; basis: string } {
  const v = VERIFIED[s.public_id || s.id];
  if (v) return { kind: v.kind, basis: v.basis };
  const a = adminArea(s.address);
  if (a?.kind === 'town' || a?.kind === 'village') return { kind: a.kind, basis: `주소 ${a.name} 기준` };
  if (s.type === '동 지역') return { kind: 'city', basis: '주소 동 지역 기준' };
  if (a?.kind === 'city' && s.type !== '읍·면 지역') return { kind: 'city', basis: '주소 동 지역 기준' };
  return { kind: 'common', basis: '학교 유형 확인 전' };
}
