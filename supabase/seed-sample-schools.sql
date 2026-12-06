-- 자동 생성(scripts/make-seed.mjs). 가상 예시 학교 10곳 — 시범 운영 화면 확인용입니다.
-- 실제 학교를 등록하기 시작하면 아래 한 줄로 지우세요:
--   delete from schools where verification_status = 'sample';

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('garam', '가람초등학교', '광주권', '동구', '도심 소규모', 35.146, 126.923, null, '000-0000-0101', 58, 6, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 9), (2, 8), (3, 11), (4, 10), (5, 9), (6, 11)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '도심 한가운데 있는 작은 학교라는 설정의 가상 예시입니다. 인근 문화시설과 연계한 예술 수업, 학교 숲 가꾸기 활동을 운영한다고 가정했습니다.', array['미술·공예', '숲·생태', '소인수학급', '돌봄']::text[], '초등돌봄교실 1실(가정)', '시내버스 정류장 도보 5분(가정). 통학버스 없음.', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '교무실로 전화해 방문 일정을 잡는 방식(가정).', null, '도심 속 숲과 예술이 있는 학교', '[{"title":"동네 미술관 수업","desc":"인근 문화시설과 함께하는 학년별 감상·창작 수업(가정)"},{"title":"학교 숲 가꾸기","desc":"학급별 텃밭과 숲 관찰 일지(가정)"}]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('haeoreum', '해오름초등학교', '광주권', '남구', '도심 소규모', 35.12, 126.895, null, '000-0000-0102', 96, 6, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 14), (2, 15), (3, 17), (4, 16), (5, 18), (6, 16)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '마을 역사 탐방과 디지털 기록 수업을 한다는 설정의 가상 예시입니다.', array['미술·공예', '코딩·로봇', '돌봄']::text[], '돌봄교실 2실(가정)', '도시철도역 도보 10분(가정).', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '학교 홈페이지 공지 후 전화 상담(가정).', null, null, '[]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('dalmaru', '달마루초등학교', '광주권', '광산구', '농산어촌', 35.18, 126.76, null, '000-0000-0103', 41, 6, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6), (2, 7), (3, 8), (4, 6), (5, 7), (6, 7)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '광주 외곽 농촌 지역의 작은 학교라는 설정의 가상 예시입니다. 코딩 동아리와 논 생태 수업을 가정했습니다.', array['코딩·로봇', '숲·생태', '소인수학급', '통학지원']::text[], '늘봄 프로그램(가정)', '시내 통학버스(가정).', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '교무실 전화 상담(가정).', null, null, '[]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('solbaram', '솔바람초등학교', '전남권', '담양군', '농산어촌', 35.321, 126.988, null, '000-0000-0104', 34, 6, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5), (2, 6), (3, 4), (4, 7), (5, 6), (6, 6)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '대나무숲과 논을 학습 공간으로 쓰는 농촌 학교라는 설정의 가상 예시입니다. 계절별 텃밭 수업과 학년 통합 프로젝트를 가정했습니다.', array['숲·생태', '소인수학급', '기초학력·맞춤', '통학지원', '농산어촌유학']::text[], '저녁돌봄(가정)', '면 지역 순회 통학버스(가정).', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '평일 오후 전화 상담 후 방문(가정).', null, '대숲에서 배우는 아이들', '[{"title":"사계절 텃밭","desc":"학년 통합 텃밭 프로젝트(가정)"}]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('byeolteo', '별터초등학교', '전남권', '곡성군', '농산어촌', 35.282, 127.292, null, '000-0000-0105', 29, 6, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4), (2, 5), (3, 5), (4, 5), (5, 4), (6, 6)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '천문 관측 동아리와 마을 음악회를 운영한다는 설정의 가상 예시입니다.', array['숲·생태', '미술·공예', '소인수학급', '농산어촌유학']::text[], '방과후 프로그램(가정)', '읍내 통학버스(가정).', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '교무실 전화 상담(가정).', null, null, '[]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('sanuldeul', '산울들초등학교', '전남권', '구례군', '농산어촌', 35.202, 127.462, null, '000-0000-0106', 22, 6, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3), (2, 4), (3, 4), (4, 3), (5, 4), (6, 4)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '지리산 자락의 숲 체험 수업을 운영한다는 설정의 가상 예시입니다.', array['숲·생태', '소인수학급', '주거지원', '기초학력·맞춤', '농산어촌유학']::text[], '돌봄교실 1실(가정)', '통학버스(가정).', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '전화 상담 후 방문(가정).', '가족체류형 유학 주거는 군·마을 제공 여부를 군청과 교육지원청에 확인해야 합니다.', null, '[]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('neulpureun', '늘푸른초등학교', '전남권', '함평군', '농산어촌', 35.1, 126.56, null, '000-0000-0107', 18, 4, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2), (2, 4), (3, 3), (4, 3), (5, 3), (6, 3)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '원격 협력수업으로 다른 지역 학교와 함께 배우는 학교라는 설정의 가상 예시입니다.', array['코딩·로봇', '소인수학급', '기초학력·맞춤', '통학지원', '농산어촌유학']::text[], '돌봄교실 1실(가정)', '마을 순회 통학차량(가정).', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '전화 상담(가정).', null, null, '[]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('baramgyeol', '바람결초등학교', '전남권', '무안군', '농산어촌', 34.96, 126.44, null, '000-0000-0108', 37, 6, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5), (2, 7), (3, 6), (4, 6), (5, 7), (6, 6)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '갯벌과 황토밭을 오가는 생태 수업을 한다는 설정의 가상 예시입니다.', array['숲·생태', '기초학력·맞춤', '돌봄']::text[], '늘봄 프로그램(가정)', '읍내 통학버스(가정).', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '교무실 전화 상담(가정).', null, null, '[]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('mulbit', '물빛초등학교', '전남권', '신안군', '도서(섬)', 34.85, 126.15, null, '000-0000-0109', 12, 3, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2), (2, 1), (3, 3), (4, 2), (5, 2), (6, 2)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '갯벌과 바다를 배움터로 삼는 섬 학교라는 설정의 가상 예시입니다. 복식학급 운영을 가정했습니다.', array['숲·생태', '소인수학급', '기초학력·맞춤', '주거지원']::text[], '방과후 개별 학습 지원(가정)', '섬 내 도보·마을버스 통학(가정). 배편 일정 확인 필요.', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '전화 상담(가정). 방문은 배편 일정에 맞춰 협의.', '주거 지원 여부는 군청 공식 안내를 확인해야 합니다.', null, '[]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('neoul', '너울초등학교', '전남권', '완도군', '도서(섬)', 34.33, 126.74, null, '000-0000-0110', 15, 4, '2026-04-01', '학교알리미 공시 자동 반영(데모 값)', '2026-09-15', '가상 예시 데이터', 'sample', '2026-11-30', true)
  on conflict (slug) do update set name = excluded.name, total_students = excluded.total_students, total_classes = excluded.total_classes
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3), (2, 2), (3, 2), (4, 3), (5, 3), (6, 2)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, housing_note, slogan, programs)
select ins.id, '바다 생물 탐구와 섬 마을 기록 영상 수업을 한다는 설정의 가상 예시입니다.', array['숲·생태', '소인수학급', '미술·공예']::text[], '방과후 프로그램(가정)', '섬 내 통학차량(가정).', '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', '전화 상담(가정).', null, null, '[]'::jsonb from ins
on conflict (school_id) do update set introduction = excluded.introduction, education_tags = excluded.education_tags, programs = excluded.programs;
