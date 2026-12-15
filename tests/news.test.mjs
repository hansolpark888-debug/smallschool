// 소식·광고 규칙 시험: node --experimental-strip-types --test tests/news.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { changed, effectsOf, youtubeId, interleave, adFor, dailyIntros, withDailyIntros, mixDaily, todaysTurn, nextTurnDay } from '../lib/news.ts';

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

test('바뀐 게 없으면 소식 없음', () => {
  const now = new Date('2026-12-06T00:00:00Z');
  assert.deepEqual(effectsOf(before, base, { now, lastVerifiedAt: '2026-12-01T00:00:00Z' }).news, null);
  assert.deepEqual(effectsOf(before, base, { now, lastVerifiedAt: '2026-10-01T00:00:00Z' }).news, null);
});

test('특색교육 추가 → 소식 1건, 여러 변화는 하나로', () => {
  const e = effectsOf(before, { ...base, tags: [...base.tags, '생태·환경'], care: '오후 8시까지 돌봄, 방과후 수업 8가지 무료 운영' });
  assert.equal(e.news.kind, 'program');
  assert.match(e.news.summary, /생태·환경/);
  assert.match(e.news.summary, /돌봄/);
});

test('첫 등록은 새 학교 소식, 영상 새로 등록하면 영상 소식', () => {
  assert.equal(effectsOf(null, base).news.kind, 'new');
  const e = effectsOf(before, { ...base, youtube_url: 'https://youtu.be/dQw4w9WgXcQ', youtube_title: '핑거스냅2' });
  assert.equal(e.news.kind, 'video');
  assert.deepEqual(e.youtube, { id: 'dQw4w9WgXcQ', title: '핑거스냅2' });
  const same = effectsOf({ ...before, youtube_id: 'dQw4w9WgXcQ', youtube_title: '핑거스냅2' }, { ...base, youtube_url: 'https://youtu.be/dQw4w9WgXcQ', youtube_title: '핑거스냅2' }, { lastVerifiedAt: new Date().toISOString() });
  assert.equal(same.news, null);
  assert.equal(same.youtube, 'unchanged');
});

test('선한 광고 순번제: 모든 학교가 한 바퀴에 꼭 한 번, 차례 날짜가 맞음', () => {
  const sc = Array.from({ length: 21 }, (_, i) => ({ slug: 's' + i }));
  const seen = new Map();
  const days = Math.ceil(21 / 8);
  for (let d = 0; d < days; d++) {
    const day = new Date(Date.parse('2026-12-11T00:00:00Z') + d * 86400_000).toISOString().slice(0, 10);
    const t = todaysTurn(sc, day, 8);
    assert.equal(t.length, 8);
    t.forEach((s) => { if (!seen.has(s.slug)) seen.set(s.slug, day); });
  }
  assert.equal(seen.size, 21);
  for (const [slug, day] of seen) assert.equal(nextTurnDay(sc, slug, '2026-12-11', 8), day);
  assert.deepEqual(todaysTurn(sc, '2026-12-12', 8).map((s) => s.slug), todaysTurn(sc, '2026-12-12', 8).map((s) => s.slug));
  assert.equal(nextTurnDay(sc, 'none', '2026-12-11', 8), null);
});

test('광고는 4개마다 1개, 같은 학교 연속 피함', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ school: { slug: i === 4 ? 'a' : 's' + i } }));
  const ads = ['a', 'b'].map((slug) => adFor({ slug, name: slug, region_sido: '광주권', region_sigungu: '동구', tags: [], total_students: 10 }));
  const out = interleave(items, ads);
  assert.equal(out.length, 10);
  assert.equal(out[4].school.slug, 'b');
});

test('오늘의 작은학교: 지역마다 정해진 수, 같은 날은 같은 학교, 짧은 소개·이미 소식 있는 학교는 빼기', () => {
  const long = '가'.repeat(250);
  const sc = [];
  for (const sido of ['광주권', '전남권', '강원']) for (let i = 0; i < 6; i++) sc.push({ slug: sido + i, name: sido + i + '초등학교', region_sido: sido, region_sigungu: 'x', intro: i === 0 ? '짧은 글' : long, intro_title: '제목' + i, tags: ['돌봄', '과학', '음악', '체육'] });
  const g = (s) => (s === '광주권' || s === '전남권' ? '전남광주' : s);
  const a = dailyIntros(sc, g, { day: '2026-12-07', perGroup: 2, skip: new Set(['강원1']) });
  assert.equal(a.length, 4);
  assert.ok(a.every((n) => n.kind === 'intro' && n.tags.length === 3 && n.summary.length <= 110));
  assert.ok(!a.some((n) => n.school.slug.endsWith('0') || n.school.slug === '강원1'));
  assert.deepEqual(dailyIntros(sc, g, { day: '2026-12-07', perGroup: 2, skip: new Set(['강원1']) }).map((n) => n.id), a.map((n) => n.id));
  const now = new Date('2026-12-07T12:00:00Z');
  const merged = withDailyIntros([{ id: 'old', created_at: '2026-10-01T00:00:00Z' }, { id: 'new', created_at: '2026-12-06T00:00:00Z' }], a, now);
  assert.equal(merged[0].id, 'new');
  assert.equal(merged.at(-1).id, 'old');
});

test('오늘의 작은학교 섞기: 모아보기는 소개 2곳마다, 정책은 6개마다', () => {
  const mk = (p, n) => Array.from({ length: n }, (_, i) => ({ id: p + i }));
  const out = mixDaily(mk('i', 6), mk('l', 2), mk('p', 2));
  assert.deepEqual(out.map((x) => x.id), ['l0', 'i0', 'i1', 'l1', 'i2', 'i3', 'p0', 'i4', 'i5', 'p1']);
});

test('소식 순서: 이틀 안 새 소식 → 오늘의 작은학교 사이에 3~14일 소식 → 오래된 소식', () => {
  const now = new Date('2026-12-30T00:00:00Z');
  const cards = { id: 'cards-a', kind: 'cards', created_at: '2026-12-20T09:00:00Z' };
  const fresh = { id: 'news-b', created_at: '2026-12-29T00:00:00Z' };
  const old = { id: 'old', created_at: '2026-11-01T00:00:00Z' };
  const intro = [{ id: 'i0' }, { id: 'i1' }, { id: 'i2' }];
  assert.deepEqual(withDailyIntros([cards, fresh, old], intro, now).map((x) => x.id), ['news-b', 'i0', 'i1', 'cards-a', 'i2', 'old']);
  // 사이에 끼울 자리가 모자라면 오늘의 작은학교 뒤에 날짜순
  const c2 = { id: 'cards-c', created_at: '2026-12-19T00:00:00Z' };
  assert.deepEqual(withDailyIntros([cards, c2], [{ id: 'i0' }], now).map((x) => x.id), ['i0', 'cards-a', 'cards-c']);
});
