// 소식·광고 규칙 시험: node --experimental-strip-types --test tests/news.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { changed, effectsOf, nextPromotionUntil, youtubeId, interleave, adFor } from '../lib/news.ts';

const base = { name: 'x', region_sido: '광주권', region_sigungu: '동구', type: '동 지역', official_phone: '062-000-0000', website: '', total_students: 31, total_classes: 5, data_as_of: '2026-04-01', grades: [5, 5, 5, 5, 5, 6], tags: ['돌봄', '음악·오케스트라'], intro: '광주 도심 한가운데 있는 작은학교입니다. 아이들이 영화를 만들고 국악을 배웁니다.', slogan: '작아서 더 가까이', programs: [{ title: '학생 영화 제작', desc: '' }], care: '오후 7시까지 돌봄', transport: '', catchment: '', consultation: '교무실로 전화 후 방문', submitter_role: '교무부장' };
const before = { ...base, youtube_id: null };

test('유튜브 주소에서 ID만', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(youtubeId('<iframe src=x>'), null);
});

test('오탈자 수정은 실질 변경 아님', () => {
  assert.equal(changed(base.intro, base.intro.replace('작은학교입니다', '작은 학교입니다')), false);
  assert.equal(changed(base.care, '오후 8시까지 돌봄, 방과후 수업 8가지 무료 운영'), true);
  assert.equal(changed('', '평일 오후 방문 가능합니다'), true);
});

test('바뀐 게 없으면 소식 없음, 30일에 한 번 7일 홍보', () => {
  const now = new Date('2026-12-06T00:00:00Z');
  assert.deepEqual(effectsOf(before, base, { now, lastVerifiedAt: '2026-12-01T00:00:00Z' }).news, null);
  assert.equal(effectsOf(before, base, { now, lastVerifiedAt: '2026-12-01T00:00:00Z' }).promoDays, 0);
  assert.equal(effectsOf(before, base, { now, lastVerifiedAt: '2026-10-01T00:00:00Z' }).promoDays, 7);
});

test('특색교육 추가 → 소식 1건(14일), 여러 변화는 하나로', () => {
  const e = effectsOf(before, { ...base, tags: [...base.tags, '생태·환경'], care: '오후 8시까지 돌봄, 방과후 수업 8가지 무료 운영' });
  assert.equal(e.news.kind, 'program');
  assert.match(e.news.summary, /생태·환경/);
  assert.match(e.news.summary, /돌봄/);
  assert.equal(e.promoDays, 14);
});

test('첫 등록 30일, 영상 새로 등록하면 영상 소식', () => {
  assert.equal(effectsOf(null, base).promoDays, 30);
  const e = effectsOf(before, { ...base, youtube_url: 'https://youtu.be/dQw4w9WgXcQ', youtube_title: '핑거스냅2' });
  assert.equal(e.news.kind, 'video');
  assert.deepEqual(e.youtube, { id: 'dQw4w9WgXcQ', title: '핑거스냅2' });
  const same = effectsOf({ ...before, youtube_id: 'dQw4w9WgXcQ', youtube_title: '핑거스냅2' }, { ...base, youtube_url: 'https://youtu.be/dQw4w9WgXcQ', youtube_title: '핑거스냅2' }, { lastVerifiedAt: new Date().toISOString() });
  assert.equal(same.news, null);
  assert.equal(same.youtube, 'unchanged');
});

test('광고 기간은 지금부터 30일을 넘지 않음', () => {
  const now = new Date('2026-12-06T00:00:00Z');
  const u = nextPromotionUntil('2026-12-30T00:00:00Z', 14, now);
  assert.equal(u, '2027-01-05T00:00:00.000Z');
});

test('광고는 4개마다 1개, 같은 학교 연속 피함', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ school: { slug: i === 4 ? 'a' : 's' + i } }));
  const ads = ['a', 'b'].map((slug) => adFor({ slug, name: slug, region_sido: '광주권', region_sigungu: '동구', tags: [], total_students: 10, promotion_until: '' }));
  const out = interleave(items, ads);
  assert.equal(out.length, 10);
  assert.equal(out[4].school.slug, 'b');
});
