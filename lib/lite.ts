import type { School } from './types';
import { artFor } from './school-art';
// 목록·지도 화면에 넘기는 가벼운 학교 자료. 전국 1,731곳이라 소개글·근거·연락처는 빼고, 비어 있는 칸은 아예 보내지 않습니다(상세 화면에서만 씀).
export function toLite(s: School, opts: { care?: boolean } = {}): School {
  const o: Record<string, unknown> = {
    id: s.id, slug: s.slug, name: s.name, region_sido: s.region_sido, region_sigungu: s.region_sigungu, type: s.type,
    lat: s.lat != null ? Math.round(s.lat * 1e4) / 1e4 : null, lng: s.lng != null ? Math.round(s.lng * 1e4) / 1e4 : null,
    total_students: s.total_students, total_classes: s.total_classes, data_as_of: s.data_as_of, tags: s.tags,
    verification_status: s.verification_status, source: s.source
  };
  o.art = artFor(s).kind;
  if (s.slogan) o.slogan = s.slogan;
  if (s.intro_title) o.intro_title = s.intro_title;
  if (s.activities?.length) o.activities = s.activities;
  if (s.special_programs?.length) o.special_programs = [{ title: s.special_programs[0].title, url: '', kind: s.special_programs[0].kind }];
  if (s.school_edited_at) o.school_edited_at = s.school_edited_at;
  if (opts.care) { o.care = s.care; o.transport = s.transport; }
  return o as unknown as School;
}
