import type { School } from './types';
import { isJeonnamGwangju } from './regions';

// 데이터로 만드는 주제별 학교 목록. 자료가 충분하고 출처가 분명한 것만 둡니다(빈 목록을 검색용으로 늘리지 않음).
export interface ListDef { slug: string; title: string; lead: string; source: string; note?: string; pick: (s: School) => boolean }
export const LISTS: ListDef[] = [
  {
    slug: 'city', title: '도시형 작은학교',
    lead: '도시(동 지역)에 있으면서 전교생이 60명 이하인 초등학교예요. 도시의 생활 편의와 작은학교의 가까운 교실을 함께 누릴 수 있어요.',
    source: '학교알리미 2026 공시 학교 기본정보의 소재지 구분(동 지역)',
    pick: (s) => s.type === '동 지역'
  },
  {
    slug: 'rural-study', title: '농산어촌 유학 학교',
    lead: '도시 학생이 일정 기간 전학해 와서 자연 속에서 배우는 농산어촌 유학을 운영하는 작은학교예요. 생활공간·주거지원 정보가 확인된 곳은 함께 적었어요.',
    source: '전남교육청 전남농산어촌유학 누리집 운영학교·생활공간 명단, 시·군 주거지원 보도 (2026-12-05 확인)',
    note: '지금은 전남광주만 확인했어요. 다른 시·도의 농산어촌 유학 학교는 차례로 확인해 더할게요. 목록에 없다고 운영하지 않는다는 뜻은 아니에요.',
    pick: (s) => s.tags.includes('농산어촌유학') && isJeonnamGwangju(s.region_sido)
  }
];
export const listBySlug = (k: string) => LISTS.find((l) => l.slug === k) || null;
