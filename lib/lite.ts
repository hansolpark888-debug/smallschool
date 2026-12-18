import type { School } from './types';
import { nextMiddleOf } from './middle-schools';
// 목록·지도 화면에 넘기는 가벼운 학교 자료. 전국 1,731곳이라 소개글·근거·연락처는 빼고, 비어 있는 칸은 아예 보내지 않습니다(상세 화면에서만 씀).
export function toLite(s: School, opts: { care?: boolean } = {}): School {
  const o: Record<string, unknown> = {
    id: s.id, slug: s.slug, name: s.name, region_sido: s.region_sido, region_sigungu: s.region_sigungu, type: s.type,
    lat: s.lat != null ? Math.round(s.lat * 1e4) / 1e4 : null, lng: s.lng != null ? Math.round(s.lng * 1e4) / 1e4 : null,
    total_students: s.total_students, total_classes: s.total_classes, data_as_of: s.data_as_of, tags: s.tags,
    verification_status: s.verification_status, source: s.source
  };
  if (s.slogan) o.slogan = s.slogan;
  if (s.intro_title) o.intro_title = s.intro_title;
  if (s.activities?.length) o.activities = s.activities;
  if (s.special_programs?.length) o.special_programs = [{ title: s.special_programs[0].title, url: '', kind: s.special_programs[0].kind }];
  if (s.school_edited_at) o.school_edited_at = s.school_edited_at;
  if (s.special_add) o.special_add = s.special_add;
  if (s.level) o.level = s.level;
  else {
    // 초등 → 이어지는 작은 중학교(학구도 공공데이터 2026.9 중학교 구역). '9년 작은학교' 표시용
    const m = nextMiddleOf(s.public_id || s.id)?.middle.find((x) => x.id);
    if (m) o.next_middle = m.name.replace(/중학교$/, '중');
  }
  if (opts.care) { o.care = s.care; o.transport = s.transport; }
  return o as unknown as School;
}
