// data/national-schools.json → supabase/seed-national-schools.sql (전남·광주 밖 전국 작은학교, 학교 표·학년 표만)
// 소개·분야 등은 앱 안 자료에서 보여 주므로 데이터베이스에는 학교 줄만 있으면 됩니다(댓글·정보 고치기용).
// 다시 실행해도 학교가 고친 값(school_profiles, school_stat_overrides)은 건드리지 않습니다.
import { readFileSync, writeFileSync } from 'node:fs';
const { meta, schools } = JSON.parse(readFileSync('data/national-schools.json', 'utf8'));
const q = (v) => (v === null || v === undefined || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const n = (v) => (v === null || v === undefined || v === '' ? 'null' : Number(v));
let out = `-- 자동 생성(scripts/make-national-seed.mjs). 전국 작은학교 ${schools.length}곳(전남·광주 제외): ${meta.source}, ${meta.year}년 공시, 학생 ${meta.max_students}명 이하 초등학교 (${meta.downloaded} 내려받음).\n`;
out += `-- 먼저 migrations/0006_national.sql 이 필요합니다(이 파일 맨 위에 같이 들어 있음).\n\n`;
out += readFileSync('supabase/migrations/0006_national.sql', 'utf8') + '\n';
const rows = schools.map((x) => `(${q(x.slug)},${q(x.name)},${q(x.region_sido)},${q(x.region_sigungu)},${q(x.type || '읍·면 지역')},${n(x.lat)},${n(x.lng)},${q(x.website)},${q(x.official_phone)},${n(x.total_students)},${n(x.total_classes)})`);
out += `insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
select v.slug, v.name, v.area, v.sigungu, v.type, v.lat, v.lng, v.web, v.tel, v.st, v.cl, '${meta.year}-04-01', '학교알리미 ${meta.year}년 공시 (학년별·학급별 학생수)', '${meta.downloaded}', '학교알리미 공개용 데이터', 'verified_public', '${meta.downloaded}', true
from (values
${rows.join(',\n')}
) as v(slug, name, area, sigungu, type, lat, lng, web, tel, st, cl)
on conflict (slug) do update set name = excluded.name, region_area = excluded.region_area, region_sigungu = excluded.region_sigungu, official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, synced_at = excluded.synced_at, last_checked = excluded.last_checked;

insert into grade_stats (school_id, grade, students)
select s.id, v.g, v.n from (values
${schools.flatMap((x) => (x.grades || []).map((g) => `(${q(x.slug)},${g.grade},${n(g.students)}::int)`)).join(',\n')}
) as v(slug, g, n) join schools s on s.slug = v.slug
on conflict (school_id, grade) do update set students = excluded.students;

select count(*) as "전국 작은학교(전남·광주 밖) 데이터베이스 등록 수" from schools where region_area not in ('광주권', '전남권') and source = '학교알리미 공개용 데이터';
`;
writeFileSync('supabase/seed-national-schools.sql', out);
console.log(`${schools.length}곳 → supabase/seed-national-schools.sql`);
