// data/policies.json·lib/sample-data.ts → supabase/seed-policies.sql, supabase/seed-sample-schools.sql
// 실행: npm run seed:sql   (Node 22.18 이상: TypeScript 파일을 바로 읽습니다)
import { writeFileSync, readFileSync as readText } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { SAMPLE_SCHOOLS } = await import(pathToFileURL(path.join(root, 'lib/sample-data.ts')).href);
const POLICIES = JSON.parse(readText(path.join(root, 'data/policies.json'), 'utf8'));

const q = (v) => (v === null || v === undefined || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const n = (v) => (v === null || v === undefined || v === '' ? 'null' : Number(v));
const arr = (a) => `array[${(a || []).map(q).join(', ')}]::text[]`;
const js = (o) => `${q(JSON.stringify(o))}::jsonb`;

let p = `-- 자동 생성(scripts/make-seed.mjs). 실제 지원정책 ${POLICIES.length}건. 몇 번 실행해도 같은 결과가 되도록 덮어씁니다.\n`;
POLICIES.forEach((x, i) => {
  p += `insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (\n  ${q(x.id)}, ${i + 1}, ${q(x.category)}, ${q(x.area)}, ${q(x.sigungu)}, ${q(x.title)}, ${q(x.agency)}, ${q(x.target)},\n  ${q(x.summary)}, ${arr(x.details)}, ${q(x.caution)}, ${q(x.year)}, ${q(x.status)}, ${js(x.sources)}, ${q(x.checked_at || '2026-11-30')})\non conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;\n`;
});
writeFileSync(path.join(root, 'supabase/seed-policies.sql'), p);

let s = `-- 자동 생성(scripts/make-seed.mjs). 가상 예시 학교 ${SAMPLE_SCHOOLS.length}곳 — 시범 운영 화면 확인용입니다.\n-- 실제 학교를 등록하기 시작하면 아래 한 줄로 지우세요:\n--   delete from schools where verification_status = 'sample';\n`;
for (const x of SAMPLE_SCHOOLS) {
  s += `\nwith ins as (\n  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)\n  values (${q(x.slug || x.id)}, ${q(x.name)}, ${q(x.region_sido)}, ${q(x.region_sigungu)}, ${q(x.type)}, ${n(x.lat)}, ${n(x.lng)}, ${q(x.website)}, ${q(x.official_phone)}, ${n(x.total_students)}, ${n(x.total_classes)}, ${q(x.data_as_of)}, ${q(x.stats_source)}, ${q(x.synced_at)}, ${q(x.source)}, 'sample', ${q(x.last_checked)}, true)\n  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes\n  returning id\n), g as (\n  insert into grade_stats (school_id, grade, students)\n  select ins.id, v.grade, v.students from ins, (values ${x.grades.map((g) => `(${g.grade}, ${n(g.students)})`).join(', ')}) as v(grade, students)\n  on conflict (school_id, grade) do update set students = excluded.students\n)\ninsert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)\nselect ins.id, ${q(x.intro)}, ${arr(x.tags)}, ${q(x.care)}, ${q(x.transport)}, ${q(x.catchment)}, ${q(x.consultation)}, ${q(x.housing_note)}, ${q(x.slogan)}, ${js(x.programs || [])} from ins\non conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;\n`;
}
writeFileSync(path.join(root, 'supabase/seed-sample-schools.sql'), s);
// 실제 학교(학교알리미 공개용 데이터, data/real-schools.json) → supabase/seed-real-schools.sql
const { readFileSync, existsSync } = await import('node:fs');
const realFile = path.join(root, 'data/real-schools.json');
let realCount = 0;
if (existsSync(realFile)) {
  const { meta, schools } = JSON.parse(readFileSync(realFile, 'utf8'));
  realCount = schools.length;
  let r = `-- 자동 생성(scripts/make-seed.mjs). 실제 학교 ${schools.length}곳: ${meta.source}, ${meta.year}년 공시, 학생 ${meta.max_students}명 이하 초등학교 (${meta.downloaded} 내려받음).\n-- 학교 소개·특색교육·돌봄·통학은 자료에 없어 비워 둡니다(화면에 "확인 안 됨"). 다시 실행해도 학교가 고친 값(school_profiles 내용, school_stat_overrides)은 덮어쓰지 않습니다.\n`;
  for (const x of schools) {
    r += `\nwith ins as (\n  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)\n  values (${q(x.slug)}, ${q(x.name)}, ${q(x.region_sido)}, ${q(x.region_sigungu)}, ${q(x.type)}, ${n(x.lat)}, ${n(x.lng)}, ${q(x.website)}, ${q(x.official_phone)}, ${n(x.total_students)}, ${n(x.total_classes)}, ${q(meta.year + '-04-01')}, ${q(x.stats_source)}, ${q(x.synced_at)}, ${q(x.source)}, 'verified_public', ${q(x.last_checked)}, true)\n  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked\n  returning id\n), g as (\n  insert into grade_stats (school_id, grade, students)\n  select ins.id, v.grade, v.students from ins, (values ${(x.grades.length ? x.grades : [1,2,3,4,5,6].map((g) => ({ grade: g, students: null }))).map((g) => `(${g.grade}, ${n(g.students)}::int)`).join(', ')}) as v(grade, students)\n  on conflict (school_id, grade) do update set students = excluded.students\n)\ninsert into school_profiles (school_id, catchment_policy) select ins.id, ${q(x.catchment)} from ins\non conflict (school_id) do nothing;\n`;
  }
  writeFileSync(path.join(root, 'supabase/seed-real-schools.sql'), r);
}
console.log(`정책 ${POLICIES.length}건, 가상 학교 ${SAMPLE_SCHOOLS.length}곳, 실제 학교 ${realCount}곳 → supabase/seed-*.sql`);
