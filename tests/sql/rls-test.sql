-- RLS·승인 흐름 시나리오 시험. 실패하면 예외로 멈춥니다.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'admin@test'), ('00000000-0000-0000-0000-00000000000b', 'teacher@test'), ('00000000-0000-0000-0000-00000000000c', 'other@test');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';

-- 1) 비회원: 공개 학교 10곳, 정책 9건, 제출 0건, 제출 불가
set role anon; select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from schools) = 10, '비회원 학교 수';
  assert (select count(*) from policies) = 9, '정책 수';
  assert (select count(*) from school_submissions) = 0, '비회원 제출 조회';
  begin insert into school_submissions (kind, submitted_by, payload) values ('new', '00000000-0000-0000-0000-00000000000b', '{}'); raise exception 'anon insert 허용됨';
  exception when insufficient_privilege then null; end;
  begin perform approve_submission(gen_random_uuid()); raise exception 'anon 승인 허용됨';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 2) 교사: 가람초 고치기 제출 (학생 58→60, 1학년 9→11), 새 학교 제출
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
insert into school_submissions (kind, target_school_id, payload)
select 'edit', id, '{"name":"가람초등학교","region_sido":"광주권","region_sigungu":"동구","type":"도심 소규모","official_phone":"000-0000-0101","website":"","total_students":60,"total_classes":6,"data_as_of":"2026-04-01","grades":[11,8,11,10,9,11],"tags":["문화예술","돌봄"],"intro":"학교가 고친 소개","slogan":"새 구호","programs":[{"title":"새 프로그램","desc":"설명"}],"care":"","transport":"","catchment":"","consultation":"","submitter_role":"교무부장","curriculum_meta":{"filename":"c.pdf","analyzed_at":"2026-11-30","method":"ai"}}'::jsonb
from schools where slug = 'garam';
insert into school_submissions (kind, payload) values ('new', '{"name":"새싹초등학교","region_sido":"전남권","region_sigungu":"구례군","type":"농산어촌","official_phone":"061-000-0000","website":"","total_students":30,"total_classes":6,"data_as_of":"2026-04-01","grades":[5,5,5,5,5,5],"tags":["생태환경"],"intro":"새 학교 소개","slogan":"","programs":[],"care":"","transport":"","catchment":"","consultation":"","submitter_role":"교감"}');
do $$ begin
  assert (select count(*) from school_submissions) = 2, '본인 제출 조회';
  begin perform approve_submission((select id from school_submissions limit 1)); raise exception '교사 승인 허용됨';
  exception when raise_exception then if sqlerrm not like '관리자만%' then raise; end if; end;
  begin update schools set name = 'x' where slug = 'garam'; if found then raise exception '교사 학교 직접 수정 허용됨'; end if; end;
  begin insert into school_submissions (kind, payload, status) values ('new', '{}', 'approved'); raise exception '승인 상태로 제출 허용됨';
  exception when insufficient_privilege then null; end;
  begin update school_submissions set target_school_id = (select id from schools where slug='mulbit') where kind = 'edit'; raise exception '대상 학교 바꾸기 허용됨';
  exception when raise_exception then if sqlerrm not like '바꿀 수 없는%' then raise; end if; end;
end $$;
reset role;

-- 3) 다른 사람: 남의 제출은 안 보임
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin assert (select count(*) from school_submissions) = 0, '남의 제출 보임'; end $$;
reset role;

-- 4) 관리자: 새 학교는 수정 요청 → 교사 재제출 → 승인, 고치기는 바로 승인
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select review_submission((select id from school_submissions where kind = 'new'), 'needs_changes', '대표 번호 확인 필요');
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
update school_submissions set payload = jsonb_set(payload, '{official_phone}', '"061-000-0001"'), status = 'pending', review_note = null where kind = 'new';
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select approve_submission(id) from school_submissions where kind = 'edit';
select approve_submission(id, '확인함') from school_submissions where kind = 'new';
do $$ declare sid uuid; begin
  select id into sid from schools where slug = 'garam';
  assert (select total_students from schools where id = sid) = 58, '공개자료 값 보존';
  assert (select value::int from school_stat_overrides where school_id = sid and field = 'total_students') = 60, '학교 수정값 저장';
  assert not exists (select 1 from school_stat_overrides where school_id = sid and field = 'total_classes'), '같은 값은 수정값 없음';
  assert (select value->0->>'students' from school_stat_overrides where school_id = sid and field = 'grades') = '11', '학년 수정값';
  assert (select slogan from school_profiles where school_id = sid) = '새 구호', '소개 반영';
  assert (select verification_status from schools where id = sid) = 'sample', '가상 학교는 sample 유지';
  assert (select official_phone from schools where name = '새싹초등학교' and is_published) = '061-000-0001', '새 학교 공개';
  assert (select count(*) from grade_stats g join schools s on s.id = g.school_id where s.name = '새싹초등학교') = 6, '새 학교 학년';
  assert (select count(*) from audit_logs) = 3, '감사 기록';
end $$;
reset role;

-- 5) 다시 고쳐 공개자료와 같아지면 수정값이 지워짐
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
insert into school_submissions (kind, target_school_id, payload)
select 'edit', s.id, jsonb_set(jsonb_set(sub.payload, '{total_students}', '58'), '{grades}', '[9,8,11,10,9,11]') from schools s, school_submissions sub where s.slug = 'garam' and sub.kind = 'edit';
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select approve_submission(id) from school_submissions where status = 'pending';
do $$ begin assert not exists (select 1 from school_stat_overrides), '수정값 정리'; end $$;
reset role;
-- 6) 홈페이지 자동 초안: 관리자만 쓰기, 비회원은 공개된 것만, 로그인 사용자는 검토 전 초안도 (양식에서 불러오기)
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into school_auto_drafts (school_id, status, method, analysis, sources, collected_at)
select id, case when slug = 'garam' then 'published' else 'draft' end, 'keyword', '{"intro_draft":"초안"}', '[{"url":"https://x.kr","title":"t","fetched_at":"2026-11-30"}]', now()
from schools where slug in ('garam', 'mulbit');
insert into audit_logs (actor_id, action, target_table, target_id) values (auth.uid(), 'collect_homepage', 'school_auto_drafts', 'x');
reset role;
set role anon; select set_config('request.jwt.claim.sub', '', false);
do $$ begin assert (select count(*) from school_auto_drafts) = 1, '비회원은 공개 초안 1건만'; end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select count(*) from school_auto_drafts) = 2, '로그인 사용자는 검토 전 초안도';
  update school_auto_drafts set status = 'published'; if found then raise exception '교사가 초안 공개 허용됨'; end if;
  begin insert into audit_logs (actor_id, action, target_table, target_id) values (auth.uid(), 'x', 'x', 'x'); raise exception '교사 기록 쓰기 허용됨';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'RLS 시나리오 통과' as result;
