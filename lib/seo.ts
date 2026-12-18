import type { School } from './types';
import { CANONICAL_HOST, SITE_URL } from './config';
import { AREAS, groupOf, sidoLabel } from './regions';

/** 지역 목록 페이지 주소 (/regions/전남광주) */
export const areaPath = (area: string) => `/regions/${encodeURIComponent(groupOf(area))}`;
export const AREA_KEYS = Object.keys(AREAS);
export const absUrl = (path: string) => `${SITE_URL}${path}`;
export { CANONICAL_HOST };

const firstSentence = (t: string) => (t.split(/(?<=[.!?다요])\s+/)[0] || t).trim();
const clip = (t: string, n = 150) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);

/** 검색 결과·공유 미리보기에 쓰는 학교 한 줄 설명. 실제 자료만 이어 붙입니다. */
export function schoolDescription(s: School) {
  const head = `${sidoLabel(s.region_sido)} ${s.region_sigungu}${s.type ? ` ${s.type}` : ''}의 작은 ${s.level === 'middle' ? '중학교' : '초등학교'}`;
  const nums = [s.total_students != null ? `전교생 ${s.total_students}명` : '', s.total_classes ? `${s.total_classes}학급` : ''].filter(Boolean).join(' · ');
  const lead = s.intro_title || s.slogan || (s.intro ? firstSentence(s.intro) : '');
  const tags = s.tags.length ? `관심 분야: ${s.tags.slice(0, 4).join(', ')}` : '';
  return clip([`${s.name} | ${head}${nums ? ` (${nums})` : ''}`, lead, tags].filter(Boolean).join('. '));
}

/** 구조화 데이터(schema.org). 비어 있는 값은 넣지 않고, 가상 예시 학교는 만들지 않음 */
export function schoolJsonLd(s: School) {
  if (s.verification_status === 'sample') return null;
  const o: Record<string, unknown> = { '@context': 'https://schema.org', '@type': s.level === 'middle' ? 'MiddleSchool' : 'ElementarySchool', name: s.name, url: absUrl(`/schools/${s.slug}`) };
  if (s.address) o.address = { '@type': 'PostalAddress', streetAddress: s.address, addressRegion: sidoLabel(s.region_sido), addressLocality: s.region_sigungu, addressCountry: 'KR' };
  if (s.official_phone) o.telephone = s.official_phone;
  if (s.website) o.sameAs = [s.website];
  if (s.lat != null && s.lng != null) o.geo = { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lng };
  return o;
}

/** <script type="application/ld+json"> 안에 안전하게 넣기 (</script> 끊기 방지) */
export const jsonLdString = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
