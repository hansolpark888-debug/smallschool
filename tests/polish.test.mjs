// 다듬기 결과 붙여넣기·요청문 시험: node --experimental-strip-types --test tests/polish.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPolishPrompt, parsePolished } from '../lib/polish.ts';

test('붙여넣은 결과를 칸별로 나눔(굵게·번호 섞여도)', () => {
  const r = parsePolished(`**[한 줄 소개]**
텃밭에서 자라고 무대에서 피어나는 학교
[교육 분야]
텃밭·농사, 연극·뮤지컬, 없는분야
[학교 소개]
첫 문단이에요.

둘째 문단이에요.
[대표 프로그램]
1. 학년 텃밭: 학년마다 작물을 길러요.
- 뮤지컬 수업: 전교생이 함께 무대를 만들어요.
[바뀐 점]
- 4쪽: 텃밭 작물 추가`);
  assert.equal(r.slogan, '텃밭에서 자라고 무대에서 피어나는 학교');
  assert.ok(r.intro.includes('둘째 문단'));
  assert.equal(r.programs.length, 2);
  assert.equal(r.programs[0].title, '학년 텃밭');
  assert.deepEqual(r.notes, ['4쪽: 텃밭 작물 추가']);
  assert.deepEqual(r.tags, ['텃밭·농사', '연극·뮤지컬']);
});

test('형식이 없으면 아무 칸도 바꾸지 않음', () => {
  const r = parsePolished('그냥 아무 글');
  assert.equal(r.intro, undefined); assert.equal(r.programs, undefined);
});

test('요청문: 지금 글이 기준, 학교가 고친 글은 다를 때만 넣음', () => {
  const cur = { name: '가람초', slogan: '', tags: [], intro: '지금 글', programs: [] };
  assert.ok(buildPolishPrompt(cur, '발췌').includes('[지금 사이트 글]'));
  assert.ok(!buildPolishPrompt(cur, null, '지금 글').includes('학교가 이번에 고쳐 보낸'));
  assert.ok(buildPolishPrompt(cur, null, '고친 글').includes('학교가 이번에 고쳐 보낸'));
});

test('발췌 쪽 고르기: 앞 3쪽 + 특색 쪽 + 옆 그림 쪽 + 연간 일정 쪽, 시수만 있는 쪽은 뺌', async () => {
  const { pickPages } = await import('../lib/curriculum/extract.ts');
  const filler = '교육과정 편성 운영 기준 '.repeat(20);
  const pages = Array.from({ length: 40 }, () => filler);
  pages[10] = '특색교육 생태 텃밭 프로젝트 학년별 체험 '.repeat(5);
  pages[11] = ' ';                                   // 그림만 있는 쪽
  pages[30] = '연간 일정 3월 입학식 4월 현장체험 5월 운동회 6월 7월 방학 9월 10월 학예회 '.repeat(4);
  const { picked } = pickPages(pages);
  for (const p of [1, 2, 3, 11, 12, 31]) assert.ok(picked.includes(p), `${p}쪽`);
  assert.ok(!picked.includes(20));
});
