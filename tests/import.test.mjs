// 학교알리미 공개용 데이터 불러오기 규칙 시험: node --test tests/import.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTable, buildSchools, regionFromAddress, typeFromAddress } from '../scripts/import-schoolinfo.mjs';

test('EUC-KR CSV 를 읽고 100명 넘는 학교는 뺀다', () => {
  const st = readTable('tests/fixtures/schoolinfo/students-sample.csv');
  const ba = readTable('tests/fixtures/schoolinfo/basic-sample.csv');
  const { schools, skipped } = buildSchools(st, ba, { max: 100, year: '2026', downloaded: '2026-12-01' });
  assert.equal(schools.length, 2);
  assert.equal(skipped.over, 1);
  const sea = schools.find((s) => s.name === '예시섬초등학교');
  assert.equal(sea.region_sigungu, '신안군');
  assert.equal(sea.type, '읍·면 지역');
  assert.deepEqual(sea.grades.map((g) => g.students), [2, 1, 3, 2, 2, 2]);
  assert.equal(sea.website, 'https://example.org');
  assert.equal(sea.intro, '');   // 자료에 없는 항목은 비워 둠 → 화면에서 "확인 안 됨"
});

test('주소로 권역·시군구·유형 판단', () => {
  assert.deepEqual(regionFromAddress('전남광주통합특별시 광산구 용진로 9'), { area: '광주권', sigungu: '광산구' });
  assert.deepEqual(regionFromAddress('전남광주통합특별시 신안군 흑산면 가거도길 18-31'), { area: '전남권', sigungu: '신안군' });
  assert.equal(typeFromAddress('전남광주통합특별시 곡성군 곡성읍 읍내리'), '읍·면 지역');
});

test('data/real-schools.json: 모두 실제 공시 값, 60명 이하, 출처 있음', () => {
  const { meta, schools } = JSON.parse(readFileSync('data/real-schools.json', 'utf8'));
  assert.ok(schools.length > 0);
  assert.equal(meta.max_students, 60);
  assert.equal(meta.count, schools.length);
  for (const s of schools) {
    assert.ok(s.total_students > 0 && s.total_students <= meta.max_students, s.name);
    assert.equal(s.verification_status, 'verified_public');
    assert.ok(s.stats_source.includes('학교알리미'));
    assert.ok(['광주권', '전남권'].includes(s.region_sido));
  }
  assert.equal(new Set(schools.map((s) => s.slug)).size, schools.length);
});
