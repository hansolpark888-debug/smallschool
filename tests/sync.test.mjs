// node --test tests/sync.test.mjs — 동기화의 Supabase 반영 규칙 시험 (가짜 클라이언트)
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyToSupabase } from '../scripts/sync-public-data.mjs';

function fakeSb(existing) {
  const calls = [];
  const from = (table) => {
    const q = { table, op: null, rows: null, filter: null };
    const chain = {
      select() { if (!q.op) q.op = 'select'; return chain; },
      in(_c, v) { q.filter = v; return Promise.resolve({ data: existing.filter((e) => v.includes(e.official_code)), error: null }); },
      update(rows) { q.op = 'update'; q.rows = rows; return chain; },
      eq(_c, v) { q.filter = v; calls.push({ ...q }); return Promise.resolve({ error: null }); },
      insert(rows) { q.op = 'insert'; q.rows = rows; calls.push({ ...q }); return chain; },
      single() { return Promise.resolve({ data: { id: 'new-' + q.rows.official_code }, error: null }); },
      upsert(rows) { q.op = 'upsert'; q.rows = rows; calls.push({ ...q }); return Promise.resolve({ error: null }); }
    };
    return chain;
  };
  return { from, calls };
}
const S = (code, n) => ({ official_code: code, name: '학교' + code, region_sido: '전남권', region_sigungu: '구례군', address: '주소', official_phone: '061', website: null,
  synced_at: 'now', basic_source: '나이스', stats: n == null ? null : { total_students: n, total_classes: 6, as_of: '2026-04-01', source: '학교알리미', grades: [{ grade: 1, students: 5 }] } });

test('기존 학교는 공개자료 값만 갱신하고 학교 수정값·소개는 건드리지 않는다', async () => {
  const sb = fakeSb([{ id: 'a', official_code: '1' }]);
  const r = await applyToSupabase(sb, [S('1', 40)], { log: () => {} });
  assert.deepEqual(r, { updated: 1, inserted: 0, skipped: 0 });
  assert.ok(sb.calls.every((c) => !['school_stat_overrides', 'school_profiles'].includes(c.table)));
  const up = sb.calls.find((c) => c.op === 'update');
  assert.equal(up.rows.total_students, 40);
  assert.equal(up.rows.name, undefined, '학교명은 덮어쓰지 않음');
});

test('새 학교는 비공개로 추가하고, 학생 수 기준을 넘으면 건너뛴다', async () => {
  const sb = fakeSb([]);
  const r = await applyToSupabase(sb, [S('2', 30), S('3', 300), S('4', null)], { maxStudents: 60, log: () => {} });
  assert.deepEqual(r, { updated: 0, inserted: 1, skipped: 2 });
  const ins = sb.calls.find((c) => c.op === 'insert');
  assert.equal(ins.rows.is_published, false);
  assert.equal(ins.rows.slug, 'k-2');
  assert.ok(sb.calls.some((c) => c.op === 'upsert' && c.table === 'grade_stats'));
});
