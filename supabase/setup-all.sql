-- 작은학교 이음 데이터베이스 한 번에 만들기 (Supabase SQL Editor 에 통째로 붙여 넣고 Run)
-- 순서: 0001 표·권한 → 0002 자동 초안 → 0003 학교 유형 → 0004 사이트 접근 권한 → 0005 학교 댓글 → 지원정책 → 실제 학교 272곳 → 0006 전국판 + 전국 학교 1,459곳 → 0007 소식피드·선한 광고 → 0008 유입 집계 → 0010 응원 한마디 끄기 → 0011 교육과정 보관함·항목별 승인

-- ===== supabase/migrations/0001_init.sql =====
-- 작은학교 이음 v0.3 — Supabase(PostgreSQL) 초기 스키마
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 하면 됩니다. (한 번만)
-- 원칙: 공개/비공개 표 분리, 모든 표 RLS, 학교 변경은 제출 → 관리자 승인으로만, 개인정보 최소화.

create extension if not exists "pgcrypto";

do $$ begin
  create type app_role as enum ('parent', 'school_member', 'edu_office', 'admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type verification_status as enum ('sample', 'school_submitted', 'admin_approved', 'verified_public');
exception when duplicate_object then null; end $$;
do $$ begin
  create type submission_status as enum ('pending', 'needs_changes', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

-- ===== 사용자 =====
-- 이름·전화번호는 저장하지 않습니다. 로그인 이메일은 Supabase Auth(auth.users)에만 있습니다.
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role app_role not null default 'parent',
  created_at timestamptz not null default now()
);

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ===== 공개 정보 =====
create table if not exists schools (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,                 -- 공유 주소 /schools/<slug>
  official_code text unique,                 -- 나이스 표준학교코드
  name text not null,
  region_area text not null check (region_area in ('광주권', '전남권')),
  region_sigungu text not null,
  type text not null check (type in ('도심 소규모', '농산어촌', '도서(섬)')),
  address text,
  latitude double precision,
  longitude double precision,
  website text,
  official_phone text,                       -- 학교 대표 번호만
  total_students int check (total_students >= 0),
  total_classes int check (total_classes >= 0),
  data_as_of date,
  stats_source text,                         -- 예: '학교알리미 2026 공시'
  synced_at timestamptz,                     -- 공개자료 자동 반영 시각
  source text not null,                      -- 예: '가상 예시', '학교 담당자 제출'
  verification_status verification_status not null default 'school_submitted',
  last_checked date,
  is_published boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists grade_stats (
  school_id uuid references schools(id) on delete cascade,
  grade smallint check (grade between 1 and 6),
  students int check (students >= 0),
  primary key (school_id, grade)
);

create table if not exists school_profiles (
  school_id uuid primary key references schools(id) on delete cascade,
  introduction text,
  education_tags text[] not null default '{}',
  care text,
  transport text,
  catchment_policy text,
  consultation_guide text,                   -- 상담 방법 안내 (온라인 신청 아님)
  housing_note text,
  slogan text check (char_length(slogan) <= 40),
  programs jsonb not null default '[]',      -- [{title, desc}] 최대 5
  curriculum_meta jsonb,                     -- {filename, analyzed_at, method} — 파일 원본은 저장하지 않음
  school_edited_at timestamptz
);

-- 학교가 고친 통계값. 공개자료 동기화는 schools/grade_stats 만 덮어쓰고 이 표는 건드리지 않습니다.
create table if not exists school_stat_overrides (
  school_id uuid references schools(id) on delete cascade,
  field text not null check (field in ('total_students', 'total_classes', 'grades')),
  value jsonb not null,
  approved_by uuid references auth.users(id),
  approved_at timestamptz not null default now(),
  primary key (school_id, field)
);

-- 지원정책: 출처·확인일·확인 수준 필수
create table if not exists policies (
  id text primary key,
  sort_order int not null default 0,
  category text not null,
  area text not null check (area in ('전역', '광주권', '전남권')),
  sigungu text,
  title text not null,
  agency text not null,
  target text,
  summary text not null,
  details text[] not null default '{}',
  caution text,
  year text,
  status text not null check (status in ('press', 'official', 'link')),
  sources jsonb not null check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) > 0),
  checked_at date not null
);

-- ===== 제한 정보 =====
create table if not exists school_submissions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('new', 'edit')),
  target_school_id uuid references schools(id) on delete set null,
  submitted_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  payload jsonb not null,
  status submission_status not null default 'pending',
  review_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'new' or target_school_id is not null)
);

create table if not exists audit_logs (
  id bigserial primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_table text not null,
  target_id text not null,
  diff jsonb,
  at timestamptz not null default now()
);

-- AI 요약 사용 기록 (비용 보호: 한 사람이 하루에 쓸 수 있는 횟수 제한). 문서 내용은 저장하지 않음.
create table if not exists ai_usage (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  chars int not null check (chars >= 0),
  at timestamptz not null default now()
);

-- ===== 권한 헬퍼 =====
create or replace function has_role(r app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = r);
$$;

-- ===== 승인·검토 (관리자만) =====
-- 승인하면 제출 내용이 공개 표에 반영됩니다.
--  * 새 학교: schools·grade_stats 에 그대로 넣고 공개.
--  * 고치기: 소개·프로그램 등은 school_profiles 에 반영.
--    학생·학급·학년 수가 공개자료와 다르면 school_stat_overrides 에 '학교 수정값'으로 저장(공개자료 값은 그대로 둠),
--    같아지면 수정값을 지웁니다.
create or replace function approve_submission(sub_id uuid, note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s school_submissions;
  p jsonb;
  sid uuid;
  new_slug text;
  cur schools;
  pub_grades jsonb;
  sub_grades jsonb;
  g int;
begin
  if not has_role('admin') then raise exception '관리자만 승인할 수 있습니다'; end if;
  select * into s from school_submissions where id = sub_id for update;
  if not found then raise exception '제출을 찾을 수 없습니다'; end if;
  if s.status = 'approved' then raise exception '이미 승인된 제출입니다'; end if;
  p := s.payload;
  sub_grades := coalesce(p->'grades', '[]'::jsonb);

  if s.kind = 'new' then
    new_slug := 's-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    insert into schools (slug, name, region_area, region_sigungu, type, website, official_phone, total_students, total_classes,
                         data_as_of, stats_source, source, verification_status, last_checked, is_published)
    values (new_slug, p->>'name', p->>'region_sido', p->>'region_sigungu', p->>'type', nullif(p->>'website', ''), nullif(p->>'official_phone', ''),
            (p->>'total_students')::int, (p->>'total_classes')::int, nullif(p->>'data_as_of', '')::date,
            '학교 담당자 제출', '학교 담당자 제출', 'admin_approved', current_date, true)
    returning id into sid;
    for g in 1..6 loop
      insert into grade_stats (school_id, grade, students) values (sid, g, nullif(sub_grades->>(g - 1), '')::int);
    end loop;
  else
    sid := s.target_school_id;
    select * into cur from schools where id = sid for update;
    if not found then raise exception '고칠 학교가 없습니다'; end if;
    update schools set
      website = nullif(p->>'website', ''), official_phone = nullif(p->>'official_phone', ''),
      type = coalesce(p->>'type', type), last_checked = current_date,
      verification_status = case when verification_status = 'sample' then 'sample'::verification_status else 'admin_approved'::verification_status end,
      updated_at = now()
    where id = sid;

    -- 학생 수·학급 수
    if (p->>'total_students') is not null and (p->>'total_students')::int is distinct from cur.total_students then
      insert into school_stat_overrides (school_id, field, value, approved_by) values (sid, 'total_students', p->'total_students', auth.uid())
      on conflict (school_id, field) do update set value = excluded.value, approved_by = excluded.approved_by, approved_at = now();
    else delete from school_stat_overrides where school_id = sid and field = 'total_students'; end if;
    if (p->>'total_classes') is not null and (p->>'total_classes')::int is distinct from cur.total_classes then
      insert into school_stat_overrides (school_id, field, value, approved_by) values (sid, 'total_classes', p->'total_classes', auth.uid())
      on conflict (school_id, field) do update set value = excluded.value, approved_by = excluded.approved_by, approved_at = now();
    else delete from school_stat_overrides where school_id = sid and field = 'total_classes'; end if;

    -- 학년별 학생 수: [{grade, students}] 형식으로 비교
    select coalesce(jsonb_agg(jsonb_build_object('grade', grade, 'students', students) order by grade), '[]') into pub_grades
      from grade_stats where school_id = sid;
    select coalesce(jsonb_agg(jsonb_build_object('grade', i, 'students', nullif(sub_grades->>(i - 1), '')::int) order by i), '[]') into sub_grades
      from generate_series(1, 6) i;
    if sub_grades is distinct from pub_grades then
      insert into school_stat_overrides (school_id, field, value, approved_by) values (sid, 'grades', sub_grades, auth.uid())
      on conflict (school_id, field) do update set value = excluded.value, approved_by = excluded.approved_by, approved_at = now();
    else delete from school_stat_overrides where school_id = sid and field = 'grades'; end if;
  end if;

  insert into school_profiles (school_id, introduction, education_tags, care, transport, catchment_policy, consultation_guide, slogan, programs, curriculum_meta, school_edited_at)
  values (sid, p->>'intro', coalesce(array(select jsonb_array_elements_text(p->'tags')), '{}'), nullif(p->>'care', ''), nullif(p->>'transport', ''),
          nullif(p->>'catchment', ''), nullif(p->>'consultation', ''), nullif(p->>'slogan', ''), coalesce(p->'programs', '[]'),
          p->'curriculum_meta', now())
  on conflict (school_id) do update set
    introduction = excluded.introduction, education_tags = excluded.education_tags, care = excluded.care, transport = excluded.transport,
    catchment_policy = excluded.catchment_policy, consultation_guide = excluded.consultation_guide, slogan = excluded.slogan,
    programs = excluded.programs, curriculum_meta = coalesce(excluded.curriculum_meta, school_profiles.curriculum_meta),
    school_edited_at = now();

  update school_submissions set status = 'approved', review_note = note, reviewed_by = auth.uid(), reviewed_at = now(),
         target_school_id = sid, updated_at = now() where id = sub_id;
  insert into audit_logs (actor_id, action, target_table, target_id, diff)
    values (auth.uid(), 'approve_' || s.kind, 'schools', sid::text, jsonb_build_object('submission', sub_id, 'payload', p));
  return sid;
end $$;

-- 수정 요청 / 반려
create or replace function review_submission(sub_id uuid, new_status submission_status, note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role('admin') then raise exception '관리자만 검토할 수 있습니다'; end if;
  if new_status not in ('needs_changes', 'rejected') then raise exception '승인은 approve_submission 을 쓰세요'; end if;
  if coalesce(trim(note), '') = '' then raise exception '수정 요청·반려에는 사유가 필요합니다'; end if;
  update school_submissions set status = new_status, review_note = note, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
   where id = sub_id and status in ('pending', 'needs_changes');
  if not found then raise exception '검토할 수 없는 상태입니다'; end if;
  insert into audit_logs (actor_id, action, target_table, target_id, diff)
    values (auth.uid(), new_status::text, 'school_submissions', sub_id::text, jsonb_build_object('note', note));
end $$;

revoke all on function approve_submission(uuid, text) from public, anon;
revoke all on function review_submission(uuid, submission_status, text) from public, anon;
grant execute on function approve_submission(uuid, text) to authenticated;
grant execute on function review_submission(uuid, submission_status, text) to authenticated;

-- ===== RLS =====
alter table profiles enable row level security;
alter table schools enable row level security;
alter table grade_stats enable row level security;
alter table school_profiles enable row level security;
alter table school_stat_overrides enable row level security;
alter table policies enable row level security;
alter table school_submissions enable row level security;
alter table audit_logs enable row level security;
alter table ai_usage enable row level security;
drop policy if exists "AI 사용 본인" on ai_usage;
create policy "AI 사용 본인" on ai_usage for select using (user_id = auth.uid() or has_role('admin'));
drop policy if exists "AI 사용 기록" on ai_usage;
create policy "AI 사용 기록" on ai_usage for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "본인 프로필" on profiles;
create policy "본인 프로필" on profiles for select using (id = auth.uid() or has_role('admin'));
-- 역할 변경은 SQL Editor(관리자 권한)에서만. 앱에서는 수정 정책을 두지 않습니다.

drop policy if exists "공개 학교 읽기" on schools;
create policy "공개 학교 읽기" on schools for select using (is_published or has_role('admin'));
drop policy if exists "관리자 학교 쓰기" on schools;
create policy "관리자 학교 쓰기" on schools for all using (has_role('admin')) with check (has_role('admin'));

drop policy if exists "공개 학년 현황" on grade_stats;
create policy "공개 학년 현황" on grade_stats for select using (exists (select 1 from schools s where s.id = school_id and (s.is_published or has_role('admin'))));
drop policy if exists "공개 프로필" on school_profiles;
create policy "공개 프로필" on school_profiles for select using (exists (select 1 from schools s where s.id = school_id and (s.is_published or has_role('admin'))));
drop policy if exists "공개 수정값" on school_stat_overrides;
create policy "공개 수정값" on school_stat_overrides for select using (exists (select 1 from schools s where s.id = school_id and (s.is_published or has_role('admin'))));
drop policy if exists "정책 읽기" on policies;
create policy "정책 읽기" on policies for select using (true);
drop policy if exists "관리자 정책 쓰기" on policies;
create policy "관리자 정책 쓰기" on policies for all using (has_role('admin')) with check (has_role('admin'));

-- 제출: 로그인한 사람은 본인 제출만 작성·조회. 관리자는 전체 조회(검토는 함수로만).
-- 시범 운영 단계라 담당자 인증 없이 누구나 제출할 수 있고, 관리자가 학교 공식 번호로 확인한 뒤 승인합니다.
drop policy if exists "제출 작성" on school_submissions;
create policy "제출 작성" on school_submissions for insert to authenticated
  with check (submitted_by = auth.uid() and status = 'pending' and review_note is null and reviewed_by is null);
drop policy if exists "제출 읽기" on school_submissions;
create policy "제출 읽기" on school_submissions for select using (submitted_by = auth.uid() or has_role('admin'));
drop policy if exists "제출 다시 내기" on school_submissions;
create policy "제출 다시 내기" on school_submissions for update to authenticated
  using (submitted_by = auth.uid() and status in ('pending', 'needs_changes'))
  with check (submitted_by = auth.uid() and status = 'pending');

-- 본인이 다시 낼 때 바꿀 수 없는 칸을 막는 트리거 (종류·대상 학교·검토자)
create or replace function guard_submission_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if has_role('admin') then return new; end if;
  if new.kind <> old.kind or new.target_school_id is distinct from old.target_school_id
     or new.submitted_by <> old.submitted_by or new.reviewed_by is distinct from old.reviewed_by then
    raise exception '바꿀 수 없는 항목입니다';
  end if;
  return new;
end $$;
drop trigger if exists submission_guard on school_submissions;
create trigger submission_guard before update on school_submissions for each row execute function guard_submission_update();

drop policy if exists "감사기록 관리자" on audit_logs;
create policy "감사기록 관리자" on audit_logs for select using (has_role('admin'));

-- ===== 관리자 지정 (가입 후 한 번) =====
-- 1) 앱에서 본인 이메일로 로그인해 계정을 만든 뒤
-- 2) 아래 줄의 이메일을 바꿔서 SQL Editor 에서 실행하세요.
-- update profiles set role = 'admin' where id = (select id from auth.users where email = '내이메일@example.com');

-- ===== supabase/migrations/0002_auto_drafts.sql =====
-- 학교 홈페이지 자동 초안 (0001 다음에 SQL Editor 에서 실행)
-- 학교 홈페이지 공개 페이지에서 모은 글로 만든 소개 초안. 원문은 저장하지 않고 출처 URL·제목·수집 시각과 분석 결과만 저장합니다.
-- 관리자가 '공개'로 바꾼 초안만, 그리고 학교가 직접 고친 적이 없는 학교에서만 공개 화면에 "자동 작성 초안"으로 보입니다.
create table if not exists school_auto_drafts (
  school_id uuid primary key references schools(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  method text not null check (method in ('ai', 'keyword')),
  analysis jsonb not null,
  sources jsonb not null check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) > 0),
  attachments jsonb not null default '[]',
  collected_at timestamptz not null,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz
);
alter table school_auto_drafts enable row level security;
drop policy if exists "자동 초안 읽기" on school_auto_drafts;
-- 공개된 초안은 누구나, 아직 검토 전 초안은 로그인한 학교 담당자(양식에서 불러오기)와 관리자만
create policy "자동 초안 읽기" on school_auto_drafts for select using (
  (status = 'published' and exists (select 1 from schools s where s.id = school_id and s.is_published))
  or (status = 'draft' and auth.uid() is not null)
  or has_role('admin'));
drop policy if exists "자동 초안 관리" on school_auto_drafts;
create policy "자동 초안 관리" on school_auto_drafts for all using (has_role('admin')) with check (has_role('admin'));
drop policy if exists "관리자 기록 쓰기" on audit_logs;
create policy "관리자 기록 쓰기" on audit_logs for insert with check (has_role('admin') and actor_id = auth.uid());

-- ===== supabase/migrations/0003_real_school_types.sql =====
-- 0003: 실제 학교(학교알리미 공개용 데이터) 유형 허용
-- 학교알리미 자료로는 섬 학교·도심 여부를 알 수 없어, 주소로 나눈 "읍·면 지역 / 동 지역"을 씁니다.
-- 여러 번 실행해도 같은 결과가 됩니다.
alter table schools drop constraint if exists schools_type_check;
alter table schools add constraint schools_type_check
  check (type in ('도심 소규모', '농산어촌', '도서(섬)', '읍·면 지역', '동 지역'));

-- ===== supabase/migrations/0004_grants.sql =====
-- 새 Supabase 프로젝트는 SQL 로 만든 표에 사이트(anon/authenticated) 권한을 자동으로 주지 않을 수 있음 (2026-12-06 실제 배포에서 permission denied 확인).
-- 누가 무엇을 읽고 쓸지는 모든 표에 켜 둔 RLS 규칙이 정하므로, 여기서는 문만 열어 둠.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

-- ===== supabase/migrations/0005_comments.sql =====
-- 0005 학교 댓글 (2026-12-06)
-- 누구나 별명으로 짧은 댓글을 남길 수 있고, 거친 말·부정적인 말·연락처·링크가 든 글은
-- 서버(이 트리거)에서 저장 자체를 막습니다. 관리자는 어떤 댓글이든 지울 수 있습니다.
-- 낱말 목록은 lib/comment-words.json 과 같습니다(화면에서도 먼저 검사).

create table if not exists school_comments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  nickname text not null default '익명' check (char_length(nickname) between 1 and 12),
  body text not null check (char_length(body) between 2 and 300),
  created_at timestamptz not null default now()
);
create index if not exists school_comments_school_idx on school_comments (school_id, created_at desc);

create or replace function comment_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  norm text;
  w text;
  recent int;
begin
  new.created_at := now();
  new.nickname := coalesce(nullif(btrim(new.nickname), ''), '익명');
  new.body := btrim(new.body);
  norm := lower(regexp_replace(new.nickname || ' ' || new.body, '[^0-9a-zA-Z가-힣ㄱ-ㅎㅏ-ㅣ]', '', 'g'));
  foreach w in array array['bitch','fuck','shit','ㅁㅊ','ㅂㅅ','ㅅㄲ','ㅅㅂ','ㅆㅂ','ㅈㄴ','ㅈㄹ','가지마','갑질','개새','거지같','구려','구리다','꺼져','끔찍','나빠','나쁘','노답','느금','니미','니애미','닥쳐','돌아이','등신','또라이','똥통','망함','망했','멍청','무능','무시하','문제많','미쳤','미친','별로','별루','병신','보내지마','불친절','븅신','비리','비추','빙신','새끼','시바','시발','실망','싫다','싫어','싫음','쓰레기','씨바','씨발','씹','안좋','없어져','엉망','엠창','염병','엿먹','왕따','존나','졸라','좆','지랄','짜증','찐따','차별','체벌','최악','폐교하','폐교해','폭력','학폭','한심','형편없','호구','횡포','후회'] loop
    if position(w in norm) > 0 then
      raise exception 'blocked_word' using errcode = 'P0001';
    end if;
  end loop;
  if new.body ~ '0[0-9]{1,2}[-. ]?[0-9]{3,4}[-. ]?[0-9]{4}'
     or new.body ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
     or new.body ~* '(https?://|www\.)' then
    raise exception 'blocked_contact' using errcode = 'P0001';
  end if;
  select count(*) into recent from school_comments where school_id = new.school_id and created_at > now() - interval '1 minute';
  if recent >= 5 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists school_comments_guard on school_comments;
create trigger school_comments_guard before insert on school_comments for each row execute function comment_guard();

alter table school_comments enable row level security;
drop policy if exists "댓글 보기" on school_comments;
create policy "댓글 보기" on school_comments for select using (true);
drop policy if exists "댓글 쓰기" on school_comments;
create policy "댓글 쓰기" on school_comments for insert with check (true);
drop policy if exists "댓글 지우기(관리자)" on school_comments;
create policy "댓글 지우기(관리자)" on school_comments for delete using (has_role('admin'));

grant select, insert on school_comments to anon, authenticated;
grant delete on school_comments to authenticated;

-- ===== supabase/seed-policies.sql =====
-- 자동 생성(scripts/make-seed.mjs). 실제 지원정책 9건. 몇 번 실행해도 같은 결과가 되도록 덮어씁니다.
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'integration', 1, '학구·전학', '전역', null, '전남광주통합특별시·통합교육청 출범과 학구', '전남광주통합특별시교육청', '전남광주 지역으로 전학·이사를 생각하는 모든 가정',
  '2026년 7월 1일 광주시교육청과 전남교육청이 전남광주통합특별시교육청으로 합쳐졌습니다. 출범 전 보도에 따르면 기존 학구·학군 체계를 유지하는 것을 원칙으로 삼았고, 학교 선택권 확대는 장기 검토 과제로만 언급됐습니다.', array['초등학교 전학은 일반적으로 실제 거주지(주소)를 기준으로 학교가 정해집니다(초·중등교육법 시행령 제21조).', '공동통학구·작은학교 전입 특례 등 학교별 예외는 관할 교육지원청에 확인해야 합니다.', '통합 직후 나이스 등 행정 시스템은 당분간 따로 운영되고 2028년까지 통합 예정이라고 보도됐습니다.']::text[], '통합 이후 학구 조정은 확정 발표가 아니라 검토 단계로 보도됐습니다. 이사 전 반드시 교육지원청에 배정 학교를 확인하세요.', '2026', 'press', '[{"title":"행정통합에 전남광주통합특별시교육청 출범","publisher":"머니투데이","date":"2026-06-30","url":"https://www.mt.co.kr/policy/2026/06/30/2026063009443162227"},{"title":"''40년 만의 전남광주통합교육청 출범'' 어떻게 달라지나","publisher":"아시아경제","date":"2026-06-10","url":"https://view.asiae.co.kr/article/2026061015281737320"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'rural-study', 2, '농산어촌유학', '전남권', null, '전남 농산어촌유학 (가족체류형·농가홈스테이형)', '전남교육청(현 전남광주통합특별시교육청)·시군', '전남광주통합특별시 밖에 사는 초·중학생과 가족',
  '도시 학생이 전남권 작은학교로 6개월 이상 옮겨 다니는 제도입니다. 2026학년도 지침 기준으로 교육청이 매달 체류비를 지원하고, 시·군이 따로 더 지원하는 곳이 있습니다.', array['가족체류형: 초1~중3. 학생과 부모 중 최소 1명이 함께 전남으로 주소를 옮깁니다. 월 30만원(학생 1명), 40만원(2명), 50만원(3명 이상).', '농가홈스테이형: 초4~중3. 학생이 학교 근처 농가에서 생활하며 농가 부모의 동거인으로 전입합니다. 학생 1명당 월 30만원.', '공통 조건: 최소 6개월 참여, 학생 상해보험 또는 실손보험 가입, 참여 기간 동안 전남 주소 유지, 학기 중 유형·숙소 변경 불가.', '가족체류형 주거는 마을·지자체가 제공하는 경우가 있으며 전기·수도·가스·난방비는 가족이 냅니다.', '시·군 추가 지원은 지역마다 다릅니다(아래 시·군 항목 참고).']::text[], '금액과 조건은 2026학년도 기준 보도입니다. 2027학년도 지침은 교육청 공고로 다시 확인하세요.', '2026학년도', 'press', '[{"title":"전남 농산어촌유학, 가족 이주형과 농가 홈스테이 차이","publisher":"비건뉴스","date":"2026-11-20","url":"https://www.vegannews.co.kr/news/article.html?no=408191"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'rural-ordinance', 3, '농산어촌유학', '전역', null, '농산어촌유학 활성화 조례 (대상: 통합특별시 밖 학생)', '전남광주통합특별시의회', '광주권 가정, 그리고 유학을 생각하는 외지 가정',
  '2026년 10월 23일 「전남광주통합특별시교육청 농산어촌유학 활성화 조례안」이 본회의를 통과했습니다. 유학 대상을 통합특별시 밖의 학생으로 정했고, 이미 참여 중인 광주 학생 73명은 경과조치로 계속 지원받습니다.', array['조례 내용(보도): 활성화 계획 수립, 유학생 교육 지원과 재정 지원 근거, 연구학교 지정, 시설비 지원.', '2026학년도 2학기 유학생은 426명이며 서울 124명, 경기 121명으로 수도권이 57.5%라고 보도됐습니다.']::text[], '보도 내용으로 보면 광주권 학생은 앞으로 새로 유학 대상이 되기 어렵습니다. 광주 가정은 교육청에 신규 참여 가능 여부를 확인하세요.', '2026', 'press', '[{"title":"농산어촌유학 대상 변경…광주 73명 지원은 유지","publisher":"전남일보","date":"2026-10-28","url":"https://www.jnilbo.com/news/articleView.html?idxno=90000077486"},{"title":"박준엽 의원 \"농산어촌유학, 전남광주 공교육과 지역 살리는 핵심 동력\"","publisher":"한국탑뉴스","date":"2026-10-26","url":"https://www.koreatopnews.net/news/article.html?no=429212"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'seoul-rural', 4, '농산어촌유학', '전남권', null, '서울 학생 농촌유학 2027학년도 1학기 모집', '서울시교육청·지역 교육청·지자체 공동', '서울 소재 공립초 1~6학년, 공·사립중 1~2학년',
  '서울시교육청이 2027학년도 1학기 농촌유학 참가자를 2026년 11월 26일부터 12월 2일까지 모집합니다. 유학 지역에 전남광주통합특별시가 포함됩니다.', array['가족체류형(전 학년): 월 30만원(1명), 40만원(2명), 50만원(3명), 60만원(4명 이상).', '유학센터형·홈스테이형(초4~중2): 1인당 월 30만원, 농촌 지역 교육청 지원금은 별도.', '일정: 12월 2일까지 재학 학교에 신청, 12월 8일 임시 배정, 12월 9~15일 현지 방문, 12월 22일 최종 확정, 2027년 3월 시작.']::text[], '지원 금액은 예산 심의 결과에 따라 달라질 수 있다고 안내됐습니다.', '2027학년도 1학기', 'press', '[{"title":"내년 농촌유학 참가자 모집 시작","publisher":"파이낸셜뉴스","date":"2026-11-24","url":"https://www.fnnews.com/news/202611241029091249"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'gurye', 5, '농산어촌유학', '전남권', '구례군', '구례 농산어촌유학 (2027 예비 가정 모집캠프)', '구례교육지원청', '2027년 구례 유학을 준비하는 가정',
  '구례는 전남광주 유학생 426명 가운데 약 110명이 있는 지역으로 보도됐습니다. 2026년 10월 23~24일 2027년 예비 참여 가정 캠프를 열었고 115가구가 신청해 24가구 87명이 선발됐습니다.', array['유학 운영 학교(보도): 문척초, 간문초, 토지초, 청천초, 광의초, 원촌초, 중동초.', '캠프 이후 추가 모집 여부와 지원 금액은 보도에 없습니다.']::text[], '세부 지원 내용은 구례교육지원청에 문의하세요.', '2026~2027', 'press', '[{"title":"''자연으로 가는 길 구례'' 농산어촌유학생 모집캠프 운영","publisher":"중부뉴스통신","date":"2026-10-26","url":"https://www.jungbunews.com/news/articleView.html?idxno=2775245"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'hampyeong', 6, '농산어촌유학', '전남권', '함평군', '함평군 농산어촌유학 가구 추가 지원', '함평군', '전남 농산어촌유학으로 함평 학교에 선발된 가구',
  '함평군은 2025학년도 2학기 유학 선발 가구에 교육청 지원과 별도로 월 20만원의 유학경비를 지원한다고 밝혔습니다. 가족체류형 임대주택 10동(엄다면 4동, 해보면 6동)도 짓고 있다고 보도됐습니다.', array['근거: 함평군 농촌유학 지원에 관한 조례(2023년 11월 제정).']::text[], '2025학년도 기준입니다. 2026·2027학년도 지속 여부와 금액은 함평군에 확인하세요.', '2025학년도 2학기', 'press', '[{"title":"\"농촌유학 오세요!\" 함평군, 농산어촌 유학 가구 월 20만원 지원","publisher":"뉴스로","date":"2025-05-15","url":"https://www.newsro.kr/articles/956400"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'muan', 7, '전입·정주', '전남권', '무안군', '무안군 2026 전입지원 안내서', '무안군', '무안군으로 전입하는 주민',
  '무안군은 11개 분야 63개 지원사업을 모은 「2026 전입지원 안내서」를 냈습니다.', array['일반 전입자: 세대원 1명당 3만원 상당 상품권.', '대학생 전입자: 학기당 10만원, 최대 80만원.', '그 밖에 초·중·고 입학축하금, 졸업앨범비, 청년 주거비, 귀농인 정착 지원, 농가주택 수리비 등이 안내서에 실렸습니다(금액은 보도에 없음).']::text[], '세부 대상과 신청 방법은 무안군 홈페이지와 담당 부서에서 확인하세요.', '2026', 'press', '[{"title":"무안군, ''2026 전입지원 안내서'' 발간","publisher":"아주경제","date":"2026-05-11","url":"https://www.ajunews.com/view/20260511153316347"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'gwangju-entry', 8, '교육비', '광주권', null, '광주 초·중·고 신입생 입학준비금', '광주시교육청(현 전남광주통합특별시교육청)', '광주 초·중·고 신입생 (전학생 대상 아님)',
  '2026학년도에 광주 초등학교 신입생 10만원, 중·고등학교 신입생 30만원을 3월에 지급했습니다. 2022년부터 이어진 사업입니다.', array['교복·체육복·도서 등 입학 준비 비용 용도. 가정통신문 안내 후 계좌로 지급.']::text[], '통합 전 광주시교육청 기준입니다. 2027학년도 지속 여부와 전남권 적용 여부는 확인이 필요합니다.', '2026학년도', 'press', '[{"title":"광주시교육청, 초·중·고 신입생 입학준비금 지원","publisher":"뉴스핌","date":"2026-02-19","url":"https://www.newspim.com/news/view/20260219000539"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;
insert into policies (id, sort_order, category, area, sigungu, title, agency, target, summary, details, caution, year, status, sources, checked_at) values (
  'return-farm', 9, '전입·정주', '전남권', null, '귀농·귀촌 주거·정착 지원 문의처', '귀농산어촌종합지원센터', '농산어촌으로 이사를 생각하는 가정',
  '귀농·귀촌 주거와 정착 지원 사업은 시·군마다 다릅니다. 통합 지원센터 누리집에서 시·군별 사업을 찾을 수 있습니다.', array[]::text[], '이 서비스는 센터의 세부 사업 내용을 아직 확인하지 못했습니다. 링크로만 안내합니다.', '-', 'link', '[{"title":"귀농산어촌종합지원센터","publisher":"전남광주통합특별시","date":"","url":"https://jnfarm.jeonnam.go.kr/"}]'::jsonb, '2026-11-30')
on conflict (id) do update set sort_order = excluded.sort_order, category = excluded.category, area = excluded.area, sigungu = excluded.sigungu, title = excluded.title, agency = excluded.agency, target = excluded.target, summary = excluded.summary, details = excluded.details, caution = excluded.caution, year = excluded.year, status = excluded.status, sources = excluded.sources, checked_at = excluded.checked_at;

-- ===== supabase/seed-real-schools.sql =====
-- 자동 생성(scripts/make-seed.mjs). 실제 학교 272곳: 학교알리미(schoolinfo.go.kr) 공개용 데이터 · 공공누리 제1유형(출처 표시), 2026년 공시, 학생 60명 이하 초등학교 (2026-12-01 내려받음).
-- 학교 소개·특색교육·돌봄·통학은 자료에 없어 비워 둡니다(화면에 "확인 안 됨"). 다시 실행해도 학교가 고친 값(school_profiles 내용, school_stat_overrides)은 덮어쓰지 않습니다.

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050000443', '본량초등학교', '광주권', '광산구', '동 지역', 35.1810453386, 126.7229893906, 'http://ponryang.gen.es.kr/', '062-940-9503', 36, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 5::int), (3, 4::int), (4, 4::int), (5, 6::int), (6, 13::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광주의 학교 구역 고시에는 이사 없이 전학 오는 제도가 따로 적혀 있지 않아요. 이 학교가 작은학교 자율학구(공식 명칭)인지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050000451', '삼도초등학교', '광주권', '광산구', '동 지역', 35.1642212892, 126.7005231853, 'https://samdo.gen.es.kr', '062-949-1521', 35, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 10::int), (3, 6::int), (4, 4::int), (5, 7::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광주의 학교 구역 고시에는 이사 없이 전학 오는 제도가 따로 적혀 있지 않아요. 이 학교가 작은학교 자율학구(공식 명칭)인지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050000480', '임곡초등학교', '광주권', '광산구', '동 지역', 35.2207889063, 126.7470299052, 'https://k-imgok.gen.es.kr', '720-3314,720-3300', 27, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 4::int), (3, 3::int), (4, 5::int), (5, 2::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광주의 학교 구역 고시에는 이사 없이 전학 오는 제도가 따로 적혀 있지 않아요. 이 학교가 작은학교 자율학구(공식 명칭)인지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050000437', '무학초등학교', '광주권', '남구', '동 지역', 35.0666625751, 126.8044250441, 'http://moohak.gen.es.kr/', '062-608-8304', 20, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 2::int), (3, 3::int), (4, 1::int), (5, 4::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광주의 학교 구역 고시에는 이사 없이 전학 오는 제도가 따로 적혀 있지 않아요. 이 학교가 작은학교 자율학구(공식 명칭)인지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050000233', '광주중앙초등학교', '광주권', '동구', '동 지역', 35.1515933272, 126.9182963033, 'https://k-jungang.gen.es.kr', '062-220-8204', 31, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 4::int), (4, 6::int), (5, 7::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광주의 학교 구역 고시에는 이사 없이 전학 오는 제도가 따로 적혀 있지 않아요. 이 학교가 작은학교 자율학구(공식 명칭)인지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050000218', '광주동초등학교충효분교장', '광주권', '북구', '동 지역', 35.1813152029, 127.00274904, 'https://dong.jge.es.kr', '062-250-2790', 24, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 4::int), (3, 2::int), (4, 6::int), (5, 4::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '가사문학초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역). 광주의 학교 구역 고시에는 이사 없이 전학 오는 제도가 따로 적혀 있지 않아요. 이 학교가 작은학교 자율학구(공식 명칭)인지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050001440', '광주북초등학교', '광주권', '북구', '동 지역', 35.2463659388, 126.9140964694, 'http://gj-buk.gen.es.kr/', '062-717-1700', 57, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 10::int), (3, 8::int), (4, 14::int), (5, 7::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이사 없이 전학 올 수 있는 학교로 보도됐어요(공식 명칭: 작은학교 자율학구, 2024년 보도). 어느 동네에서 올 수 있는지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050000254', '삼정초등학교', '광주권', '북구', '동 지역', 35.1661700507, 126.9362042465, 'http://k-samjung.gen.es.kr', '062-250-5800', 43, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 7::int), (3, 5::int), (4, 5::int), (5, 8::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광주의 학교 구역 고시에는 이사 없이 전학 오는 제도가 따로 적혀 있지 않아요. 이 학교가 작은학교 자율학구(공식 명칭)인지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S050000465', '송학초등학교', '광주권', '서구', '동 지역', 35.1135533135, 126.8306112953, 'http://songhak.gen.es.kr', '062-602-4017', 39, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 2::int), (3, 4::int), (4, 9::int), (5, 4::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광주의 학교 구역 고시에는 이사 없이 전학 오는 제도가 따로 적혀 있지 않아요. 이 학교가 작은학교 자율학구(공식 명칭)인지는 교육지원청에 물어보세요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000348', '강진동초등학교', '전남권', '강진군', '읍·면 지역', 34.6406607903, 126.7759253951, 'http://gjdong.es.jne.kr', '061-430-5104', 59, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 9::int), (2, 9::int), (3, 6::int), (4, 12::int), (5, 7::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000352', '계산초등학교', '전남권', '강진군', '읍·면 지역', 34.6457881577, 126.7859683158, 'http://geasan.es.jne.kr', '061-433-2718', 45, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 8::int), (3, 2::int), (4, 11::int), (5, 10::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000353', '군동초등학교', '전남권', '강진군', '읍·면 지역', 34.6486836781, 126.8170527045, 'http://gundong.es.jne.kr', '061-432-9484', 23, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 4::int), (3, 2::int), (4, 4::int), (5, 3::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 4.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000354', '대구초등학교', '전남권', '강진군', '읍·면 지역', 34.4924341813, 126.7986202167, 'http://daegu.es.jne.kr', '061-433-9553', 16, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 6::int), (3, 0::int), (4, 3::int), (5, 4::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 16.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000356', '도암초등학교', '전남권', '강진군', '읍·면 지역', 34.5510811704, 126.7256604069, 'http://gj-doam.es.jne.kr', '061-432-0006', 23, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 3::int), (3, 4::int), (4, 3::int), (5, 2::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 10.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000358', '마량초등학교', '전남권', '강진군', '읍·면 지역', 34.4562698846, 126.8113354786, null, '061-432-2071', 21, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 5::int), (3, 4::int), (4, 2::int), (5, 4::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000359', '병영초등학교', '전남권', '강진군', '읍·면 지역', 34.714484617, 126.8124539833, 'http://byeongyeong.es.jne.kr', '061-434-5362', 20, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 2::int), (3, 2::int), (4, 2::int), (5, 6::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 9.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000360', '성전초등학교', '전남권', '강진군', '읍·면 지역', 34.6937105506, 126.7073182508, 'http://seongjeon.es.jne.kr/', '061-432-5006', 26, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 2::int), (4, 3::int), (5, 6::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 8.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000362', '신전초등학교', '전남권', '강진군', '읍·면 지역', 34.50001833, 126.7095822087, 'http://sinjeon.es.jne.kr', '061-432-4051', 24, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 2::int), (3, 5::int), (4, 1::int), (5, 7::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 16.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000363', '옴천초등학교', '전남권', '강진군', '읍·면 지역', 34.7449109417, 126.7954846521, 'http://omchen.es.jne.kr', '061-432-3524', 22, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 4::int), (3, 3::int), (4, 2::int), (5, 7::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 12.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000364', '작천초등학교', '전남권', '강진군', '읍·면 지역', 34.703405329, 126.7728005696, 'https://jakchoen.es.jne.kr', '061-432-6005', 23, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 8::int), (2, 3::int), (3, 3::int), (4, 3::int), (5, 2::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 7.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000367', '칠량초등학교', '전남권', '강진군', '읍·면 지역', 34.5735893328, 126.8004168993, 'http://chillyang.es.jne.kr/', '061-432-7040', 36, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 3::int), (3, 5::int), (4, 7::int), (5, 8::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '강진중앙초(여기서 약 7.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000410', '과역초등학교', '전남권', '고흥군', '읍·면 지역', 34.6797680842, 127.3573010767, 'http://gwayeok.es.jne.kr', '061-833-9575', 29, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 1::int), (3, 3::int), (4, 2::int), (5, 8::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 10km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000416', '금산초등학교', '전남권', '고흥군', '읍·면 지역', 34.4621339004, 127.129841133, 'http://gh-geumsan.es.jne.kr/', '061-843-8043', 42, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 5::int), (3, 4::int), (4, 11::int), (5, 8::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000420', '남양초등학교', '전남권', '고흥군', '읍·면 지역', 34.7287990211, 127.3545465115, 'http://gh-namyang.es.jne.kr', '061-833-9172', 11, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 0::int), (4, 3::int), (5, 2::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 14.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 동강초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003684', '녹동초등학교소록도분교장', '전남권', '고흥군', '읍·면 지역', 34.5164139178, 127.1318943073, 'http://nokdong.es.jne.kr/user/indexSub.action?codyMenuSeq=200642&siteId=nokdong_es&menuUIType=top', '061-844-9042', 5, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 2::int), (4, 0::int), (5, 0::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000430', '대서초등학교', '전남권', '고흥군', '읍·면 지역', 34.7722091344, 127.2837911309, 'http://gh-daeseo.es.jne.kr', '061-833-3224', 11, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 4::int), (4, 2::int), (5, 3::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000433', '도덕초등학교', '전남권', '고흥군', '읍·면 지역', 34.5671418046, 127.1739112636, 'http://gh-dodeok.es.jne.kr', '061-843-0115', 30, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 2::int), (3, 2::int), (4, 6::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 11.6km)·녹동초(여기서 약 5.1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000435', '도화초등학교', '전남권', '고흥군', '읍·면 지역', 34.5107231575, 127.3182501587, 'http://dowha.es.jne.kr', '061-832-6983', 32, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 3::int), (3, 7::int), (4, 7::int), (5, 6::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 11.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000439', '동강초등학교', '전남권', '고흥군', '읍·면 지역', 34.7815629138, 127.3319775646, 'http://donggang9.es.jne.kr', '061-833-2070', 41, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 6::int), (3, 11::int), (4, 4::int), (5, 11::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남양초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역). 벌교중앙초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000443', '두원초등학교', '전남권', '고흥군', '읍·면 지역', 34.647397486, 127.2746346513, 'http://duwon.es.kr/', '061-835-8085', 23, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 6::int), (3, 2::int), (4, 5::int), (5, 2::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000445', '백양초등학교', '전남권', '고흥군', '읍·면 지역', 34.5039578666, 127.4666709827, 'https://ghby.es.jne.kr', '061-835-6869', 13, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 0::int), (4, 3::int), (5, 4::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000446', '봉래초등학교', '전남권', '고흥군', '읍·면 지역', 34.4689419171, 127.4657445693, 'http://bongnae.es.jne.kr/', '061-833-6384', 26, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 4::int), (3, 4::int), (4, 7::int), (5, 5::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000452', '영남초등학교', '전남권', '고흥군', '읍·면 지역', 34.603683914, 127.4557375647, 'http://yeongnam.es.jne.kr', '061-832-8837', 26, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 5::int), (4, 6::int), (5, 4::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 15.1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000454', '점암초등학교', '전남권', '고흥군', '읍·면 지역', 34.6521137542, 127.3818088957, 'https://jeomam.es.jne.kr', '061-832-8167', 19, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 5::int), (3, 2::int), (4, 4::int), (5, 3::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 9.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000457', '포두초등학교', '전남권', '고흥군', '읍·면 지역', 34.5690936498, 127.340947261, 'http://podu.es.jne.kr', '061-832-5419', 35, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 4::int), (3, 3::int), (4, 9::int), (5, 4::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 6.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000459', '풍남초등학교', '전남권', '고흥군', '읍·면 지역', 34.5236179039, 127.2445069102, 'http://pungnam.es.jne.kr/', '061-832-3973', 21, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 6::int), (3, 2::int), (4, 5::int), (5, 3::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 10.3km)·녹동초(여기서 약 9.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000461', '풍양초등학교', '전남권', '고흥군', '읍·면 지역', 34.5751010189, 127.2428745908, 'http://pungyang.es.jne.kr/', '061-832-4495', 24, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 0::int), (3, 3::int), (4, 6::int), (5, 2::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '고흥동초(여기서 약 5.7km)·녹동초(여기서 약 10.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000507', '고달초등학교', '전남권', '곡성군', '읍·면 지역', 35.2967160096, 127.3420671043, 'http://godal.es.jne.kr', '061-362-0004', 28, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 6::int), (3, 2::int), (4, 3::int), (5, 8::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '곡성중앙초삼기초고달초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 곡성중앙초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000512', '삼기초등학교', '전남권', '곡성군', '읍·면 지역', 35.2369758343, 127.2087311448, 'http://gs-samgi.es.jne.kr/user/indexMain.action?siteId=gs_samgi_es', '061-362-2016', 29, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 4::int), (3, 3::int), (4, 3::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '곡성중앙초삼기초고달초·옥과초삼기초오산초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 옥과초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000514', '석곡초등학교', '전남권', '곡성군', '읍·면 지역', 35.135351202, 127.2534801894, 'http://seokgok.es.jne.kr', '061-360-6510', 36, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 4::int), (3, 5::int), (4, 8::int), (5, 10::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '죽곡초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000519', '오산초등학교', '전남권', '곡성군', '읍·면 지역', 35.2390277504, 127.1210697218, 'http://osan7.es.jne.kr', '061-362-4007', 29, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 4::int), (3, 4::int), (4, 6::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '옥과초삼기초오산초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 옥과초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000522', '입면초등학교', '전남권', '곡성군', '읍·면 지역', 35.3074739527, 127.1850868248, 'http://ipmyeon.es.jne.kr', '061-362-6004', 26, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 2::int), (3, 3::int), (4, 5::int), (5, 6::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000523', '죽곡초등학교', '전남권', '곡성군', '읍·면 지역', 35.1533815056, 127.3179054599, 'http://jukgok.es.jne.kr', '061-362-4523', 39, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 5::int), (3, 8::int), (4, 7::int), (5, 4::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '곡성중앙초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역). 석곡초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000562', '광양동초등학교', '전남권', '광양시', '읍·면 지역', 34.9710612826, 127.5873664065, 'http://gydong.es.jne.kr', '061-761-0053', 44, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 6::int), (4, 7::int), (5, 5::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양마동초·광양칠성초·광양용강초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000564', '광양북초등학교', '전남권', '광양시', '읍·면 지역', 34.9767693312, 127.5939208291, 'http://gybuk.es.jne.kr', '061-762-6635', 49, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 4::int), (3, 6::int), (4, 6::int), (5, 14::int), (6, 13::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양북초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000573', '다압초등학교', '전남권', '광양시', '읍·면 지역', 35.1208391556, 127.6917879871, 'http://daap.es.jne.kr/', '061-772-4087', 13, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 3::int), (4, 4::int), (5, 3::int), (6, 1::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양중진초·광양마동초·광양칠성초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000574', '봉강초등학교', '전남권', '광양시', '읍·면 지역', 35.0121895454, 127.5812446074, 'http://bgang.es.jne.kr', '061-763-1605', 42, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 1::int), (3, 4::int), (4, 2::int), (5, 14::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양중진초·광양마동초·광양칠성초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000577', '세풍초등학교', '전남권', '광양시', '읍·면 지역', 34.9438961471, 127.582404257, 'http://sepung.jge.es.kr', '061-762-1768', 40, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 4::int), (3, 6::int), (4, 8::int), (5, 8::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양마동초·광양칠성초·광양용강초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 해룡초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000578', '옥곡초등학교', '전남권', '광양시', '읍·면 지역', 34.9911890154, 127.6955014724, 'http://okgok.es.jne.kr/', '061-772-6008', 45, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 4::int), (3, 4::int), (4, 12::int), (5, 8::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양중진초·광양마동초·광양칠성초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000579', '옥룡북초등학교', '전남권', '광양시', '읍·면 지역', 35.0414749741, 127.6166411879, 'http://orbuk.es.jne.kr', '061-762-1933', 30, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 1::int), (3, 4::int), (4, 7::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양중진초·광양마동초·광양칠성초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000582', '진상초등학교', '전남권', '광양시', '읍·면 지역', 35.0199286388, 127.715848095, 'https://jinsang.es.jne.kr', '061-772-6608', 32, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 4::int), (3, 4::int), (4, 9::int), (5, 4::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양중진초·광양마동초·광양칠성초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000590', '진월초등학교', '전남권', '광양시', '읍·면 지역', 34.9783055247, 127.7594916611, 'https://jinwol.ms.jne.kr/', '061-772-2064', 38, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 8::int), (3, 2::int), (4, 4::int), (5, 8::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양마동초·광양칠성초·광양용강초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000591', '태인초등학교', '전남권', '광양시', '동 지역', 34.9459054698, 127.7445941047, 'http://gy-taein.es.jne.kr', '061-795-5072', 19, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 2::int), (4, 2::int), (5, 2::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광양마동초·광양칠성초·광양용강초 등 16개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000640', '간문초등학교', '전남권', '구례군', '읍·면 지역', 35.1774198121, 127.5420768145, 'http://ganmun.es.jne.kr', '061-781-4387', 21, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 2::int), (4, 5::int), (5, 6::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000643', '광의초등학교', '전남권', '구례군', '읍·면 지역', 35.2590548514, 127.4450667349, 'http://gwangui.es.jne.kr/', '061-781-6798', 35, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 3::int), (3, 7::int), (4, 6::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000647', '문척초등학교', '전남권', '구례군', '읍·면 지역', 35.1915467779, 127.4902097352, 'http://muncheok.es.jne.kr', '061-781-5306', 34, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 4::int), (3, 3::int), (4, 7::int), (5, 7::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000649', '용방초등학교', '전남권', '구례군', '읍·면 지역', 35.2507472221, 127.4333983899, 'http://yongbang.es.jne.kr', '061-782-1985', 54, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 9::int), (2, 10::int), (3, 4::int), (4, 12::int), (5, 7::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000650', '원촌초등학교', '전남권', '구례군', '읍·면 지역', 35.3172047999, 127.4382525714, 'http://gr-wonchon.es.jne.kr', '061-781-1687', 20, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 2::int), (3, 3::int), (4, 3::int), (5, 5::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000652', '중동초등학교', '전남권', '구례군', '읍·면 지역', 35.3189742655, 127.4654644306, 'http://gr-jungdong.es.jne.kr', '061-783-1653', 38, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 6::int), (3, 5::int), (4, 8::int), (5, 7::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000653', '청천초등학교', '전남권', '구례군', '읍·면 지역', 35.2212347214, 127.4871940929, 'http://chengchen.es.jne.kr', '061-783-2242', 48, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 3::int), (4, 16::int), (5, 6::int), (6, 13::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000654', '토지초등학교', '전남권', '구례군', '읍·면 지역', 35.1972824693, 127.5272224463, 'http://toji.es.jne.kr', '061-781-5949', 43, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 6::int), (3, 7::int), (4, 9::int), (5, 6::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000690', '공산초등학교', '전남권', '나주시', '읍·면 지역', 34.9414270578, 126.6129493321, 'http://nj-gongsan.es.jne.kr', '061-335-3883', 32, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 5::int), (3, 5::int), (4, 8::int), (5, 4::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000695', '나주북초등학교', '전남권', '나주시', '동 지역', 35.0479169825, 126.7274687416, 'http://najubuk.es.jne.kr', '061-333-5936', 57, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 13::int), (2, 10::int), (3, 5::int), (4, 2::int), (5, 15::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '나주초·나주중앙초·빛가람초 등 6개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000705', '노안초등학교', '전남권', '나주시', '읍·면 지역', 35.0802028557, 126.7174841564, 'http://najunoan.es.jne.kr/', '061-335-9003', 25, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 5::int), (3, 5::int), (4, 5::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000708', '다도초등학교', '전남권', '나주시', '읍·면 지역', 34.9575641744, 126.8264461153, 'http://najudado.es.jne.kr', '061-337-3009', 38, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 5::int), (3, 4::int), (4, 4::int), (5, 2::int), (6, 13::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000711', '다시초등학교', '전남권', '나주시', '읍·면 지역', 35.0176697738, 126.6400388882, 'http://najudasi.es.jne.kr', '061-335-4214', 35, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 6::int), (3, 2::int), (4, 8::int), (5, 6::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000715', '동강초등학교', '전남권', '나주시', '읍·면 지역', 34.9384491474, 126.5645388367, 'http://donggang.es.jne.kr', '061-335-2052', 21, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 1::int), (4, 5::int), (5, 7::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000718', '문평초등학교', '전남권', '나주시', '읍·면 지역', 35.0586996433, 126.6039866132, 'http://munpyeong.es.jne.kr', '061-336-5014', 9, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 2::int), (3, 0::int), (4, 0::int), (5, 0::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000719', '반남초등학교', '전남권', '나주시', '읍·면 지역', 34.9113903517, 126.6590705836, 'https://bannam.es.jne.kr', '061-335-4360', 13, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 0::int), (3, 0::int), (4, 3::int), (5, 3::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 신북초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000722', '봉황초등학교', '전남권', '나주시', '읍·면 지역', 34.9571900902, 126.7883545305, 'http://bonghwang.es.jne.kr', '061-337-4405', 48, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 11::int), (2, 8::int), (3, 6::int), (4, 7::int), (5, 7::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 세지초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000731', '세지초등학교', '전남권', '나주시', '읍·면 지역', 34.9191413057, 126.7472170089, 'http://najuseji.es.jne.kr', '061-331-2958', 28, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 5::int), (3, 3::int), (4, 4::int), (5, 2::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 봉황초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000732', '양산초등학교', '전남권', '나주시', '읍·면 지역', 34.9697084116, 126.7052756376, 'http://najuyangsan.es.jne.kr', '061-337-2088', 41, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 4::int), (3, 7::int), (4, 5::int), (5, 7::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000736', '왕곡초등학교', '전남권', '나주시', '읍·면 지역', 34.9630143559, 126.6551516398, 'http://njwanggok.es.jne.kr', '061-335-6552', 31, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 1::int), (3, 9::int), (4, 5::int), (5, 5::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '남평초·나주초·나주중앙초 등 8개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000786', '가사문학초등학교', '전남권', '담양군', '읍·면 지역', 35.178305321, 127.0269009554, 'http://dy-nammyeon.es.jne.kr', '061-382-1024', 30, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 3::int), (3, 4::int), (4, 3::int), (5, 3::int), (6, 12::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '담양남초(여기서 약 16km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 광주동초충효분교와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000783', '고서초등학교', '전남권', '담양군', '읍·면 지역', 35.2246818641, 126.9735846382, 'https://goseo.es.jne.kr', '061-382-3024', 41, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 1::int), (4, 9::int), (5, 13::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '광주동초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000785', '금성초등학교', '전남권', '담양군', '읍·면 지역', 35.344531614, 127.0253058503, 'http://ks.es.jne.kr', '061-382-4024', 42, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 7::int), (3, 7::int), (4, 8::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '담양동초(여기서 약 4.6km)·담양남초(여기서 약 4.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000790', '담주초등학교', '전남권', '담양군', '읍·면 지역', 35.3006332721, 126.976145929, 'http://damju.es.jne.kr', '061-382-2978', 38, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 7::int), (4, 6::int), (5, 8::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '담양동초(여기서 약 2.3km)·담양남초(여기서 약 2.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000791', '만덕초등학교', '전남권', '담양군', '읍·면 지역', 35.249343971, 127.0357014207, 'http://manduk.es.jne.kr/', '061-382-1414', 21, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 4::int), (4, 4::int), (5, 5::int), (6, 1::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '담양남초(여기서 약 8.9km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000793', '무정초등학교', '전남권', '담양군', '읍·면 지역', 35.2908583682, 127.0403720302, 'https://mujeong.es.jne.kr', '061-382-2024', 42, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 5::int), (3, 9::int), (4, 10::int), (5, 8::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '담양동초(여기서 약 6.2km)·담양남초(여기서 약 5.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000795', '봉산초등학교', '전남권', '담양군', '읍·면 지역', 35.2771643458, 126.957159478, 'https://bongsan6.es.jne.kr', '061-382-6080', 41, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 4::int), (3, 6::int), (4, 6::int), (5, 4::int), (6, 15::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000799', '용면초등학교', '전남권', '담양군', '읍·면 지역', 35.3637070789, 126.9916287417, 'http://yongmyeon.es.jne.kr/', '061-382-2514', 25, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 5::int), (3, 5::int), (4, 6::int), (5, 6::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '담양동초(여기서 약 4.8km)·담양남초(여기서 약 5.1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000801', '월산초등학교', '전남권', '담양군', '읍·면 지역', 35.3407205379, 126.9505786899, 'http://wolsan.es.jne.kr', '061-382-0929', 35, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 6::int), (3, 4::int), (4, 7::int), (5, 5::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '담양동초(여기서 약 3.7km)·담양남초(여기서 약 4.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000803', '창평초등학교', '전남권', '담양군', '읍·면 지역', 35.240745329, 127.0187519246, 'https://changpyeong.es.jne.kr/', '061-382-8532', 51, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 4::int), (3, 7::int), (4, 5::int), (5, 11::int), (6, 17::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000846', '목포남초등학교', '전남권', '목포시', '동 지역', 34.7916260103, 126.3909413382, 'http://mokponam.es.jne.kr', '061-244-2903', 42, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 6::int), (3, 4::int), (4, 5::int), (5, 9::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '목포이로초·목포서부초·목포백련초 등 9개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000854', '목포상동초등학교', '전남권', '목포시', '동 지역', 34.8135060108, 126.4117341683, 'http://mokposangdong.es.jne.kr', '061-279-4009', 55, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 8::int), (2, 3::int), (3, 10::int), (4, 8::int), (5, 5::int), (6, 15::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '목포용해초·목포이로초·목포서부초 등 9개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000864', '목포유달초등학교', '전남권', '목포시', '동 지역', 34.7858791737, 126.3789041162, 'http://mokpoyudal.es.jne.kr', '061-245-0656', 41, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 5::int), (3, 8::int), (4, 11::int), (5, 7::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '목포이로초·목포서부초·목포백련초 등 9개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000869', '목포중앙초등학교', '전남권', '목포시', '동 지역', 34.7959134907, 126.3860057544, 'http://mokpojungang.es.jne.kr', '061-244-3571', 48, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 2::int), (3, 6::int), (4, 8::int), (5, 14::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '목포이로초·목포서부초·목포백련초 등 9개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000934', '망운초등학교', '전남권', '무안군', '읍·면 지역', 35.0159347035, 126.3935152904, 'http://mangun.es.jne.kr', '061-452-1055', 29, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 5::int), (3, 6::int), (4, 2::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안초(여기서 약 8.1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000938', '몽탄초등학교', '전남권', '무안군', '읍·면 지역', 34.9287548592, 126.5014995709, 'http://mongtan.es.jne.kr', '061-452-3015', 17, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 0::int), (4, 3::int), (5, 6::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안초·무안사랑초·무안희망초 등 7개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 일로초·일로동초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000942', '삼향북초등학교', '전남권', '무안군', '읍·면 지역', 34.8796601871, 126.4198605855, 'http://sambuk.es.jne.kr', '061-282-4539', 28, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 4::int), (3, 6::int), (4, 8::int), (5, 3::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안사랑초·무안희망초·남악초 등 6개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000946', '운남초등학교', '전남권', '무안군', '읍·면 지역', 34.9591549673, 126.337466243, 'http://unnam.es.jne.kr', '061-452-4047', 27, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 4::int), (4, 7::int), (5, 4::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000948', '일로동초등학교', '전남권', '무안군', '읍·면 지역', 34.8726394552, 126.5089083751, 'http://illodong.es.jne.kr', '061-281-0307', 20, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 4::int), (4, 2::int), (5, 3::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안사랑초·무안희망초·남악초 등 6개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 일로초·몽탄초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003272', '일로초등학교청망분교장', '전남권', '무안군', '읍·면 지역', 34.7928490595, 126.5029963366, 'http://illo.es.jne.kr', '061-282-0428', 12, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 1::int), (3, 0::int), (4, 2::int), (5, 3::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안사랑초·무안희망초·무안행복초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000953', '청계남초등학교', '전남권', '무안군', '읍·면 지역', 34.884357446, 126.4373427258, 'http://cheonggyenam.es.jne.kr', '061-452-0065', 31, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 3::int), (4, 7::int), (5, 7::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안사랑초·무안희망초·남악초 등 6개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000954', '청계북초등학교', '전남권', '무안군', '읍·면 지역', 34.9572237343, 126.4464798066, 'http://cheonggyebuk.es.jne.kr', '061-454-2705', 32, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 3::int), (3, 7::int), (4, 4::int), (5, 6::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안초(여기서 약 4.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000958', '해제남초등학교', '전남권', '무안군', '읍·면 지역', 35.0820516275, 126.2949254871, 'http://haejenam.es.jne.kr/', '061-452-6269', 5, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 2::int), (5, 0::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안초(여기서 약 19.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000963', '해제초등학교', '전남권', '무안군', '읍·면 지역', 35.1147535129, 126.2963507091, 'http://haeje.es.jne.kr', '061-452-6544', 53, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 3::int), (3, 9::int), (4, 14::int), (5, 7::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000966', '현경북초등학교', '전남권', '무안군', '읍·면 지역', 35.0597344935, 126.3606879221, 'http://hyeongyeongbuk.es.jne.kr', '061-452-2214', 26, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 4::int), (3, 5::int), (4, 6::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안초(여기서 약 13km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140000967', '현경초등학교', '전남권', '무안군', '읍·면 지역', 35.0195975117, 126.4139959577, 'http://hyeongyeong.es.jne.kr', '061-452-2038', 58, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 11::int), (2, 7::int), (3, 8::int), (4, 11::int), (5, 8::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '무안초(여기서 약 6.5km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001015', '겸백초등학교', '전남권', '보성군', '읍·면 지역', 34.8313376506, 127.1507032616, 'http://gyeombaek.es.jne.kr/', '061-853-6056', 8, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 0::int), (4, 4::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001017', '낙성초등학교', '전남권', '보성군', '읍·면 지역', 34.8765937349, 127.3142066799, 'http://nakseong.es.jne.kr', '061-857-0933', 35, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 4::int), (3, 5::int), (4, 8::int), (5, 6::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '벌교중앙초·벌교초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001018', '노동초등학교', '전남권', '보성군', '읍·면 지역', 34.8240260461, 127.048800228, 'https://nodong.es.jne.kr', '061-852-0041', 12, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 1::int), (5, 1::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '보성남초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001020', '득량남초등학교', '전남권', '보성군', '읍·면 지역', 34.7523637477, 127.1866311991, 'http://deukryangnam.es.jne.kr', '061-853-2050', 8, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 4::int), (4, 1::int), (5, 0::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001022', '문덕초등학교', '전남권', '보성군', '읍·면 지역', 34.9200680894, 127.1748231725, 'http://bsmundeok.es.jne.kr', '061-852-1067', 17, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 3::int), (4, 0::int), (5, 4::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001024', '미력초등학교', '전남권', '보성군', '읍·면 지역', 34.7998835756, 127.0861458956, 'http://miryeok.es.jne.kr/', '061-853-4610', 19, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 4::int), (4, 0::int), (5, 4::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001030', '벌교중앙초등학교', '전남권', '보성군', '읍·면 지역', 34.8376246727, 127.343135166, 'http://beoljung.es.jne.kr', '061-857-0440', 24, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 1::int), (3, 6::int), (4, 2::int), (5, 3::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '동강초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역). 낙성초·벌교초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001038', '복내초등학교', '전남권', '보성군', '읍·면 지역', 34.8985507557, 127.1278633218, 'http://boknae.es.jne.kr', '061-853-3246', 14, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 2::int), (4, 2::int), (5, 4::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001041', '예당초등학교', '전남권', '보성군', '읍·면 지역', 34.7786059123, 127.1957361372, 'http://yedang.es.jne.kr', '061-853-7017', 20, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 1::int), (3, 5::int), (4, 3::int), (5, 1::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001044', '율어초등학교', '전남권', '보성군', '읍·면 지역', 34.8728106864, 127.1862511028, 'http://yuleo.es.jne.kr', '061-852-7005', 7, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 2::int), (4, 0::int), (5, 2::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001048', '조성남초등학교', '전남권', '보성군', '읍·면 지역', 34.7900849309, 127.2157543184, 'https://joseongnam.es.jne.kr', '061-853-7180', 18, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 3::int), (3, 1::int), (4, 4::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001050', '조성초등학교', '전남권', '보성군', '읍·면 지역', 34.8098860188, 127.2484707257, 'http://joseong.es.jne.kr', '061-857-9022', 22, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 0::int), (3, 6::int), (4, 5::int), (5, 6::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001053', '회천초등학교', '전남권', '보성군', '읍·면 지역', 34.6732847325, 127.0854341405, 'http://hoecheon.es.jne.kr', '061-852-8022', 28, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 2::int), (3, 6::int), (4, 6::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001108', '낙안초등학교', '전남권', '순천시', '읍·면 지역', 34.908995805, 127.3423726357, 'http://nagan.es.jne.kr', '061-754-2524', 45, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 4::int), (3, 7::int), (4, 7::int), (5, 9::int), (6, 14::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천북초·순천중앙초·순천조례초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001113', '별량초등학교', '전남권', '순천시', '읍·면 지역', 34.8755014709, 127.4522624815, 'http://byeollyang.es.jne.kr', '061-742-5501', 45, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 10::int), (2, 4::int), (3, 6::int), (4, 5::int), (5, 7::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천북초·순천중앙초·순천조례초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 상사초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001117', '상사초등학교', '전남권', '순천시', '읍·면 지역', 34.9443219413, 127.4460413123, 'http://sangsa.es.jne.kr', '061-745-0966', 51, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 9::int), (2, 3::int), (3, 8::int), (4, 9::int), (5, 16::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천중앙초·순천조례초·순천성동초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 별량초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001145', '승주초등학교', '전남권', '순천시', '읍·면 지역', 35.017070795, 127.3802148996, 'http://seungju.es.jne.kr', '061-754-5002', 36, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 5::int), (3, 4::int), (4, 10::int), (5, 6::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천중앙초·순천조례초·순천성동초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001148', '외서초등학교', '전남권', '순천시', '읍·면 지역', 34.9161008574, 127.2732154247, 'http://sc-oeseo.es.jne.kr/user/indexMain.action?siteId=sc-oeseo_es', '061-755-4014', 32, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 2::int), (3, 5::int), (4, 7::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천북초·순천중앙초·순천조례초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001120', '외서초등학교송광분교장', '전남권', '순천시', '읍·면 지역', 34.961688574, 127.2671518987, null, '061-754-3507', 2, 1, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 0::int), (5, 2::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천북초·순천중앙초·순천조례초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001150', '월등초등학교', '전남권', '순천시', '읍·면 지역', 35.0925552361, 127.3778320674, 'http://woldeung.es.jne.kr', '061-754-1104', 19, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 0::int), (3, 5::int), (4, 4::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천중앙초·순천조례초·순천성동초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001151', '주암초등학교', '전남권', '순천시', '읍·면 지역', 35.0762237346, 127.2400652805, 'http://juam.es.jne.kr', '061-754-9611', 15, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 2::int), (3, 3::int), (4, 2::int), (5, 4::int), (6, 1::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천중앙초·순천조례초·순천성동초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001153', '창촌초등학교', '전남권', '순천시', '읍·면 지역', 35.0605882916, 127.278168551, 'http://changchoncho.es.jne.kr', '061-754-4544', 11, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 0::int), (4, 1::int), (5, 2::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천중앙초·순천조례초·순천성동초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001157', '해룡초등학교', '전남권', '순천시', '읍·면 지역', 34.913696997, 127.5352249674, 'http://hrong.es.jne.kr', '061-724-2541', 56, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 3::int), (3, 6::int), (4, 11::int), (5, 12::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천중앙초·순천조례초·순천성동초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 세풍초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001162', '황전초등학교', '전남권', '순천시', '읍·면 지역', 35.1001325249, 127.4301781199, 'https://hwangjeon.es.jne.kr', '061-754-0014', 39, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 8::int), (2, 7::int), (3, 5::int), (4, 4::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '순천중앙초·순천조례초·순천성동초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001241', '가거도초등학교', '전남권', '신안군', '읍·면 지역', 34.053109262, 125.1301027132, 'http://gageodo.es.jne.kr/', '061-246-5064', 6, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 3::int), (4, 0::int), (5, 0::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001248', '도초초등학교', '전남권', '신안군', '읍·면 지역', 34.6903940297, 125.9633585922, 'http://docho.es.jne.kr', '061-275-2177', 48, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 3::int), (3, 7::int), (4, 6::int), (5, 14::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001251', '비금동초등학교', '전남권', '신안군', '읍·면 지역', 34.7846595563, 125.9798137351, 'http://bidong.es.jne.kr', '061-275-6044', 16, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 2::int), (3, 3::int), (4, 3::int), (5, 0::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001253', '비금초등학교', '전남권', '신안군', '읍·면 지역', 34.7605830679, 125.9209392339, 'http://sa-bigeum.es.jne.kr', '061-275-5262', 43, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 8::int), (2, 7::int), (3, 7::int), (4, 7::int), (5, 3::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001257', '신의초등학교', '전남권', '신안군', '읍·면 지역', 34.5830501482, 126.0960322417, 'http://sinui.es.jne.kr', '061-271-6764', 21, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 4::int), (3, 4::int), (4, 3::int), (5, 7::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001263', '안좌초등학교', '전남권', '신안군', '읍·면 지역', 34.7549644494, 126.1242489946, 'http://anjwa.es.jne.kr', '061-261-4010', 41, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 6::int), (3, 6::int), (4, 5::int), (5, 10::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001271', '암태초등학교', '전남권', '신안군', '읍·면 지역', 34.8293268591, 126.1077083516, 'http://amtae.es.jne.kr/', '061-271-1540', 42, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 8::int), (3, 7::int), (4, 6::int), (5, 8::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001274', '압해동초등학교', '전남권', '신안군', '읍·면 지역', 34.8412009361, 126.3542656647, 'https://aphaedong.es.jne.kr/', '061-271-0704', 16, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 0::int), (3, 2::int), (4, 3::int), (5, 1::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001276', '압해서초등학교', '전남권', '신안군', '읍·면 지역', 34.8625613574, 126.2733313603, 'http://ahseo.es.jne.kr/', '061-271-9705', 11, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 1::int), (3, 0::int), (4, 1::int), (5, 3::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001277', '압해초등학교', '전남권', '신안군', '읍·면 지역', 34.867490456, 126.3086389077, 'http://aphae.es.jne.kr', '061-271-0430', 50, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 5::int), (3, 5::int), (4, 10::int), (5, 6::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001282', '임자남초등학교', '전남권', '신안군', '읍·면 지역', 35.0834865758, 126.077365749, 'http://imjanam.es.jne.kr', '061-262-7500', 28, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 2::int), (3, 4::int), (4, 8::int), (5, 3::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001284', '임자초등학교', '전남권', '신안군', '읍·면 지역', 35.0901946781, 126.1016651912, 'http://imja.es.jne.kr', '061-275-6082', 43, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 8::int), (3, 3::int), (4, 9::int), (5, 8::int), (6, 12::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001288', '자은초등학교', '전남권', '신안군', '읍·면 지역', 34.8909486513, 126.0483946355, 'http://sa-jaeun.es.jne.kr', '061-271-8040', 33, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 5::int), (3, 2::int), (4, 5::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001291', '장산초등학교', '전남권', '신안군', '읍·면 지역', 34.6381378286, 126.1441806632, 'http://jangsan.es.jne.kr', '061-271-2546', 19, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 4::int), (3, 0::int), (4, 3::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001295', '증도초등학교', '전남권', '신안군', '읍·면 지역', 35.0021620438, 126.136341059, 'http://jeungdo.es.jne.kr/community/index.action?siteId=jeungdo_es&communityId=byungpung1', '061-271-7506', 18, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 3::int), (4, 2::int), (5, 6::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001310', '팔금초등학교', '전남권', '신안군', '읍·면 지역', 34.7859380325, 126.1443218232, 'http://palgeum.es.jne.kr', '061-271-1020', 10, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 0::int), (4, 2::int), (5, 2::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001314', '하의초등학교', '전남권', '신안군', '읍·면 지역', 34.6003660333, 126.0359672777, 'http://haui.es.jne.kr', '061-275-4021', 20, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 3::int), (3, 3::int), (4, 6::int), (5, 0::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001317', '흑산초등학교', '전남권', '신안군', '읍·면 지역', 34.6846026824, 125.4273048083, 'http://heuksan.es.jne.kr/', '061-275-9058', 10, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 0::int), (4, 3::int), (5, 0::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003946', '흑산초등학교홍도분교장', '전남권', '신안군', '읍·면 지역', 34.6854859784, 125.1923471891, 'http://heuksan.es.jne.kr/', '061-246-3724', 5, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 0::int), (3, 0::int), (4, 2::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003479', '흑산초등학교흑산동분교장', '전남권', '신안군', '읍·면 지역', 34.7314405904, 125.4647901735, 'http://heuksan.es.jne.kr/', '061-246-3702', 2, 1, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 2::int), (4, 0::int), (5, 0::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001388', '거문초등학교', '전남권', '여수시', '읍·면 지역', 34.05593733, 127.2964321203, 'http://ys-geomun.es.jne.kr', '061-666-8026', 31, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 2::int), (3, 4::int), (4, 6::int), (5, 8::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·도원초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001392', '경호초등학교', '전남권', '여수시', '동 지역', 34.7167961209, 127.7278407853, 'https://gyeongho.jge.es.kr', '061-665-1220', 37, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 2::int), (3, 8::int), (4, 4::int), (5, 6::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·도원초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001395', '나진초등학교', '전남권', '여수시', '읍·면 지역', 34.7090675631, 127.6120943216, 'http://najin.es.jne.kr/', '061-682-6019', 50, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 15::int), (2, 6::int), (3, 3::int), (4, 9::int), (5, 10::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·여수종고초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001399', '돌산초등학교', '전남권', '여수시', '읍·면 지역', 34.6172869443, 127.7298277179, 'http://dolsan.es.jne.kr', '061-644-1392', 23, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 0::int), (3, 6::int), (4, 2::int), (5, 5::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·도원초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003461', '돌산초등학교두라분교장', '전남권', '여수시', '읍·면 지역', 34.5686229456, 127.7349467058, 'http://dolsan.es.jne.kr', '061-666-9991', 3, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 0::int), (3, 0::int), (4, 0::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수부영초·여수종고초·쌍봉초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001405', '백초초등학교', '전남권', '여수시', '읍·면 지역', 34.7295646346, 127.7443649424, 'http://baekcho.es.jne.kr', '061-644-7005', 35, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 9::int), (3, 3::int), (4, 5::int), (5, 9::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·도원초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001407', '봉덕초등학교', '전남권', '여수시', '읍·면 지역', 34.6421080217, 127.7782614973, 'http://bongdeok.es.jne.kr', '061-644-6721', 22, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 5::int), (3, 2::int), (4, 5::int), (5, 3::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·도원초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001408', '상암초등학교', '전남권', '여수시', '동 지역', 34.8262369251, 127.7312770953, 'http://ys-sangam.es.jne.kr', '061-685-4705', 43, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 3::int), (3, 3::int), (4, 6::int), (5, 5::int), (6, 12::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·도원초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001403', '상암초등학교묘도분교장', '전남권', '여수시', '동 지역', 34.8755924896, 127.7094364326, 'http://myodo.es.kr/', '061-685-3443', 11, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 0::int), (4, 3::int), (5, 2::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수부영초·여수종고초·쌍봉초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001410', '소라초등학교', '전남권', '여수시', '읍·면 지역', 34.796190092, 127.6311124583, 'http://sora.es.jne.kr', '061-685-8118', 58, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 11::int), (3, 8::int), (4, 6::int), (5, 13::int), (6, 15::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·여수종고초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003675', '소라초등학교사곡분교장', '전남권', '여수시', '읍·면 지역', 34.787394425, 127.5830063607, 'http://sora.es.jne.kr', '061-686-1332', 7, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 0::int), (3, 0::int), (4, 4::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·여수종고초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003453', '소라초등학교소라남분교장', '전남권', '여수시', '읍·면 지역', 34.7613291177, 127.6077918764, 'https://www.sola.es.kr', '061-686-1678', 15, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 3::int), (4, 3::int), (5, 3::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·여수종고초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140004138', '신풍초등학교', '전남권', '여수시', '읍·면 지역', 34.8437315781, 127.6094860032, 'http://ys-shinpung.es.jne.kr', '061-685-4544', 19, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 3::int), (3, 2::int), (4, 3::int), (5, 3::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·여수종고초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001421', '안일초등학교', '전남권', '여수시', '읍·면 지역', 34.6402166047, 127.6271931112, 'http://ys-anil.es.jne.kr', '061-686-2971', 15, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 5::int), (4, 5::int), (5, 1::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수부영초·여수종고초·쌍봉초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003455', '안일초등학교백야분교장', '전남권', '여수시', '읍·면 지역', 34.6217774894, 127.6389442309, 'https://ys-anil.es.kr', '061-685-4246', 5, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 0::int), (3, 0::int), (4, 0::int), (5, 4::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수부영초·여수종고초·쌍봉초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140004140', '여남초등학교', '전남권', '여수시', '읍·면 지역', 34.5121232963, 127.7663615722, 'http://ys-yeonam.es.jne.kr/', '061-665-9625', 27, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 5::int), (3, 6::int), (4, 3::int), (5, 4::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수부영초·여수종고초·쌍봉초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001429', '여수남산초등학교', '전남권', '여수시', '동 지역', 34.7373747158, 127.7300041243, 'http://yeosunamsan.es.jne.kr', '061-641-3239', 23, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 5::int), (3, 0::int), (4, 6::int), (5, 3::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·도원초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001434', '여수봉산초등학교', '전남권', '여수시', '동 지역', 34.7352386484, 127.7272512322, 'http://yeosubs.es.jne.kr', '061-643-9021', 27, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 3::int), (3, 2::int), (4, 3::int), (5, 3::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·도원초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001436', '여수북초등학교', '전남권', '여수시', '동 지역', 34.7777266969, 127.7427871362, 'http://ysbuk.es.jne.kr', '061-651-9393', 15, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 0::int), (3, 3::int), (4, 3::int), (5, 2::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001462', '화양초등학교', '전남권', '여수시', '읍·면 지역', 34.6863969112, 127.5950215561, 'http://ys-hwayang.es.jne.kr', '061-686-6517', 24, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 3::int), (4, 3::int), (5, 5::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수한려초·여수부영초·여수종고초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001463', '화정초등학교', '전남권', '여수시', '읍·면 지역', 34.5707645714, 127.6598735374, 'https://hwajeong.es.jne.kr', '061-666-8655', 8, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 3::int), (5, 2::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '여수부영초·여수종고초·쌍봉초 등 22개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001665', '군남초등학교', '전남권', '영광군', '읍·면 지역', 35.2360728129, 126.4581616261, 'http://gunnam.es.jne.kr/', '061-352-4313', 41, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 5::int), (3, 6::int), (4, 11::int), (5, 6::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광중앙초(여기서 약 6.5km)·영광초(여기서 약 6.9km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001667', '군서초등학교', '전남권', '영광군', '읍·면 지역', 35.2573764028, 126.4777687353, 'http://gunseo.es.jne.kr', '061-353-4506', 31, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 6::int), (3, 2::int), (4, 3::int), (5, 7::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광중앙초(여기서 약 3.6km)·영광초(여기서 약 4.1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001670', '대마초등학교', '전남권', '영광군', '읍·면 지역', 35.303053233, 126.581913652, 'http://daema.es.jne.kr/', '061-352-4004', 30, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 3::int), (3, 3::int), (4, 5::int), (5, 9::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광중앙초(여기서 약 7.4km)·영광초(여기서 약 6.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 대산초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001676', '백수서초등학교', '전남권', '영광군', '읍·면 지역', 35.2823575294, 126.3963860309, 'http://beaksu.es.jne.kr', '061-352-7042', 7, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 0::int), (3, 4::int), (4, 0::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광중앙초(여기서 약 10km)·영광초(여기서 약 10.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 백수초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001678', '백수초등학교', '전남권', '영광군', '읍·면 지역', 35.2824503434, 126.4212800948, null, '061-353-7633', 35, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 7::int), (4, 3::int), (5, 13::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광중앙초·영광초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 백수서초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001681', '법성포초등학교', '전남권', '영광군', '읍·면 지역', 35.3604889472, 126.4543257536, 'http://beobseongpo.es.jne.kr', '061-356-2489', 55, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 6::int), (3, 2::int), (4, 11::int), (5, 7::int), (6, 19::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광초·영광중앙초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001685', '불갑초등학교', '전남권', '영광군', '읍·면 지역', 35.2115765885, 126.5076139634, 'http://bulgap.es.jne.kr', '061-352-8009', 32, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 6::int), (3, 5::int), (4, 7::int), (5, 6::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광중앙초(여기서 약 7.5km)·영광초(여기서 약 7.5km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001689', '염산초등학교', '전남권', '영광군', '읍·면 지역', 35.2209107956, 126.3671809493, 'http://yeomsan.es.jne.kr', '061-352-9046', 29, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 4::int), (3, 6::int), (4, 3::int), (5, 5::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광중앙초(여기서 약 14.2km)·영광초(여기서 약 14.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001668', '염산초등학교낙월분교장', '전남권', '영광군', '읍·면 지역', 35.2020609407, 126.1365095884, 'http://www.nakwol.es.kr', '061-352-3230', 1, 1, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 0::int), (3, 0::int), (4, 0::int), (5, 0::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001700', '홍농서초등학교', '전남권', '영광군', '읍·면 지역', 35.4184759792, 126.4401983314, 'http://hongnongsu.es.jne.kr', '061-356-3243', 19, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 0::int), (4, 7::int), (5, 3::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영광중앙초(여기서 약 16.6km)·영광초(여기서 약 16.9km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001744', '구림초등학교', '전남권', '영암군', '읍·면 지역', 34.7634855651, 126.6321147454, 'http://gurim.es.jne.kr/', '061-473-4525', 23, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 7::int), (3, 0::int), (4, 3::int), (5, 4::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영암초(여기서 약 6.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001748', '금정초등학교', '전남권', '영암군', '읍·면 지역', 34.8612235411, 126.7536496453, 'http://geumjeong.ms.jne.kr', '061-472-2044', 17, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 5::int), (3, 0::int), (4, 3::int), (5, 4::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영암초(여기서 약 9.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001752', '덕진초등학교', '전남권', '영암군', '읍·면 지역', 34.8214744312, 126.6988134081, 'http://deokjin.es.jne.kr', '061-472-1915', 28, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 2::int), (3, 5::int), (4, 4::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영암초(여기서 약 2.9km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001753', '도포초등학교', '전남권', '영암군', '읍·면 지역', 34.8365596437, 126.6353233738, 'http://dopocho.es.jne.kr', '061-473-8759', 10, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 0::int), (4, 2::int), (5, 2::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영암초(여기서 약 6.5km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 시종초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001757', '독천초등학교', '전남권', '영암군', '읍·면 지역', 34.7279572164, 126.5648413319, 'http://dokcheon.es.jne.kr', '061-472-4024', 45, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 5::int), (3, 8::int), (4, 10::int), (5, 8::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대불초·삼호서초·삼호중앙초 등 4개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 장천초·학산초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001760', '미암초등학교', '전남권', '영암군', '읍·면 지역', 34.6998975791, 126.573929452, 'http://miam.es.jne.kr', '061-472-5045', 4, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 2::int), (5, 0::int), (6, 1::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대불초·삼호서초·삼호중앙초 등 4개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001763', '서창초등학교', '전남권', '영암군', '읍·면 지역', 34.7281595977, 126.5323694961, 'http://ya-seochang.es.jne.kr', '061-472-4209', 35, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 2::int), (3, 8::int), (4, 8::int), (5, 8::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대불초·삼호서초·삼호중앙초 등 4개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001765', '시종초등학교', '전남권', '영암군', '읍·면 지역', 34.8673185152, 126.6073823854, 'http://sijong.es.jne.kr', '061-473-0833', 45, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 8::int), (3, 2::int), (4, 14::int), (5, 7::int), (6, 9::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영암초(여기서 약 10.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 도포초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001769', '신북초등학교', '전남권', '영암군', '읍·면 지역', 34.8911847551, 126.6964850429, 'http://ya-sinbuk.es.jne.kr', '061-472-9025', 38, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 4::int), (3, 7::int), (4, 6::int), (5, 6::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '영암초(여기서 약 10.5km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 반남초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001773', '용당초등학교', '전남권', '영암군', '읍·면 지역', 34.7619267881, 126.3996660401, 'http://ya-yongdang.es.jne.kr/', '061-464-6379', 24, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 6::int), (3, 3::int), (4, 6::int), (5, 4::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대불초(여기서 약 5.6km)·삼호서초(여기서 약 2.6km)·삼호중앙초(여기서 약 6.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001775', '장천초등학교', '전남권', '영암군', '읍·면 지역', 34.7562763474, 126.5845576208, 'https://jangseo.ms.jne.kr', '061-472-7054', 21, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 4::int), (4, 2::int), (5, 5::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대불초·삼호서초·삼호중앙초 등 4개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 학산초·독천초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001777', '학산초등학교', '전남권', '영암군', '읍·면 지역', 34.7202882054, 126.5968732722, 'https://ya-haksan.es.jne.kr', '061-472-4166', 11, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 3::int), (4, 0::int), (5, 0::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대불초·삼호서초·삼호중앙초 등 4개 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 장천초·독천초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001824', '군외초등학교', '전남권', '완도군', '읍·면 지역', 34.37943169, 126.6465888971, 'http://gunoe.es.jne.kr', '061-552-5473', 16, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 1::int), (4, 7::int), (5, 0::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '청해초·완도중앙초·화흥초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역). 청해초·완도중앙초·화흥초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001829', '금당초등학교', '전남권', '완도군', '읍·면 지역', 34.440941812, 127.0612112304, 'http://kumdang.ms.jne.kr', '061-843-2213', 28, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 6::int), (4, 3::int), (5, 4::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001832', '금일동초등학교', '전남권', '완도군', '읍·면 지역', 34.3402825307, 127.0551824393, 'http://geumildong.es.jne.kr', '061-552-9940', 44, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 9::int), (3, 5::int), (4, 7::int), (5, 9::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001840', '넙도초등학교', '전남권', '완도군', '읍·면 지역', 34.1884732643, 126.5041216715, 'http://nepdo.es.jne.kr', '061-553-4200', 3, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 1::int), (3, 0::int), (4, 0::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003962', '넙도초등학교서리분교장', '전남권', '완도군', '읍·면 지역', 34.1849717696, 126.483982786, 'http://nepdo.es.jne.kr', '061-553-4335', 7, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 3::int), (4, 0::int), (5, 4::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001844', '노화북초등학교', '전남권', '완도군', '읍·면 지역', 34.2157526187, 126.5773930379, 'http://nohwabuk.es.jne.kr', '061-553-4904', 45, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 5::int), (3, 10::int), (4, 8::int), (5, 8::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '노화초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001849', '보길동초등학교', '전남권', '완도군', '읍·면 지역', 34.163584144, 126.5920770403, 'http://bogildong.es.jne.kr', '061-553-6202', 58, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 4::int), (3, 11::int), (4, 10::int), (5, 4::int), (6, 18::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001853', '생영초등학교', '전남권', '완도군', '읍·면 지역', 34.3324700576, 126.9966530218, 'http://sangyong.es.jne.kr', '061-553-3600', 16, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 4::int), (3, 2::int), (4, 1::int), (5, 5::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001859', '신지동초등학교', '전남권', '완도군', '읍·면 지역', 34.3273638658, 126.8512076411, 'http://shinjidong.es.jne.kr', '061-552-7012', 14, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 3::int), (4, 3::int), (5, 3::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001860', '신지초등학교', '전남권', '완도군', '읍·면 지역', 34.337411989, 126.8305591625, 'http://shinji.es.jne.kr', '061-552-7011', 28, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 3::int), (3, 7::int), (4, 5::int), (5, 6::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001863', '약산초등학교', '전남권', '완도군', '읍·면 지역', 34.3937416848, 126.8970207253, 'http://yagsan.es.jne.kr/', '061-553-8323', 47, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 6::int), (3, 6::int), (4, 10::int), (5, 13::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001874', '청산초등학교', '전남권', '완도군', '읍·면 지역', 34.1827875412, 126.8585388925, 'https://wd-cheongsan.ms.jne.kr', '061-552-8524', 18, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 0::int), (3, 5::int), (4, 4::int), (5, 2::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003955', '청산초등학교모도분교장', '전남권', '완도군', '읍·면 지역', 34.2007419226, 126.7536385193, null, '061-554-8105', 2, 1, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 0::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001878', '청해초등학교', '전남권', '완도군', '읍·면 지역', 34.3587632262, 126.7279245812, 'http://cheonghae.es.jne.kr/', '061-552-2995', 33, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 3::int), (3, 3::int), (4, 3::int), (5, 6::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '군외초·완도중앙초·화흥초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역). 군외초·완도중앙초·화흥초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001882', '화흥초등학교', '전남권', '완도군', '읍·면 지역', 34.3253014148, 126.7012841922, 'http://hwaheung.es.jne.kr/', '061-552-2972', 33, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 4::int), (3, 2::int), (4, 5::int), (5, 4::int), (6, 12::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '청해초·군외초·완도중앙초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역). 청해초·군외초·완도중앙초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001921', '동화초등학교', '전남권', '장성군', '읍·면 지역', 35.2741302786, 126.7364072673, 'http://donghwa.es.jne.kr', '061-392-1258', 51, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 11::int), (3, 6::int), (4, 13::int), (5, 6::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '사창초(여기서 약 6.6km)·장성중앙초(여기서 약 5.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001922', '북이초등학교', '전남권', '장성군', '읍·면 지역', 35.4337519964, 126.8048497579, 'http://buki.es.jne.kr', '061-392-8223', 38, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 6::int), (3, 7::int), (4, 6::int), (5, 8::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장성중앙초(여기서 약 15.1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 북일초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001924', '북일초등학교', '전남권', '장성군', '읍·면 지역', 35.3848570711, 126.7939438976, 'http://bukil.es.jne.kr/', '061-393-1006', 22, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 3::int), (4, 5::int), (5, 2::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장성중앙초(여기서 약 9.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 북이초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001925', '분향초등학교', '전남권', '장성군', '읍·면 지역', 35.2394985886, 126.8013786744, 'https://bunhyang.es.jne.kr', '061-392-5726', 55, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 6::int), (3, 10::int), (4, 12::int), (5, 10::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001929', '삼서초등학교', '전남권', '장성군', '읍·면 지역', 35.2299289393, 126.6536129096, 'http://samseo.es.jne.kr', '061-394-2023', 50, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 8::int), (2, 5::int), (3, 7::int), (4, 7::int), (5, 11::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001930', '서삼초등학교', '전남권', '장성군', '읍·면 지역', 35.334141128, 126.7680574088, 'http://seosam.es.jne.kr', '061-390-9988', 37, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 7::int), (3, 7::int), (4, 4::int), (5, 11::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장성중앙초(여기서 약 4.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001931', '약수초등학교', '전남권', '장성군', '읍·면 지역', 35.4082387173, 126.8805669536, 'https://js-yaksu.es.jne.kr', '061-392-7448', 25, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 2::int), (3, 2::int), (4, 4::int), (5, 9::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장성중앙초(여기서 약 14.9km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001968', '관산남초등학교', '전남권', '장흥군', '읍·면 지역', 34.5262917497, 126.9546808822, 'https://gwansannam.jge.es.kr/', '061-867-4010', 15, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 0::int), (3, 0::int), (4, 3::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 18km)·대덕초(여기서 약 6.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001970', '관산초등학교', '전남권', '장흥군', '읍·면 지역', 34.5614924991, 126.9400212482, 'http://jh-gwansan.es.jne.kr', '061-867-3114', 35, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 8::int), (2, 3::int), (3, 5::int), (4, 5::int), (5, 5::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 13.9km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 용산초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001974', '대덕초등학교', '전남권', '장흥군', '읍·면 지역', 34.4997087091, 126.8905883615, 'http://jh-daedeok.es.jne.kr', '061-867-2143', 59, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 11::int), (3, 8::int), (4, 7::int), (5, 11::int), (6, 12::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대덕초(여기서 약 0km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001975', '명덕초등학교', '전남권', '장흥군', '읍·면 지역', 34.4794776714, 126.9671857334, 'http://md.es.jne.kr', '061-867-5013', 16, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 4::int), (3, 0::int), (4, 4::int), (5, 5::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대덕초(여기서 약 7.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001977', '부산초등학교', '전남권', '장흥군', '읍·면 지역', 34.7229181293, 126.9012782848, 'http://busan.es.jne.kr/', '061-863-5009', 23, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 3::int), (3, 4::int), (4, 8::int), (5, 3::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 4.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001980', '안양초등학교', '전남권', '장흥군', '읍·면 지역', 34.6518792756, 126.9733618707, 'http://jh-anyang.es.jne.kr', '061-862-6401', 24, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 2::int), (3, 6::int), (4, 1::int), (5, 7::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001981', '용산초등학교', '전남권', '장흥군', '읍·면 지역', 34.6173623643, 126.9145686813, 'https://yongsan.ms.jne.kr/', '061-862-0673', 23, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 4::int), (3, 1::int), (4, 4::int), (5, 6::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 7.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 관산초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001982', '유치초등학교', '전남권', '장흥군', '읍·면 지역', 34.802799458, 126.8357016178, 'https://yuchi.ms.jne.kr', '061-863-1731', 8, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 2::int), (4, 0::int), (5, 2::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 14.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001985', '장동초등학교', '전남권', '장흥군', '읍·면 지역', 34.7467303061, 126.9940416228, 'http://jh-jangdong.es.jne.kr/', '061-862-4742', 7, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 0::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 10.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001988', '장평초등학교', '전남권', '장흥군', '읍·면 지역', 34.7759510897, 126.9713818454, 'http://jangpyungcho.es.jne.kr', '061-862-3007', 26, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 7::int), (4, 2::int), (5, 6::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 11.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001991', '장흥남초등학교', '전남권', '장흥군', '읍·면 지역', 34.6657793607, 126.8897900886, 'http://jangheungnam.es.jne.kr', '061-863-5107', 40, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 3::int), (3, 11::int), (4, 8::int), (5, 8::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 2.5km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001993', '장흥서초등학교', '전남권', '장흥군', '읍·면 지역', 34.6748363424, 126.9017325434, 'http://jangheung-seo.es.jne.kr/', '061-863-6601', 59, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 3::int), (3, 11::int), (4, 6::int), (5, 19::int), (6, 15::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '장흥초(여기서 약 1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140001995', '회진초등학교', '전남권', '장흥군', '읍·면 지역', 34.4805004795, 126.9365435088, 'https://hoejin.es.jne.kr', '061-867-5032', 21, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 4::int), (3, 6::int), (4, 0::int), (5, 5::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '대덕초(여기서 약 4.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002022', '고성초등학교', '전남권', '진도군', '읍·면 지역', 34.4986503791, 126.3217412584, 'http://jn-goseong.es.jne.kr/', '061-543-1014', 41, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 8::int), (2, 2::int), (3, 4::int), (4, 10::int), (5, 4::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '진도초(여기서 약 5.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002027', '군내북초등학교', '전남권', '진도군', '읍·면 지역', 34.5639513374, 126.2884085879, 'http://gunnaebuk.es.jne.kr/', '061-542-1011', 12, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 0::int), (4, 3::int), (5, 2::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '진도초(여기서 약 8.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002029', '금성초등학교', '전남권', '진도군', '읍·면 지역', 34.537717133, 126.2930439354, 'http://jdgs.es.jne.kr/', '061-542-4014', 22, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 0::int), (3, 1::int), (4, 3::int), (5, 3::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '진도초(여기서 약 6.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002036', '석교초등학교', '전남권', '진도군', '읍·면 지역', 34.4053877457, 126.1918492065, 'http://seokkyo.es.jne.kr', '061-543-3165', 38, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 8::int), (2, 0::int), (3, 8::int), (4, 5::int), (5, 8::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '진도초(여기서 약 11.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002040', '오산초등학교', '전남권', '진도군', '읍·면 지역', 34.4919226089, 126.3417858077, 'http://osan21.es.jne.kr', '061-543-1018', 51, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 5::int), (3, 9::int), (4, 7::int), (5, 8::int), (6, 18::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '진도초(여기서 약 7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 의신초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002045', '의신초등학교', '전남권', '진도군', '읍·면 지역', 34.440672711, 126.2781614938, 'http://uisin.es.jne.kr', '061-543-4014', 33, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 6::int), (3, 6::int), (4, 7::int), (5, 7::int), (6, 1::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '진도초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 오산초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003256', '의신초등학교접도분교장', '전남권', '진도군', '읍·면 지역', 34.3859686395, 126.2953416018, 'http://uisin.es.jne.kr', '061-544-4421', 4, 2, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 2::int), (4, 0::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002050', '조도초등학교', '전남권', '진도군', '읍·면 지역', 34.2959377327, 126.0482783835, 'https://jodo.es.jne.kr', '061-542-4909', 32, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 5::int), (3, 5::int), (4, 4::int), (5, 6::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003490', '조도초등학교거차분교장', '전남권', '진도군', '읍·면 지역', 34.2559129663, 125.9153745942, null, '061-544-4873', 1, 1, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 0::int), (5, 1::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002064', '지산초등학교', '전남권', '진도군', '읍·면 지역', 34.4217550039, 126.1667072882, 'http://jisanele.es.jne.kr', '061-542-0014', 40, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 9::int), (3, 6::int), (4, 10::int), (5, 6::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '진도초(여기서 약 11.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002066', '진도서초등학교', '전남권', '진도군', '읍·면 지역', 34.4984141523, 126.2411110884, 'http://jindoseo.es.jne.kr', '061-544-9201', 25, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 4::int), (3, 5::int), (4, 3::int), (5, 2::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '진도초(여기서 약 2.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003492', '진도서초등학교가사도분교장', '전남권', '진도군', '읍·면 지역', 34.4786736464, 126.0479388042, 'http://jindoseo.es.jne.kr', '061-542-5665', 5, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 1::int), (4, 0::int), (5, 2::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002102', '기산초등학교', '전남권', '함평군', '읍·면 지역', 35.0683420939, 126.5168385456, 'http://gisan.es.jne.kr', '061-322-2692', 32, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 6::int), (3, 6::int), (4, 3::int), (5, 5::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초와 학교 구역을 함께 써서, 그 동네에 살면 두 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002103', '나산초등학교', '전남권', '함평군', '읍·면 지역', 35.1166070361, 126.6062691573, 'http://ns.es.jne.kr', '061-323-8008', 32, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 2::int), (3, 8::int), (4, 7::int), (5, 3::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 10.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002125', '대동향교초등학교', '전남권', '함평군', '읍·면 지역', 35.0680199583, 126.5321539434, 'http://ddhyanggyo.es.jne.kr', '061-322-2792', 30, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 5::int), (3, 6::int), (4, 0::int), (5, 8::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 1.9km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002109', '손불서초등학교', '전남권', '함평군', '읍·면 지역', 35.1568499265, 126.4068760892, 'http://sbs.es.jne.kr', '061-324-4249', 21, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 5::int), (3, 2::int), (4, 3::int), (5, 2::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 14.3km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002110', '손불초등학교', '전남권', '함평군', '읍·면 지역', 35.1455411091, 126.4335098651, 'http://sonbul.es.jne.kr', '061-323-4014', 25, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 3::int), (3, 5::int), (4, 5::int), (5, 4::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 11.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002112', '신광초등학교', '전남권', '함평군', '읍·면 지역', 35.1572593208, 126.499152524, 'http://sing.es.jne.kr', '061-322-5006', 7, 3, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 2::int), (4, 0::int), (5, 3::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 10.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002113', '엄다초등학교', '전남권', '함평군', '읍·면 지역', 35.0115505482, 126.5136669289, 'http://eomda.es.jne.kr', '061-322-7005', 34, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 6::int), (3, 6::int), (4, 5::int), (5, 4::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 5.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002116', '월야초등학교', '전남권', '함평군', '읍·면 지역', 35.1769673192, 126.6321321439, 'http://wy.es.jne.kr/', '061-322-2895', 49, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 9::int), (3, 5::int), (4, 10::int), (5, 8::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 16.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002117', '학다리중앙초등학교', '전남권', '함평군', '읍·면 지역', 35.0130211955, 126.5370787111, 'http://hja.es.jne.kr', '061-322-6041', 33, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 5::int), (3, 7::int), (4, 3::int), (5, 6::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 5.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002124', '해보초등학교', '전남권', '함평군', '읍·면 지역', 35.1773574105, 126.6026786642, 'https://haebo.jge.es.kr/', '061-323-5110', 47, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 9::int), (2, 5::int), (3, 8::int), (4, 11::int), (5, 7::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '함평초(여기서 약 15.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역). 함평은 통학차 노선을 맞춰 주고, 통학차가 없으면 같은 방향 아이가 2명 이상일 때 에듀택시를 지원해요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002159', '계곡초등학교', '전남권', '해남군', '읍·면 지역', 34.6463838557, 126.6565486053, 'https://geagog.es.jne.kr', '061-534-9614', 34, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 4::int), (3, 5::int), (4, 4::int), (5, 7::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 9.8km)·해남동초(여기서 약 9.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002162', '마산초등학교', '전남권', '해남군', '읍·면 지역', 34.6189683672, 126.5731091348, 'https://hmasan.es.jne.kr', '061-532-5391', 23, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 6::int), (4, 4::int), (5, 3::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초·해남동초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003926', '마산초등학교용전분교장', '전남권', '해남군', '읍·면 지역', 34.5957918832, 126.5454741146, 'http://hmasan.es.jne.kr', '061-533-8204', 2, 1, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 0::int), (3, 0::int), (4, 0::int), (5, 0::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남동초(여기서 약 6.2km)·해남서초(여기서 약 5.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002166', '북일초등학교', '전남권', '해남군', '읍·면 지역', 34.4673752533, 126.6767205178, 'http://bugil.es.jne.kr', '061-533-0063', 28, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 5::int), (3, 3::int), (4, 8::int), (5, 4::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 13.8km)·해남동초(여기서 약 13.1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002171', '북평초등학교', '전남권', '해남군', '읍·면 지역', 34.4080751751, 126.6314067035, 'http://bukpyeong.es.jne.kr', '061-533-0912', 23, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 5::int), (3, 2::int), (4, 5::int), (5, 5::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 18.6km)·해남동초(여기서 약 18.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002173', '산이서초등학교', '전남권', '해남군', '읍·면 지역', 34.6768201889, 126.4108954524, 'http://saniseo.es.jne.kr', '061-532-4269', 11, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 3::int), (4, 3::int), (5, 2::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 20.6km)·해남동초(여기서 약 21.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002175', '산이초등학교', '전남권', '해남군', '읍·면 지역', 34.6437837329, 126.4467953257, 'http://sani.es.jne.kr', '061-532-4224', 23, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 3::int), (3, 0::int), (4, 8::int), (5, 4::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 15.9km)·해남동초(여기서 약 16.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002178', '삼산초등학교', '전남권', '해남군', '읍·면 지역', 34.9666184058, 127.4882442044, 'http://hsamsan.es.jne.kr/', '061-534-6287', 27, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 5::int), (4, 4::int), (5, 4::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 6.4km)·해남동초(여기서 약 6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140003463', '서정초등학교', '전남권', '해남군', '읍·면 지역', 34.3891446536, 126.5615087783, 'http://seojung.es.jne.kr', '061-533-2143', 24, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 7::int), (3, 5::int), (4, 2::int), (5, 3::int), (6, 5::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남동초(여기서 약 20.5km)·해남서초(여기서 약 20.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002183', '송호초등학교', '전남권', '해남군', '읍·면 지역', 34.3167801732, 126.5185647655, 'http://hn-songho.es.jne.kr', '061-533-2368', 11, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 1::int), (2, 4::int), (3, 0::int), (4, 2::int), (5, 0::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002185', '어란진초등학교', '전남권', '해남군', '읍·면 지역', 34.3518322095, 126.4772801394, 'http://eoranjin.es.jne.kr/', '061-532-7405', 14, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 4::int), (3, 4::int), (4, 1::int), (5, 4::int), (6, 1::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002189', '옥천초등학교', '전남권', '해남군', '읍·면 지역', 34.5678691516, 126.6493853187, 'http://okcheon.es.jne.kr', '061-532-5602', 42, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 6::int), (3, 4::int), (4, 7::int), (5, 13::int), (6, 0::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 4.9km)·해남동초(여기서 약 4.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002190', '우수영초등학교', '전남권', '해남군', '읍·면 지역', 34.6052870804, 126.3123412982, 'http://usuyeong.es.jne.kr', '061-530-2492', 51, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 10::int), (2, 4::int), (3, 6::int), (4, 4::int), (5, 13::int), (6, 10::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002199', '현산초등학교', '전남권', '해남군', '읍·면 지역', 34.459228451, 126.5527583779, 'http://hyeonsan.es.jne.kr', '061-533-7936', 30, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 2::int), (2, 2::int), (3, 6::int), (4, 6::int), (5, 5::int), (6, 6::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 13.3km)·해남동초(여기서 약 13.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002203', '화산초등학교', '전남권', '해남군', '읍·면 지역', 34.4923577983, 126.5165704774, 'https://hwasan.es.jne.kr', '061-532-6881', 26, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 3::int), (3, 1::int), (4, 7::int), (5, 5::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 11.6km)·해남동초(여기서 약 11.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002204', '화원초등학교', '전남권', '해남군', '읍·면 지역', 34.6728269494, 126.3328763283, 'http://wha.es.jne.kr/', '061-532-0131', 38, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 8::int), (3, 7::int), (4, 3::int), (5, 6::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '이 학교 구역 안에 살아야 다닐 수 있어요. 이사 없이 전학 오는 제도(공동통학구역)는 학구도 자료에 없어요.' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002211', '황산초등학교', '전남권', '해남군', '읍·면 지역', 34.5759950517, 126.4284867844, 'http://hoangsan.es.jne.kr', '061-532-2661', 42, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 6::int), (3, 9::int), (4, 6::int), (5, 6::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '해남서초(여기서 약 15.4km)·해남동초(여기서 약 16.1km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002270', '능주초등학교', '전남권', '화순군', '읍·면 지역', 34.9881942219, 126.9567147372, 'http://neungju.es.jne.kr', '061-372-4586', 58, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 6::int), (2, 6::int), (3, 7::int), (4, 10::int), (5, 12::int), (6, 13::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순초(여기서 약 9km)·화순만연초(여기서 약 8.9km)·화순제일초(여기서 약 8.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002271', '도곡중앙초등학교', '전남권', '화순군', '읍·면 지역', 34.9878268965, 126.9111429467, 'http://dogokjung-ang.es.jne.kr/', '061-372-4108', 26, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 4::int), (3, 5::int), (4, 5::int), (5, 4::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순초(여기서 약 10.9km)·화순만연초(여기서 약 11.1km)·화순제일초(여기서 약 10.7km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002272', '도곡초등학교', '전남권', '화순군', '읍·면 지역', 35.013579425, 126.9087354315, 'https://hs-dogok.es.jne.kr', '061-373-6021', 46, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 4::int), (3, 5::int), (4, 14::int), (5, 7::int), (6, 11::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순초(여기서 약 9km)·화순만연초(여기서 약 9.5km)·화순제일초(여기서 약 9.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002273', '동면초등학교', '전남권', '화순군', '읍·면 지역', 35.0316701173, 127.0420238305, 'http://dongmyeon.es.jne.kr', '061-372-8005', 48, 8, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 7::int), (3, 6::int), (4, 3::int), (5, 12::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순제일초(여기서 약 5.1km)·화순초(여기서 약 6.5km)·화순만연초(여기서 약 5.5km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002274', '동복초등학교', '전남권', '화순군', '읍·면 지역', 35.0724491109, 127.1282567709, 'http://dongbok.es.jne.kr', '061-372-2012', 12, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 3::int), (4, 2::int), (5, 3::int), (6, 2::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순초(여기서 약 13.1km)·화순만연초(여기서 약 12.2km)·화순제일초(여기서 약 12.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002277', '사평초등학교', '전남권', '화순군', '읍·면 지역', 35.0090965641, 127.0928371854, 'http://sapyeong.es.jne.kr', '061-373-9226', 34, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 4::int), (2, 4::int), (3, 5::int), (4, 7::int), (5, 7::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순초(여기서 약 11.8km)·화순만연초(여기서 약 10.7km)·화순제일초(여기서 약 10.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002279', '아산초등학교', '전남권', '화순군', '읍·면 지역', 35.1689872283, 127.133128252, 'http://asan.es.jne.kr', '061-372-5092', 17, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 3::int), (4, 3::int), (5, 4::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순제일초(여기서 약 17.8km)·화순초(여기서 약 17.8km)·화순만연초(여기서 약 17.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002285', '이양초등학교', '전남권', '화순군', '읍·면 지역', 34.8834235258, 126.9891093003, 'http://iyang.es.jne.kr', '061-372-2058', 12, 4, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 2::int), (3, 2::int), (4, 5::int), (5, 0::int), (6, 3::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순초(여기서 약 20.2km)·화순만연초(여기서 약 19.8km)·화순제일초(여기서 약 19.2km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002288', '천태초등학교', '전남권', '화순군', '읍·면 지역', 34.9459374879, 126.8931122765, 'http://cheontae.es.jne.kr', '061-373-1588', 23, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 5::int), (2, 2::int), (3, 3::int), (4, 2::int), (5, 3::int), (6, 8::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순초(여기서 약 15.7km)·화순만연초(여기서 약 15.9km)·화순제일초(여기서 약 15.4km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002291', '청풍초등학교', '전남권', '화순군', '읍·면 지역', 34.8757945971, 126.9705728898, 'http://cped.es.jne.kr/', '061-372-9544', 31, 7, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 3::int), (2, 3::int), (3, 5::int), (4, 5::int), (5, 5::int), (6, 7::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순제일초(여기서 약 20.2km)·화순초(여기서 약 21.2km)·화순만연초(여기서 약 20.8km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002293', '한천초등학교', '전남권', '화순군', '읍·면 지역', 34.9792565099, 127.0042448242, 'http://hs-hancheon.es.jne.kr', '061-373-0022', 44, 6, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 7::int), (2, 11::int), (3, 6::int), (4, 10::int), (5, 6::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순초(여기서 약 9.8km)·화순만연초(여기서 약 9.2km)·화순제일초(여기서 약 8.6km)에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;

with ins as (
  insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
  values ('si-S140002282', '화순초등학교이서분교장', '전남권', '화순군', '읍·면 지역', 35.1174908762, 127.0439941885, 'http://hwasun.es.jne.kr/', '061-372-9064', 22, 5, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-01', '학교알리미 공개용 데이터', 'verified_public', '2026-12-01', true)
  on conflict (slug) do update set official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, stats_source = excluded.stats_source, synced_at = excluded.synced_at, last_checked = excluded.last_checked
  returning id
), g as (
  insert into grade_stats (school_id, grade, students)
  select ins.id, v.grade, v.students from ins, (values (1, 0::int), (2, 3::int), (3, 0::int), (4, 5::int), (5, 9::int), (6, 4::int)) as v(grade, students)
  on conflict (school_id, grade) do update set students = excluded.students
)
insert into school_profiles (school_id, catchment_policy) select ins.id, '화순제일초·화순초·화순만연초에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).' from ins
on conflict (school_id) do nothing;


-- ===== supabase/seed-national-schools.sql (0006 포함) =====
-- 자동 생성(scripts/make-national-seed.mjs). 전국 작은학교 1459곳(전남·광주 제외): 학교알리미(schoolinfo.go.kr) 공개용 데이터 · 공공누리 제1유형(출처 표시), 2026년 공시, 학생 60명 이하 초등학교 (2026-12-06 내려받음).
-- 먼저 migrations/0006_national.sql 이 필요합니다(이 파일 맨 위에 같이 들어 있음).

-- 0006: 전국판 — 시도 값 허용 (광주·전남은 기존 '광주권'·'전남권' 그대로)
-- 여러 번 실행해도 같은 결과가 됩니다.
alter table schools drop constraint if exists schools_region_area_check;
alter table schools add constraint schools_region_area_check
  check (region_area in ('광주권', '전남권', '서울', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'));

insert into schools (slug, name, region_area, region_sigungu, type, latitude, longitude, website, official_phone, total_students, total_classes, data_as_of, stats_source, synced_at, source, verification_status, last_checked, is_published)
select v.slug, v.name, v.area, v.sigungu, v.type, v.lat, v.lng, v.web, v.tel, v.st, v.cl, '2026-04-01', '학교알리미 2026년 공시 (학년별·학급별 학생수)', '2026-12-06', '학교알리미 공개용 데이터', 'verified_public', '2026-12-06', true
from (values
('si-S100000566','강동초등학교','강원','강릉시','읍·면 지역',37.7246260083,128.96279549,'https://kangdong.gwe.es.kr','033-645-7268',49,7),
('si-S100000568','경포대초등학교','강원','강릉시','동 지역',37.8048663078,128.9000976659,'http://gpd.gwe.es.kr/main.do','033-610-8924',45,6),
('si-S100000575','금광초등학교','강원','강릉시','읍·면 지역',37.7040170992,128.9137920745,'http://kumkwang.gwe.es.kr','033-647-9420',44,6),
('si-S100000596','사천초등학교','강원','강릉시','읍·면 지역',37.8219105352,128.8505212103,'https://kwsachon.gwe.es.kr','033-660-6508',33,7),
('si-S100000607','성산초등학교','강원','강릉시','읍·면 지역',37.7184943555,128.8333971548,'http://seongsan.gwe.es.kr/main.do','033-640-9407',45,7),
('si-S100000640','숲실초등학교','강원','강릉시','읍·면 지역',37.6773802615,128.9692387522,'https://supsil.gwe.es.kr','033-648-2071',53,6),
('si-S100000611','신영초등학교','강원','강릉시','읍·면 지역',37.9063893864,128.8224395439,'https://sinyoung.gwe.es.kr','033-660-6000',34,6),
('si-S100000612','신왕초등학교','강원','강릉시','읍·면 지역',37.8537231942,128.7878837034,'http://sinwang.gwe.es.kr','033-660-7511',47,6),
('si-S100000622','옥계초등학교','강원','강릉시','읍·면 지역',37.6099782662,129.035035538,'https://okgye.gwe.es.kr/','033-534-0026',40,6),
('si-S100000576','옥계초등학교금진분교장','강원','강릉시','읍·면 지역',37.6348771092,129.0436031606,'http://okgye.gwe.es.kr/','033-534-0107',4,2),
('si-S100000629','왕산초등학교','강원','강릉시','읍·면 지역',37.6735836785,128.8360132352,'http://wangsan.gwe.es.kr/','033-648-6131',30,5),
('si-S100000638','운양초등학교','강원','강릉시','읍·면 지역',37.8371898699,128.8589131692,'https://unyang.gwe.es.kr','033-660-6606',58,6),
('si-S100000641','정동초등학교','강원','강릉시','읍·면 지역',37.6876292976,129.0334336922,'http://jeongdong.gwe.es.kr','033-650-8911',42,6),
('si-S100000720','거성초등학교','강원','고성군','읍·면 지역',38.4523450318,128.4578731473,'https://guesung.gwe.es.kr','033-682-2636',24,6),
('si-S100000721','거진초등학교','강원','고성군','읍·면 지역',38.4384802275,128.4447668322,'http://kujin.gwe.es.kr/main.do','033-682-2656',52,7),
('si-S100000726','공현진초등학교','강원','고성군','읍·면 지역',38.3540113831,128.507345234,'http://gonghyeonjin.gwe.es.kr','033-632-9460',56,6),
('si-S100000727','광산초등학교','강원','고성군','읍·면 지역',38.3751063208,128.413204311,'https://kwangsan.gwe.es.kr','033-681-2521',39,7),
('si-S100000731','대진초등학교','강원','고성군','읍·면 지역',38.4969777379,128.4235786566,'https://daejin.gwe.es.kr/','033-682-0041',37,7),
('si-S100000733','도학초등학교','강원','고성군','읍·면 지역',38.272594389,128.5016655603,'http://tohak.gwe.es.kr','033-639-3003',42,6),
('si-S100000734','동광초등학교','강원','고성군','읍·면 지역',38.2889169645,128.5440710699,'https://donggwangg.gwe.es.kr','033-630-1307',42,6),
('si-S100000742','오호초등학교','강원','고성군','읍·면 지역',38.3134991969,128.5313526899,'http://oho.gwe.es.kr','033-631-7537',33,6),
('si-S100000745','죽왕초등학교','강원','고성군','읍·면 지역',38.3303936419,128.5228568674,'http://jw.gwe.es.kr','033-632-8908',42,6),
('si-S100000782','망상초등학교','강원','동해시','동 지역',37.590701921,129.0897693257,'https://mangsang.gwe.es.kr','033-530-3500',28,7),
('si-S100000787','삼화초등학교','강원','동해시','동 지역',37.4850195965,129.067593674,'http://samhwa.gwe.es.kr','033-530-6907',45,6),
('si-S100000791','송정초등학교','강원','동해시','동 지역',37.4945678322,129.1226783224,'https://tonghae-songjeong.gwe.es.kr','033-521-6533',43,7),
('si-S100000792','창호초등학교','강원','동해시','동 지역',37.5586610888,129.1077893412,'http://chang-ho.gwe.es.kr','033-535-7714',49,7),
('si-S100000888','맹방초등학교','강원','삼척시','읍·면 지역',37.3988005437,129.2135985259,'http://m-bang.gwe.es.kr','033-572-3245',43,6),
('si-S100000891','미로초등학교','강원','삼척시','읍·면 지역',37.4149075669,129.1150331112,'http://miro.gwe.es.kr/','033-570-0801',26,6),
('si-S100000897','삼척남초등학교','강원','삼척시','동 지역',37.4237413342,129.1879606773,'http://samcheoknam.gwe.es.kr','033-572-8765',59,7),
('si-S100000908','신동초등학교','강원','삼척시','읍·면 지역',37.3511005309,129.0817795549,'http://sindong-e.gwe.es.kr','033-541-1509',4,1),
('si-S100000919','오저초등학교','강원','삼척시','읍·면 지역',37.146696582,129.2066492434,'http://ojeo.gwe.es.kr','033-572-7005',15,4),
('si-S100000925','임원초등학교','강원','삼척시','읍·면 지역',37.2361144617,129.3418173863,'https://imwon.gwe.es.kr','033-570-2807',18,4),
('si-S100000928','장원초등학교','강원','삼척시','읍·면 지역',37.2280550226,129.0553761006,'http://scjangwon.gwe.es.kr/main.do','033-541-1060',33,7),
('si-S100000930','장호초등학교','강원','삼척시','읍·면 지역',37.2885845806,129.3016174648,'https://jangho.gwe.es.kr','033-572-8704',17,4),
('si-S100000944','하장초등학교','강원','삼척시','읍·면 지역',37.3484052869,128.9443928745,'https://hajang.gwe.es.kr','033-552-0034',8,2),
('si-S100000952','호산초등학교','강원','삼척시','읍·면 지역',37.1780401774,129.3346231348,'https://hosan.gwe.es.kr','033-572-6513',35,7),
('si-S100000959','흥전초등학교','강원','삼척시','읍·면 지역',37.2143103259,129.0433929834,'http://schj.gwe.es.kr/','033-541-8275',15,4),
('si-S100001018','설악초등학교','강원','속초시','동 지역',38.1639312785,128.5404356698,'http://seorak.gwe.es.kr','033-636-7062',50,6),
('si-S100001026','온정초등학교','강원','속초시','동 지역',38.1902778115,128.5544360974,'https://onjeong.gwe.es.kr/','033-635-8726',53,7),
('si-S100001099','도촌초등학교','강원','양구군','읍·면 지역',38.0807310485,128.0218013485,'http://do-chon.gwe.es.kr','033-481-4080',48,7),
('si-S100001101','방산초등학교','강원','양구군','읍·면 지역',38.2099788379,127.944180886,'http://bangsan.gwe.es.kr/main.do','033-481-5006',12,4),
('si-S100001115','용하초등학교','강원','양구군','읍·면 지역',38.1099458753,128.0352611434,'http://yongha.gwe.es.kr','033-481-4052',46,6),
('si-S100001118','원당초등학교','강원','양구군','읍·면 지역',38.1881175282,128.044073504,'http://yg-wondang.gwe.es.kr','033-481-0330',18,6),
('si-S100001120','임당초등학교','강원','양구군','읍·면 지역',38.201443925,128.0423595954,'http://imdang.gwe.es.kr','033-481-8660',26,7),
('si-S100001128','한전초등학교','강원','양구군','읍·면 지역',38.1492525935,128.016308776,'http://hanjon.gwe.es.kr','033-481-2973',28,5),
('si-S100001129','해안초등학교','강원','양구군','읍·면 지역',38.2898372926,128.1379885343,'http://haean.gwe.es.kr','033-481-0608',15,5),
('si-S100001003','강현초등학교','강원','양양군','읍·면 지역',38.1496549937,128.6039489037,'http://kh.gwe.es.kr','033-670-9000',33,7),
('si-S100001006','광정초등학교','강원','양양군','읍·면 지역',38.0186404681,128.725166078,'http://gj.gwe.es.kr','033-672-8676',48,6),
('si-S100001008','남애초등학교','강원','양양군','읍·면 지역',37.9466519681,128.7808558301,'http://namae.gwe.es.kr','033-670-9600',43,6),
('si-S100001013','상평초등학교','강원','양양군','읍·면 지역',38.0733438363,128.5859164645,'http://sangpyeong.gwe.es.kr','033-672-2982',52,6),
('si-S100001004','상평초등학교공수전분교장','강원','양양군','읍·면 지역',38.0417944378,128.5572371538,'https://sangpyeong.gwe.es.kr/main.do?s=gs.sangpyeong','033-673-3368',6,2),
('si-S100001025','상평초등학교오색분교장','강원','양양군','읍·면 지역',38.0743673468,128.4792632094,'http://osek.gwe.es.kr','033-672-2120',7,2),
('si-S100001020','손양초등학교','강원','양양군','읍·면 지역',38.0602939692,128.6429898446,'http://sonyang.gwe.es.kr','033-672-2613',42,6),
('si-S100001021','송포초등학교','강원','양양군','읍·면 지역',38.0895644715,128.6565338763,'http://songpho.gwe.es.kr','033-671-8792',29,6),
('si-S100001029','인구초등학교','강원','양양군','읍·면 지역',37.9680799275,128.7584105389,'http://ingu.gwe.es.kr','033-670-3305',28,5),
('si-S100001035','조산초등학교','강원','양양군','읍·면 지역',38.1137129528,128.6323966755,'http://josan.gwe.es.kr','033-670-9811',36,6),
('si-S100001042','한남초등학교','강원','양양군','읍·면 지역',38.0562980755,128.6075414271,'http://yyhannam.gwe.es.kr','033-670-9900',54,6),
('si-S100001043','현북초등학교','강원','양양군','읍·면 지역',38.0157149273,128.697419166,'http://hyonbuk.gwe.es.kr','033-672-8718',35,6),
('si-S100001047','현성초등학교','강원','양양군','읍·면 지역',37.9519835987,128.6650839996,'http://hyunsung.gwe.es.kr','033-673-8795',15,4),
('si-S100001050','회룡초등학교','강원','양양군','읍·면 지역',38.135397567,128.5770168381,'http://hoe-ryong.gwe.es.kr','033-671-5101',26,5),
('si-S100001160','구래초등학교','강원','영월군','읍·면 지역',37.1422375741,128.8392754905,'https://kurae.gwe.es.kr','033-378-2514',7,2),
('si-S100001174','녹전초등학교','강원','영월군','읍·면 지역',37.1479942751,128.6815044329,'http://nokjeon.gwe.es.kr','033-378-2709',40,6),
('si-S100001183','마차초등학교','강원','영월군','읍·면 지역',37.2574381546,128.4536904082,'https://macha.gwe.es.kr','033-372-3007',40,6),
('si-S100001189','무릉초등학교','강원','영월군','읍·면 지역',37.2897084971,128.2676931662,'http://mreduh.gwe.es.kr/','033-372-8068',46,6),
('si-S100001203','봉래초등학교','강원','영월군','읍·면 지역',37.177134138,128.4754484818,'http://bongraeedu.gwe.es.kr','0333744411',50,7),
('si-S100001211','신천초등학교','강원','영월군','읍·면 지역',37.2361739053,128.3288288445,'http://ywsc.gwe.es.kr/','033-372-3727',57,6),
('si-S100001214','쌍룡초등학교','강원','영월군','읍·면 지역',37.1778992908,128.3192170739,'http://ssy.gwe.es.kr','033-372-5011',32,6),
('si-S100001219','연당초등학교','강원','영월군','읍·면 지역',37.1863620723,128.4019941932,'http://yeondang.gwe.es.kr','033-372-4010',29,7),
('si-S100001233','옥동초등학교','강원','영월군','읍·면 지역',37.1300593506,128.5700188607,'https://okdongedu.gwe.es.kr/','033-372-9051',43,6),
('si-S100001249','주천초등학교','강원','영월군','읍·면 지역',37.2727574232,128.2678643225,'http://jucheon.gwe.es.kr','033-372-7009',47,7),
('si-S100001259','청령포초등학교','강원','영월군','읍·면 지역',37.1807527986,128.4414635237,'https://cheongryeongpo.gwe.es.kr','033-373-0768',43,7),
('si-S100001321','고산초등학교','강원','원주시','읍·면 지역',37.4461263438,127.927956198,'http://gosan731.gwe.es.kr','033-731-8676',35,6),
('si-S100001325','교학초등학교','강원','원주시','읍·면 지역',37.4353563664,128.055273463,'http://gyohak.gwe.es.kr','033-731-8214',19,5),
('si-S100001330','귀래초등학교','강원','원주시','읍·면 지역',37.1691791765,127.8836656933,'https://gwirae.gwe.es.kr','033-762-7220',40,7),
('si-S100001335','금대초등학교','강원','원주시','읍·면 지역',37.2891534416,127.9964197328,'http://gumdae.gwe.es.kr','033-762-7845',45,7),
('si-S100001344','둔둔초등학교','강원','원주시','읍·면 지역',37.4466816891,127.9792764565,'http://dunx2.gwe.es.kr','033-747-7668',42,6),
('si-S100001347','매지초등학교','강원','원주시','읍·면 지역',37.2691625788,127.9066727982,'http://maeji.gwe.es.kr','033-763-5060',40,7),
('si-S100001351','반계초등학교','강원','원주시','읍·면 지역',37.2919310645,127.7908337555,'http://bangue.gwe.es.kr','033-730-9600',36,7),
('si-S100001355','부론초등학교','강원','원주시','읍·면 지역',37.2083016234,127.7487257089,'http://buron.gwe.es.kr','033-731-3002',34,5),
('si-S100001359','비두초등학교','강원','원주시','읍·면 지역',37.2611206729,127.8348137571,'http://bidu.gwe.es.kr','033-732-7508',21,3),
('si-S100001361','산현초등학교','강원','원주시','읍·면 지역',37.4252221494,127.8935169255,'https://sanhyeon.gwe.es.kr','033-732-8798',55,6),
('si-S100001366','소초초등학교','강원','원주시','읍·면 지역',37.4176873559,128.0042789094,'http://socho.gwe.es.kr','033-731-9005',38,6),
('si-S100001370','신림초등학교','강원','원주시','읍·면 지역',37.23150796,128.0785903088,'http://sinlim.gwe.es.kr/','033-762-5031',27,5),
('si-S100001380','장양초등학교','강원','원주시','동 지역',37.3987162362,127.9542403486,'http://jangyang.gwe.es.kr','033-734-4166',54,7),
('si-S100001383','지정초등학교','강원','원주시','읍·면 지역',37.3480826133,127.8457184816,'http://kwjijeong.gwe.es.kr','033-731-6063',51,6),
('si-S100001397','호저초등학교','강원','원주시','읍·면 지역',37.4115408778,127.9259164017,'https://hojeo.gwe.es.kr','033-732-9138',34,7),
('si-S100001399','황둔초등학교','강원','원주시','읍·면 지역',37.261627322,128.1859112979,'https://hwangdun.gwe.es.kr','033-761-2008',13,4),
('si-S100001402','흥양초등학교','강원','원주시','읍·면 지역',37.3807096072,127.9971963733,'http://heungyang.gwe.es.kr','033-732-8066',47,6),
('si-S100001474','귀둔초등학교','강원','인제군','읍·면 지역',38.0172671113,128.3612837008,'http://guidoon.gwe.es.kr','033-463-2047',13,5),
('si-S100001541','기린초등학교진동분교장','강원','인제군','읍·면 지역',38.0183853631,128.4752161572,'http://girin.gwe.es.kr/jin/main.do','033-463-5798',5,2),
('si-S100001492','부평초등학교','강원','인제군','읍·면 지역',37.9704592485,128.0841051241,'http://bupyeong.gwe.es.kr','033-461-6044',40,7),
('si-S100001501','상남초등학교','강원','인제군','읍·면 지역',37.8730286479,128.2613449105,'http://sangnam6706.gwe.es.kr','033-461-6706',45,6),
('si-S100001507','서화초등학교','강원','인제군','읍·면 지역',38.2303166149,128.2086215738,'https://inje-seohwa.gwe.es.kr','033-462-4008',57,6),
('si-S100001513','어론초등학교','강원','인제군','읍·면 지역',37.9331316337,128.0621589346,'http://aron.gwe.es.kr','033-461-6171',36,6),
('si-S100001518','용대초등학교','강원','인제군','읍·면 지역',38.1952617766,128.3296228371,'http://yongdae.gwe.es.kr','033-462-3480',50,6),
('si-S100001527','월학초등학교','강원','인제군','읍·면 지역',38.1710095069,128.2091933343,'http://wolhak.gwe.es.kr','033-462-3412',20,5),
('si-S100001543','하남초등학교','강원','인제군','읍·면 지역',37.9109159912,128.2847151477,'http://injehanam.gwe.es.kr','033-462-5304',35,7),
('si-S100001545','한계초등학교','강원','인제군','읍·면 지역',38.1409112233,128.2574661716,'http://hangye.gwe.es.kr','033-463-9719',42,6),
('si-S100001585','갈래초등학교','강원','정선군','읍·면 지역',37.1949794383,128.8663664015,'https://kallae.gwe.es.kr/','033-591-1341',50,7),
('si-S100001590','고한초등학교','강원','정선군','읍·면 지역',37.2031814346,128.8532871806,'http://gohan.gwe.es.kr','033-804-7506',53,7),
('si-S100001603','남선초등학교','강원','정선군','읍·면 지역',37.2684928553,128.7411451338,'http://jsnamseon.gwe.es.kr/','033-591-1034',29,7),
('si-S100001613','남평초등학교','강원','정선군','읍·면 지역',37.4316767263,128.6636863861,'http://nampyung.gwe.es.kr','033-562-3007',10,3),
('si-S100001631','백전초등학교','강원','정선군','읍·면 지역',37.2744903681,128.8730089258,'http://jsbj.gwe.es.kr/','033-591-8048',32,6),
('si-S100001633','벽탄초등학교','강원','정선군','읍·면 지역',37.3949718869,128.6008219,'https://byeoktan.gwe.es.kr/main.do','033-562-0210',22,4),
('si-S100001637','봉양초등학교','강원','정선군','읍·면 지역',37.3870617659,128.6696029334,'https://bongyang.gwe.es.kr','033-562-8463',48,7),
('si-S100001641','북평초등학교','강원','정선군','읍·면 지역',37.454626621,128.6745282515,'http://pukpyung.gwe.es.kr','033-562-3064',14,3),
('si-S100001654','여량초등학교','강원','정선군','읍·면 지역',37.4715781119,128.7280775023,'http://yeoryang.gwe.es.kr','033-562-4014',27,6),
('si-S100001659','예미초등학교','강원','정선군','읍·면 지역',37.2210614886,128.6454433292,'http://yemi.gwe.es.kr','033-378-0008',30,6),
('si-S100001669','임계초등학교','강원','정선군','읍·면 지역',37.4963909953,128.848363012,'http://imgye.gwe.es.kr','033-562-6026',30,6),
('si-S100001685','정선초등학교가수분교장','강원','정선군','읍·면 지역',37.3148082063,128.6274563851,'http://gse.gwe.es.kr','033-562-4792',3,1),
('si-S100001691','증산초등학교','강원','정선군','읍·면 지역',37.2544038523,128.7812465317,'https://jeungsan.gwe.es.kr','033-591-1068',19,5),
('si-S100001693','함백초등학교','강원','정선군','읍·면 지역',37.2163762003,128.6723509997,'http://hambaek.gwe.es.kr','033-378-6500',15,5),
('si-S100001696','화동초등학교','강원','정선군','읍·면 지역',37.3389394242,128.7874299892,'http://jshwadong.gwe.es.kr','033-562-2036',16,4),
('si-S100001742','근남초등학교','강원','철원군','읍·면 지역',38.2391541259,127.470304479,'http://gnamcw.gwe.es.kr','033-458-1623',36,6),
('si-S100001743','김화초등학교','강원','철원군','읍·면 지역',38.2527927194,127.4140921295,'http://gimhcw.gwe.es.kr','033-458-4235',10,3),
('si-S100001745','내대초등학교','강원','철원군','읍·면 지역',38.206058752,127.2973664115,'http://naedae.gwe.es.kr/','033-452-3644',34,6),
('si-S100001746','도창초등학교','강원','철원군','읍·면 지역',38.2673821918,127.3527121228,'http://dochang.gwe.es.kr','033-458-0624',26,5),
('si-S100001750','묘장초등학교','강원','철원군','읍·면 지역',38.2639799029,127.1651570343,'http://mjcw.gwe.es.kr','033-455-8344',24,5),
('si-S100001751','문혜초등학교','강원','철원군','읍·면 지역',38.1865459663,127.3177619469,'http://mooncw.gwe.es.kr','033-452-3641',28,7),
('si-S100001753','서면초등학교','강원','철원군','읍·면 지역',38.1694623916,127.4165461622,'http://sm.gwe.es.kr','033-458-3179',35,5),
('si-S100001757','오덕초등학교','강원','철원군','읍·면 지역',38.223704763,127.2321702931,'http://odukschool.gwe.es.kr','033-455-6338',19,6),
('si-S100001760','용정초등학교','강원','철원군','읍·면 지역',38.1634272943,127.2412033803,'https://yongjeong.gwe.es.kr','033-455-6342',33,6),
('si-S100001766','장흥초등학교','강원','철원군','읍·면 지역',38.1929834707,127.2664646414,'http://jangh.gwe.es.kr','033-455-6340',40,6),
('si-S100001771','토성초등학교','강원','철원군','읍·면 지역',38.2415754445,127.3448153043,'http://tosung.gwe.es.kr','033-458-0625',16,4),
('si-S100001818','가산초등학교','강원','춘천시','읍·면 지역',37.9082546624,127.7822388527,'https://c-kasan.gwe.es.kr','033-242-1003',33,6),
('si-S100001823','광판초등학교','강원','춘천시','읍·면 지역',37.7309105009,127.6991209751,'http://gwangpan.gwe.es.kr','033-263-3460',18,4),
('si-S100001829','금산초등학교','강원','춘천시','읍·면 지역',37.9037629709,127.7000663799,'http://c-gsan.gwe.es.kr','033-243-2009',48,7),
('si-S100001832','남산초등학교','강원','춘천시','읍·면 지역',37.7931940199,127.6456021614,'https://c-namsan.gwe.es.kr','033-261-0008',38,7),
('si-S100001835','당림초등학교','강원','춘천시','읍·면 지역',37.8379254977,127.6080942626,'http://danglim.gwe.es.kr','033-263-8666',3,2),
('si-S100001858','상천초등학교','강원','춘천시','읍·면 지역',37.933874879,127.7852402468,'http://c-sangchon.gwe.es.kr','033-241-8505',41,7),
('si-S100001862','서상초등학교','강원','춘천시','읍·면 지역',37.929179873,127.7073001674,'http://seosang.gwe.es.kr/','033-244-2177',52,6),
('si-S100001870','송화초등학교','강원','춘천시','읍·면 지역',37.9879297453,127.7080414222,'http://songh.gwe.es.kr/','033-244-1262',37,6),
('si-S100001875','오동초등학교','강원','춘천시','읍·면 지역',37.9515432632,127.7583860668,'http://odong.gwe.es.kr','033-242-1715',50,7),
('si-S100001883','조양초등학교','강원','춘천시','읍·면 지역',37.7512725798,127.7956427374,'http://joyang.gwe.es.kr','033-261-2007',55,6),
('si-S100001888','지촌초등학교','강원','춘천시','읍·면 지역',38.038173721,127.6450769,'http://jichon.gwe.es.kr','033-243-1027',15,3),
('si-S100001885','지촌초등학교지암분교장','강원','춘천시','읍·면 지역',37.9811683736,127.6069934104,'http://jiam.gwe.es.kr/','033-243-1012',2,1),
('si-S100001892','천전초등학교','강원','춘천시','읍·면 지역',37.9275265141,127.7457053689,'https://cheonjeon.gwe.es.kr/main.do','033-243-7404',52,7),
('si-S100001894','추곡초등학교','강원','춘천시','읍·면 지역',38.0244130979,127.8822768908,'http://chugok.gwe.es.kr','033-243-1505',9,3),
('si-S100001970','동점초등학교','강원','태백시','동 지역',37.1004960856,129.0503128493,'https://dongjum.gwe.es.kr','033-582-7975',11,3),
('si-S100001972','미동초등학교','강원','태백시','동 지역',37.2565023942,128.9835169897,'https://midong.gwe.es.kr','033-552-0095',22,6),
('si-S100001977','삼성초등학교','강원','태백시','동 지역',37.0975666935,129.0236596619,'https://samsung.gwe.es.kr','033-581-0053',6,2),
('si-S100001980','철암초등학교','강원','태백시','동 지역',37.1217524413,129.0428848873,'https://cheolam.gwe.es.kr','033-582-8956',20,5),
('si-S100001983','태백초등학교','강원','태백시','동 지역',37.1076516869,129.005095897,'http://tbp.gwe.es.kr','033-581-0073',19,5),
('si-S100001985','태서초등학교','강원','태백시','동 지역',37.1800558575,128.9824118551,'https://taeseo.gwe.es.kr','033-550-9381',40,7),
('si-S100001986','통리초등학교','강원','태백시','동 지역',37.1663191072,129.0359341666,'http://tongri.gwe.es.kr','033-550-0100',26,7),
('si-S100001988','함태초등학교','강원','태백시','동 지역',37.1387716562,128.9768549484,'http://hamtae.gwe.es.kr/','033-552-1342',45,6),
('si-S100002037','거문초등학교','강원','평창군','읍·면 지역',37.6046802476,128.531884522,'http://geomun.gwe.es.kr/','033-335-7716',31,6),
('si-S100002041','계촌초등학교','강원','평창군','읍·면 지역',37.4529710541,128.3041121414,'https://gyechon.gwe.es.kr','033-332-4608',27,6),
('si-S100002062','대관령초등학교','강원','평창군','읍·면 지역',37.6887689226,128.6932296744,'http://daegwallyeong.gwe.es.kr','033-335-5208',48,6),
('si-S100002060','도성초등학교','강원','평창군','읍·면 지역',37.6710758508,128.5997961204,'http://gwdoseong.gwe.es.kr/','033-332-6408',28,6),
('si-S100002067','면온초등학교','강원','평창군','읍·면 지역',37.565130953,128.3496712407,'http://myeonon.gwe.es.kr','033-332-0906',40,6),
('si-S100002071','미탄초등학교','강원','평창군','읍·면 지역',37.3421304779,128.5005534159,'http://mitan.gwe.es.kr','033-333-1024',17,6),
('si-S100002077','방림초등학교','강원','평창군','읍·면 지역',37.4280944391,128.391600634,'http://bangrim.gwe.es.kr','033-334-1151',18,5),
('si-S100002081','속사초등학교','강원','평창군','읍·면 지역',37.6462284261,128.4920852764,'https://soksa.gwe.es.kr','033-332-0320',35,6),
('si-S100002088','신리초등학교','강원','평창군','읍·면 지역',37.5374161442,128.4571723154,'http://sinri.gwe.es.kr/','033-333-2412',5,2),
('si-S100002089','안미초등학교','강원','평창군','읍·면 지역',37.4602816654,128.4342362038,'https://anmi.gwe.es.kr','033-333-0282',18,4),
('si-S100002104','장평초등학교','강원','평창군','읍·면 지역',37.5922794732,128.4108386578,'http://jangpy.gwe.es.kr','033-332-4304',33,7),
('si-S100002107','주진초등학교','강원','평창군','읍·면 지역',37.3937157762,128.4054818113,'http://jujin.gwe.es.kr/main.do','033-332-2271',5,2),
('si-S100002115','호명초등학교','강원','평창군','읍·면 지역',37.6425202691,128.5695546834,'http://homyung.gwe.es.kr/','033-335-7479',47,6),
('si-S100002116','횡계초등학교','강원','평창군','읍·면 지역',37.6763355278,128.7110412283,'http://hoenggye.gwe.es.kr','033-336-7828',59,7),
('si-S100002163','구송초등학교','강원','홍천군','읍·면 지역',37.7387512147,127.9389031051,'http://gusong.gwe.es.kr','033-435-4037',29,7),
('si-S100002172','내촌초등학교','강원','홍천군','읍·면 지역',37.8158886061,128.0857153309,'http://kwhnaechon.gwe.es.kr','033-433-3032',27,6),
('si-S100002182','대곡초등학교','강원','홍천군','읍·면 지역',37.6284491014,127.6487238256,'http://daegok.gwe.es.kr','033-435-8220',25,6),
('si-S100002190','두촌초등학교','강원','홍천군','읍·면 지역',37.8682621148,128.0169324994,'http://duchon.gwe.es.kr','033-435-3005',35,7),
('si-S100002193','매산초등학교','강원','홍천군','읍·면 지역',37.5911973357,127.8459507305,'http://ms.gwe.es.kr/main.do','033-432-5059',13,4),
('si-S100002196','모곡초등학교','강원','홍천군','읍·면 지역',37.6768694077,127.600665185,'http://mogok.gwe.es.kr','033-434-1006',28,6),
('si-S100002201','반곡초등학교','강원','홍천군','읍·면 지역',37.6905134721,127.664835235,'http://kwhbangok.gwe.es.kr','033-434-1238',27,6),
('si-S100002208','삼생초등학교','강원','홍천군','읍·면 지역',37.7004422435,128.2262942934,'http://samsaeng.gwe.es.kr/','033-436-4180',23,6),
('si-S100002212','삼포초등학교','강원','홍천군','읍·면 지역',37.7563129787,127.975641162,'https://sampo.gwe.es.kr/main.do','033-432-7612',36,6),
('si-S100002214','서석초등학교','강원','홍천군','읍·면 지역',37.7124183352,128.1881878977,'https://seoseok.gwe.es.kr/','033-433-4008',35,6),
('si-S100002264','서석초등학교청량분교장','강원','홍천군','읍·면 지역',37.688402697,128.1918133161,'https://seoseok.gwe.es.kr/cheongryang/main.do','033-433-4183',22,4),
('si-S100002222','속초초등학교','강원','홍천군','읍·면 지역',37.6792672309,127.9393680671,'http://hcsokcho.gwe.es.kr','033-436-6047',47,6),
('si-S100002227','오안초등학교','강원','홍천군','읍·면 지역',37.6610112536,127.8317329009,'http://oan.gwe.es.kr/','033-434-3889',28,6),
('si-S100002238','원당초등학교','강원','홍천군','읍·면 지역',37.821340738,128.4140799235,'https://hcwondang.gwe.es.kr','033-432-6109',12,3),
('si-S100002245','율전초등학교','강원','홍천군','읍·면 지역',37.7498131091,128.3076982644,'http://yuljeoncho.gwe.es.kr','033-435-0900',6,2),
('si-S100002254','주봉초등학교','강원','홍천군','읍·면 지역',37.7089862202,127.9138691469,'http://jubong.gwe.es.kr/','033-434-3298',52,7),
('si-S100002256','창촌초등학교','강원','홍천군','읍·면 지역',37.7680832208,128.388356359,'https://changchon.gwe.es.kr','033-432-3592',28,6),
('si-S100002271','한서초등학교','강원','홍천군','읍·면 지역',37.6931927101,127.6025066213,'http://hanseo.gwe.es.kr','033-434-1005',12,3),
('si-S100002279','협신초등학교','강원','홍천군','읍·면 지역',37.596007801,127.8189699951,'http://hyeopsin.gwe.es.kr','033-432-5090',15,4),
('si-S100002281','화계초등학교','강원','홍천군','읍·면 지역',37.7112152188,127.8485290585,'http://hwagye.gwe.es.kr','033-434-5095',54,7),
('si-S100002295','화촌초등학교','강원','홍천군','읍·면 지역',37.7724496503,127.9665598651,'http://hwachon.gwe.es.kr','033-432-2011',15,4),
('si-S100002332','광덕초등학교','강원','화천군','읍·면 지역',38.067360628,127.4947196627,'http://deok.gwe.es.kr','033-441-4314',46,6),
('si-S100002342','다목초등학교','강원','화천군','읍·면 지역',38.1759016111,127.5349444674,'http://damok.gwe.es.kr/','033-441-7086',10,3),
('si-S100002356','산양초등학교','강원','화천군','읍·면 지역',38.2130394408,127.6624021009,'http://isanyang.gwe.es.kr','033-442-6006',19,4),
('si-S100002357','상승초등학교','강원','화천군','읍·면 지역',38.1571915863,127.6493506416,'http://sangseung.gwe.es.kr/','033-441-6206',22,5),
('si-S100002362','실내초등학교','강원','화천군','읍·면 지역',38.1209073603,127.5317421701,'http://silnae.gwe.es.kr','033-441-1492',36,6),
('si-S100002366','용암초등학교','강원','화천군','읍·면 지역',38.0891392695,127.6993411887,'http://y-am.gwe.es.kr','033-441-8992',28,7),
('si-S100002368','원천초등학교','강원','화천군','읍·면 지역',38.0595165356,127.6666582444,'http://woncheon.gwe.es.kr','033-441-7413',24,5),
('si-S100002371','유촌초등학교','강원','화천군','읍·면 지역',38.0557376385,127.7913714942,'http://yuc.gwe.es.kr','033-442-0888',19,5),
('si-S100002373','풍산초등학교','강원','화천군','읍·면 지역',38.1473327866,127.7417499476,'http://pung-san.gwe.es.kr','033-441-3268',52,6),
('si-S100002411','갑천초등학교','강원','횡성군','읍·면 지역',37.5575628274,128.1076682341,'http://gapcheon.gwe.es.kr','033-342-9013',19,4),
('si-S100002413','강림초등학교','강원','횡성군','읍·면 지역',37.3584442139,128.1200221939,'http://kangrim.gwe.es.kr','033-342-7066',17,4),
('si-S100002416','공근초등학교','강원','횡성군','읍·면 지역',37.5335153891,127.9602228326,'http://gongguen.gwe.es.kr','033-342-3020',35,7),
('si-S100002451','서원초등학교','강원','횡성군','읍·면 지역',37.4872472298,127.8513666372,'http://hseowon.gwe.es.kr/','033-342-8012',38,6),
('si-S100002457','성남초등학교','강원','횡성군','읍·면 지역',37.4651757112,127.9728848791,'http://sungnam.gwe.es.kr','033-343-2311',56,6),
('si-S100002460','수백초등학교','강원','횡성군','읍·면 지역',37.5339788788,128.0075379625,'http://suback.gwe.es.kr','033-343-6125',38,7),
('si-S100002464','안흥초등학교','강원','횡성군','읍·면 지역',37.420875152,128.1643615008,'https://anheung.gwe.es.kr','033-342-6852',27,7),
('si-S100002435','안흥초등학교덕천분교장','강원','횡성군','읍·면 지역',37.4645866004,128.1540571102,null,'033-342-4221',3,1),
('si-S100002474','우천초등학교','강원','횡성군','읍·면 지역',37.4613544998,128.0617512169,'https://ucheon.gwe.es.kr','033-342-6072',46,7),
('si-S100002476','유현초등학교','강원','횡성군','읍·면 지역',37.5266571661,127.874883105,'http://yuhyeon.gwe.es.kr','033-342-0349',10,3),
('si-S100002479','정금초등학교','강원','횡성군','읍·면 지역',37.5051687693,128.104758405,'http://jeonggum.gwe.es.kr','033-342-9869',20,5),
('si-S100002481','창림초등학교','강원','횡성군','읍·면 지역',37.4956517127,128.0362829441,'http://changrim.gwe.es.kr','033-343-3601',21,5),
('si-S100002483','청일초등학교','강원','횡성군','읍·면 지역',37.5815273415,128.1458796988,'http://chongil.gwe.es.kr','033-342-5553',14,4),
('si-S100002485','춘당초등학교','강원','횡성군','읍·면 지역',37.630431057,128.1454566373,'http://chundang.gwe.es.kr','033-342-5108',15,3),
('si-S090000881','가평마장초등학교','경기','가평군','읍·면 지역',37.8603347957,127.5142895188,'https://gpmajang-e.goegp.kr/','031-582-2756',47,7),
('si-S090000890','목동초등학교','경기','가평군','읍·면 지역',37.8792242511,127.5479635983,'https://mokdong-e.goegp.kr','031-581-0615',40,7),
('si-S090000899','미원초등학교위곡분교장','경기','가평군','읍·면 지역',37.670620177,127.5153781256,null,'031-584-7727',27,6),
('si-S090000900','미원초등학교장락분교장','경기','가평군','읍·면 지역',37.7038738384,127.540174709,'http://www.miwon.es.kr/xe/jangrak','031-584-7213',11,4),
('si-S090000901','방일초등학교','경기','가평군','읍·면 지역',37.6292293149,127.4994850322,'https://bangil-e.goegp.kr','031-584-7214',54,7),
('si-S090000905','상면초등학교','경기','가평군','읍·면 지역',37.7763987502,127.3711567275,'https://sangmyun-e.goegp.kr','031-585-2084',33,6),
('si-S090000908','상천초등학교','경기','가평군','읍·면 지역',37.7701361923,127.4561134871,'https://sang1000-e.goegp.kr','031-584-0622',37,6),
('si-S090000914','율길초등학교','경기','가평군','읍·면 지역',37.837866129,127.2885706736,'https://yulgil-e.goegp.kr','031-585-0585',49,6),
('si-S090000988','대곡초등학교','경기','고양시','동 지역',37.6411588666,126.8127959139,'https://daegok70-e.goegy.kr','031-962-5491',54,7),
('si-S090001017','용두초등학교','경기','고양시','동 지역',37.6215960142,126.89328273,'https://yongdoo-e.goegy.kr','02-387-1053',34,7),
('si-S090001037','행주초등학교','경기','고양시','동 지역',37.603330417,126.8247634293,'https://haengju-e.goegy.kr','031-974-7236',52,6),
('si-S090001214','안서초등학교','경기','광명시','동 지역',37.4027123501,126.8706257938,'https://as-e.goegm.kr','02-2689-7364',44,7),
('si-S090001216','온신초등학교','경기','광명시','동 지역',37.4429265297,126.846509426,'https://onshin-e.goegm.kr/onshin-e/main.do','02-2682-1199',36,7),
('si-S090001292','도궁초등학교','경기','광주시','읍·면 지역',37.3346708172,127.3125429068,'https://dogung-e.goegh.kr','031-762-5141',45,6),
('si-S090001302','분원초등학교','경기','광주시','읍·면 지역',37.4962745246,127.3023998278,'https://bunwon-e.goegh.kr','031-768-8008',58,5),
('si-S090001308','선동초등학교','경기','광주시','읍·면 지역',37.3779063886,127.3176494294,'https://sundong-e.goegh.kr','031-762-4479',39,7),
('si-S090001620','내양초등학교','경기','구리시','동 지역',37.6406052509,127.1393211465,'http://naeyang-e.goegn.kr','031-571-2046',49,7),
('si-S090001504','금성초등학교','경기','김포시','읍·면 지역',37.7448584389,126.6324681905,'https://gks-e.gpoe.kr','031-988-3105',36,6),
('si-S090001521','옹정초등학교','경기','김포시','읍·면 지역',37.6941092305,126.5638726339,'https://ongjeong-e.gpoe.kr','031-987-1440',55,6),
('si-S090001523','월곶초등학교','경기','김포시','읍·면 지역',37.7177103972,126.5521791991,'https://wallgot-e.gpoe.kr/wallgot-e/main.do','031-987-7930',52,7),
('si-S090001601','가양초등학교','경기','남양주시','읍·면 지역',37.7330147602,127.2934769208,'http://gayang-e.goegn.kr','031-591-6064',40,6),
('si-S090001616','남양주송촌초등학교','경기','남양주시','읍·면 지역',37.5676138429,127.31813182,'http://nyjsongchon-e.goegn.kr','031-576-9212',51,6),
('si-S090001621','답내초등학교','경기','남양주시','읍·면 지역',37.6623953118,127.3470147024,'http://dapnae-e.goegn.kr','031-593-0565',52,6),
('si-S090005145','사능초등학교','경기','남양주시','읍·면 지역',37.6553953789,127.1842843137,'http://saneung-e.goegn.kr','031-574-1726',59,9),
('si-S090001639','수동초등학교송천분교장','경기','남양주시','읍·면 지역',37.6951304545,127.3342141288,'http://schsoodong-e.goegn.kr','031-593-6074',39,7),
('si-S090001652','조안초등학교','경기','남양주시','읍·면 지역',37.5465841835,127.3004212256,'https://joan-e.goegn.kr/joan-e/main.do','031-576-8145',51,6),
('si-S090001803','소요초등학교','경기','동두천시','동 지역',37.9484758177,127.0540424423,'http://soyo-e.goedy.kr','031-865-9272',55,7),
('si-S090004892','옥산초등학교','경기','부천시','동 지역',37.5031630715,126.779615362,'http://ok1-e.goebc.kr','070-7099-4373',40,7),
('si-S090002727','대남초등학교','경기','안산시','동 지역',37.2195350212,126.5757775956,'https://daenam-e.goeas.kr','032-886-9824',45,8),
('si-S090002729','대동초등학교','경기','안산시','동 지역',37.2413639719,126.6002196514,'https://daedong-e.goeas.kr/daedong-e/main.do','032-886-0071',42,6),
('si-S090002927','개산초등학교','경기','안성시','읍·면 지역',36.9842164352,127.3021267557,'https://gaesan-e.goean.kr','031-672-3082',43,7),
('si-S090002928','개정초등학교','경기','안성시','읍·면 지역',36.9607742251,127.1885570004,'https://gaejung-e.goean.kr/','031-672-8082',55,7),
('si-S090002929','고삼초등학교','경기','안성시','읍·면 지역',37.0826852803,127.2646249266,'https://gosam-e.goean.kr/gosam-e/main.do','031-672-7081',29,7),
('si-S090002934','광선초등학교','경기','안성시','읍·면 지역',37.0081505414,127.4331512129,'https://kwangson-e.goean.kr','031-672-6082',39,6),
('si-S090002936','금광초등학교조령분교장','경기','안성시','읍·면 지역',37.001142297,127.3578813685,'https://www.kk.es.kr','031-672-3084',10,2),
('si-S090002941','마전초등학교','경기','안성시','읍·면 지역',37.0307138656,127.3413369797,'https://majon-e.goean.kr','031-672-4083',45,6),
('si-S090002942','명덕초등학교','경기','안성시','읍·면 지역',37.0506653822,127.2627734681,'https://myongduk-e.goean.kr','031-676-8007',41,7),
('si-S090002944','미곡초등학교','경기','안성시','읍·면 지역',37.1106533337,127.2449658469,'https://mikok-e.goean.kr/','031-674-0306',48,6),
('si-S090002945','미양초등학교','경기','안성시','읍·면 지역',36.9753415043,127.2128829868,'https://miyang-e.goean.kr','031-672-8081',41,7),
('si-S090002948','보개초등학교','경기','안성시','읍·면 지역',37.0601533652,127.2958142898,'https://bogae-e.goean.kr','031-675-3481',53,7),
('si-S090002951','산평초등학교','경기','안성시','읍·면 지역',36.9200077726,127.2614670547,'https://sanpyung-e.goean.kr','031-672-9083',30,5),
('si-S090002952','삼죽초등학교','경기','안성시','읍·면 지역',37.0762648265,127.3736001908,'https://samjuk-e.goean.kr','031-672-4081',22,6),
('si-S090002954','서운초등학교','경기','안성시','읍·면 지역',36.9464057937,127.2549784674,'https://seoun-e.goean.kr','031-672-9080',38,7),
('si-S090002957','양성초등학교','경기','안성시','읍·면 지역',37.0621639078,127.1950950673,'https://yangseong-e.goean.kr','031-670-7800',42,7),
('si-S090002968','죽화초등학교','경기','안성시','읍·면 지역',37.1077032521,127.4582712188,'https://jh-e.goean.kr','031-672-5082',28,6),
('si-S090002969','현매초등학교','경기','안성시','읍·면 지역',36.9360040079,127.2300780734,'https://hyunmae-e.goean.kr/','031-673-2386',40,7),
('si-S090001786','남면초등학교양덕분교장','경기','양주시','읍·면 지역',37.9086053854,126.9984125785,'https://www.nammyen.es.kr','031-866-9536',20,6),
('si-S090001796','봉암초등학교','경기','양주시','읍·면 지역',37.9108323873,127.0057585566,'https://bongam-e.goedy.kr/bongam-e/main.do','031-863-1651',40,6),
('si-S090001798','산북초등학교','경기','양주시','동 지역',37.8065785931,127.0396581286,'https://sanbook-e.goedy.kr','031-840-4131',29,7),
('si-S090001801','상패초등학교','경기','양주시','읍·면 지역',37.8981622805,127.0264548028,'https://sangpae-e.goedy.kr','031-863-5104',35,7),
('si-S090001810','유양초등학교','경기','양주시','동 지역',37.7858816068,127.0274046554,'https://youyang-e.goedy.kr','031-840-0074',38,6),
('si-S090001813','은현초등학교','경기','양주시','읍·면 지역',37.8645252792,127.0227106923,'https://eunhyeon-e.goedy.kr','031-868-8032',42,7),
('si-S090003217','강하초등학교','경기','양평군','읍·면 지역',37.4965579213,127.4098396794,'https://gangha-e.goeyp.kr','031-772-4005',54,7),
('si-S090003220','곡수초등학교','경기','양평군','읍·면 지역',37.4185100676,127.6113504585,'https://koksu-e.goeyp.kr/','031-772-9333',39,7),
('si-S090003247','양동초등학교','경기','양평군','읍·면 지역',37.4306831244,127.7497600284,'https://yangdong-e.goeyp.kr','031-773-1007',49,7),
('si-S090003248','양동초등학교고송분교장','경기','양평군','읍·면 지역',37.486332006,127.7004353649,'https://www.ypyangdong.es.kr','031-773-1173',9,3),
('si-S090003251','양서초등학교','경기','양평군','읍·면 지역',37.5128991282,127.3822265163,'https://yangseo-e.goeyp.kr/yangseo-e/main.do','031-772-7406',58,8),
('si-S090003253','양평단월초등학교','경기','양평군','읍·면 지역',37.5396254149,127.6728459164,'https://danwol-e.goeyp.kr','031-773-0224',45,7),
('si-S090003261','용문초등학교','경기','양평군','읍·면 지역',37.5098300325,127.6328669347,'https://ymedu-e.goeyp.kr','031-773-3032',55,7),
('si-S090003262','원덕초등학교','경기','양평군','읍·면 지역',37.4684892461,127.5427719446,'https://wondok-e.goeyp.kr/','031-772-2820',35,7),
('si-S090006972','정배초등학교','경기','양평군','읍·면 지역',37.6031107118,127.4234749847,'http://jungbae-e.goeyp.kr','031-773-6012',40,7),
('si-S090003270','청운초등학교','경기','양평군','읍·면 지역',37.5545649633,127.7137530585,'https://cheongun-e.goeyp.kr/','031-773-9009',50,8),
('si-S090003328','강천초등학교','경기','여주시','읍·면 지역',37.2691586156,127.7199746609,'https://ges-e.goeyj.kr','031-882-5915',48,7),
('si-S090003333','금당초등학교','경기','여주시','읍·면 지역',37.1973146391,127.6059139165,'https://gde-e.goeyj.kr','031-882-5404',25,7),
('si-S090003335','능북초등학교','경기','여주시','읍·면 지역',37.3334489374,127.5917273864,'https://neungbuk-e.goeyj.kr','031-884-6237',52,7),
('si-S090003336','능서초등학교','경기','여주시','읍·면 지역',37.2985384583,127.5722035183,'https://ns-e.goeyj.kr','031-884-5876',52,7),
('si-S090003338','대신초등학교','경기','여주시','읍·면 지역',37.375335498,127.5873596171,'https://daeshin-e.goeyj.kr','031-884-0039',46,7),
('si-S090003340','매류초등학교','경기','여주시','읍·면 지역',37.2740640939,127.5576178846,'https://maeryu-e.goeyj.kr','031-882-4359',17,6),
('si-S090003341','문장초등학교','경기','여주시','읍·면 지역',37.3610786002,127.5123868369,'https://munjang-e.goeyj.kr/munjang-e/main.do','031-883-0404',29,6),
('si-S090003343','북내초등학교도전분교장','경기','여주시','읍·면 지역',37.3372116823,127.7511093075,'https://www.puknae.es.kr','031-886-6212',8,3),
('si-S090003346','상품초등학교','경기','여주시','읍·면 지역',37.4048718408,127.4451028702,'https://sangpum-e.goeyj.kr','031-883-0077',44,6),
('si-S090003348','송삼초등학교','경기','여주시','읍·면 지역',37.1766367488,127.6329583761,'https://songsam-e.goeyj.kr','031-882-5463',39,6),
('si-S090003349','송촌초등학교','경기','여주시','읍·면 지역',37.4113515965,127.568741136,'https://song-e.goeyj.kr','031-882-7803',26,6),
('si-S090003354','오산초등학교','경기','여주시','읍·면 지역',37.2387982382,127.5590153167,'https://yjosan-e.goeyj.kr','031-882-2903',33,7),
('si-S090003358','이포초등학교','경기','여주시','읍·면 지역',37.388844614,127.5298978589,'https://ipo-e.goeyj.kr','031-882-9317',18,5),
('si-S090003368','흥천초등학교','경기','여주시','읍·면 지역',37.3326752165,127.5410440351,'https://heungcheon-e.goeyj.kr','031-883-0325',28,6),
('si-S090003414','군남초등학교','경기','연천군','읍·면 지역',38.067463773,127.0156623324,'https://gunnam-em.goeyc.kr/gunnam-em/main.do','031-833-2365',45,7),
('si-S090003417','궁평초등학교','경기','연천군','읍·면 지역',38.0280984165,127.1046299534,'https://gungpyung-e.goeyc.kr','031-835-1117',41,6),
('si-S090003419','대광초등학교','경기','연천군','읍·면 지역',38.1830078453,127.1054628964,'https://daegwang-em.goeyc.kr','031-834-8915',43,7),
('si-S090003423','백의초등학교','경기','연천군','읍·면 지역',38.0228971826,127.1341060073,'https://baekuyi-e.goeyc.kr','031-835-6105',57,7),
('si-S090003424','백학초등학교','경기','연천군','읍·면 지역',38.0316432487,126.9215989241,'https://baekhak-e.goeyc.kr/baekhak-e/main.do','031-835-5011',33,7),
('si-S090003426','상리초등학교','경기','연천군','읍·면 지역',38.1353435866,127.0751105288,'https://sangri-e.goeyc.kr/','031-834-1432',42,7),
('si-S090003428','연천노곡초등학교','경기','연천군','읍·면 지역',37.9990155319,126.916724392,'https://ycnogok-e.goeyc.kr','031-835-5067',17,7),
('si-S090003429','연천왕산초등학교','경기','연천군','읍·면 지역',38.056339733,127.0110932323,'https://ycwangsan-e.goeyc.kr/ycwangsan-e/main.do','031-833-7880',35,7),
('si-S090003441','초성초등학교','경기','연천군','읍·면 지역',37.9981714493,127.0736930148,'https://chosung-e.goeyc.kr/chosung-e/main.do','031-832-4007',49,7),
('si-S090003502','남사초등학교','경기','용인시','읍·면 지역',37.1136645416,127.1483544577,'https://namsacho-e.goeyi.kr/','031-332-6006',57,7),
('si-S090003504','남촌초등학교','경기','용인시','읍·면 지역',37.1016861866,127.137554104,'https://namchon-e.goeyi.kr','031-333-4461',39,6),
('si-S090006759','두창초등학교','경기','용인시','읍·면 지역',37.1583469176,127.342864623,'https://doochang-e.goeyi.kr','031-332-8106',38,6),
('si-S090003515','백봉초등학교','경기','용인시','읍·면 지역',37.1380024439,127.3999471248,'https://baekbong-e.goeyi.kr','031-332-4207',25,7),
('si-S090003517','백암초등학교수정분교장','경기','용인시','읍·면 지역',37.1862336556,127.3607394815,'http://isujung-e.goeyi.kr','031-332-4251',9,4),
('si-S090004965','성지초등학교','경기','용인시','동 지역',37.2751096295,127.1283031122,'https://ysungji-e.goeyi.kr','031-287-7144',47,6),
('si-S090003547','원삼초등학교','경기','용인시','읍·면 지역',37.1634545252,127.3154572961,'https://wonsam-e.goeyi.kr/','031-332-8014',47,6),
('si-S090003551','장평초등학교','경기','용인시','읍·면 지역',37.119042115,127.3775009385,'https://yjp-e.goeyi.kr','031-332-4224',29,6),
('si-S090003554','좌항초등학교','경기','용인시','읍·면 지역',37.201829711,127.3203704536,'https://jwahang-e.goeyi.kr','031-332-8026',54,7),
('si-S090003760','대서초등학교','경기','이천시','읍·면 지역',37.113460554,127.5761161281,'https://icheon-daeseu.goeic.kr','031-642-4829',24,6),
('si-S090003777','설성초등학교','경기','이천시','읍·면 지역',37.1100955857,127.5374494027,'https://sulsung.goeic.kr/','031-641-8508',22,5),
('si-S090003778','송곡초등학교','경기','이천시','읍·면 지역',37.152412579,127.4839139162,'https://songkok.goeic.kr','031-632-3118',26,7),
('si-S090003784','율면초등학교','경기','이천시','읍·면 지역',37.0881579933,127.5426976827,'http://www.yulmyun.es.kr','031-643-8176',18,7),
('si-S090003789','이천매곡초등학교','경기','이천시','읍·면 지역',37.2146746422,127.394547173,'https://icmg.es.kr','031-694-1301',48,6),
('si-S090003792','이황초등학교','경기','이천시','읍·면 지역',37.1456107806,127.5877080174,'https://ihwang.goeic.kr','031-641-0015',39,6),
('si-S090003793','장천초등학교','경기','이천시','읍·면 지역',37.1457465552,127.5282421298,'https://www.icjch.es.kr','031-641-6023',38,6),
('si-S090003795','진가초등학교','경기','이천시','읍·면 지역',37.1743282839,127.478937048,'https://jinga.goeic.kr/','031-634-9588',39,7),
('si-S090003798','표교초등학교','경기','이천시','읍·면 지역',37.2567439208,127.4058359944,'https://icpyogyo.goeic.kr','031-636-8276',53,6),
('si-S090003876','갈현초등학교','경기','파주시','읍·면 지역',37.4119107194,126.9876424977,'https://www.goepj.kr/pgh-e/main.do','031-945-9394',52,7),
('si-S090003878','교하초등학교','경기','파주시','동 지역',37.7537336691,126.7470741663,'https://gyoha-e.goepj.kr','031-941-4706',54,7),
('si-S090003879','군내초등학교','경기','파주시','읍·면 지역',37.9059930933,126.7316581666,'https://kunnae-e.goepj.kr','031-952-4391',38,7),
('si-S090003884','대성동초등학교','경기','파주시','읍·면 지역',37.9438920012,126.6804576161,'https://daesungdong-e.goepj.kr','031-952-6113',18,6),
('si-S090003885','덕암초등학교','경기','파주시','읍·면 지역',37.7651900149,126.8193976559,'https://pjdeokam-e.goepj.kr','031-941-4209',36,7),
('si-S090003888','도마산초등학교','경기','파주시','읍·면 지역',37.8019359535,126.8760233276,'https://domasan-e.goepj.kr','031-957-1351',38,6),
('si-S090003886','마정초등학교','경기','파주시','읍·면 지역',37.8922809802,126.7601478239,'https://majeong-e.goepj.kr','031-952-2839',51,7),
('si-S090003893','삼성초등학교','경기','파주시','읍·면 지역',37.8256170765,126.7327873858,'https://pjsamsung-e.goepj.kr','031-942-9045',44,6),
('si-S090003898','영도초등학교','경기','파주시','읍·면 지역',37.7874908154,126.8037312803,'https://pjyoungdo-e.goepj.kr','031-945-4168',30,6),
('si-S090003900','용미초등학교','경기','파주시','읍·면 지역',37.7434286654,126.8881340103,'https://yongmi-e.goepj.kr','031-942-0258',31,7),
('si-S090003901','용연초등학교','경기','파주시','읍·면 지역',37.9289246245,126.8575591363,'https://yongyeon-e.goepj.kr','031-958-3046',39,6),
('si-S090003903','웅담초등학교','경기','파주시','읍·면 지역',37.9142243234,126.895713498,'https://ungdam-e.goepj.kr','031-958-1626',29,7),
('si-S090003905','장파초등학교','경기','파주시','읍·면 지역',37.9413272042,126.8375880937,'https://changpa-e.goepj.kr/','031-958-3047',32,7),
('si-S090003906','적서초등학교','경기','파주시','읍·면 지역',37.9510774484,126.8969584869,'https://jeokseo-e.goepj.kr','031-959-4115',43,6),
('si-S090003908','적암초등학교','경기','파주시','읍·면 지역',37.9878842221,127.00392501,'https://jukam-e.goepj.kr','031-958-4441',11,4),
('si-S090003923','파평초등학교','경기','파주시','읍·면 지역',37.9035821039,126.838098612,'https://papyong-e.goepj.kr','031-952-8272',56,6),
('si-S090004009','가사초등학교','경기','평택시','읍·면 지역',36.9382883947,126.9170172402,'https://kasa-e.goept.kr','031-681-3199',51,6),
('si-S090008079','가재초등학교','경기','평택시','동 지역',null,null,'http://','0316501217',36,7),
('si-S090004011','계성초등학교','경기','평택시','읍·면 지역',36.94251625,127.0072250771,'https://pt-kyesung-e.goept.kr','031-692-0150',43,7),
('si-S090004029','삼덕초등학교','경기','평택시','읍·면 지역',37.0399449204,126.9118215991,'https://samduck-pt-e.goept.kr/','031-683-5116',52,7),
('si-S090004031','서탄초등학교','경기','평택시','읍·면 지역',37.1074659696,127.0362845786,'https://seotan-e.goept.kr','031-611-1924',47,7),
('si-S090004033','서탄초등학교내수분교장','경기','평택시','읍·면 지역',37.1193464885,127.0159374636,'https://www.seotan.es.kr','031-664-9882',8,3),
('si-S090004043','어연초등학교','경기','평택시','읍·면 지역',37.049303474,126.9774310743,'https://eoyeon-e.goept.kr','031-683-2974',43,7),
('si-S090004054','진위초등학교산대분교장','경기','평택시','읍·면 지역',37.0841152149,127.1211738911,'https://jinwi-e.goept.kr','031-664-7355',10,5),
('si-S090004055','창신초등학교','경기','평택시','읍·면 지역',37.004302876,127.0067185987,'https://changsin-e.goept.kr','031-681-3909',43,6),
('si-S090004056','청북초등학교','경기','평택시','읍·면 지역',37.0433481463,126.9354009944,'https://cheongbuk-e.goept.kr','031-683-3263',38,6),
('si-S090004065','현덕초등학교광덕분교장','경기','평택시','읍·면 지역',36.9441180599,126.9440796986,'https://www.hyunduk.es.kr','031-681-7818',41,6),
('si-S090004067','홍원초등학교','경기','평택시','읍·면 지역',37.0143823817,126.889395933,'https://hongwon-e.goept.kr','031-683-2869',43,7),
('si-S090004177','관인초등학교','경기','포천시','읍·면 지역',38.1568209452,127.250259117,'https://kwanin-e.goepc.kr/kwanin-e/main.do','031-533-1011',18,6),
('si-S090004180','내촌초등학교','경기','포천시','읍·면 지역',37.787217281,127.2299442563,'https://naechon-e.goepc.kr/naechon-e/main.do','031-531-2464',46,6),
('si-S090004183','도평초등학교','경기','포천시','읍·면 지역',38.0560334804,127.3807681463,'https://www.goepc.kr/dopyong-e/main.do','031-535-8557',34,6),
('si-S090004199','외북초등학교','경기','포천시','읍·면 지역',37.9469119878,127.1873491549,'https://oebuk-e.goepc.kr/oebuk-e/main.do','031-533-6007',34,8),
('si-S090004200','운담초등학교','경기','포천시','읍·면 지역',37.9719843293,127.3295382223,'http://undam-e.goepc.kr','031-536-3175',33,7),
('si-S090004201','유암초등학교','경기','포천시','읍·면 지역',37.8684927775,127.1925465381,'http://yuam-e.goepc.kr','031-535-7467',47,7),
('si-S090004202','이곡초등학교','경기','포천시','읍·면 지역',37.7781941117,127.1486508449,'https://igok-e.goepc.kr/igok-e/main.do','031-544-1204',44,6),
('si-S090004208','지현초등학교','경기','포천시','읍·면 지역',37.9290231783,127.2650450657,'http://jihyun-e.goepc.kr','031-532-3655',25,7),
('si-S090004209','창수초등학교','경기','포천시','읍·면 지역',37.9898229181,127.1819394001,'https://changsu-e.goepc.kr','031-533-0009',28,7),
('si-S090004210','청성초등학교','경기','포천시','읍·면 지역',37.874867274,127.2234877625,'https://cheongseong-e.goepc.kr/','031-535-8010',40,7),
('si-S090004212','축석초등학교','경기','포천시','읍·면 지역',37.7881211498,127.12174662,'https://chukseok-e.goepc.kr','031-542-1341',52,7),
('si-S090004213','포천노곡초등학교','경기','포천시','읍·면 지역',38.0081377797,127.3355435514,'http://happynogok-e.goepc.kr','031-535-0551',40,6),
('si-S090004216','화현초등학교','경기','포천시','읍·면 지역',37.901886154,127.2846408083,'http://hwahyun-e.goepc.kr','031-532-3656',48,7),
('si-S090004283','갈천초등학교','경기','화성시','읍·면 지역',37.1272104371,126.9804868534,'https://kalchun-e.goehs.kr','031-352-0510',42,6),
('si-S090004284','고정초등학교','경기','화성시','읍·면 지역',37.2384412892,126.7384333915,'https://gojung-e.goehs.kr/','031-357-1308',48,7),
('si-S090004289','노진초등학교','경기','화성시','읍·면 지역',37.0515886703,126.8091815057,'https://nojinpia-e.goehs.kr/','031-351-2192',35,7),
('si-S090004297','마산초등학교','경기','화성시','읍·면 지역',37.2315115599,126.6923953898,'https://masan-e.goehs.kr/masan-e/main.do','031-357-1541',40,6),
('si-S090004310','사창초등학교','경기','화성시','읍·면 지역',37.0918079381,126.9731712239,'https://sachang-e.goehs.kr','031-352-1008',31,6),
('si-S090004313','서신초등학교','경기','화성시','읍·면 지역',37.16952491,126.7073652187,'https://seosin-e.goehs.kr','031-357-5083',53,7),
('si-S090004315','석천초등학교','경기','화성시','읍·면 지역',37.0549670752,126.7886171491,'https://surkchun-e.goehs.kr/','031-358-0211',58,7),
('si-S090004319','송라초등학교','경기','화성시','읍·면 지역',37.2729034067,126.8890594651,'https://songra-e.goehs.kr/','031-295-2101',43,6),
('si-S090004322','수기초등학교','경기','화성시','읍·면 지역',37.2014755242,126.9801253188,'https://sugi-e.goehs.kr/sugi-e/main.do','031-222-1383',46,5),
('si-S090004324','양감초등학교','경기','화성시','읍·면 지역',37.0813558587,126.9514917046,'https://yanggam-e.goehs.kr','031-352-8429',44,7),
('si-S090004333','장명초등학교','경기','화성시','읍·면 지역',37.0564186234,126.852265237,'https://jangmyong-e.goehs.kr','031-358-1136',20,7),
('si-S090004337','정림초등학교','경기','화성시','읍·면 지역',37.1528844436,127.0122341728,'https://junglim-e.goehs.kr','031-352-2176',39,8),
('si-S090004340','청룡초등학교','경기','화성시','읍·면 지역',37.2013928375,126.8890921186,'https://choung-e.goehs.kr/choung-e/main.do','031-356-4231',28,7),
('si-S090004341','청원초등학교','경기','화성시','읍·면 지역',37.1880020935,126.7613076283,'https://cheongwon-e.goehs.kr','031-356-6165',43,7),
('si-S090004345','팔탄초등학교대방분교장','경기','화성시','읍·면 지역',37.1619326347,126.8701366194,'https://paltan-e.goehs.kr','031-354-8581',30,6),
('si-S090004347','해운초등학교','경기','화성시','읍·면 지역',37.1397160436,126.7036803663,'https://www.haun.es.kr','031-357-3004',36,6),
('si-S090004348','향남초등학교','경기','화성시','읍·면 지역',37.1194815809,126.9428932818,'http://hyangnam-e.goehs.kr','031-352-3971',51,6),
('si-S090004352','화성월문초등학교','경기','화성시','읍·면 지역',37.118533325,126.8728752483,'https://wm-e.goehs.kr/wm-e/main.do','031-353-9196',51,6),
('si-S090004356','화성화수초등학교','경기','화성시','읍·면 지역',37.1091359449,126.797012622,'https://whasu-e.goehs.kr/','031-351-9241',29,7),
('si-S160000782','능포초등학교','경남','거제시','동 지역',34.8809630646,128.7370948133,'http://neungpo-p.gne.go.kr/neungpo-p/main.do','055-681-9003',43,7),
('si-S160000795','동부초등학교율포분교장','경남','거제시','읍·면 지역',34.7789879521,128.5939722021,null,'055-635-6478',5,3),
('si-S160000802','명사초등학교','경남','거제시','읍·면 지역',34.7257123995,128.6037123216,'http://myongsa-p.gne.go.kr','055-951-2000',8,4),
('si-S160000807','사등초등학교','경남','거제시','읍·면 지역',34.9130107193,128.5157987856,'http://sadeung-p.gne.go.kr/','055-633-4526',41,6),
('si-S160000811','송정초등학교','경남','거제시','읍·면 지역',34.9181676622,128.6736023209,'http://gjsongjeong-p.gne.go.kr/','055-636-4411',36,7),
('si-S160000824','오량초등학교','경남','거제시','읍·면 지역',34.8867667606,128.4823495478,'http://oryang-p.gne.go.kr','055-635-8201',47,6),
('si-S160000838','장목초등학교','경남','거제시','읍·면 지역',34.9926763385,128.6822103237,'http://jangmok-p.gne.go.kr/','055-636-9760',26,7),
('si-S160000848','칠천초등학교','경남','거제시','읍·면 지역',34.9840722524,128.6252399521,'http://chilcheon-p.gne.go.kr/chilcheon-p/main.do','055-951-2400',19,6),
('si-S160000850','하청초등학교','경남','거제시','읍·면 지역',34.956393451,128.6553403419,'http://hc-p.gne.go.kr','055-635-9008',51,6),
('si-S160000924','가북초등학교','경남','거창군','읍·면 지역',35.7631718062,127.9928130454,'http://gabuk-p.gne.go.kr/','055-942-2009',16,6),
('si-S160000930','가조초등학교','경남','거창군','읍·면 지역',35.7114083003,128.0136258417,'http://gajo-p.gne.go.kr','055-942-0006',37,6),
('si-S160000936','고제초등학교','경남','거창군','읍·면 지역',35.83791904,127.8769731842,'https://goje-p.gne.go.kr','055-942-7066',10,3),
('si-S160000940','남상초등학교','경남','거창군','읍·면 지역',35.6451668561,127.9098624887,'https://namsang-p.gne.go.kr','055-943-4808',31,6),
('si-S160000942','남하초등학교','경남','거창군','읍·면 지역',35.6589062601,127.9467079566,'http://namha-p.gne.go.kr/','055-944-4403',18,6),
('si-S160000947','마리초등학교','경남','거창군','읍·면 지역',35.7025528792,127.853504766,'https://mari-p.gne.go.kr','055-942-4008',30,6),
('si-S160000952','북상초등학교','경남','거창군','읍·면 지역',35.7799940162,127.8172765917,'http://buksang-p.gne.go.kr/','055-942-5004',27,6),
('si-S160000960','신원초등학교','경남','거창군','읍·면 지역',35.5664196715,127.9248948562,'http://sinwon-p.gne.go.kr','055-942-8006',21,6),
('si-S160000971','웅양초등학교','경남','거창군','읍·면 지역',35.8035312536,127.9157275223,'https://woongyang-p.gne.go.kr','055-942-3006',28,6),
('si-S160000974','월천초등학교','경남','거창군','읍·면 지역',35.7138062488,127.9169144521,'http://kwolcheon-p.gne.go.kr','055-944-3511',43,8),
('si-S160000975','위천초등학교','경남','거창군','읍·면 지역',35.7530081382,127.8292685251,'https://wicheon-p.gne.go.kr','055-943-0004',15,6),
('si-S160000978','주상초등학교','경남','거창군','읍·면 지역',35.7496431032,127.9150124997,'http://jusang-p.gne.go.kr','055-942-6006',32,6),
('si-S160001037','개천초등학교','경남','고성군','읍·면 지역',35.0986748365,128.2603113868,'http://gaecheon-p.gne.go.kr','055-672-0010',12,3),
('si-S160001045','구만초등학교','경남','고성군','읍·면 지역',35.0885176665,128.3355385219,'http://guman-p.gne.go.kr','055-672-3205',12,5),
('si-S160001052','대흥초등학교','경남','고성군','읍·면 지역',35.015814646,128.2967605783,'http://dae-heung-p.gne.go.kr','055-672-4205',45,7),
('si-S160001059','동해초등학교','경남','고성군','읍·면 지역',35.0460880242,128.4442909376,'http://donghae-p.gne.go.kr/','055-672-5044',11,6),
('si-S160001061','마암초등학교','경남','고성군','읍·면 지역',35.056417424,128.3365149946,'http://maam-p.gne.go.kr','055-673-6168',8,4),
('si-S160001062','방산초등학교','경남','고성군','읍·면 지역',34.9717240071,128.364101254,'http://bangsan-p.gne.go.kr','055-672-4080',25,6),
('si-S160001068','삼산초등학교','경남','고성군','읍·면 지역',34.9382354169,128.2734288801,'http://gssamsan-p.gne.go.kr/','055-672-7023',21,7),
('si-S160001074','상리초등학교','경남','고성군','읍·면 지역',34.999165475,128.1857378171,'http://sangri-p.gne.go.kr','055-672-8034',16,7),
('si-S160001082','영오초등학교','경남','고성군','읍·면 지역',35.1059457492,128.2166274862,'http://yongo-p.gne.go.kr/yongo-p/main.do','055-672-9004',30,6),
('si-S160001086','율천초등학교','경남','고성군','읍·면 지역',34.9923449096,128.3280862319,'http://yulcheon-p.gne.go.kr/','055-674-8024',30,7),
('si-S160001090','하이초등학교','경남','고성군','읍·면 지역',34.9295350576,128.121735909,'http://hai-p.gne.go.kr/','055-835-8897',43,7),
('si-S160001092','하일초등학교','경남','고성군','읍·면 지역',34.9460511145,128.1899290268,'http://hail-p.gne.go.kr','055-673-1027',13,7),
('si-S160001094','회화초등학교','경남','고성군','읍·면 지역',35.062152665,128.3736717235,'http://hoehwa-p.gne.go.kr','055-673-2034',59,7),
('si-S160001162','금동초등학교','경남','김해시','읍·면 지역',35.3091732305,128.9301406155,'https://gd-p.gne.go.kr','055-323-6605',31,6),
('si-S160001163','금산초등학교','경남','김해시','읍·면 지역',35.2922668502,128.7084366507,'http://kumsan-p.gne.go.kr','055-345-0311',46,6),
('si-S160001176','대감초등학교','경남','김해시','읍·면 지역',35.2739249041,128.9818484055,'http://taegam-p.gne.go.kr','055-323-1064',16,3),
('si-S160001177','대동초등학교','경남','김해시','읍·면 지역',35.2433066166,128.9805492423,'https://daedong-p.gne.go.kr','055-335-6006',41,7),
('si-S160001179','대진초등학교','경남','김해시','읍·면 지역',35.2577013855,128.764105812,'http://daejin-p.gne.go.kr/daejin-p/main.do','055-345-5257',29,6),
('si-S160001185','생림초등학교','경남','김해시','읍·면 지역',35.3323690966,128.8479332089,'http://saengnim-p.gne.go.kr','055-323-9026',53,6),
('si-S160001193','안명초등학교','경남','김해시','읍·면 지역',35.3045207548,128.8286779767,'http://anmyeong-p.gne.go.kr/','055-346-0107',57,6),
('si-S160001196','용산초등학교','경남','김해시','읍·면 지역',35.3545879617,128.9025463444,'http://yongsan-p.gne.go.kr','055-337-9052',51,6),
('si-S160001199','이북초등학교','경남','김해시','읍·면 지역',35.3033041888,128.809569711,'http://ibuk-p.gne.go.kr','055-342-7654',50,6),
('si-S160001200','이작초등학교','경남','김해시','읍·면 지역',35.3615267875,128.8375833463,'http://ijak-p.gne.go.kr/','055-335-9773',46,6),
('si-S160001211','칠산초등학교','경남','김해시','동 지역',35.210151218,128.8518832682,'http://chilsan-p.gne.go.kr/','055-323-2212',56,6),
('si-S160001212','한림초등학교','경남','김해시','읍·면 지역',35.3240789202,128.7986627462,'http://hanlim-p.gne.go.kr','055-342-7651',45,7),
('si-S160001268','고현초등학교','경남','남해군','읍·면 지역',34.8970611838,127.8776416619,'http://gohyun-p.gne.go.kr','055-862-2611',40,7),
('si-S160001273','남명초등학교','경남','남해군','읍·면 지역',34.7726400012,127.8899943695,'http://nammyeong-p.gne.go.kr/','055-862-8071',35,6),
('si-S160001283','도마초등학교','경남','남해군','읍·면 지역',34.8700568116,127.8924339914,'http://doma-p.gne.go.kr/','055-864-5708',28,7),
('si-S160001286','미조초등학교','경남','남해군','읍·면 지역',34.7156364112,128.0414712095,'https://mijo-p.gne.go.kr','055-867-6506',38,6),
('si-S160001292','삼동초등학교','경남','남해군','읍·면 지역',34.8091832135,128.0356264305,'https://samdong-p.gne.go.kr','055-867-4665',32,5),
('si-S160001295','상주초등학교','경남','남해군','읍·면 지역',34.7245350968,127.9864201043,'http://sangju-p.gne.go.kr/','055-862-9326',42,6),
('si-S160001300','설천초등학교','경남','남해군','읍·면 지역',34.9262882514,127.9146065979,'http://solchon-p.gne.go.kr','055-862-6714',34,6),
('si-S160001304','성명초등학교','경남','남해군','읍·면 지역',34.808873758,127.8384338829,'https://seongmyeong-p.gne.go.kr','055-862-1714',44,7),
('si-S160001310','이동초등학교','경남','남해군','읍·면 지역',34.8039212428,127.9524048852,'http://idong-p.gne.go.kr','055-862-5009',20,7),
('si-S160001313','지족초등학교','경남','남해군','읍·면 지역',34.8306313279,128.0008100126,'https://jijok-p.gne.go.kr','055-867-4054',15,6),
('si-S160001317','창선초등학교','경남','남해군','읍·면 지역',34.8586144293,128.0106753854,'http://changsun-p.gne.go.kr/','055-867-3003',58,7),
('si-S160001497','무안초등학교','경남','밀양시','읍·면 지역',35.4729196929,128.6512411102,'http://muan-p.gne.go.kr/','055-352-0707',35,7),
('si-S160001510','사포초등학교','경남','밀양시','읍·면 지역',35.4750447502,128.7336020795,'http://sapo-p.gne.go.kr','055-354-1654',56,7),
('si-S160001511','산내남명초등학교','경남','밀양시','읍·면 지역',35.5880861955,128.9537016329,'http://ice-p.gne.go.kr','055-356-4191',14,4),
('si-S160001512','산내초등학교','경남','밀양시','읍·면 지역',35.58644593,128.8805442573,'https://sannae-p.gne.go.kr','055-352-6025',16,5),
('si-S160001514','산동초등학교','경남','밀양시','읍·면 지역',35.525622145,128.9124185069,'http://sandong-p.gne.go.kr','055-352-2155',10,6),
('si-S160001517','산외초등학교','경남','밀양시','읍·면 지역',35.5039714102,128.7962432614,'https://sanwoe-p.gne.go.kr','055-355-5010',54,7),
('si-S160001518','삼랑진초등학교','경남','밀양시','읍·면 지역',35.4012269471,128.841257705,'http://samnangjin-p.gne.go.kr','055-353-3737',52,6),
('si-S160001519','상남초등학교','경남','밀양시','읍·면 지역',35.3941244441,128.7763615932,'http://milsangnam-p.gne.go.kr','055-353-0043',16,4),
('si-S160001521','상동초등학교','경남','밀양시','읍·면 지역',35.5535097839,128.7616325487,'http://mlsangdong-p.gne.go.kr','055-352-8056',25,6),
('si-S160001524','송진초등학교','경남','밀양시','읍·면 지역',35.3954329638,128.8370802599,'https://songjin-p.gne.go.kr','055-353-4002',17,5),
('si-S160001526','숭진초등학교','경남','밀양시','읍·면 지역',35.4532967555,128.8010985888,'http://soongjin-p.gne.go.kr/','055-353-2025',27,6),
('si-S160001542','청도초등학교','경남','밀양시','읍·면 지역',35.5513894367,128.6240411503,'https://chungdo-p.gne.go.kr','055-352-9056',15,5),
('si-S160001544','초동초등학교','경남','밀양시','읍·면 지역',35.4123769158,128.6916469925,'https://chodong-p.gne.go.kr','055-391-4020',27,6),
('si-S160001546','태룡초등학교','경남','밀양시','읍·면 지역',35.5142504295,128.8763500157,'http://taeryong-p.gne.go.kr','055-356-1005',12,4),
('si-S160001644','곤명초등학교','경남','사천시','읍·면 지역',35.1303658837,127.9742975046,'http://gonmyeong-p.gne.go.kr/','055-853-2223',21,6),
('si-S160001605','곤양초등학교','경남','사천시','읍·면 지역',35.0589714966,127.9623860476,'http://gonyang-p.gne.go.kr','055-853-0120',44,7),
('si-S160001615','대방초등학교','경남','사천시','동 지역',34.931396225,128.0651650354,'http://daebang-p.gne.go.kr','055-833-3041',42,6),
('si-S160001630','삼천포초등학교','경남','사천시','동 지역',34.9299197319,128.0735730884,'http://samcheonpo-p.gne.go.kr','055-833-9992',57,7),
('si-S160001634','서포초등학교','경남','사천시','읍·면 지역',35.0085619503,127.9767903183,'https://seopo-p.gne.go.kr','055-853-1028',45,7),
('si-S160001651','축동초등학교','경남','사천시','읍·면 지역',35.1081125259,128.0912690327,'https://chukdong-p.gne.go.kr','055-852-5006',29,6),
('si-S160001698','금서초등학교','경남','산청군','읍·면 지역',35.4609363313,127.7924758246,'http://geumseo-p.gne.go.kr/','055-973-0020',11,6),
('si-S160001704','단계초등학교','경남','산청군','읍·면 지역',35.3790834444,128.0101035445,'http://dangye-p.gne.go.kr/','055-972-3122',6,3),
('si-S160001706','단성초등학교','경남','산청군','읍·면 지역',35.2973813402,127.955829319,'http://dansung-p.gne.go.kr','055-972-8777',50,7),
('si-S160001712','덕산초등학교','경남','산청군','읍·면 지역',35.2787793882,127.8369415722,'http://deoksan-p.gne.go.kr/','055-972-9044',35,7),
('si-S160001713','도산초등학교','경남','산청군','읍·면 지역',35.335418799,127.9997368171,'https://scdosan-p.gne.go.kr/','055-972-6123',15,5),
('si-S160001720','삼장초등학교','경남','산청군','읍·면 지역',35.3351212795,127.8391615879,'http://samjang-p.gne.go.kr','055-972-8012',6,3),
('si-S160001722','생비량초등학교','경남','산청군','읍·면 지역',35.3465516768,128.0468530364,'http://saengbiryang-p.gne.go.kr/','055-972-6008',8,4),
('si-S160001724','생초초등학교','경남','산청군','읍·면 지역',35.4951636072,127.8362556574,'http://saengcho-p.gne.go.kr','055-972-2007',22,6),
('si-S160001730','신천초등학교','경남','산청군','읍·면 지역',35.259959488,127.780448554,'http://sincheon-p.gne.go.kr/','055-972-1178',8,4),
('si-S160001734','오부초등학교','경남','산청군','읍·면 지역',35.4994685959,127.8866764561,'http://obu-p.gne.go.kr/','055-972-4030',14,4),
('si-S160001745','차황초등학교','경남','산청군','읍·면 지역',35.4638394718,127.9269665829,'http://chahwang-p.gne.go.kr/','055-973-8662',24,5),
('si-S160001806','소토초등학교','경남','양산시','읍·면 지역',35.3796357132,129.0533810466,'http://soto-p.gne.go.kr','055-374-6820',60,7),
('si-S160001813','용연초등학교','경남','양산시','읍·면 지역',35.4496258709,129.0752252481,'http://yongyeon-p.gne.go.kr/index.jsp','055-375-7224',42,7),
('si-S160001815','원동초등학교','경남','양산시','읍·면 지역',35.3644214508,128.9225838325,'http://wondong-p.gne.go.kr/','055-383-4523',36,6),
('si-S160001817','원동초등학교이천분교장','경남','양산시','읍·면 지역',35.487292538,128.9855062554,'https://www.y-wondong.es.kr','055-387-6379',6,4),
('si-S160001818','좌삼초등학교','경남','양산시','읍·면 지역',35.4409024989,129.0439954164,'http://jwasam-p.gne.go.kr','055-374-6976',37,6),
('si-S160001856','가례초등학교','경남','의령군','읍·면 지역',35.3333236773,128.2464612876,'http://garye-p.gne.go.kr/','055-573-2718',25,6),
('si-S160001861','낙서초등학교','경남','의령군','읍·면 지역',35.4818685378,128.4144575957,'http://nakseo-p.gne.go.kr/nakseo-p/main.do','055-572-7007',5,3),
('si-S160001865','대의초등학교','경남','의령군','읍·면 지역',35.37128558,128.108779381,'http://daeui-p.gne.go.kr/','055-572-9015',25,7),
('si-S160001877','부림초등학교','경남','의령군','읍·면 지역',35.4655840428,128.3207209678,'http://burim-p.gne.go.kr/','055-574-6406',31,7),
('si-S160001875','부림초등학교봉수분교장','경남','의령군','읍·면 지역',35.4791785424,128.2401811093,'https://www.bongsu.es.kr','055-573-5939',12,5),
('si-S160001885','용덕초등학교','경남','의령군','읍·면 지역',35.3488554999,128.290643952,'http://yongdeok-p.gne.go.kr/','055-573-4005',17,5),
('si-S160001888','유곡초등학교','경남','의령군','읍·면 지역',35.433789669,128.313664904,'http://yugok-p.gne.go.kr','055-573-0364',9,5),
('si-S160001893','정곡초등학교','경남','의령군','읍·면 지역',35.3794640342,128.3244350557,'http://jeonggok-p.gne.go.kr','055-572-4555',14,5),
('si-S160001900','지정초등학교','경남','의령군','읍·면 지역',35.383295279,128.3871461849,'http://jijeong-p.gne.go.kr/','055-572-6449',10,5),
('si-S160001903','칠곡초등학교','경남','의령군','읍·면 지역',35.3410400672,128.1956309356,'http://chilgok-p.gne.go.kr/','055-572-3816',26,6),
('si-S160001907','화정초등학교','경남','의령군','읍·면 지역',35.2765571545,128.2114452664,'http://urhwajeong-p.gne.go.kr','055-572-4068',20,7),
('si-S160001968','금곡초등학교','경남','진주시','읍·면 지역',35.0898192899,128.1850002749,'https://kumgok-p.gne.go.kr/','055-758-8032',19,7),
('si-S160002027','명석초등학교','경남','진주시','읍·면 지역',35.2181602208,128.0402506,'http://myeongseok-p.gne.go.kr/myeongseok-p/main.do','055-744-4987',40,7),
('si-S160002021','미천초등학교','경남','진주시','읍·면 지역',35.3189914005,128.0879853992,'http://micheon-p.gne.go.kr','055-745-1066',58,7),
('si-S160002001','반성초등학교','경남','진주시','읍·면 지역',35.1697509591,128.2856513511,'https://banseong-p.gne.go.kr/','055-754-6009',37,7),
('si-S160002010','사봉초등학교','경남','진주시','읍·면 지역',35.1890333894,128.2693772088,'http://sabong-p.gne.go.kr/','055-758-9599',18,6),
('si-S160002017','수곡초등학교','경남','진주시','읍·면 지역',35.2009682335,127.932091163,'http://sugok-p.gne.go.kr/sugok-p/main.do','055-754-4607',43,7),
('si-S160002036','이반성초등학교','경남','진주시','읍·면 지역',35.1732395179,128.3291777606,'http://ibanseong-p.gne.go.kr','055-759-1871',20,7),
('si-S160002042','지수초등학교','경남','진주시','읍·면 지역',35.2332650007,128.2527189475,'http://jisu-p.gne.go.kr','055-759-7822',26,7),
('si-S160002249','계창초등학교','경남','창녕군','읍·면 지역',35.4850499998,128.5086295275,'http://gyechang-p.gne.go.kr/','055-536-0103',23,6),
('si-S160002252','고암초등학교','경남','창녕군','읍·면 지역',35.5773227709,128.5114657438,'http://goam-p.gne.go.kr','055-533-5543',42,6),
('si-S160002256','길곡초등학교','경남','창녕군','읍·면 지역',35.3849161562,128.5679183034,'http://gilgok-p.gne.go.kr/','055-536-9204',13,6),
('si-S160002267','대지초등학교','경남','창녕군','읍·면 지역',35.5569354032,128.4634491347,'http://daeji-p.gne.go.kr/','055-533-4383',36,6),
('si-S160002269','대합초등학교','경남','창녕군','읍·면 지역',35.6149116082,128.4693562453,'http://daehap-p.gne.go.kr/','055-532-3506',30,7),
('si-S160002273','도천초등학교','경남','창녕군','읍·면 지역',35.4344888242,128.5173692102,'http://docheon-p.gne.go.kr/','055-536-0079',29,6),
('si-S160002280','부곡초등학교','경남','창녕군','읍·면 지역',35.4368125992,128.6021487699,'https://bugok-p.gne.go.kr','055-536-5507',29,7),
('si-S160002282','부곡초등학교학포분교장','경남','창녕군','읍·면 지역',35.3819241511,128.6334766994,'https://bugok-hakpo-p.gne.go.kr','055-536-8710',30,6),
('si-S160002293','유어초등학교','경남','창녕군','읍·면 지역',35.5090577621,128.4106578335,'http://yuo-p.gne.go.kr/','055-532-7028',18,6),
('si-S160002297','이방초등학교','경남','창녕군','읍·면 지역',35.5777727843,128.386485374,'http://ibang-p.gne.go.kr/','055-532-6026',26,6),
('si-S160002302','이방초등학교장천분교장','경남','창녕군','읍·면 지역',35.5999009209,128.3753338235,'http://cnjangcheon-p.gne.go.kr/','055-532-6157',10,3),
('si-S160002300','장마초등학교','경남','창녕군','읍·면 지역',35.4597139072,128.4769660107,'http://jm-p.gne.go.kr/','055-536-8026',8,3),
('si-S160002263','창녕성산초등학교','경남','창녕군','읍·면 지역',35.6237033623,128.4776319147,'http://cnseongsan-p.gne.go.kr','055-532-4737',16,6),
('si-S160001381','감천초등학교','경남','창원시','읍·면 지역',35.2071881021,128.5154754645,'http://gamcheon-p.gne.go.kr','055-231-5871',33,7),
('si-S160001383','교동초등학교','경남','창원시','동 지역',35.2214402652,128.56240793,'http://kyodong-p.gne.go.kr','055-248-0790',56,7),
('si-S160001385','구산초등학교','경남','창원시','읍·면 지역',35.1204590186,128.5791558507,'http://gusan-p.gne.go.kr','055-222-9592',37,6),
('si-S160003114','구산초등학교구서분교장','경남','창원시','읍·면 지역',35.1214093809,128.5380301674,'http://guseo-p.gne.go.kr','055-271-0012',9,4),
('si-S160001389','내서초등학교','경남','창원시','동 지역',35.2381178063,128.5454815097,'http://naeseo-p.gne.go.kr','055-232-0740',35,7),
('si-S160001391','반동초등학교','경남','창원시','읍·면 지역',35.0877026014,128.5843431964,'http://bandong-p.gne.go.kr','055-222-8429',27,5),
('si-S160002392','봉강초등학교','경남','창원시','읍·면 지역',35.3507658312,128.655856486,'http://bonggang-p.gne.go.kr','055-298-8672',33,7),
('si-S160001401','상남초등학교','경남','창원시','동 지역',35.2128022119,128.5771859145,'http://mssangnam-p.gne.go.kr/','055-246-2450',33,5),
('si-S160002403','신등초등학교','경남','창원시','읍·면 지역',35.3201089896,128.6993328359,'https://sind-p.gne.go.kr/','055-252-4276',42,6),
('si-S160001413','우산초등학교','경남','창원시','읍·면 지역',35.1049812979,128.4787888839,'http://wosan-p.gne.go.kr','055-271-2036',36,7),
('si-S160002420','일동초등학교','경남','창원시','읍·면 지역',35.3687526025,128.6882451102,'http://ildong-p.gne.go.kr/','055-296-4578',35,6),
('si-S160001422','진전초등학교','경남','창원시','읍·면 지역',35.1102082044,128.4151074367,'http://jinjeon-p.gne.go.kr/','055-271-1605',25,7),
('si-S160001427','하북초등학교','경남','창원시','읍·면 지역',35.1162337349,128.4699606593,'http://habook.gne.go.kr/','055-271-3058',25,8),
('si-S160002428','하천초등학교','경남','창원시','읍·면 지역',35.369447282,128.6041960884,'http://hachon-p.gne.go.kr/','055-298-3577',39,7),
('si-S160002430','화양초등학교','경남','창원시','읍·면 지역',35.3056414869,128.6520954868,'http://hwayang-p.gne.go.kr','055-253-7764',23,6),
('si-S160002485','남포초등학교','경남','통영시','동 지역',34.8242894861,128.432329271,'https://nampo-p.gne.go.kr','055-649-9773',12,4),
('si-S160002493','도산초등학교','경남','통영시','읍·면 지역',34.902536884,128.3621201689,'http://tydosan-p.gne.go.kr/','055-643-9008',31,6),
('si-S160002509','사량초등학교','경남','통영시','읍·면 지역',34.8463168919,128.2194233058,'http://saryang-p.gne.go.kr','055-642-6013',5,3),
('si-S160002515','산양초등학교','경남','통영시','읍·면 지역',34.8020955005,128.39068954,'http://sanyang-p.gne.go.kr/','055-643-8140',31,6),
('si-S160002522','산양초등학교풍화분교장','경남','통영시','읍·면 지역',34.8272297051,128.3586228056,'http://punghwa-p.gne.go.kr','055-642-1028',10,3),
('si-S160002538','욕지초등학교','경남','통영시','읍·면 지역',34.6353982212,128.2622214984,'http://yokji-p.gne.go.kr/','055-642-5009',11,5),
('si-S160002549','욕지초등학교연화분교장','경남','통영시','읍·면 지역',34.6486711812,128.3528669694,'http://yokji-p.gne.go.kr/','055-642-6732',4,4),
('si-S160002566','충렬초등학교','경남','통영시','동 지역',34.8475959456,128.4164430362,'http://chungryol-p.gne.go.kr/','055-645-2311',47,7),
('si-S160002586','한산초등학교','경남','통영시','읍·면 지역',34.7807546993,128.5009524049,'https://hansan-pm.gne.go.kr','055-648-5001',7,3),
('si-S160002656','갈육초등학교','경남','하동군','읍·면 지역',34.9489353591,127.7839262816,'http://galyuk-p.gne.go.kr','055-882-2306',25,7),
('si-S160002660','고전초등학교','경남','하동군','읍·면 지역',35.0251404247,127.8182131296,'http://gojeon-p.gne.go.kr','055-882-5052',20,7),
('si-S160002663','궁항초등학교','경남','하동군','읍·면 지역',34.9713116396,127.7959787062,'http://gunghang-p.gne.go.kr/','055-882-2194',22,6),
('si-S160002665','노량초등학교','경남','하동군','읍·면 지역',34.9517824078,127.8567149466,'http://noryang-p.gne.go.kr','055-882-0041',14,4),
('si-S160002671','묵계초등학교','경남','하동군','읍·면 지역',35.2292552669,127.7346336959,'http://mukgye-p.gne.go.kr','055-882-7176',14,5),
('si-S160002707','묵계초등학교청암분교장','경남','하동군','읍·면 지역',35.1596290246,127.7974095078,'https://cheongam-p.gne.go.kr/cheongam-p/main.do','055-882-5734',7,3),
('si-S160002674','북천초등학교','경남','하동군','읍·면 지역',35.1137623287,127.8890898171,'http://bukcheon-p.gne.go.kr/','055-882-9143',7,4),
('si-S160002682','쌍계초등학교','경남','하동군','읍·면 지역',35.2325749591,127.6449362905,'http://ssanggye-p.gne.go.kr','055-883-1664',6,2),
('si-S160002683','악양초등학교','경남','하동군','읍·면 지역',35.1615182397,127.7080469581,'http://agyang-p.gne.go.kr','055-883-3074',44,6),
('si-S160002697','적량초등학교','경남','하동군','읍·면 지역',35.0857337417,127.7735065405,'http://jeokyang-p.gne.go.kr/','055-884-1724',24,7),
('si-S160002706','진정초등학교','경남','하동군','읍·면 지역',34.9853225584,127.8245763227,'http://jinjeong-p.gne.go.kr','055-884-1185',12,4),
('si-S160002713','화개초등학교','경남','하동군','읍·면 지역',35.1996167135,127.628854471,'http://hwagae-p.gne.go.kr/','055-883-2471',23,6),
('si-S160002715','화개초등학교왕성분교장','경남','하동군','읍·면 지역',35.2641987848,127.6385051465,'http://wangseong-p.gne.go.kr','055-883-1747',7,4),
('si-S160002716','횡천초등학교','경남','하동군','읍·면 지역',35.1108759422,127.8074774507,'http://heongcheon-p.gne.go.kr','055-884-1182',17,5),
('si-S160002765','대산초등학교','경남','함안군','읍·면 지역',35.351375808,128.4311431305,'http://hadaesan-p.gne.go.kr/','055-582-8009',18,7),
('si-S160002772','문암초등학교','경남','함안군','읍·면 지역',35.273156823,128.4575699104,'http://munam-p.gne.go.kr/','055-583-3758',30,6),
('si-S160002774','법수초등학교','경남','함안군','읍·면 지역',35.3176848629,128.3798933352,'http://bupsu-p.gne.go.kr/','055-582-3054',31,7),
('si-S160002778','산인초등학교','경남','함안군','읍·면 지역',35.2900408642,128.4329732976,'http://sanin-p.gne.go.kr','055-583-2523',56,7),
('si-S160002787','예곡초등학교','경남','함안군','읍·면 지역',35.2769122134,128.5323179671,'http://yegok-p.gne.go.kr/','055-587-0423',48,7),
('si-S160002788','외암초등학교','경남','함안군','읍·면 지역',35.2093015126,128.4340259722,'https://weiam-p.gne.go.kr','055-582-2527',27,7),
('si-S160002792','월촌초등학교','경남','함안군','읍·면 지역',35.2917570431,128.3035918224,'http://wolchon-p.gne.go.kr/','055-582-7744',22,7),
('si-S160002797','중앙초등학교','경남','함안군','읍·면 지역',35.2931473751,128.4007495433,'http://jungang-p.gne.go.kr','055-583-2595',53,8),
('si-S160002796','칠서초등학교이룡분교장','경남','함안군','읍·면 지역',35.3877077012,128.5063389606,'https://www.yiryong.es.kr','055-587-5009',5,3),
('si-S160002807','함안초등학교','경남','함안군','읍·면 지역',35.2409641659,128.4209041214,'https://haman-p.gne.go.kr','055-583-4019',39,7),
('si-S160002843','금반초등학교','경남','함양군','읍·면 지역',35.4774122452,127.7372326727,'https://gumban-p.gne.go.kr','055-962-6014',35,7),
('si-S160002858','마천초등학교','경남','함양군','읍·면 지역',35.3864192641,127.6589476336,'http://macheon-p.gne.go.kr/','055-964-0965',24,7),
('si-S160002866','백전초등학교','경남','함양군','읍·면 지역',35.5525633293,127.6348368702,'http://baekjeon-p.gne.go.kr/','055-964-0960',16,6),
('si-S160002868','병곡초등학교','경남','함양군','읍·면 지역',35.5292232126,127.6894234421,'http://byounggok-p.gne.go.kr','055-962-2193',18,6),
('si-S160002874','서상초등학교','경남','함양군','읍·면 지역',35.6839243526,127.6869606306,'http://hysesang-p.gne.go.kr/','055-963-7188',26,6),
('si-S160002876','서하초등학교','경남','함양군','읍·면 지역',35.6492148388,127.6982574154,'http://seoha-p.gne.go.kr','055-962-9013',19,7),
('si-S160002880','수동초등학교','경남','함양군','읍·면 지역',35.5232867222,127.7908701671,'http://sudong-p.gne.go.kr','055-962-1366',31,6),
('si-S160002884','안의초등학교','경남','함양군','읍·면 지역',35.6296924048,127.8090541435,'http://anui-p.gne.go.kr/','055-964-2491',49,7),
('si-S160002889','위림초등학교','경남','함양군','읍·면 지역',35.521087104,127.7189477452,'http://wirim-p.gne.go.kr','055-963-2258',27,7),
('si-S160002892','유림초등학교','경남','함양군','읍·면 지역',35.472326948,127.7927241981,'https://yurim-p.gne.go.kr','055-962-6321',27,6),
('si-S160002895','지곡초등학교','경남','함양군','읍·면 지역',35.565830035,127.7714640612,'http://jigok-p.gne.go.kr/','055-962-7014',19,6),
('si-S160002961','가회초등학교','경남','합천군','읍·면 지역',35.4359831351,128.0343364175,'https://gahoe-p.gne.go.kr','055-932-9105',12,6),
('si-S160002966','남정초등학교','경남','합천군','읍·면 지역',35.5636023306,128.1568299381,'https://hcnj-p.gne.go.kr','055-934-0652',34,7),
('si-S160002969','대병초등학교','경남','합천군','읍·면 지역',35.5196215986,128.0103797686,'http://daebyung-p.gne.go.kr/daebyung-p/main.do','055-933-7014',9,5),
('si-S160002970','대양초등학교','경남','합천군','읍·면 지역',35.5179599055,128.1721278402,'http://daeyang-p.gne.go.kr/','055-932-3708',24,7),
('si-S160002976','묘산초등학교','경남','합천군','읍·면 지역',35.659273001,128.1113421192,'https://myosan-p.gne.go.kr','055-932-6040',11,6),
('si-S160002979','봉산초등학교','경남','합천군','읍·면 지역',35.6263511934,128.040482931,'http://bongsan-p.gne.go.kr','055-933-6013',9,5),
('si-S160002984','삼가초등학교','경남','합천군','읍·면 지역',35.4122103271,128.1185609842,'http://samga-p.gne.go.kr/','055-932-5526',26,7),
('si-S160002990','쌍백초등학교','경남','합천군','읍·면 지역',35.4400948859,128.1470471443,'http://ssangbaek-p.gne.go.kr/','055-932-3509',17,7),
('si-S160002992','쌍책초등학교','경남','합천군','읍·면 지역',35.5753315517,128.282702227,'https://ssangchaek-p.gne.go.kr','055-932-6286',8,5),
('si-S160002994','야로초등학교','경남','합천군','읍·면 지역',35.7117299069,128.1778448874,'http://yaro-p.gne.go.kr','055-932-6541',24,6),
('si-S160002996','영전초등학교','경남','합천군','읍·면 지역',35.5714977982,128.2182393835,'http://yeongjeon-p.gne.go.kr/','055-933-3805',9,4),
('si-S160003002','용주초등학교','경남','합천군','읍·면 지역',35.5399177351,128.1143374636,'http://youngju-p.gne.go.kr/','055-933-3503',23,6),
('si-S160003014','적중초등학교','경남','합천군','읍·면 지역',35.5462429539,128.2814050907,'http://jeogjung-p.gne.go.kr/','055-932-2014',10,4),
('si-S160003017','청덕초등학교','경남','합천군','읍·면 지역',35.5575735938,128.315505415,'https://cheongdeok-p.gne.go.kr','055-932-8606',6,3),
('si-S160003021','초계초등학교','경남','합천군','읍·면 지역',35.5600996966,128.2643849282,'http://chogye-p.gne.go.kr/','055-932-1026',29,7),
('si-S160002972','초계초등학교덕곡분교장','경남','합천군','읍·면 지역',35.6291267527,128.3210966355,'http://deokgok-p.gne.go.kr','055-933-5103',7,3),
('si-S160003920','합천가야초등학교','경남','합천군','읍·면 지역',35.7574010628,128.1353488864,'http://hcgaya-p.gne.go.kr','055-996-9800',31,7),
('si-S150001035','계당초등학교','경북','경산시','읍·면 지역',35.9282601291,128.8508898664,'https://school.gyo6.net/kyedang','053-852-0104',54,7),
('si-S150001041','남성초등학교','경북','경산시','동 지역',35.8133476767,128.7764937151,'http://school.gyo6.net/namseong','053-817-5568',44,7),
('si-S150001042','남천초등학교','경북','경산시','읍·면 지역',35.768112506,128.7253434095,'https://school.gyo6.net/n1000es','053-812-9004',60,7),
('si-S150001043','다문초등학교','경북','경산시','읍·면 지역',35.8714436061,128.8513783617,'https://school.gyo6.net/damun','053-852-7446',51,7),
('si-S150001044','대동초등학교','경북','경산시','읍·면 지역',35.9593294279,128.8036717113,'http://school.gyo6.net/gsdaedonges','053-857-5237',40,7),
('si-S150001051','와촌초등학교','경북','경산시','읍·면 지역',35.9503362393,128.8370999278,'https://school.gyo6.net/wachon','053-852-0009',59,7),
('si-S150001053','용성초등학교','경북','경산시','읍·면 지역',35.7941280243,128.8739641173,'https://school.gyo6.net/yongseong','053-852-1043',47,7),
('si-S150001057','자인초등학교','경북','경산시','읍·면 지역',35.8212290605,128.8243564139,'https://school.gyo6.net/jain','053-857-2009',49,7),
('si-S150001061','진성초등학교','경북','경산시','읍·면 지역',35.8539207886,128.8151212453,'https://school.gyo6.net/jinseong','053-854-5717',47,7),
('si-S150001062','청천초등학교','경북','경산시','읍·면 지역',35.8844737981,128.7732711306,'https://school.gyo6.net/cheongcheon','053-853-7738',30,6),
('si-S150001144','감포초등학교','경북','경주시','읍·면 지역',35.8099705906,129.5019560694,'https://school.gyo6.net/gampoes','054-776-2683',54,7),
('si-S150001146','강동초등학교','경북','경주시','읍·면 지역',35.9921263247,129.2768227525,'http://school.gyo6.net/gdonges','054-762-3264',50,6),
('si-S150001155','괘릉초등학교','경북','경주시','읍·면 지역',35.7601442587,129.3224135004,'http://school.gyo6.net/greung','054-746-6150',52,6),
('si-S150001159','내남초등학교','경북','경주시','읍·면 지역',35.7650731683,129.1953214304,'https://school.gyo6.net/naenam','054-745-2044',34,5),
('si-S150001172','모량초등학교','경북','경주시','읍·면 지역',35.8237807871,129.1309439129,'http://school.gyo6.net/moryang','054-748-1637',42,7),
('si-S150001175','모아초등학교','경북','경주시','읍·면 지역',35.9206069196,129.2466208792,'http://school.gyo6.net/moaes','054-745-4122',40,6),
('si-S150001182','사방초등학교','경북','경주시','읍·면 지역',35.9384224874,129.2259053875,'https://school.gyo6.net/sabang','054-762-5942',44,6),
('si-S150001186','서라벌초등학교','경북','경주시','동 지역',35.8308892984,129.2793309717,'https://seorabeol.school.gyo6.net','054-745-1596',40,5),
('si-S150001188','석계초등학교','경북','경주시','읍·면 지역',35.678724497,129.3094048845,'http://school.gyo6.net/seokgye','054-773-0819',36,6),
('si-S150001191','신라초등학교','경북','경주시','동 지역',35.8348454377,129.2043688644,'http://school.gyo6.net/sillaes','054-742-0771',49,7),
('si-S150001192','아화초등학교','경북','경주시','읍·면 지역',35.8927822542,129.0534784327,'http://school.gyo6.net/ahwaes','054-751-1018',24,6),
('si-S150001197','안강초등학교','경북','경주시','읍·면 지역',35.9910031438,129.2293779895,'https://school.gyo6.net/angang','054-761-2010',29,5),
('si-S150001198','양남초등학교','경북','경주시','읍·면 지역',35.6754110002,129.4611120676,'http://school.gyo6.net/yangnames','054-744-1009',43,6),
('si-S150001201','양동초등학교','경북','경주시','읍·면 지역',35.9976851627,129.2528996491,'https://school.gyo6.net/yangdong','054-762-4746',41,7),
('si-S150001202','양북초등학교','경북','경주시','읍·면 지역',35.7856766144,129.4437907413,'https://school.gyo6.net/yangbuk','054-745-0417',26,5),
('si-S150001206','연안초등학교','경북','경주시','읍·면 지역',35.7281444072,129.3187963264,'https://school.gyo6.net/yeonan','054-774-6064',54,7),
('si-S150001207','영지초등학교','경북','경주시','읍·면 지역',35.7541858514,129.2948620699,'http://school.gyo6.net/youngji','054-746-6616',45,6),
('si-S150001209','옥산초등학교','경북','경주시','읍·면 지역',35.9956962347,129.1692191542,'http://school.gyo6.net/gjoksan','054-762-5600',32,6),
('si-S150001221','의곡초등학교','경북','경주시','읍·면 지역',35.7549392683,129.0475550018,'http://school.gyo6.net/uigokes','054-751-5022',14,5),
('si-S150001235','천포초등학교','경북','경주시','읍·면 지역',35.8455250933,129.094681414,'http://cheonpo.school.gyo6.net','054-751-0016',31,5),
('si-S150001240','화랑초등학교','경북','경주시','동 지역',35.842170753,129.2299577191,'https://school.gyo6.net/hwarang-kjes','054-749-2822',26,5),
('si-S150001334','개진초등학교','경북','고령군','읍·면 지역',35.7166214971,128.3695927486,'https://school.gyo6.net/gaejin','054-954-8594',16,5),
('si-S150001343','덕곡초등학교','경북','고령군','읍·면 지역',35.7788066288,128.2348381233,'http://school.gyo6.net/deokgoges','054-955-5707',9,3),
('si-S150001346','박곡초등학교','경북','고령군','읍·면 지역',35.7632919634,128.37814556,'https://school.gyo6.net/bakgokes','054-954-4216',25,5),
('si-S150001351','성산초등학교','경북','고령군','읍·면 지역',35.7489931681,128.3606222241,'https://school.gyo6.net/seongsan','054-954-4008',14,4),
('si-S150001353','쌍림초등학교','경북','고령군','읍·면 지역',35.6817411062,128.2423805122,'http://school.gyo6.net/ssangrimes','054-955-0034',30,6),
('si-S150001357','우곡초등학교','경북','고령군','읍·면 지역',35.6331428733,128.3675753078,'https://school.gyo6.net/ugok','054-955-4476',14,4),
('si-S150001359','운수초등학교','경북','고령군','읍·면 지역',35.7702554524,128.2911817997,'https://school.gyo6.net/woonsooes','054-955-5070',20,5),
('si-S150001418','구운초등학교','경북','구미시','읍·면 지역',36.1707507939,128.3688239576,'http://school.gyo6.net/9un','054-454-8804',44,7),
('si-S150001422','남계초등학교','경북','구미시','읍·면 지역',36.1813413368,128.348778021,'http://school.gyo6.net/namgye','054-454-8511',45,6),
('si-S150001424','덕촌초등학교','경북','구미시','읍·면 지역',36.2630388565,128.2542389316,'http://school.gyo6.net/deokchones','054-482-1187',18,4),
('si-S150001425','도개초등학교','경북','구미시','읍·면 지역',36.3006524244,128.3311831759,'https://school.gyo6.net/gmdogae','054-474-1055',25,4),
('si-S150001430','무을초등학교','경북','구미시','읍·면 지역',36.2642340326,128.19741924,'https://school.gyo6.net/muul','054-481-9037',22,6),
('si-S150001445','신기초등학교','경북','구미시','동 지역',36.1262026116,128.3646998842,'https://school.gyo6.net/gumisingi','054-464-4216',34,7),
('si-S150001454','옥성초등학교','경북','구미시','읍·면 지역',36.296820233,128.2760416784,'http://school.gyo6.net/okseong','054-481-0033',15,5),
('si-S150001461','장천초등학교','경북','구미시','읍·면 지역',36.1307171502,128.4946955589,'http://school.gyo6.net/jces','054-471-5010',32,7),
('si-S150001465','지산초등학교','경북','구미시','동 지역',36.1404201359,128.3445175681,'https://school.gyo6.net/jisan','054-455-6584',31,7),
('si-S150001466','해평초등학교','경북','구미시','읍·면 지역',36.2035432121,128.3908270062,'https://school.gyo6.net/hphome','054-474-4049',34,7),
('si-S150001655','감천초등학교','경북','김천시','읍·면 지역',36.065444085,128.1258403175,'http://school.gyo6.net/gmes','054-431-0006',38,7),
('si-S150001656','개령서부초등학교','경북','김천시','읍·면 지역',36.1569906026,128.1522661035,'https://school.gyo6.net/gaeseoes','054-436-5272',33,7),
('si-S150001657','개령초등학교','경북','김천시','읍·면 지역',36.1680698678,128.187081296,'https://school.gyo6.net/gaeryeong','054-436-5011',48,7),
('si-S150001677','김천서부초등학교','경북','김천시','동 지역',36.1227085744,128.1069971586,'https://school.gyo6.net/gcseobu','054-434-9980',52,7),
('si-S150001679','김천중앙초등학교','경북','김천시','동 지역',36.1203835112,128.1174852566,'http://school.gyo6.net/gjaes','054-432-7735',57,8),
('si-S150001686','대덕초등학교','경북','김천시','읍·면 지역',35.9175965207,127.9716952022,'http://school.gyo6.net/daeduk','054-435-1013',19,4),
('si-S150001688','대룡초등학교','경북','김천시','읍·면 지역',36.1247492609,128.0489706037,'https://school.gyo6.net/bigdragon','054-436-6116',25,7),
('si-S150001705','아천초등학교','경북','김천시','읍·면 지역',36.178758992,128.1164952957,'http://school.gyo6.net/acheon','054-430-3008',60,6),
('si-S150001685','아천초등학교능치분교장','경북','김천시','읍·면 지역',36.232117689,128.0651265809,'http://neungchi.es.kr','054-435-5866',23,4),
('si-S150001715','위량초등학교','경북','김천시','읍·면 지역',36.2023328076,128.160855785,'https://school.gyo6.net/wiryanges','054-430-5111',29,6),
('si-S150001721','조마초등학교','경북','김천시','읍·면 지역',36.0326946143,128.0993232668,'http://school.gyo6.net/jomaes','054-437-6862',33,6),
('si-S150006632','지품천초등학교','경북','김천시','읍·면 지역',35.9860040352,128.0265452032,'https://school.gyo6.net/jpce','054-434-5755',19,5),
('si-S150001724','지품천초등학교증산분교장','경북','김천시','읍·면 지역',35.9022151436,128.0358984682,'http://school.gyo6.net/kjs','054-437-0514',22,4),
('si-S150001730','직지초등학교','경북','김천시','읍·면 지역',36.1230903654,128.0218469302,'https://school.gyo6.net/jikjies','054-436-4469',35,7),
('si-S150001800','농암초등학교','경북','문경시','읍·면 지역',36.6028024518,128.0034528667,'https://school.gyo6.net/nongam','054-571-2288',21,5),
('si-S150001804','당포초등학교','경북','문경시','읍·면 지역',36.7524746122,128.1525367903,'http://school.gyo6.net/dangpoes','054-572-0212',47,7),
('si-S150001806','동로초등학교','경북','문경시','읍·면 지역',36.7715431382,128.314653311,'http://school.gyo6.net/dongro','054-553-8234',41,7),
('si-S150001809','동성초등학교','경북','문경시','읍·면 지역',36.6821648913,128.1270176226,'http://school.gyo6.net/dongseong','054-571-1717',17,5),
('si-S150001820','산북초등학교','경북','문경시','읍·면 지역',36.6554504187,128.2572828983,'https://school.gyo6.net/sanbuk','054-552-7100',36,6),
('si-S150001824','산양초등학교','경북','문경시','읍·면 지역',36.6106079525,128.252964442,'https://school.gyo6.net/sanyang','054-554-0632',29,6),
('si-S150001831','신기초등학교','경북','문경시','동 지역',36.6402931099,128.1678276076,'https://school.gyo6.net/singie','054-553-4128',28,6),
('si-S150001834','영순초등학교','경북','문경시','읍·면 지역',36.5791564514,128.2447246461,'http://school.gyo6.net/yeongsun','054-552-6017',42,8),
('si-S150001837','용흥초등학교','경북','문경시','읍·면 지역',36.7877838553,128.1582769969,'https://school.gyo6.net/mgyongheung','054-571-2504',15,3),
('si-S150001842','점촌북초등학교','경북','문경시','동 지역',36.6265773478,128.1568750037,'http://school.gyo6.net/jeomchonbuk','054-553-5041',33,6),
('si-S150001843','점촌중앙초등학교','경북','문경시','동 지역',36.5991221603,128.1949485081,'http://school.gyo6.net/jeomchonjungang','054-553-0724',58,8),
('si-S150001850','호계초등학교','경북','문경시','읍·면 지역',36.6349512515,128.2058369079,'https://school.gyo6.net/hogye','054-553-7212',34,6),
('si-S150001930','도촌초등학교','경북','봉화군','읍·면 지역',36.8802441847,128.6860175812,'https://school.gyo6.net/idochon','054-672-0392',36,7),
('si-S150001932','동양초등학교','경북','봉화군','읍·면 지역',36.912897878,128.791255001,'https://school.gyo6.net/dongyang','054-672-8858',20,6),
('si-S150001935','명호초등학교','경북','봉화군','읍·면 지역',36.8562855011,128.8990904043,'https://school.gyo6.net/myounghoes','054-672-1050',19,4),
('si-S150001939','물야초등학교','경북','봉화군','읍·면 지역',36.9797975241,128.736627406,'http://school.gyo6.net/mulyaes','054-672-2009',28,7),
('si-S150001945','법전중앙초등학교','경북','봉화군','읍·면 지역',36.9146771247,128.8776483456,'https://school.gyo6.net/beobjeon','054-672-4509',22,6),
('si-S150001948','봉성초등학교','경북','봉화군','읍·면 지역',36.8854727292,128.8149663582,'https://school.gyo6.net/bwbongseong','054-672-9044',18,5),
('si-S150001955','상운초등학교','경북','봉화군','읍·면 지역',36.8304122138,128.7539970465,'https://school.gyo6.net/sanguncho','054-672-5011',10,3),
('si-S150001957','서벽초등학교','경북','봉화군','읍·면 지역',37.0086062761,128.8336769753,'http://school.gyo6.net/seobyeok/','054-672-4002',15,5),
('si-S150001964','소천초등학교','경북','봉화군','읍·면 지역',36.9380558772,129.0022200534,'https://school.gyo6.net/socheones','054-672-7414',10,3),
('si-S150001980','재산초등학교','경북','봉화군','읍·면 지역',36.817038426,128.9634771676,'https://school.gyo6.net/jsfriend','054-672-8024',7,3),
('si-S150002042','공검초등학교','경북','상주시','읍·면 지역',36.5158815518,128.1537156518,'http://school.gyo6.net/gonggeom','054-541-1710',16,4),
('si-S150002046','낙동초등학교','경북','상주시','읍·면 지역',36.3762647417,128.2475188256,'https://school.gyo6.net/nakdong','054-532-5040',26,5),
('si-S150002049','낙서초등학교','경북','상주시','읍·면 지역',36.4072758939,128.021150461,'http://school.gyo6.net/nakse','054-533-4650',29,5),
('si-S150002058','모서초등학교','경북','상주시','읍·면 지역',36.3427195971,127.9615072346,'https://school.gyo6.net/moseoes','054-533-2184',17,4),
('si-S150002063','백원초등학교','경북','상주시','읍·면 지역',36.4798744425,128.1724674959,'https://school.gyo6.net/backwon','054-532-8526',49,7),
('si-S150002064','사벌초등학교','경북','상주시','읍·면 지역',36.4678231638,128.2084062362,'https://school.gyo6.net/sabeol','054-532-8115',40,7),
('si-S150002072','상주동부초등학교','경북','상주시','동 지역',36.4177540397,128.2080492076,'https://school.gyo6.net/sjdb','054-533-3482',31,8),
('si-S150002087','옥산초등학교','경북','상주시','읍·면 지역',36.2876413133,128.0975726422,'https://school.gyo6.net/oksan','054-532-3906',25,6),
('si-S150002089','외남초등학교','경북','상주시','읍·면 지역',36.3644431028,128.099938346,'https://school.gyo6.net/oenam','054-532-9005',38,6),
('si-S150002091','외서초등학교','경북','상주시','읍·면 지역',36.479815297,128.1073513814,'http://school.gyo6.net/sjos','054-532-7010',14,4),
('si-S150002100','은척초등학교','경북','상주시','읍·면 지역',36.5319111345,128.0709338582,'http://school.gyo6.net/euncheok','054-541-3405',12,3),
('si-S150002101','은척초등학교무릉분교장','경북','상주시','읍·면 지역',36.5777907877,128.0884476156,'http://school.gyo6.net/euncheok','054-541-5925',19,4),
('si-S150002103','이안초등학교','경북','상주시','읍·면 지역',36.5788635412,128.1444851602,'http://school.gyo6.net/ian','054-541-5380',33,7),
('si-S150002107','중동초등학교','경북','상주시','읍·면 지역',36.4296845494,128.2678516271,'https://school.gyo6.net/sjjungdong','054-532-9505',17,4),
('si-S150002110','중모초등학교','경북','상주시','읍·면 지역',36.3010984072,127.9600386411,'https://school.gyo6.net/jungmoes','054-533-4084',33,7),
('si-S150002112','청리초등학교','경북','상주시','읍·면 지역',36.3333436955,128.1307880344,'https://school.gyo6.net/cheongri','054-532-6041',8,4),
('si-S150002116','함창중앙초등학교','경북','상주시','읍·면 지역',36.5740062895,128.1769099829,'https://school.gyo6.net/hcja','054-541-3117',23,5),
('si-S150002121','화동초등학교','경북','상주시','읍·면 지역',36.3921587729,127.9512774843,'http://school.gyo6.net/hwadong','054-533-9720',21,6),
('si-S150002123','화령초등학교','경북','상주시','읍·면 지역',36.4467390049,127.9525859059,'https://school.gyo6.net/hwaryeonges','054-533-0101',45,7),
('si-S150002126','화북초등학교','경북','상주시','읍·면 지역',36.5674337945,127.9110170855,'https://school.gyo6.net/hwabukes','054-533-8685',15,4),
('si-S150002128','화북초등학교입석분교장','경북','상주시','읍·면 지역',36.6379729803,127.8863670483,'https://school.gyo6.net/hwabukes','054-536-8849',3,1),
('si-S150002205','가천초등학교','경북','성주군','읍·면 지역',35.8851555569,128.1675219115,'https://school.gyo6.net/gacheon','054-932-4017',18,4),
('si-S150002211','대가초등학교','경북','성주군','읍·면 지역',35.9089343173,128.2222216206,'https://school.gyo6.net/daega','054-932-6105',28,7),
('si-S150002213','대동초등학교','경북','성주군','읍·면 지역',35.8580413435,128.358100859,'https://school.gyo6.net/daedong','054-932-2227',16,5),
('si-S150002216','도원초등학교','경북','성주군','읍·면 지역',35.8969026079,128.382030845,'http://school.gyo6.net/dowon','054-932-0960',23,5),
('si-S150002221','벽진초등학교','경북','성주군','읍·면 지역',35.9512316605,128.2158770805,'https://school.gyo6.net/bj','054-932-7945',14,4),
('si-S150002225','선남초등학교','경북','성주군','읍·면 지역',35.9065697106,128.3520077669,'http://school.gyo6.net/seonnames','054-932-1010',17,4),
('si-S150002231','수륜초등학교','경북','성주군','읍·면 지역',35.8340730628,128.1918509365,'http://school.gyo6.net/suryunes','054-932-3009',28,7),
('si-S150002239','월항초등학교','경북','성주군','읍·면 지역',35.948941658,128.3134606319,'http://school.gyo6.net/whes','054-932-9013',21,6),
('si-S150002240','월항초등학교지방분교장','경북','성주군','읍·면 지역',35.9870749194,128.289578614,'https://www.gbang.school.gyo6.net','054-933-8716',10,4),
('si-S150002244','초전초등학교','경북','성주군','읍·면 지역',35.9764662698,128.2624784076,'https://school.gyo6.net/chojun','054-932-8042',55,7),
('si-S150002303','길안초등학교','경북','안동시','읍·면 지역',36.4548651567,128.8961376383,'https://school.gyo6.net/giranes','054-822-1524',17,5),
('si-S150002311','남선초등학교','경북','안동시','읍·면 지역',36.5248648787,128.7686809855,'http://school.gyo6.net/namseones','054-822-1808',27,6),
('si-S150002312','남후초등학교','경북','안동시','읍·면 지역',36.5219068882,128.6918625412,'https://school.gyo6.net/namhoo','054-859-1773',50,7),
('si-S150002318','녹전초등학교','경북','안동시','읍·면 지역',36.7410487618,128.7741182543,'http://school.gyo6.net/nokjun','054-856-0508',2,1),
('si-S150006027','녹전초등학교원천분교장','경북','안동시','읍·면 지역',36.7910552421,128.7572844042,'http://school.gyo6.net/nokjun','054-843-2331',5,2),
('si-S150002331','북후초등학교','경북','안동시','읍·면 지역',36.6762905526,128.6970811773,'http://school.gyo6.net/bukhu','054-859-5008',17,5),
('si-S150002337','서선초등학교','경북','안동시','읍·면 지역',36.5909445466,128.6394944204,'https://school.gyo6.net/seoseon','054-843-4108',41,6),
('si-S150002338','서후초등학교','경북','안동시','읍·면 지역',36.6177074853,128.6629971,'https://school.gyo6.net/seohu','054-852-3016',32,7),
('si-S150002341','송천초등학교','경북','안동시','동 지역',36.5462339146,128.7923100875,'http://school.gyo6.net/songcheon','054-823-2746',47,7),
('si-S150002342','신성초등학교','경북','안동시','읍·면 지역',36.5250007292,128.4622874808,'http://school.gyo6.net/sinsunges','054-841-2066',56,6),
('si-S150002343','안동동부초등학교','경북','안동시','동 지역',36.5665075336,128.7370086547,'http://school.gyo6.net/addongbues','054-859-2039',52,7),
('si-S150002362','와룡초등학교','경북','안동시','읍·면 지역',36.6195638274,128.7685756471,'https://school.gyo6.net/waryonges','054-857-0819',43,7),
('si-S150002368','월곡초등학교','경북','안동시','읍·면 지역',36.6618866149,128.8880127457,'http://school.gyo6.net/wolgokes','054-822-1507',6,2),
('si-S150002377','일직초등학교','경북','안동시','읍·면 지역',36.4842064641,128.6575186833,'http://school.gyo6.net/iljik','054-858-4590',28,7),
('si-S150002379','임동초등학교','경북','안동시','읍·면 지역',36.5701135977,128.920773916,'https://school.gyo6.net/imdong','054-822-5802',10,3),
('si-S150002387','임하초등학교','경북','안동시','읍·면 지역',36.5265278968,128.8280801572,'http://school.gyo6.net/imha','054-822-3007',9,3),
('si-S150002494','남정초등학교','경북','영덕군','읍·면 지역',36.2837186918,129.372164873,'https://school.gyo6.net/namjeonges','054-732-5213',21,6),
('si-S150002502','병곡초등학교','경북','영덕군','읍·면 지역',36.6018834014,129.4091342399,'http://school.gyo6.net/ydbg','054-732-2006',16,5),
('si-S150002522','원황초등학교','경북','영덕군','읍·면 지역',36.5693388543,129.3933973985,'https://school.gyo6.net/wonhwang','054-732-2711',6,3),
('si-S150002527','지품초등학교','경북','영덕군','읍·면 지역',36.4503273,129.2813414917,'https://school.gyo6.net/chipumes','054-732-3014',26,6),
('si-S150002533','창수초등학교','경북','영덕군','읍·면 지역',36.5451229423,129.342021353,'https://school.gyo6.net/changsu','054-733-6015',22,5),
('si-S150002538','창수초등학교인천분교장','경북','영덕군','읍·면 지역',36.6342216913,129.2945921373,null,'054-732-6079',19,5),
('si-S150002543','축산항초등학교','경북','영덕군','읍·면 지역',36.5096918815,129.4422040602,'http://chuksanhang.school.gyo6.net','054-732-4031',11,3),
('si-S150002594','석보초등학교','경북','영양군','읍·면 지역',36.5584800228,129.1230097656,'https://school.gyo6.net/seokbo','054-682-8008',29,7),
('si-S150002597','수비초등학교','경북','영양군','읍·면 지역',36.7659656403,129.2019213045,'https://school.gyo6.net/subies','054-682-9007',14,4),
('si-S150002606','영양중앙초등학교','경북','영양군','읍·면 지역',36.6639234996,129.1200567506,'http://school.gyo6.net/yyja/','054-683-2921',37,6),
('si-S150002610','일월초등학교','경북','영양군','읍·면 지역',36.7016462582,129.1278372947,'https://school.gyo6.net/il-wol','054-682-5008',21,5),
('si-S150002613','일월초등학교청기분교장','경북','영양군','읍·면 지역',36.6997124336,129.0582945759,'https://school.gyo6.net/il-wol','054-683-6008',6,2),
('si-S150002615','입암초등학교','경북','영양군','읍·면 지역',36.5997121484,129.0873011167,'https://school.gyo6.net/ibam','054-682-4008',34,7),
('si-S150002671','문수초등학교','경북','영주시','읍·면 지역',36.7742133787,128.6334304928,'http://school.gyo6.net/munsu','054-637-2011',43,7),
('si-S150002677','봉현초등학교','경북','영주시','읍·면 지역',36.8473786059,128.5257872903,'https://school.gyo6.net/bonghyeon','054-636-2280',39,7),
('si-S150002680','부석초등학교','경북','영주시','읍·면 지역',36.9809356836,128.6554671533,'https://school.gyo6.net/buseok','054-638-0252',39,6),
('si-S150002683','순흥초등학교','경북','영주시','읍·면 지역',36.9119240012,128.5770612911,'https://school.gyo6.net/sunheunges','054-633-2006',19,5),
('si-S150002693','영주초등학교','경북','영주시','동 지역',36.8288048641,128.6246646575,'http://school.gyo6.net/yeongju','054-632-1073',54,7),
('si-S150002697','옥대초등학교','경북','영주시','읍·면 지역',36.9507787593,128.6198789184,'http://school.gyo6.net/okdae','054-633-5007',9,3),
('si-S150002705','장수초등학교','경북','영주시','읍·면 지역',36.7761161736,128.5765545711,'https://school.gyo6.net/yjjangsu','054-637-6007',48,6),
('si-S150002710','평은초등학교','경북','영주시','읍·면 지역',36.7619232915,128.6950157786,'https://school.gyo6.net/yjpea','054-637-4020',29,6),
('si-S150002715','풍기북부초등학교','경북','영주시','읍·면 지역',36.8795075118,128.5256008907,'https://school.gyo6.net/pgb','054-636-8514',28,6),
('si-S150002780','거여초등학교','경북','영천시','읍·면 지역',35.9313935159,128.9094802823,'https://school.gyo6.net/gyschool','054-337-2237',11,3),
('si-S150002781','고경초등학교','경북','영천시','읍·면 지역',36.0032592258,129.0681702041,'http://school.gyo6.net/kogyung','054-336-3075',33,6),
('si-S150002789','대창초등학교','경북','영천시','읍·면 지역',35.8696369074,128.9058138244,'https://school.gyo6.net/dces','054-335-4069',21,6),
('si-S150002792','북안초등학교','경북','영천시','읍·면 지역',35.91502754,129.0111327598,'http://school.gyo6.net/bukan','054-336-6882',14,4),
('si-S150002800','신녕초등학교','경북','영천시','읍·면 지역',36.0460035192,128.7896654069,'https://school.gyo6.net/sinnyeonges','054-336-6650',18,5),
('si-S150002808','영화초등학교','경북','영천시','동 지역',35.9654772284,128.9222761976,'http://school.gyo6.net/yhses','054-337-4370',52,7),
('si-S150002811','임고초등학교','경북','영천시','읍·면 지역',36.021351469,128.9730629482,'https://school.gyo6.net/imgoes','054-335-7004',40,6),
('si-S150002816','자천초등학교','경북','영천시','읍·면 지역',36.109872119,128.9213702808,'https://school.gyo6.net/jachun','054-337-6013',10,3),
('si-S150002817','자천초등학교보현분교장','경북','영천시','읍·면 지역',36.1333783148,129.0469041602,'https://school.gyo6.net/jachun','054-336-8053',3,2),
('si-S150002822','지곡초등학교','경북','영천시','읍·면 지역',36.0605576537,128.8901580578,'http://school.gyo6.net/jigok','054-337-3941',22,5),
('si-S150002827','청통초등학교','경북','영천시','읍·면 지역',35.9952820228,128.8241615781,'https://school.gyo6.net/ct1004es','054-335-1004',28,7),
('si-S150002828','평천초등학교','경북','영천시','읍·면 지역',36.0435360384,128.9861316621,'https://school.gyo6.net/pyungchun','054-335-7216',9,3),
('si-S150002834','화산초등학교','경북','영천시','읍·면 지역',36.0204620951,128.8549344262,'http://school.gyo6.net/yhwasan','054-335-2848',15,4),
('si-S150002893','감천초등학교','경북','예천군','읍·면 지역',36.7222921431,128.5259996022,'https://school.gyo6.net/ycgamcheones','054-652-7152',16,5),
('si-S150002906','상리초등학교','경북','예천군','읍·면 지역',36.7776731248,128.4203614048,'http://school.gyo6.net/sangri','054-653-1116',5,2),
('si-S150002921','용궁초등학교','경북','예천군','읍·면 지역',36.6094633532,128.2772576607,'https://school.gyo6.net/yonggunges','054-653-6010',14,5),
('si-S150002924','용문초등학교','경북','예천군','읍·면 지역',36.690191755,128.4086049723,'http://school.gyo6.net/yongmoones','054-655-8603',27,7),
('si-S150002933','유천초등학교','경북','예천군','읍·면 지역',36.6378045566,128.3787148323,'http://school.gyo6.net/yucheon1','054-653-4611',22,6),
('si-S150002936','은풍초등학교','경북','예천군','읍·면 지역',36.7468516851,128.4424211146,'https://school.gyo6.net/eunpunges','054-652-7956',17,5),
('si-S150002941','지보초등학교','경북','예천군','읍·면 지역',36.5476841115,128.3892047216,'http://school.gyo6.net/chibo','054-653-3012',46,7),
('si-S150002945','풍양초등학교','경북','예천군','읍·면 지역',36.5126081148,128.2999052273,'https://school.gyo6.net/pymast','054-653-7307',20,5),
('si-S150003001','남양초등학교','경북','울릉군','읍·면 지역',37.4688674371,130.8399765496,'https://school.gyo6.net/ulny','054-791-4940',15,4),
('si-S150003006','저동초등학교','경북','울릉군','읍·면 지역',37.4960884368,130.9029297679,'https://school.gyo6.net/uljeodonges','054-791-2279',48,6),
('si-S150003007','천부초등학교','경북','울릉군','읍·면 지역',37.5366088827,130.8715820838,'https://school.gyo6.net/cbes','054-791-6021',20,5),
('si-S150003043','기성초등학교','경북','울진군','읍·면 지역',36.7978647538,129.4493424349,'http://school.gyo6.net/e-kiseonges','054-787-6010',23,5),
('si-S150003048','노음초등학교','경북','울진군','읍·면 지역',36.9586661869,129.3915687575,'http://school.gyo6.net/noeumes','054-782-4414',50,6),
('si-S150003055','매화초등학교','경북','울진군','읍·면 지역',36.9142443033,129.3819723676,'https://school.gyo6.net/maehwa','054-782-7011',20,5),
('si-S150003061','부구초등학교삼당분교장','경북','울진군','읍·면 지역',37.0406628507,129.3223119383,null,'054-782-9804',2,1),
('si-S150003065','삼근초등학교','경북','울진군','읍·면 지역',36.9355916767,129.2460865963,'https://school.gyo6.net/samgunes','054-782-9005',11,3),
('si-S150003081','온정초등학교','경북','울진군','읍·면 지역',36.7254844415,129.3461732978,'https://school.gyo6.net/onjunges','054-787-3011',19,5),
('si-S150003096','평해초등학교','경북','울진군','읍·면 지역',36.7234356491,129.4383762185,'https://school.gyo6.net/phes','054-787-5006',14,5),
('si-S150003100','후포초등학교후포동부분교장','경북','울진군','읍·면 지역',36.6863680529,129.4631109906,'https://school.gyo6.net/hupodongbu','054-788-3889',3,1),
('si-S150003163','구천초등학교','경북','의성군','읍·면 지역',36.3499473322,128.4321250473,'https://school.gyo6.net/guchunes','054-861-2227',10,4),
('si-S150003166','금성초등학교','경북','의성군','읍·면 지역',36.262831029,128.6793532175,'https://school.gyo6.net/igeumsung','054-832-5800',40,7),
('si-S150003156','금성초등학교가음분교장','경북','의성군','읍·면 지역',36.2318860017,128.7275793874,'https://school.gyo6.net/gaeum','054-833-9595',3,2),
('si-S150003170','다인초등학교','경북','의성군','읍·면 지역',36.4491836075,128.3577105628,'https://school.gyo6.net/dain','054-861-6362',19,4),
('si-S150003176','단촌초등학교','경북','의성군','읍·면 지역',36.4254348218,128.6710572549,'http://school.gyo6.net/danchon','054-833-2515',20,6),
('si-S150003180','도리원초등학교','경북','의성군','읍·면 지역',36.3003974804,128.5789466509,'https://school.gyo6.net/doriwones','054-832-2888',52,7),
('si-S150003227','비안초등학교','경북','의성군','읍·면 지역',36.3376249455,128.4953030591,'http://school.gyo6.net/bian','054-861-7015',33,6),
('si-S150003209','안평초등학교','경북','의성군','읍·면 지역',36.3765709294,128.5814167843,'https://school.gyo6.net/apes','054-833-7566',5,2),
('si-S150003211','안평초등학교신평분교장','경북','의성군','읍·면 지역',36.4737708942,128.5044928134,'http://ap.es.kr','054-862-1907',5,2),
('si-S150003216','옥전초등학교','경북','의성군','읍·면 지역',36.393999007,128.8073797021,'http://school.gyo6.net/okjeon','054-833-3481',7,2),
('si-S150003223','의성남부초등학교','경북','의성군','읍·면 지역',36.3429110773,128.7017656536,'http://school.gyo6.net/usnambu','054-832-0131',46,8),
('si-S150003225','의성북부초등학교','경북','의성군','읍·면 지역',36.3616525968,128.6926730455,'https://school.gyo6.net/bb','054-834-2059',14,4),
('si-S150003232','점곡초등학교','경북','의성군','읍·면 지역',36.4250656539,128.7609195734,'http://school.gyo6.net/jeomgok','054-833-4033',22,4),
('si-S150003238','춘산초등학교','경북','의성군','읍·면 지역',36.2383211204,128.8127177133,'https://school.gyo6.net/chunsanes','054-833-4824',7,2),
('si-S150003300','각남초등학교','경북','청도군','읍·면 지역',35.6427647178,128.6571446877,'https://school.gyo6.net/kaknames','054-372-6086',13,4),
('si-S150003303','금천초등학교','경북','청도군','읍·면 지역',35.6793234685,128.8945834549,'https://school.gyo6.net/geumcheones','054-372-3187',29,6),
('si-S150003307','남성현초등학교','경북','청도군','읍·면 지역',35.6964652092,128.7164033567,'http://school.gyo6.net/nsh','054-373-1855',37,6),
('si-S150003311','덕산초등학교','경북','청도군','읍·면 지역',35.7052339802,128.5834702961,'https://school.gyo6.net/dugsan','054-372-7009',8,3),
('si-S150003314','동산초등학교','경북','청도군','읍·면 지역',35.6674670617,128.8548536983,'https://school.gyo6.net/chdongsanes','054-372-5086',11,3),
('si-S150003326','유천초등학교','경북','청도군','읍·면 지역',35.5733729212,128.7649132161,'https://school.gyo6.net/ucheon','054-372-1046',10,3),
('si-S150003332','청도중앙초등학교','경북','청도군','읍·면 지역',35.6473265729,128.7519832493,'http://school.gyo6.net/cdjaes','054-372-0851',59,7),
('si-S150003337','풍각초등학교','경북','청도군','읍·면 지역',35.6434818591,128.6159140634,'http://school.gyo6.net/pk','054-372-2086',58,7),
('si-S150003339','화양초등학교','경북','청도군','읍·면 지역',35.6477126245,128.7067834031,'https://school.gyo6.net/whayang','054-372-1572',49,7),
('si-S150003384','도평초등학교','경북','청송군','읍·면 지역',36.2905717948,129.0197648714,'http://school.gyo6.net/dopyeong','054-872-1011',30,7),
('si-S150003387','부남초등학교','경북','청송군','읍·면 지역',36.3136806864,129.0978158203,'https://school.gyo6.net/gucheon','054-873-1531',11,3),
('si-S150003399','안덕초등학교','경북','청송군','읍·면 지역',36.2935043821,128.9605248491,'https://school.gyo6.net/andeok','054-872-0186',36,7),
('si-S150003402','이전초등학교','경북','청송군','읍·면 지역',36.357537322,129.1551294648,'https://school.gyo6.net/ijeones','054-874-6934',5,2),
('si-S150003415','파천초등학교','경북','청송군','읍·면 지역',36.4451829505,129.0317870669,'https://school.gyo6.net/pacheon','054-872-2933',38,6),
('si-S150003419','화목초등학교','경북','청송군','읍·면 지역',36.2759944058,128.8948814663,'http://school.gyo6.net/hwamok/','054-872-5010',25,5),
('si-S150003444','가산초등학교','경북','칠곡군','읍·면 지역',36.0800235179,128.5399575198,'https://school.gyo6.net/kcgasan','054-971-7570',40,7),
('si-S150003448','관호초등학교','경북','칠곡군','읍·면 지역',36.0206180214,128.3807051105,'http://school.gyo6.net/gwanhoes','054-974-7340',35,6),
('si-S150003450','낙산초등학교','경북','칠곡군','읍·면 지역',35.9450543436,128.4030873897,'https://school.gyo6.net/naksan','054-976-1603',47,7),
('si-S150003452','동명동부초등학교','경북','칠곡군','읍·면 지역',36.0060890674,128.5930556892,'https://school.gyo6.net/dmdb','054-975-6606',22,6),
('si-S150003453','동명초등학교','경북','칠곡군','읍·면 지역',35.9870706681,128.5544678684,'https://school.gyo6.net/dong-myunges','054-976-6385',38,7),
('si-S150003456','매원초등학교','경북','칠곡군','읍·면 지역',35.9950308182,128.4294684009,'https://school.gyo6.net/gbmaewon','054-971-3949',42,6),
('si-S150003460','숭산초등학교','경북','칠곡군','읍·면 지역',36.0538402587,128.3144470037,'http://school.gyo6.net/sungsanses','054-972-4612',25,7),
('si-S150003461','신동초등학교','경북','칠곡군','읍·면 지역',35.9568837203,128.4901758823,'https://school.gyo6.net/sindonges','054-972-9183',33,7),
('si-S150003474','지천초등학교','경북','칠곡군','읍·면 지역',35.9058251367,128.4985354526,'http://school.gyo6.net/jicheones','053-313-2407',29,4),
('si-S150003475','학림초등학교','경북','칠곡군','읍·면 지역',36.1052277936,128.4910987256,'http://school.gyo6.net/haklimes','054-971-7075',47,7),
('si-S150003551','곡강초등학교','경북','포항시','읍·면 지역',36.1306737281,129.3489250019,'http://school.gyo6.net/gokgang','054-261-0121',58,7),
('si-S150003555','구룡포초등학교','경북','포항시','읍·면 지역',35.9907284773,129.5520531686,'https://school.gyo6.net/grp','054-276-2531',42,7),
('si-S150003558','기계초등학교','경북','포항시','읍·면 지역',36.0722051759,129.2035360035,'http://school.gyo6.net/gigyees','054-243-2102',42,7),
('si-S150003563','기북초등학교','경북','포항시','읍·면 지역',36.1294006078,129.167651773,'https://school.gyo6.net/gibukes','054-249-5020',16,5),
('si-S150003566','남성초등학교','경북','포항시','읍·면 지역',35.9703534558,129.3594641935,'https://school.gyo6.net/phnamsung','054-285-0980',19,5),
('si-S150003572','대보초등학교','경북','포항시','읍·면 지역',36.0785334643,129.5572022011,'https://school.gyo6.net/daeboes','054-284-8801',9,3),
('si-S150003574','대송초등학교','경북','포항시','읍·면 지역',35.9839245273,129.3624269639,'https://school.gyo6.net/daesonges','054-285-3218',28,7),
('si-S150003587','문충초등학교','경북','포항시','읍·면 지역',35.9307837189,129.3984304699,'http://school.gyo6.net/munchung','054-292-2239',47,6),
('si-S150003599','송라초등학교','경북','포항시','읍·면 지역',36.2289052586,129.3557040481,'https://school.gyo6.net/songlaes','054-243-5505',20,5),
('si-S150003603','신광초등학교','경북','포항시','읍·면 지역',36.1295221626,129.261998873,'http://school.gyo6.net/singwang','054-243-0008',51,7),
('si-S150003607','양포초등학교','경북','포항시','읍·면 지역',35.8757403839,129.5131523509,'https://school.gyo6.net/pyp','054-284-0276',26,5),
('si-S150003613','용흥초등학교','경북','포항시','동 지역',36.0389702994,129.349525144,'https://school.gyo6.net/yongheung','054-246-7027',54,7),
('si-S150003614','월포초등학교','경북','포항시','읍·면 지역',36.2030007597,129.3679247435,'https://school.gyo6.net/weolpo-pes','054-232-3505',13,5),
('si-S150003620','장기초등학교','경북','포항시','읍·면 지역',35.8970170788,129.4943073521,'https://school.gyo6.net/janggie','054-284-8013',41,6),
('si-S150003628','죽도초등학교','경북','포항시','동 지역',36.0220272085,129.3561755467,'https://school.gyo6.net/jukdo/main.do?sysId=jukdo','054-274-2612',59,7),
('si-S150003631','죽장초등학교','경북','포항시','읍·면 지역',36.1597490116,129.0913588654,'https://school.gyo6.net/jukjang','054-243-3101',15,5),
('si-S150003638','죽천초등학교','경북','포항시','읍·면 지역',36.0982522235,129.4279184358,'https://school.gyo6.net/jukcheon','054-251-3585',25,5),
('si-S150003641','청림초등학교','경북','포항시','동 지역',35.9954264015,129.4044539433,'https://school.gyo6.net/chrim','054-292-3104',59,7),
('si-S150003644','청하초등학교','경북','포항시','읍·면 지역',36.1987111375,129.3377421542,'https://school.gyo6.net/cheongha','054-232-4011',35,7),
('si-S030002193','대구부계초등학교','대구','군위군','읍·면 지역',36.1016268143,128.6633055541,'https://bugye.dge.es.kr','054-380-4400',34,5),
('si-S030002194','대구부계초등학교고매캠퍼스','대구','군위군','읍·면 지역',36.0971688545,128.5823669286,'https://gome.dge.es.kr/','054-380-4300',5,3),
('si-S030002191','대구부계초등학교의흥캠퍼스','대구','군위군','읍·면 지역',36.1753104238,128.7187253361,'https://uihung.dge.es.kr/uihunge/main.do?sysId=uihunge','054-380-4500',3,2),
('si-S030000573','대구동곡초등학교','대구','달성군','읍·면 지역',35.879040778,128.4176545803,'http://donggok.dge.es.kr','053-235-0777',48,7),
('si-S030000574','대구반송초등학교','대구','달성군','읍·면 지역',35.7566555426,128.4946537611,'http://bansong.dge.es.kr','053-235-0392',60,6),
('si-S030000661','대구공산초등학교','대구','동구','동 지역',35.9566069825,128.6900289186,'http://gongsan.dge.es.kr','053-232-2200',51,6),
('si-S030000716','대구해안초등학교','대구','동구','동 지역',35.8962074768,128.6830380069,'http://haean.dge.es.kr','053-232-0951',59,7),
('si-S030000718','대구효동초등학교','대구','동구','동 지역',35.8841514686,128.6447194887,'http://hyodong.dge.es.kr','053-232-3703',55,7),
('si-S030000865','대구경진초등학교','대구','북구','동 지역',35.8916006131,128.617761266,'http://kyungjin.dge.es.kr/','053-233-2668',56,7),
('si-S060000346','장동초등학교','대전','대덕구','동 지역',36.4148982537,127.4358290282,'http://jdes.djsch.kr','042-623-3004',38,6),
('si-S060000333','동명초등학교','대전','동구','동 지역',36.3741092758,127.4742566588,'http://djdmes.djsch.kr/','042-274-2044',46,7),
('si-S060000338','산흥초등학교','대전','동구','동 지역',36.2290324326,127.448454531,'http://sanheunges.djsch.kr','042-273-1098',54,7),
('si-S060000342','세천초등학교','대전','동구','동 지역',36.3416425568,127.4936778492,'http://secheones.djsch.kr/','042-281-3103',47,6),
('si-S060000493','기성초등학교','대전','서구','동 지역',36.2485296674,127.3379613732,'http://giseonges.djsch.kr/','042-585-4611',33,9),
('si-S060000494','기성초등학교길헌분교장','대전','서구','동 지역',36.2417036349,127.3163585194,'http://giseonges.djsch.kr/','042-583-8085',7,4),
('si-S060000528','대전성천초등학교','대전','서구','동 지역',36.3630688132,127.3734780439,'http://seongchones.djsch.kr/','042-483-5026',29,6),
('si-S060000497','남선초등학교','대전','유성구','동 지역',36.2874694961,127.2644747474,'http://namsunes.djsch.kr','042-825-0895',44,6),
('si-S060001211','대덕초등학교도룡분교장','대전','유성구','동 지역',36.3787638611,127.3914197739,'http://daedeokes.djsch.kr','042-864-0004',60,7),
('si-S060000541','봉암초등학교','대전','유성구','동 지역',36.3640981996,127.3477174701,'http://bongames.djsch.kr','042-822-2192',37,7),
('si-S060000286','대전대신초등학교','대전','중구','동 지역',36.3158352605,127.4207329606,'http://djdaesines.djsch.kr','042-253-3847',44,8),
('si-S060000336','산서초등학교','대전','중구','동 지역',36.2669106987,127.4093830706,'http://djsanseoes.djsch.kr','042-285-7221',57,6),
('si-S020001235','가락초등학교','부산','강서구','동 지역',35.1961350923,128.8959449027,'http://school.busanedu.net/garak-e/main.do','051-972-8055',19,7),
('si-S020001246','대사초등학교','부산','강서구','동 지역',35.2203543843,128.938555189,'http://psdaesa.es.kr','051-970-0300',4,6),
('si-S020001247','대상초등학교','부산','강서구','동 지역',35.2151894691,128.9798218711,'http://daesang.es.kr','051-971-6311',32,7),
('si-S020001250','대저초등학교','부산','강서구','동 지역',35.2161360517,128.9547420823,'http://daejeo.es.kr','051-970-0200',20,6),
('si-S020001268','배영초등학교','부산','강서구','동 지역',35.1504997115,128.9458936765,'https://baeyeong.es.kr','051-971-4428',33,7),
('si-S020001290','천가초등학교','부산','강서구','동 지역',35.052175253,128.8308966608,'http://www.chunga.es.kr','051-972-7008',42,7),
('si-S020000800','공덕초등학교','부산','금정구','동 지역',35.2964042501,129.1110616664,'http://www.kongduk.es.kr','051-508-2362',40,7),
('si-S020000805','금성초등학교','부산','금정구','동 지역',35.2509572773,129.0577669497,'http://school.busanedu.net/gumseang-e','051-517-5400',48,7),
('si-S020000825','서명초등학교','부산','금정구','동 지역',35.2152284885,129.0952586098,'http://www.seomyeong.es.kr','051-520-5300',27,7),
('si-S020001677','월평초등학교','부산','기장군','읍·면 지역',35.3599609809,129.138623112,'http://www.bswp.es.kr','051-508-8352',45,7),
('si-S020001681','장안초등학교','부산','기장군','읍·면 지역',35.3466016276,129.2536948848,'http://www.jangancho.es.kr','051-720-1000',59,6),
('si-S020001686','좌천초등학교','부산','기장군','읍·면 지역',35.3121626031,129.2402589678,'http://www.jwacheon.es.kr','051-720-4101',34,7),
('si-S020001689','칠암초등학교','부산','기장군','읍·면 지역',35.298737442,129.2555484561,'https://www.chilam.es.kr','051-727-0526',53,7),
('si-S020000989','가남초등학교','부산','부산진구','동 지역',35.154108181,129.0443562573,'https://www.ga-nam.es.kr','051-893-2702',50,7),
('si-S020001265','모동초등학교','부산','사상구','동 지역',35.1854070058,129.0019397304,'http://modong2.es.kr','051-792-3700',37,7),
('si-S020001288','주학초등학교','부산','사상구','동 지역',35.1459783785,129.0125768459,'http://www.juhak.es.kr','051-327-7471',33,7),
('si-S020001475','신촌초등학교','부산','사하구','동 지역',35.0912056865,128.9805781027,'https://www.shinchon.es.kr','051-207-5984',58,8),
('si-S020002091','부산알로이시오초등학교','부산','서구','동 지역',35.0833970897,129.0160459109,'http://www.aloysius-bs.es.kr','051-231-6580',35,6),
('si-S020001477','아미초등학교','부산','서구','동 지역',35.0986472209,129.0156439812,'http://ami.es.kr/','051-240-6000',24,6),
('si-S020001483','절영초등학교','부산','영도구','동 지역',35.0729483561,129.0631038049,'http://jeolyeong.es.kr','051-403-5648',50,7),
('si-S020001658','반석초등학교','부산','해운대구','동 지역',35.2113849454,129.1249851252,'http://bansuk.es.kr','051-523-8171',51,7),
('si-S010001017','서울등명초등학교','서울','강서구','동 지역',37.5609202802,126.8423606679,'http://dungmyong.sen.es.kr','02-2658-3693',49,6),
('si-S080000045','소정초등학교','세종','세종시','읍·면 지역',36.721147677,127.1590349727,'http://sojeong.sjedues.kr/','044-566-6060',28,7),
('si-S080000047','쌍류초등학교','세종','세종시','읍·면 지역',36.5992978271,127.2099676753,'http://ssr.sjedues.kr','044-863-0250',36,7),
('si-S080000049','연동초등학교','세종','세종시','읍·면 지역',36.5600660899,127.3266772581,'https://yd.sjedues.kr','044-864-9300',25,7),
('si-S080000042','장기초등학교','세종','세종시','읍·면 지역',36.4962783233,127.2058988607,'http://janggi.sjedues.kr','044-857-4066',57,7),
('si-S080000052','전동초등학교','세종','세종시','읍·면 지역',36.656578286,127.2656467258,'http://jeondong.sjedues.kr','044-863-1208',39,7),
('si-S080000056','조치원명동초등학교','세종','세종시','읍·면 지역',36.6011224032,127.3047971574,'http://jmd.sjedues.kr','044-865-2245',58,7),
('si-S070000221','장생포초등학교','울산','남구','동 지역',35.5033183081,129.3679025909,'https://school.use.go.kr/jsp-e/','052-261-7647',24,6),
('si-S070000392','주전초등학교','울산','동구','동 지역',35.5580259987,129.456868031,'http://www.jujeon.es.kr','052-252-1767',42,6),
('si-S070000170','두동초등학교','울산','울주군','읍·면 지역',35.6547952352,129.2025347637,'http://dudong.es.kr','052-283-6400',60,6),
('si-S070000173','두서초등학교','울산','울주군','읍·면 지역',35.6431505594,129.1583113795,'http://duseo.es.kr','052-262-6007',16,4),
('si-S070000181','반곡초등학교','울산','울주군','읍·면 지역',35.6033268344,129.1412160477,'https://school.use.go.kr/bangok-e','052-263-6162',29,7),
('si-S070000183','방기초등학교','울산','울주군','읍·면 지역',35.5069790189,129.0930215083,'https://school.use.go.kr/bangkee-e/M01','052-912-2200',36,6),
('si-S070000189','삼동초등학교','울산','울주군','읍·면 지역',35.5237306554,129.1593449044,'http://www.samdong-us.es.kr','052-264-1175',36,7),
('si-S070000194','삼평초등학교','울산','울주군','읍·면 지역',35.4062390965,129.3225709916,'http://samp.es.kr/','052-239-4097',26,6),
('si-S070000159','상북초등학교소호분교장','울산','울주군','읍·면 지역',35.6706612654,129.0864216631,'http://school.use.go.kr/soho-e','052-264-1880',14,3),
('si-S070000822','서사초등학교','울산','울주군','읍·면 지역',35.5931073298,129.2716460769,'http://school.use.go.kr/seosa-e','052-911-0002',37,7),
('si-S070000199','성동초등학교','울산','울주군','읍·면 지역',35.3855039226,129.341583797,'https://school.use.go.kr/sd-e/M01/','052-710-3301',53,7),
('si-S070000223','척과초등학교','울산','울주군','읍·면 지역',35.6151560578,129.2757180206,'http://www.chukkwa.es.kr','052-211-9002',36,7),
('si-S040000333','교동초등학교','인천','강화군','읍·면 지역',37.7836810115,126.2817198142,'http://kd.icees.kr/','032-932-4021',19,7),
('si-S040000338','내가초등학교','인천','강화군','읍·면 지역',37.7212106638,126.3908013725,'http://naega.icees.kr/main.do','032-932-5829',55,7),
('si-S040000345','명신초등학교','인천','강화군','읍·면 지역',37.7443885329,126.39042083,'http://ms.icees.kr','032-932-6118',52,6),
('si-S040000349','불은초등학교','인천','강화군','읍·면 지역',37.6834065541,126.4870592201,'https://bulen.icees.kr','032-627-0212',56,6),
('si-S040000350','삼산초등학교','인천','강화군','읍·면 지역',37.7038126448,126.321735502,'https://samsan.icees.kr/main.do','032-932-3005',16,5),
('si-S040000354','삼성초등학교','인천','강화군','읍·면 지역',37.7077220444,126.4495411747,'http://samsung.icees.kr','032-937-8577',19,6),
('si-S040000355','서도초등학교','인천','강화군','읍·면 지역',37.6477938289,126.2519017528,'http://sds.icehs.kr','032-932-7005',3,1),
('si-S040000364','송해초등학교','인천','강화군','읍·면 지역',37.7697353374,126.4601183198,'http://songhae.icees.kr','032-550-5900',36,6),
('si-S040000367','양도초등학교','인천','강화군','읍·면 지역',37.6888570296,126.4197225993,'http://yd21.icees.kr/','032-937-2062',50,7),
('si-S040000368','양사초등학교','인천','강화군','읍·면 지역',37.8040237588,126.4217658876,'https://ys.icees.kr/main.do','032-932-5538',34,7),
('si-S040000371','조산초등학교','인천','강화군','읍·면 지역',37.6530233749,126.4375072102,'http://chosan.icees.kr/main.do','032-937-2068',37,7),
('si-S040000373','하점초등학교','인천','강화군','읍·면 지역',37.7736985632,126.4139025235,'https://hajeom.icees.kr','032-933-5180',43,6),
('si-S040000375','해명초등학교','인천','강화군','읍·면 지역',37.6683241365,126.3621728351,'http://hamy.icees.kr','032-932-3278',8,3),
('si-S040000378','화도초등학교','인천','강화군','읍·면 지역',37.6321126618,126.4187276292,'https://hwado.icees.kr','032-937-1083',35,6),
('si-S040001385','인천계양초등학교상야분교장','인천','계양구','동 지역',37.5792012386,126.7802246554,null,'032-544-5533',6,4),
('si-S040001545','인천영종초등학교금산분교장','인천','영종구','동 지역',37.5134457121,126.521492256,'http://yj.icees.kr/','032-746-0014',42,7),
('si-S040000500','인천용유초등학교','인천','영종구','동 지역',37.4482163672,126.4123196627,'http://yongyu.icees.kr/main.do','032-746-7595',27,7),
('si-S040000448','대청초등학교','인천','옹진군','읍·면 지역',37.8328468894,124.6961331435,'http://dce.icees.kr/main.do','032-836-2013',16,5),
('si-S040000450','덕적초등학교','인천','옹진군','읍·면 지역',37.2258244113,126.1482685134,'http://deokjeok.icehs.kr/','032-832-2748',13,5),
('si-S040000455','백령초등학교','인천','옹진군','읍·면 지역',37.9759770293,124.7158269707,'https://br.icees.kr','032-836-0014',41,6),
('si-S040000462','연평초등학교','인천','옹진군','읍·면 지역',37.6640653885,125.7012286403,'https://ypschool.icehs.kr','032-627-1819',18,6),
('si-S040001664','인천공항초등학교신도분교장','인천','옹진군','읍·면 지역',37.5206823912,126.4433392072,'http://gonghang-e.icees.kr/','032-752-4051',9,3),
('si-S040001386','인천남부초등학교이작분교장','인천','옹진군','읍·면 지역',37.176709843,126.2527347359,null,'032-834-6431',3,2),
('si-S040001466','인천용현남초등학교자월분교장','인천','옹진군','읍·면 지역',37.2538547774,126.3064479046,'http://yhn.icees.kr/','032-831-7419',3,2),
('si-S130000480','가평초등학교','전북','고창군','읍·면 지역',35.4776398229,126.7386844123,'https://school.jbedu.kr/jb-gapyeong','063-562-4167',29,7),
('si-S130000481','고수초등학교','전북','고창군','읍·면 지역',35.4044175871,126.6859381956,'http://www.gosu.es.kr','063-562-0005',55,7),
('si-S130000493','고창부안초등학교','전북','고창군','읍·면 지역',35.5117850843,126.6631344415,'http://www.g-buan.es.kr','063-562-2020',16,7),
('si-S130000485','공음초등학교','전북','고창군','읍·면 지역',35.3768993116,126.5114274247,'http://www.gongum.es.kr','063-562-7006',8,5),
('si-S130000486','대산초등학교','전북','고창군','읍·면 지역',35.3285543175,126.5637450723,'https://school.jbedu.kr/jb-daesan','063-562-8072',10,3),
('si-S130000487','대아초등학교','전북','고창군','읍·면 지역',35.4394679735,126.633492569,'http://www.daea.es.kr','063-562-5006',24,6),
('si-S130000489','동호초등학교','전북','고창군','읍·면 지역',35.5075536117,126.4941473685,'http://www.tongho.es.kr','063-563-6298',12,3),
('si-S130000490','매산초등학교','전북','고창군','읍·면 지역',35.3402633951,126.5945436117,'http://www.jb-maesan.es.kr','063-562-8018',15,5),
('si-S130000491','무장초등학교','전북','고창군','읍·면 지역',35.4154146722,126.564303534,'http://www.mujang.es.kr','063-562-9011',53,7),
('si-S130000492','봉암초등학교','전북','고창군','읍·면 지역',35.5584285898,126.6275752682,'http://bong-am.es.kr/','063-562-1717',10,4),
('si-S130000495','상하초등학교','전북','고창군','읍·면 지역',35.4444365076,126.4879693932,'http://www.sangha.es.kr','063-563-0016',21,6),
('si-S130000500','성내초등학교','전북','고창군','읍·면 지역',35.5380547024,126.7447783872,'http://www.seong-nae.es.kr/','063-562-3210',13,7),
('si-S130000501','성송초등학교','전북','고창군','읍·면 지역',35.3563440251,126.644082949,'https://school.jbedu.kr/sungsong','063-563-1006',21,7),
('si-S130000502','신림초등학교','전북','고창군','읍·면 지역',35.4942353594,126.7002028171,'https://sinrim.es.kr','063-562-4010',41,7),
('si-S130000504','심원초등학교','전북','고창군','읍·면 지역',35.5257374997,126.552360888,'http://www.jb-shimwon.es.kr','063-563-5020',36,6),
('si-S130000505','아산초등학교','전북','고창군','읍·면 지역',35.483349227,126.6055244961,'https://school.jbedu.kr/g-asan','063-562-1570',11,4),
('si-S130000510','해리초등학교','전북','고창군','읍·면 지역',35.4657031522,126.5359920319,'https://www.haerii.es.kr','063-563-5319',20,7),
('si-S130000512','흥덕초등학교','전북','고창군','읍·면 지역',35.5191135043,126.7018014753,'http://www.heungdeok.es.kr','063-562-6021',52,7),
('si-S130000576','군산금광초등학교','전북','군산시','동 지역',35.9822737655,126.7065022119,'https://ksgeumgwang.es.kr','063-462-3652',48,6),
('si-S130000598','나포초등학교','전북','군산시','읍·면 지역',36.0308637039,126.8340948039,'http://napo.es.kr','063-453-1006',25,7),
('si-S130000600','대야남초등학교','전북','군산시','읍·면 지역',35.919198374,126.8200887686,'https://school.jbedu.kr/dyanam','063-451-2359',15,5),
('si-S130000604','무녀도초등학교','전북','군산시','읍·면 지역',35.8047081797,126.4238485008,'http://munyeodo.es.kr','063-465-7011',4,3),
('si-S130000605','문창초등학교','전북','군산시','동 지역',35.9567114514,126.655109988,'http://school.jbedu.kr/moonchang','063-466-3008',44,7),
('si-S130000606','미룡초등학교','전북','군산시','동 지역',35.9505124496,126.6844828275,'https://school.jbedu.kr/miryong','063-467-6846',41,7),
('si-S130000607','발산초등학교','전북','군산시','읍·면 지역',35.9591850898,126.7966526707,'https://www.ks-balsan.es.kr','063-451-2156',21,5),
('si-S130000610','서수초등학교','전북','군산시','읍·면 지역',35.982994511,126.8764513023,'https://www.seosu.es.kr','063-453-3021',31,6),
('si-S130000613','성산초등학교','전북','군산시','읍·면 지역',35.9905417196,126.7857399153,'https://school.jbedu.kr/kssan','063-453-0006',34,7),
('si-S130000615','술산초등학교','전북','군산시','읍·면 지역',35.9581731573,126.8620483285,'https://www.kssulsa.es.kr','063-453-3364',15,5),
('si-S130000621','오봉초등학교','전북','군산시','읍·면 지역',35.8888505468,126.7260432008,'http://www.obong.es.kr','063-466-5323',26,5),
('si-S130000623','옥봉초등학교','전북','군산시','읍·면 지역',35.9271719303,126.6413830112,'http://okbong.es.kr','063-471-2005',33,6),
('si-S130000624','옥산초등학교','전북','군산시','읍·면 지역',35.9404345294,126.749329317,'https://www.ksoksan.es.kr','063-464-4015',44,7),
('si-S130000626','임피초등학교','전북','군산시','읍·면 지역',35.9880432322,126.849611868,'http://www.ksimpy.es.kr','063-453-2676',36,7),
('si-S130000627','창오초등학교','전북','군산시','읍·면 지역',35.9850735764,126.8165151119,'https://www.kschango.es.kr','063-453-2201',17,4),
('si-S130000594','해성초등학교','전북','군산시','동 지역',35.9585302181,126.6303114278,'https://www.hessung.es.kr','063-466-2775',24,7),
('si-S130000700','공덕초등학교','전북','김제시','읍·면 지역',35.8945632523,126.9116959993,'https://school.jbedu.kr/gongdeok','063-542-6500',17,7),
('si-S130000701','광활초등학교','전북','김제시','읍·면 지역',35.8344983491,126.7408839656,'http://www.gwanghwal.es.kr/','063-545-1379',16,6),
('si-S130000704','금산초등학교','전북','김제시','읍·면 지역',35.7205647802,127.0322190273,'https://www.kumsan4005.es.kr','063-543-4005',4,2),
('si-S130000707','김제북초등학교','전북','김제시','동 지역',35.8152311997,126.9342683761,'https://kjbuk.es.kr','063-547-8924',57,7),
('si-S130000711','난산초등학교','전북','김제시','읍·면 지역',35.8770464546,126.9950699552,'https://school.jbedu.kr/nansan','063-543-1861',30,7),
('si-S130000712','남양초등학교','전북','김제시','읍·면 지역',35.7833814534,126.974856658,'http://jb-namyang.es.kr','063-546-4167',8,4),
('si-S130000713','만경초등학교','전북','김제시','읍·면 지역',35.8549362141,126.8228688892,'http://mangyg.es.kr','063-542-5789',38,7),
('si-S130000715','백구초등학교','전북','김제시','읍·면 지역',35.8864447559,126.9703630762,'https://www.paekku.es.kr','063-542-2133',13,4),
('si-S130000717','벽량초등학교','전북','김제시','읍·면 지역',35.7305128316,126.847634804,'http://www.gimje-br.es.kr/','063-546-9014',24,7),
('si-S130000719','봉남초등학교','전북','김제시','읍·면 지역',35.7638116587,126.9521849492,'http://school.jbedu.kr/bongnam','063-543-8601',24,7),
('si-S130000720','부용초등학교','전북','김제시','읍·면 지역',35.8769864681,126.9519309934,'http://buyong.es.kr','063-542-2038',6,3),
('si-S130000722','성덕초등학교','전북','김제시','읍·면 지역',35.8197421472,126.807632047,'http://www.kimje-sd.es.kr','063-543-7501',20,6),
('si-S130000727','용동초등학교','전북','김제시','읍·면 지역',35.8543493397,127.0029226433,'http://www.jb-yongdong.es.kr','063-542-3024',13,4),
('si-S130000729','용지초등학교','전북','김제시','읍·면 지역',35.8540247551,126.9578919686,'https://school.jbedu.kr/jb-yongji','063-542-3666',25,7),
('si-S130000730','원평초등학교','전북','김제시','읍·면 지역',35.7185644604,126.9931478808,'http://jb-wonpyong.es.kr','063-543-0811',55,7),
('si-S130000732','월성초등학교','전북','김제시','동 지역',35.7597911925,126.9099045758,'http://www.wolsng.es.kr/','063-548-4728',40,6),
('si-S130000734','종정초등학교','전북','김제시','읍·면 지역',35.8521490652,126.9053267006,'http://jongjeong.es.kr','063-546-8363',49,6),
('si-S130000736','죽산초등학교','전북','김제시','읍·면 지역',35.7732175596,126.8159501936,'http://jb-juksan.es.kr','063-546-3302',21,7),
('si-S130000737','진봉초등학교','전북','김제시','읍·면 지역',35.8472862866,126.78323011,'https://www.jinbong.es.kr','063-543-3013',6,4),
('si-S130000738','청운초등학교','전북','김제시','읍·면 지역',35.8104785118,126.9831509395,'https://www.chung-un.es.kr','063-546-5177',58,7),
('si-S130000740','청하초등학교','전북','김제시','읍·면 지역',35.8929484451,126.8590558635,'https://school.jbedu.kr/cheong-ha','063-543-1067',16,7),
('si-S130000741','초처초등학교','전북','김제시','읍·면 지역',35.7387663977,126.9549370454,'http://choche0123.es.kr','063-543-8062',11,3),
('si-S130000742','치문초등학교','전북','김제시','읍·면 지역',35.9063887422,126.9362225364,'http://chimun.es.kr','063-542-2085',20,6),
('si-S130000743','황강초등학교','전북','김제시','읍·면 지역',35.8760531853,126.9246638379,'https://school.jbedu.kr/hg','063-542-6201',7,3),
('si-S130000744','황산초등학교','전북','김제시','읍·면 지역',35.7962157667,126.9437668565,'https://www.hwangsan.es.kr','063-546-4006',25,7),
('si-S130000807','금지초등학교','전북','남원시','읍·면 지역',35.3334539654,127.2934893387,'http://kumji.es.kr','063-631-7036',16,6),
('si-S130000823','남원대산초등학교','전북','남원시','읍·면 지역',35.4318376219,127.3268986057,'https://school.jbedu.kr/nwds','063-625-0233',18,6),
('si-S130000814','남원서원초등학교','전북','남원시','읍·면 지역',35.4051935399,127.344193714,'http://nwswon.es.kr','063-625-3153',52,6),
('si-S130000817','남원왕치초등학교','전북','남원시','동 지역',35.4341046401,127.382372281,'http://wangchi.es.kr','063-625-9664',44,7),
('si-S130000822','대강초등학교','전북','남원시','읍·면 지역',35.3464958959,127.228507127,'http://daekang.es.kr','063-626-6556',11,6),
('si-S130000827','보절초등학교','전북','남원시','읍·면 지역',35.5138394837,127.4007316662,'https://www.bojeol.es.kr','063-634-4049',12,7),
('si-S130000829','사매초등학교','전북','남원시','읍·면 지역',35.4999376354,127.3608081472,'https://school.jbedu.kr/samae','063-634-8008',35,6),
('si-S130000813','산내초등학교','전북','남원시','읍·면 지역',35.4200236023,127.6270986853,'https://www.nwsannae.es.kr','063-636-3024',46,7),
('si-S130000830','산동초등학교','전북','남원시','읍·면 지역',35.4928772382,127.4774529031,'https://school.jbedu.kr/jb-sandong','063-626-1383',15,4),
('si-S130000831','송동초등학교','전북','남원시','읍·면 지역',35.3551218566,127.3357472234,'https://www.songd.es.kr','063-634-6442',10,5),
('si-S130000832','수지초등학교','전북','남원시','읍·면 지역',35.3371158575,127.3741843715,'https://www.nwsuji.es.kr','063-626-1414',39,6),
('si-S130000833','아영초등학교','전북','남원시','읍·면 지역',35.505710624,127.6097205326,'http://www.ayung.es.kr','063-626-7007',37,7),
('si-S130000834','오동초등학교','전북','남원시','읍·면 지역',35.4270533697,127.4232630179,'http://www.odong-e.es.kr','063-626-9557',48,6),
('si-S130000840','원천초등학교','전북','남원시','읍·면 지역',35.3884553077,127.4453736203,'http://www.jb-wonchon.es.kr','063-625-8305',37,7),
('si-S130000841','이백초등학교','전북','남원시','읍·면 지역',35.4297575941,127.460616994,'https://www.eback.es.kr','063-635-2919',20,7),
('si-S130000845','주생초등학교','전북','남원시','읍·면 지역',35.3831185386,127.3259535547,'https://jusaeng.es.kr','063-631-8932',40,7),
('si-S130000893','괴목초등학교','전북','무주군','읍·면 지역',35.9467155909,127.7160706215,'http://mujugm.es.kr/','063-324-3617',24,6),
('si-S130000894','구천초등학교','전북','무주군','읍·면 지역',35.9091610005,127.7771936659,'http://gucheon.es.kr','063-322-3065',25,7),
('si-S130000899','무풍초등학교','전북','무주군','읍·면 지역',35.9673532388,127.8476454459,'https://school.jbedu.kr/mupung','063-324-4405',10,6),
('si-S130000900','부남초등학교','전북','무주군','읍·면 지역',35.9732283531,127.5594259493,'http://bunam.ms.kr','063-322-0029',8,6),
('si-S130000903','설천초등학교','전북','무주군','읍·면 지역',36.0092177407,127.7888716604,'https://seolcheon.es.kr','063-324-7005',52,7),
('si-S130000904','안성초등학교','전북','무주군','읍·면 지역',35.8656890253,127.6551239918,'http://ansung.es.kr','063-323-2013',57,8),
('si-S130000905','적상초등학교','전북','무주군','읍·면 지역',35.9321188801,127.6559198536,'https://school.jbedu.kr/jeoksang','063-324-6007',15,6),
('si-S130000934','격포초등학교','전북','부안군','읍·면 지역',35.6260889122,126.4743088857,'https://kyokpo.es.kr','063-582-8613',49,7),
('si-S130000937','곰소초등학교','전북','부안군','읍·면 지역',35.5959995078,126.5997861548,'http://gomso.es.kr/','063-582-7029',29,7),
('si-S130000941','동북초등학교','전북','부안군','읍·면 지역',35.7755522427,126.7309933711,'http://www.jb-dongbukcho.es.kr/','063-582-5291',14,4),
('si-S130000944','동진초등학교','전북','부안군','읍·면 지역',35.7536244355,126.7433665656,'http://www.dongjn.es.kr/','063-583-5026',23,7),
('si-S130000947','백룡초등학교','전북','부안군','읍·면 지역',35.7186072823,126.8109787741,'http://baekryong.es.kr','063-581-1999',11,4),
('si-S130000948','백산초등학교','전북','부안군','읍·면 지역',35.7016361472,126.7881774223,'http://jb-baeksan.es.kr','063-581-8602',44,7),
('si-S130000949','변산초등학교','전북','부안군','읍·면 지역',35.663229662,126.5285391571,'http://school.jbedu.kr/byunsan','063-582-8026',24,6),
('si-S130000952','부안남초등학교','전북','부안군','읍·면 지역',35.7018719363,126.7343791383,'https://school.jbedu.kr/buannam','063-584-3289',41,7),
('si-S130000956','영전초등학교','전북','부안군','읍·면 지역',35.6121476469,126.6689214473,'https://www.y-jeon.es.kr','063-582-3006',11,7),
('si-S130000957','우덕초등학교','전북','부안군','읍·면 지역',35.6839354319,126.6764684699,'https://school.jbedu.kr/woodeok','063-582-5011',17,6),
('si-S130000959','위도초등학교','전북','부안군','읍·면 지역',35.5958839403,126.2922969741,'http://wido.es.kr','063-583-3808',10,5),
('si-S130000964','주산초등학교','전북','부안군','읍·면 지역',35.6665031476,126.7143289359,'https://www.jb-jusan.es.kr','063-582-6007',10,6),
('si-S130000966','줄포초등학교','전북','부안군','읍·면 지역',35.5917758096,126.6812887233,'http://www.julpo.es.kr','063-580-1820',39,8),
('si-S130000967','창북초등학교','전북','부안군','읍·면 지역',35.7618942917,126.6939693563,'https://school.jbedu.kr/changbuk','063-584-1501',30,7),
('si-S130000968','하서초등학교','전북','부안군','읍·면 지역',35.717437301,126.6262771644,'https://www.haseocho.es.kr','063-582-4024',20,7),
('si-S130001009','구림초등학교','전북','순창군','읍·면 지역',35.4531587623,127.1015663345,'https://kurim.kr','063-652-8424',19,6),
('si-S130001010','금과초등학교','전북','순창군','읍·면 지역',35.3394931381,127.0872955732,'http://kumgwa.es.kr','063-652-6054',15,6),
('si-S130001013','동계초등학교','전북','순창군','읍·면 지역',35.4405555488,127.2408468827,'https://school.jbedu.kr/donggye','063-652-4043',20,6),
('si-S130001014','동산초등학교','전북','순창군','읍·면 지역',35.4558216168,126.920567578,'http://www.sdong.es.kr','063-652-7449',28,6),
('si-S130001015','복흥초등학교','전북','순창군','읍·면 지역',35.4308442513,126.9322916361,'https://www.bok.es.kr','063-652-1612',35,7),
('si-S130001019','시산초등학교','전북','순창군','읍·면 지역',35.4916896481,126.9809210479,'https://www.sisan.es.kr','063-652-2656',16,3),
('si-S130001020','쌍치초등학교','전북','순창군','읍·면 지역',35.5017244978,127.0028701346,'http://ssangchi.es.kr','063-652-2508',17,5),
('si-S130001022','옥천초등학교','전북','순창군','읍·면 지역',35.3730251049,127.1462717053,'http://www.scok.es.kr','063-653-3595',29,6),
('si-S130001024','유등초등학교','전북','순창군','읍·면 지역',35.3621397752,127.1885608157,'http://www.yudeung.es.kr','063-652-1007',33,6),
('si-S130001025','인계초등학교','전북','순창군','읍·면 지역',35.4142932726,127.1589858288,'https://www.ingye.es.kr','063-652-7007',39,7),
('si-S130001026','적성초등학교','전북','순창군','읍·면 지역',35.3985896642,127.2102212168,'http://www.jugsung.es.kr','063-652-1694',31,6),
('si-S130001027','팔덕초등학교','전북','순창군','읍·면 지역',35.3927449149,127.0974024676,'http://www.paldeok.es.kr','063-652-5888',48,7),
('si-S130001028','풍산초등학교','전북','순창군','읍·면 지역',35.337461671,127.1375486586,'http://www.jb-pungsan.es.kr','063-652-9509',21,7),
('si-S130001058','가천초등학교','전북','완주군','읍·면 지역',36.0329405754,127.2641626963,'https://school.jbedu.kr/kacheon','063-262-9175',23,7),
('si-S130001059','간중초등학교','전북','완주군','읍·면 지역',35.8911854447,127.1813629963,'https://www.ganjung.es.kr','063-243-7012',29,6),
('si-S130001064','구이초등학교','전북','완주군','읍·면 지역',35.7211008353,127.1196638698,'http://gui.es.kr','063-222-0025',45,7),
('si-S130001065','남관초등학교','전북','완주군','읍·면 지역',35.7233272663,127.2336621222,'http://www.namkwan.es.kr','063-232-5252',13,4),
('si-S130001066','대덕초등학교','전북','완주군','읍·면 지역',35.6607714695,127.110671364,'https://www.daedeok.es.kr','063-221-6049',32,5),
('si-S130001067','동상초등학교','전북','완주군','읍·면 지역',35.9577450429,127.293792771,'https://school.jbedu.kr/jb-dongsang','063-243-9017',22,6),
('si-S130001068','동양초등학교','전북','완주군','읍·면 지역',35.844086156,127.2712524432,'https://school.jbedu.kr/jb-dongyang','063-243-1051',20,6),
('si-S130001070','봉동초등학교양화분교장','전북','완주군','읍·면 지역',35.9456328264,127.2051302649,null,'063-261-3302',32,6),
('si-S130001072','봉성초등학교','전북','완주군','읍·면 지역',35.922935895,127.1546392159,'http://bongseong.es.kr','063-261-2215',45,6),
('si-S130001073','비봉초등학교','전북','완주군','읍·면 지역',35.9982881526,127.138673631,'https://school.jbedu.kr/jb-bibong','063-263-6014',49,7),
('si-S130001061','삼우초등학교','전북','완주군','읍·면 지역',35.9672408297,127.1805079573,'http://www.samwoo.es.kr','063-263-4215',59,7),
('si-S130001079','소양서초등학교','전북','완주군','읍·면 지역',35.8594768252,127.210587643,'https://school.jbedu.kr/soyangseo','063-243-8100',44,7),
('si-S130001080','소양초등학교','전북','완주군','읍·면 지역',35.8569969974,127.2346803502,'https://school.jbedu.kr/jb-soyang','063-243-8006',43,7),
('si-S130001081','송광초등학교','전북','완주군','읍·면 지역',35.8856247622,127.2452881903,'http://www.songkwang.es.kr','063-244-8111',26,7),
('si-S130001083','용진초등학교','전북','완주군','읍·면 지역',35.8571793743,127.1765604089,'https://school.jbedu.kr/yongjin','063-243-7010',36,6),
('si-S130001084','운주초등학교','전북','완주군','읍·면 지역',36.0921557829,127.2779073887,'https://unju.es.kr','063-263-7012',14,6),
('si-S130001087','이성초등학교','전북','완주군','읍·면 지역',35.7975741808,127.0450363999,'https://www.iseong.es.kr','063-221-8123',41,7),
('si-S130001088','청명초등학교','전북','완주군','읍·면 지역',35.7516700869,127.1250962788,'https://school.jbedu.kr/jb-cheongmyeong','063-221-9032',22,6),
('si-S130001090','태봉초등학교','전북','완주군','읍·면 지역',35.7455770356,127.1492165396,'https://school.jbedu.kr/jb-taebong','063-221-0075',51,7),
('si-S130001153','낭산초등학교','전북','익산시','읍·면 지역',36.0668968267,127.014861111,'https://school.jbedu.kr/nangsan','063-861-5108',14,4),
('si-S130001154','다송초등학교','전북','익산시','읍·면 지역',36.0414567434,126.9550714791,'https://school.jbedu.kr/jb-dasong','063-861-0303',13,4),
('si-S130001155','망성초등학교','전북','익산시','읍·면 지역',36.1209239378,127.0298936396,'http://mangsung.es.kr','063-861-8707',13,6),
('si-S130001156','미륵초등학교','전북','익산시','읍·면 지역',36.0021657965,127.0224974765,'http://mirk.es.kr','063-836-6258',16,5),
('si-S130001157','삼기초등학교','전북','익산시','읍·면 지역',36.0204115151,126.9850366841,'http://samgi.es.kr','063-858-7273',13,6),
('si-S130001158','석불초등학교','전북','익산시','읍·면 지역',36.0300806629,127.0065860837,'http://seokbul.es.kr','063-858-7027',7,3),
('si-S130001160','성당초등학교','전북','익산시','읍·면 지역',36.1003460251,126.9270988487,'http://school.jbedu.kr/jb-seongdang','063-862-0244',39,6),
('si-S130001162','성북초등학교','전북','익산시','읍·면 지역',36.1468642732,127.0087825916,'https://school.jbedu.kr/sb/M01','063-861-8744',17,5),
('si-S130001169','오산초등학교','전북','익산시','읍·면 지역',35.9419282103,126.9154336616,'http://jbosan.es.kr/','063-841-2087',44,7),
('si-S130001170','왕궁남초등학교','전북','익산시','읍·면 지역',35.9269015209,127.0754907396,'http://jb-wangnam.es.kr','063-291-0516',8,6),
('si-S130001172','왕북초등학교','전북','익산시','읍·면 지역',35.9910195694,127.1040611245,'https://school.jbedu.kr/jbwangbuk','063-832-4102',27,6),
('si-S130001173','용남초등학교','전북','익산시','읍·면 지역',36.0954569996,126.9625028754,'https://school.jbedu.kr/yongnam/','063-861-2612',13,3),
('si-S130001174','용북초등학교','전북','익산시','읍·면 지역',36.1344900724,126.9470838644,'http://yongbuk.es.kr','063-861-3613',8,3),
('si-S130001175','용산초등학교','전북','익산시','읍·면 지역',36.0405225781,126.9378234274,'http://www.yongsan4u.es.kr','063-857-6826',46,6),
('si-S130001176','용성초등학교','전북','익산시','읍·면 지역',36.0562020151,126.9997025516,'http://www.isyongseong.com','063-861-5109',8,3),
('si-S130001177','용안초등학교','전북','익산시','읍·면 지역',36.1204970638,126.9539912372,'http://www.yongan.es.kr','063-861-3610',11,6),
('si-S130001179','웅포초등학교','전북','익산시','읍·면 지역',36.0647522454,126.8782061616,'http://www.ungpho.es.kr','063-862-6513',12,5),
('si-S130001180','이리계문초등학교','전북','익산시','동 지역',35.9734089285,126.9437878048,'http://irigemn.es.kr','063-857-5093',38,7),
('si-S130001182','이리남창초등학교','전북','익산시','동 지역',35.945309019,126.9540087737,'http://nchang.es.kr','063-855-2210',48,6),
('si-S130001183','이리남초등학교','전북','익산시','동 지역',35.9143883286,126.9299631428,'http://www.irinam.es.kr','063-851-1413',43,6),
('si-S130001195','이리삼성초등학교','전북','익산시','동 지역',35.9882973142,126.9760249309,'http://www.jb-samsung.es.kr/','063-834-1048',41,7),
('si-S130001197','이리석암초등학교','전북','익산시','동 지역',35.9355733109,127.0082338759,'http://www.iriseogam.es.kr','063-834-1297',26,7),
('si-S130001200','이리신흥초등학교','전북','익산시','동 지역',35.9349048187,126.978900178,'https://school.jbedu.kr/irisinheung','063-851-4725',51,7),
('si-S130001207','천서초등학교','전북','익산시','읍·면 지역',35.9462388977,127.0360344199,'http://cheonseo.es.kr','063-834-0544',36,7),
('si-S130001208','춘포초등학교','전북','익산시','읍·면 지역',35.9023711502,127.0114007594,'https://school.jbedu.kr/chunpo','063-842-8211',46,7),
('si-S130001209','함라초등학교','전북','익산시','읍·면 지역',36.0596946998,126.9111744504,'http://www.hamra.es.kr','063-856-9851',18,7),
('si-S130001212','황등초등학교','전북','익산시','읍·면 지역',36.0095993455,126.9447071861,'http://school.jbedu.kr/hwangdeung/','063-856-6278',26,7),
('si-S130001213','흥왕초등학교','전북','익산시','읍·면 지역',36.1050770308,126.9970458863,'https://www.h-w.es.kr','063-862-4281',23,7),
('si-S130001308','갈담초등학교','전북','임실군','읍·면 지역',35.5318733677,127.1654097288,'http://jb-galdam.es.kr','063-643-1895',13,6),
('si-S130001311','관촌초등학교','전북','임실군','읍·면 지역',35.6767107885,127.270963251,'https://school.jbedu.kr/jb-kwanchon','063-643-2455',58,7),
('si-S130001313','대리초등학교','전북','임실군','읍·면 지역',35.6594459046,127.2693367212,'http://daery.es.kr','063-642-0778',39,6),
('si-S130001314','덕치초등학교','전북','임실군','읍·면 지역',35.4962365723,127.1481258503,'http://www.duckchi.es.kr','063-643-5063',4,2),
('si-S130001324','마암초등학교','전북','임실군','읍·면 지역',35.6026680931,127.1046242266,'https://school.jbedu.kr/jbmaam','063-222-6090',26,5),
('si-S130001316','삼계초등학교','전북','임실군','읍·면 지역',35.5072290524,127.2769711026,'https://school.jbedu.kr/samgye/','063-642-7506',23,7),
('si-S130001318','성수초등학교','전북','임실군','읍·면 지역',35.6297486069,127.3308420024,'https://school.jbedu.kr/sungsu','063-642-9011',21,7),
('si-S130001320','신평초등학교','전북','임실군','읍·면 지역',35.6573020918,127.2267243753,'http://sinpyung.es.kr/','063-643-7005',8,3),
('si-S130001322','오수초등학교','전북','임실군','읍·면 지역',35.5426115121,127.3283047059,'https://school.jbedu.kr/osu/','063-642-5005',47,7),
('si-S130001323','운암초등학교','전북','임실군','읍·면 지역',35.6637980545,127.1568548341,'http://www.jb-unam.es.kr','063-643-0005',4,3),
('si-S130001325','임실기림초등학교','전북','임실군','읍·면 지역',35.6286168352,127.2901860019,'https://school.jbedu.kr/isklim/','063-642-2155',37,7),
('si-S130001328','지사초등학교','전북','임실군','읍·면 지역',35.5645112013,127.3565472754,'http://www.jisa.es.kr','063-642-4064',32,7),
('si-S130001329','청웅초등학교','전북','임실군','읍·면 지역',35.5713513814,127.2046395373,'https://www.chung-w.es.kr','063-643-9470',19,6),
('si-S130001352','계남초등학교','전북','장수군','읍·면 지역',35.7020438825,127.5784880817,'http://www.gn.es.kr','063-352-0909',21,6),
('si-S130001353','계북초등학교','전북','장수군','읍·면 지역',35.7875328029,127.6170732422,'http://gb.es.kr','063-352-1108',25,7),
('si-S130001358','번암초등학교','전북','장수군','읍·면 지역',35.5344728678,127.5472755418,'http://www.beonam.es.kr','063-353-5546',29,7),
('si-S130001359','번암초등학교동화분교장','전북','장수군','읍·면 지역',35.5680560904,127.557235309,'http://www.dh.es.kr','063-353-5512',8,2),
('si-S130001360','산서초등학교','전북','장수군','읍·면 지역',35.5872276572,127.3946301973,'http://www.jb-sanseo.es.kr','063-351-4138',26,7),
('si-S130001361','수남초등학교','전북','장수군','읍·면 지역',35.625059937,127.5075498748,'https://www.sunamcho.es.kr','063-351-2511',23,7),
('si-S130001368','천천초등학교','전북','장수군','읍·면 지역',35.7356412212,127.5336085665,'http://www.ces.es.kr','063-353-0525',18,7),
('si-S130001427','전주대성초등학교','전북','전주시','동 지역',35.7976187028,127.1778578399,'https://school.jbedu.kr/jjds','063-284-9927',33,7),
('si-S130001436','전주미산초등학교','전북','전주시','동 지역',35.8839794079,127.1096487699,'https://school.jbedu.kr/cjms','063-253-7344',23,6),
('si-S130001456','전주완산초등학교','전북','전주시','동 지역',35.8104012175,127.1435332733,'http://www.wansan.es.kr','063-284-8844',40,7),
('si-S130001460','전주원동초등학교','전북','전주시','동 지역',35.8513850528,127.0332416151,'https://school.jbedu.kr/wondong','063-212-9119',58,7),
('si-S130001468','전주중앙초등학교','전북','전주시','동 지역',35.8149051134,127.15137549,'https://school.jbedu.kr/jb-jungang','063-286-9216',60,7),
('si-S130001474','전주팔복초등학교','전북','전주시','동 지역',35.8636419738,127.0945363875,'https://www.palbok.es.kr','063-211-2774',47,7),
('si-S130001604','감곡초등학교','전북','정읍시','읍·면 지역',35.7186898529,126.9262268808,'http://kamgok.es.kr','063-571-1046',16,6),
('si-S130001605','고부초등학교','전북','정읍시','읍·면 지역',35.6216080086,126.771597029,'http://www.gobu.es.kr','063-536-3020',25,7),
('si-S130001607','교암초등학교','전북','정읍시','동 지역',35.527014425,126.8461549307,'https://school.jbedu.kr/kyoam','063-535-2983',40,7),
('si-S130001608','내장초등학교','전북','정읍시','동 지역',35.5353858267,126.8929017221,'https://school.jbedu.kr/naejang','063-536-5761',42,6),
('si-S130001609','능교초등학교','전북','정읍시','읍·면 지역',35.5680887628,127.0316813288,'https://school.jbedu.kr/neunggyo','063-538-4014',8,7),
('si-S130001611','대흥초등학교','전북','정읍시','읍·면 지역',35.5252039467,126.8079758606,'https://school.jbedu.kr/jb-daeheung','063-534-2013',47,7),
('si-S130001612','덕천초등학교','전북','정읍시','읍·면 지역',35.6212272221,126.8449470177,'https://school.jbedu.kr/deokcheon','063-536-5025',40,7),
('si-S130001616','백암초등학교','전북','정읍시','읍·면 지역',35.6117966487,126.9508992517,'http://www.backam.es.kr','063-534-3274',18,5),
('si-S130001618','보성초등학교','전북','정읍시','읍·면 지역',35.6026740054,126.9280506917,'http://www.jbs.es.kr','063-535-4567',36,7),
('si-S130001620','산외초등학교','전북','정읍시','읍·면 지역',35.6206348321,127.0415967853,'http://www.sanoee.es.kr','063-537-3213',21,7),
('si-S130001622','서신초등학교','전북','정읍시','동 지역',35.5633396064,126.821959763,'http://www.ju-seosin.es.kr','063-535-3509',30,7),
('si-S130001623','소성초등학교','전북','정읍시','읍·면 지역',35.5553532025,126.7779571363,'https://school.jbedu.kr/sosung','063-537-2291',20,6),
('si-S130001624','수곡초등학교','전북','정읍시','읍·면 지역',35.568511362,126.9589861428,'http://school.jbedu.kr/jsukok','063-534-3273',44,7),
('si-S130001629','영산초등학교','전북','정읍시','동 지역',35.5995928532,126.862984206,'http://0san.es.kr','063-531-0451',7,2),
('si-S130001630','영원초등학교','전북','정읍시','읍·면 지역',35.655826869,126.7846674686,'http://www.youngwon.es.kr','063-535-7011',15,6),
('si-S130001632','옹동초등학교','전북','정읍시','읍·면 지역',35.6475495939,126.9769928553,'http://www.ongdong.es.kr/','063-537-8010',26,6),
('si-S130001636','이평초등학교','전북','정읍시','읍·면 지역',35.6630139441,126.8390515356,'https://school.jbedu.kr/ipyong','063-534-1010',32,7),
('si-S130001637','입암초등학교','전북','정읍시','읍·면 지역',35.5055379988,126.7972779312,'https://www.ibarm.es.kr','063-534-2049',28,6),
('si-S130001638','정남초등학교','전북','정읍시','읍·면 지역',35.62234366,126.8649433825,'http://jb-jeongnam.es.kr','063-537-9145',11,3),
('si-S130001639','정우초등학교','전북','정읍시','읍·면 지역',35.6519288601,126.8798165822,'http://school.jbedu.kr/ju4u','063-537-9031',47,7),
('si-S130001645','정일초등학교','전북','정읍시','동 지역',35.5902322383,126.8205849747,'https://www.jeongil.es.kr','063-535-3517',37,7),
('si-S130001646','칠보초등학교','전북','정읍시','읍·면 지역',35.6071006233,126.9904115272,'http://chilbo.es.kr','063-534-3005',16,6),
('si-S130001647','태인초등학교','전북','정읍시','읍·면 지역',35.6547132663,126.9465474552,'http://jb-taein.es.kr','063-534-4006',42,7),
('si-S130001721','동향초등학교','전북','진안군','읍·면 지역',35.8397616653,127.5665849729,'https://donghyang.es.kr','063-432-7502',18,7),
('si-S130001722','마령초등학교','전북','진안군','읍·면 지역',35.7355148545,127.3693757065,'http://www.mary.es.kr','063-432-2513',44,7),
('si-S130001723','백운초등학교','전북','진안군','읍·면 지역',35.6920163089,127.3986380113,'https://www.paegun.es.kr','063-432-6328',28,7),
('si-S130001727','송풍초등학교','전북','진안군','읍·면 지역',35.9647218997,127.5182330011,'http://www.yongdam.ms.kr','063-433-6373',4,5),
('si-S130001728','안천초등학교','전북','진안군','읍·면 지역',35.9006979554,127.5600759544,'https://www.ancheon.hs.kr','063-432-3541',13,6),
('si-S130001730','오천초등학교','전북','진안군','읍·면 지역',35.7762525391,127.4929148715,'http://jb-ochon.es.kr/','063-433-2972',21,6),
('si-S130001731','외궁초등학교','전북','진안군','읍·면 지역',35.7070570449,127.3254238972,'https://school.jbedu.kr/oegung','063-432-8997',24,7),
('si-S130001734','조림초등학교','전북','진안군','읍·면 지역',35.8724867508,127.430380705,'http://www.jres.es.kr','063-432-5549',40,6),
('si-S130001737','주천초등학교','전북','진안군','읍·면 지역',35.9763418316,127.4263092237,'https://school.jbedu.kr/chuchon','063-432-6533',11,6),
('si-S170000292','가마초등학교','제주','서귀포시','읍·면 지역',33.3058888787,126.7997111154,'http://gama.jje.es.kr','064-780-9500',42,6),
('si-S170000299','대정서초등학교','제주','서귀포시','읍·면 지역',33.2322088332,126.2390928852,'http://djseo.jje.es.kr','064-795-5600',51,6),
('si-S170000294','대정초등학교가파분교장','제주','서귀포시','읍·면 지역',33.1690711809,126.2699311724,'http://gapa.jje.es.kr','064-794-7062',1,1),
('si-S170000300','덕수초등학교','제주','서귀포시','읍·면 지역',33.2518012599,126.3044506163,'http://deoksu.jje.es.kr','064-795-7300',57,6),
('si-S170000303','무릉초등학교','제주','서귀포시','읍·면 지역',33.272487594,126.2014778212,'http://murung.jje.es.kr','064-793-5330',43,6),
('si-S170000317','성산초등학교','제주','서귀포시','읍·면 지역',33.468381004,126.9318346519,'http://jjseongsan.jje.es.kr','064-786-4000',49,6),
('si-S170000319','수산초등학교','제주','서귀포시','읍·면 지역',33.4473860426,126.8852856089,'http://jjsusan.jje.es.kr','064-766-6700',54,6),
('si-S170000320','시흥초등학교','제주','서귀포시','읍·면 지역',33.47962575,126.8954470883,'http://jjsiheung.jje.es.kr','064-731-6700',40,7),
('si-S170000322','신례초등학교','제주','서귀포시','읍·면 지역',33.2845626432,126.6320821809,'https://school.jje.go.kr/shinrye/main.do','064-766-5300',48,6),
('si-S170000323','신산초등학교','제주','서귀포시','읍·면 지역',33.3816560884,126.8755792897,'http://sinsan.jje.es.kr','064-780-2810',56,6),
('si-S170000327','예래초등학교','제주','서귀포시','동 지역',33.2463225139,126.3913601707,'http://yerae.jje.es.kr','064-735-8100',58,6),
('si-S170000328','온평초등학교','제주','서귀포시','읍·면 지역',33.4082479692,126.8966851127,'http://onpyung.jje.es.kr','064-780-2700',50,6),
('si-S170000333','태흥초등학교','제주','서귀포시','읍·면 지역',33.2863955413,126.7428412583,'http://taeheung.jje.es.kr','064-766-5000',55,6),
('si-S170000338','하례초등학교','제주','서귀포시','읍·면 지역',33.2647664068,126.6308472366,'http://harye.jje.es.kr','064-760-5600',38,6),
('si-S170000343','흥산초등학교','제주','서귀포시','읍·면 지역',33.3001303186,126.7652842432,'https://heungsan.jje.es.kr','064-730-2800',39,6),
('si-S170000178','구좌중앙초등학교','제주','제주시','읍·면 지역',33.5516939612,126.7976425506,'http://kujwa.jje.es.kr','064-780-7500',44,6),
('si-S170000179','귀덕초등학교','제주','제주시','읍·면 지역',33.4424194154,126.2934544864,'http://gwideok.jje.es.kr','064-795-7700',46,6),
('si-S170000180','금악초등학교','제주','제주시','읍·면 지역',33.3568199116,126.2957337817,'http://geumak.jje.es.kr','064-795-7200',57,6),
('si-S170000217','김녕초등학교동복분교장','제주','제주시','읍·면 지역',33.5523501582,126.7135249423,'http://kimnyeong.jje.es.kr','064-780-5900',60,6),
('si-S170000191','송당초등학교','제주','제주시','읍·면 지역',33.4710986369,126.7809915727,'http://songdang.jje.es.kr','064-780-6800',56,6),
('si-S170000198','우도초등학교','제주','제주시','읍·면 지역',33.5058733874,126.9556590043,'http://udo.jje.es.kr','064-786-4500',46,7),
('si-S170000223','조천초등학교교래분교장','제주','제주시','읍·면 지역',33.4364651753,126.6780619574,'http://jocheon.jje.es.kr','064-783-9744',8,2),
('si-S170000206','추자초등학교','제주','제주시','읍·면 지역',33.9643716605,126.2953492172,'http://chuja.jje.es.kr','064-742-8431',24,6),
('si-S170000229','추자초등학교신양분교장','제주','제주시','읍·면 지역',33.9452680662,126.3258377253,'http://chuja.jje.es.kr','064-742-8421',3,2),
('si-S170000210','하도초등학교','제주','제주시','읍·면 지역',33.5175245378,126.8784980292,'http://hado.jje.es.kr/','064-780-9600',57,6),
('si-S170000211','한동초등학교','제주','제주시','읍·면 지역',33.5388153117,126.8285334782,'http://handong.jje.es.kr','064-766-8200',52,6),
('si-S170000227','함덕초등학교선인분교장','제주','제주시','읍·면 지역',33.4594202251,126.7041790769,'http://hamdeok.jje.es.kr','064-783-8612',31,6),
('si-S120000293','경천초등학교','충남','공주시','읍·면 지역',36.3244728343,127.1496153561,'http://www.kyungchun.cnees.kr/main.do','041-852-4030',15,6),
('si-S120000294','계룡초등학교','충남','공주시','읍·면 지역',36.3576717706,127.1412113627,'http://gyeryong.cnees.kr','041-857-5023',31,6),
('si-S120000296','공주금학초등학교','충남','공주시','동 지역',36.4478069913,127.1250713706,'http://keumhak.cnees.kr','041-858-1460',46,7),
('si-S120000302','구산초등학교','충남','공주시','읍·면 지역',36.5517398163,126.9579544444,'http://kusan.cnees.kr','041-841-8588',28,6),
('si-S120000304','귀산초등학교','충남','공주시','읍·면 지역',36.4999354545,127.112533384,'https://www.guisan.cnees.kr/','041-854-7304',46,6),
('si-S120000312','덕암초등학교','충남','공주시','읍·면 지역',36.6300457515,126.9701971311,'http://gdukam.cnees.kr','041-841-1655',16,7),
('si-S120000315','마곡초등학교','충남','공주시','읍·면 지역',36.5589153868,127.0182120427,'http://mg.cnees.kr','041-841-8010',23,7),
('si-S120000317','반포초등학교','충남','공주시','읍·면 지역',36.3998199196,127.2452699741,'http://banpo.cnees.kr','041-857-7010',32,7),
('si-S120000323','상서초등학교','충남','공주시','읍·면 지역',36.4792581022,127.0778217949,'http://sangseo.cnees.kr/main.do','041-854-0544',37,7),
('si-S120000326','석송초등학교','충남','공주시','읍·면 지역',36.5644995017,127.1143785867,'http://suksong.cnees.kr','041-858-6066',51,6),
('si-S120000330','수촌초등학교','충남','공주시','읍·면 지역',36.5173837112,127.1350480319,'http://suchon.cnees.kr','041-852-0069',32,7),
('si-S120000332','신풍초등학교','충남','공주시','읍·면 지역',36.5175626286,126.95296685,'http://sinppung.cnees.kr','041-841-1003',35,7),
('si-S120000338','우성초등학교','충남','공주시','읍·면 지역',36.4718014589,127.0478267001,'http://usong.cnees.kr','041-853-2488',35,7),
('si-S120000343','유구초등학교','충남','공주시','읍·면 지역',36.5542995122,126.9497500846,'http://yugu.cnees.kr','041-841-2302',59,7),
('si-S120000345','의당초등학교','충남','공주시','읍·면 지역',36.5305503867,127.1537274066,'http://uidang.cnees.kr','041-852-0010',34,7),
('si-S120000348','이인초등학교','충남','공주시','읍·면 지역',36.3622640198,127.060096142,'http://www.iin.cnees.kr/','041-857-4014',24,6),
('si-S120000353','정안초등학교','충남','공주시','읍·면 지역',36.602323657,127.1167635919,'http://jeongan.cnees.kr','041-858-6004',34,6),
('si-S120000360','탄천초등학교','충남','공주시','읍·면 지역',36.3311412673,127.0303290379,'http://www.tc.cnems.kr','041-854-1625',29,7),
('si-S120000362','학봉초등학교','충남','공주시','읍·면 지역',36.3613877004,127.252981009,'http://hb.cnees.kr','042-825-4069',17,5),
('si-S120000364','호계초등학교','충남','공주시','읍·면 지역',36.5077073345,127.023482338,'https://hogye21.cnees.kr','041-841-7014',17,6),
('si-S120000366','효포초등학교','충남','공주시','동 지역',36.4287841883,127.1479864026,'http://www.hyopo.cnees.kr','041-854-5374',35,7),
('si-S120000376','군북초등학교','충남','금산군','읍·면 지역',36.1680092226,127.526712391,'https://www.gunbook.cnees.kr','041-753-2008',22,7),
('si-S120000386','금성초등학교','충남','금산군','읍·면 지역',36.1306375175,127.4547462376,'http://kumsung.cnees.kr/','041-752-3010',24,6),
('si-S120000378','금성초등학교금계분교장','충남','금산군','읍·면 지역',36.1610062167,127.4792511508,'http://www.kumsung.es.kr/','041-753-7703',3,1),
('si-S120000389','남이초등학교','충남','금산군','읍·면 지역',36.0503710123,127.4365940584,'http://nami.cnees.kr','041-753-1016',17,5),
('si-S120000392','남일초등학교','충남','금산군','읍·면 지역',36.0433733712,127.5038426029,'https://namil.cnees.kr','041-752-9461',42,7),
('si-S120000395','복수초등학교','충남','금산군','읍·면 지역',36.1660359497,127.3972190805,'https://www.boksu.cnees.kr','041-752-8312',19,6),
('si-S120000399','부리초등학교','충남','금산군','읍·면 지역',36.0617919155,127.5549686748,'http://buri.cnees.kr','041-753-0527',21,6),
('si-S120000402','상곡초등학교','충남','금산군','읍·면 지역',36.2062113549,127.5713874205,'http://sangkok.cnees.kr','041-753-7045',21,6),
('si-S120000405','성대초등학교','충남','금산군','읍·면 지역',36.2251358061,127.5096506399,'http://www.seongdae.cnees.kr/','041-753-7168',13,6),
('si-S120000406','신대초등학교','충남','금산군','읍·면 지역',36.2093748476,127.3776571424,'http://shindae.cnees.kr','041-752-8073',18,6),
('si-S120000410','제원초등학교','충남','금산군','읍·면 지역',36.1137460371,127.5452623918,'http://chewon.cnees.kr','041-752-7024',20,7),
('si-S120000414','진산초등학교','충남','금산군','읍·면 지역',36.143542111,127.3678080737,'http://jinsan.cnees.kr','041-752-4020',29,7),
('si-S120000440','가야곡초등학교','충남','논산시','읍·면 지역',36.1439914242,127.1688808699,'http://gayagok.cnees.kr/','041-741-1601',29,7),
('si-S120000441','감곡초등학교','충남','논산시','읍·면 지역',36.2102811649,127.1605582483,'https://www.nskamgok.cnees.kr','041-732-7066',22,7),
('si-S120000442','강경산양초등학교','충남','논산시','읍·면 지역',36.1473564546,127.0219121694,'http://ssanyang.cnees.kr','070-7862-5330',39,7),
('si-S120000443','강경중앙초등학교','충남','논산시','읍·면 지역',36.1602766702,127.0192307497,'http://kgjoongang.cnees.kr','041-745-0678',29,6),
('si-S120000448','노성초등학교','충남','논산시','읍·면 지역',36.278443415,127.1213013133,'http://nosung.cnees.kr','041-736-5010',29,6),
('si-S120000461','백석초등학교','충남','논산시','읍·면 지역',36.2473546727,127.1795656642,'http://www.nsbaeksuk.cnees.kr/','041-734-4708',59,7),
('si-S120000462','벌곡초등학교','충남','논산시','읍·면 지역',36.2081391717,127.2661291458,'https://www.beolgok.cnees.kr','041-733-9009',48,6),
('si-S120000469','상월초등학교','충남','논산시','읍·면 지역',36.2936821671,127.1398001514,'http://sangwole.cnees.kr','041-732-4010',37,7),
('si-S120000473','성동초등학교','충남','논산시','읍·면 지역',36.1993895236,127.0334192549,'http://sungd-e.cnees.kr','041-734-2662',31,5),
('si-S120000476','양촌초등학교','충남','논산시','읍·면 지역',36.138465001,127.2333958493,'http://yangchon.cnees.kr','041-741-2009',59,7),
('si-S120000487','왕전초등학교','충남','논산시','읍·면 지역',36.2397761355,127.1088552976,'http://wangjun.cnees.kr','041-732-8067',51,6),
('si-S120000489','원봉초등학교','충남','논산시','읍·면 지역',36.2125310902,127.0604196034,'http://wonb-e.cnees.kr','041-735-6083',43,6),
('si-S120000491','이화초등학교','충남','논산시','읍·면 지역',36.1507473042,127.0714909692,'http://yihwa.cnees.kr','041-742-2228',60,7),
('si-S120000495','청동초등학교','충남','논산시','읍·면 지역',36.2126645684,127.1963945207,'http://nonsan-cheongdong.cnees.kr','041-733-0323',34,7),
('si-S120000886','고산초등학교','충남','당진시','읍·면 지역',36.957332849,126.5726778535,'https://www.gosan.cnees.kr','041-353-8820',35,7),
('si-S120000893','면천초등학교','충남','당진시','읍·면 지역',36.8179419752,126.6626452602,'http://www.myuncheon.cnees.kr','041-356-3090',35,7),
('si-S120000897','삼봉초등학교','충남','당진시','읍·면 지역',37.0134207579,126.5392886687,'http://www.sambong.cnees.kr','041-353-0040',45,7),
('si-S120000898','삼봉초등학교난지분교장','충남','당진시','읍·면 지역',37.0485653096,126.4333881569,'http://www.sambong.es.kr','041-352-1344',1,1),
('si-S120000908','순성초등학교','충남','당진시','읍·면 지역',36.8432753323,126.7111245008,'http://soonsung.cnees.kr','041-353-5361',56,7),
('si-S120000909','신촌초등학교','충남','당진시','읍·면 지역',36.7636117277,126.7641794456,'https://sinchone.cnees.kr','041-362-2778',26,6),
('si-S120000916','전대초등학교','충남','당진시','읍·면 지역',36.9094773181,126.7492693886,'http://jeondae.cnees.kr','041-357-8201',51,6),
('si-S120000917','정미초등학교','충남','당진시','읍·면 지역',36.8565461156,126.5545491694,'http://jungmi.cnees.kr','041-353-2078',30,6),
('si-S120000918','조금초등학교','충남','당진시','읍·면 지역',36.9013731387,126.500051749,'http://www.chogum.cnees.kr/main.do','041-353-1010',40,6),
('si-S120000921','천의초등학교','충남','당진시','읍·면 지역',36.8780390508,126.5722137452,'https://chonuie.cnees.kr','041-353-2010',36,7),
('si-S120000922','초락초등학교','충남','당진시','읍·면 지역',36.9933257009,126.5102030906,'http://chorak.cnees.kr','041-353-0608',33,7),
('si-S120000924','한정초등학교','충남','당진시','읍·면 지역',36.8940617649,126.8052303923,'http://hanjeong.cnees.kr/','041-362-6576',51,7),
('si-S120000927','합도초등학교','충남','당진시','읍·면 지역',36.8105328986,126.7545009501,'http://hapdo.cnees.kr/','041-362-2303',52,8),
('si-S120001067','개화초등학교','충남','보령시','읍·면 지역',36.3068033451,126.654233924,'https://www.kaehwa.cnees.kr','041-933-5141',32,7),
('si-S120001072','광명초등학교','충남','보령시','읍·면 지역',36.3714109675,126.4311532147,'http://gwangmyong.cnees.kr','041-936-6011',12,4),
('si-S120001078','남포초등학교','충남','보령시','읍·면 지역',36.3052076311,126.6089926783,'http://nampocho.cnees.kr','041-933-0010',24,7),
('si-S120001084','대창초등학교','충남','보령시','읍·면 지역',36.2318607195,126.6059076623,'https://www.dechang.cnees.kr','041-934-6693',24,6),
('si-S120002594','미산초등학교','충남','보령시','읍·면 지역',36.2886038468,126.6770861137,'http://misann.cnees.kr','041-931-0163',29,7),
('si-S120001090','성주초등학교','충남','보령시','읍·면 지역',36.3421567697,126.6536588753,'http://seongzu.cnees.kr','041-934-3483',24,8),
('si-S120001091','송학초등학교','충남','보령시','읍·면 지역',36.3800256539,126.5269333204,'http://songhake.cnees.kr','041-934-7092',27,7),
('si-S120001096','오천초등학교','충남','보령시','읍·면 지역',36.4384819844,126.5232328989,'http://ocheon.cnees.kr','041-932-4044',10,5),
('si-S120001089','오천초등학교삽시분교장','충남','보령시','읍·면 지역',36.3500672418,126.3584560979,null,'041-932-3895',10,4),
('si-S120001098','옥계초등학교','충남','보령시','읍·면 지역',36.4121067222,126.6453970182,'http://okkye.cnees.kr','041-936-7172',41,7),
('si-S120001100','웅천초등학교','충남','보령시','읍·면 지역',36.2404727621,126.5914757132,'http://ungcheon.cnees.kr','041-931-2983',42,7),
('si-S120001102','월전초등학교','충남','보령시','읍·면 지역',36.2716727967,126.5681334557,'http://wouljeon.cnees.kr','041-933-1092',19,6),
('si-S120001106','주산초등학교','충남','보령시','읍·면 지역',36.19973116,126.634837985,'http://jusan.cnees.kr','041-933-6025',22,6),
('si-S120001107','주포초등학교','충남','보령시','읍·면 지역',36.4162131004,126.5904056342,'http://jupo.cnees.kr','041-932-7006',21,5),
('si-S120001110','천북초등학교','충남','보령시','읍·면 지역',36.4818678015,126.5315775926,'http://chunbuk.cnees.kr','041-641-9018',32,7),
('si-S120001112','청라초등학교','충남','보령시','읍·면 지역',36.3905091652,126.6724820468,'http://chongla.cnees.kr','041-932-8038',53,7),
('si-S120001113','청룡초등학교','충남','보령시','동 지역',36.3195875032,126.5384169331,'http://chr.cnees.kr','041-933-9773',21,6),
('si-S120001115','청룡초등학교장고분교장','충남','보령시','읍·면 지역',36.3890019344,126.3361971129,'https://www.chr.cnees.kr','041-932-3602',5,3),
('si-S120001116','청보초등학교','충남','보령시','읍·면 지역',36.3894227611,126.6565835789,'http://cheongbo.cnees.kr','041-932-8047',44,7),
('si-S120001117','청소초등학교','충남','보령시','읍·면 지역',36.4514547385,126.5922238235,'http://chongso.cnees.kr','041-932-9797',22,7),
('si-S120001118','청파초등학교','충남','보령시','동 지역',36.3185960738,126.5111801881,'http://www.cheongpa.cnees.kr/','041-932-4734',45,7),
('si-S120001099','청파초등학교외연도분교장','충남','보령시','읍·면 지역',36.228678331,126.081801113,'https://124.0.44.50','041-936-5004',2,2),
('si-S120000520','구룡초등학교','충남','부여군','읍·면 지역',36.2535552133,126.8135750341,'http://guryong.cnees.kr','041-832-2830',14,5),
('si-S120000521','궁남초등학교','충남','부여군','읍·면 지역',36.2754331488,126.9064743306,'http://www.gungnam.cnees.kr','041-834-3124',41,7),
('si-S120000527','내산초등학교','충남','부여군','읍·면 지역',36.2818876894,126.7771771899,'http://naesane.cnees.kr','041-833-4290',22,6),
('si-S120000530','대왕초등학교','충남','부여군','읍·면 지역',36.2689339681,126.9275734664,'http://bdaewang.cnees.kr/','041-832-8776',34,7),
('si-S120000535','백강초등학교','충남','부여군','읍·면 지역',36.2968470966,126.8913883157,'http://www.baekkang.cnees.kr','041-835-9390',28,6),
('si-S120000537','백제초등학교','충남','부여군','읍·면 지역',36.2778010614,126.9156026417,'http://baekje.cnees.kr/','041-833-7263',56,7),
('si-S120000544','석양초등학교','충남','부여군','읍·면 지역',36.2541114176,126.9987716074,'http://seokyang.cnees.kr','041-836-2109',41,7),
('si-S120000543','석양초등학교석성분교장','충남','부여군','읍·면 지역',36.2235999724,126.9890644347,null,'041-836-9091',9,4),
('si-S120000546','세도초등학교','충남','부여군','읍·면 지역',36.1754934024,126.9472274885,'http://sedo.cnees.kr','041-833-0090',25,6),
('si-S120000548','송간초등학교','충남','부여군','읍·면 지역',36.3078617468,126.9575201279,'http://songgan.cnees.kr','041-834-3346',19,6),
('si-S120000552','양화초등학교','충남','부여군','읍·면 지역',36.1284054211,126.8570941763,'http://by-yanghwa.cnees.kr','041-833-3090',9,5),
('si-S120000554','옥산초등학교','충남','부여군','읍·면 지역',36.1908516661,126.7327597717,'http://oksan.cnees.kr','041-832-0090',15,7),
('si-S120000555','외산초등학교','충남','부여군','읍·면 지역',36.3156163105,126.7155467636,'http://oesan.cnees.kr','041-836-5290',15,6),
('si-S120000558','은산초등학교','충남','부여군','읍·면 지역',36.3137679561,126.8542712444,'http://eunsan.cnees.kr/','041-832-1065',46,7),
('si-S120000563','임천초등학교','충남','부여군','읍·면 지역',36.1912466104,126.8932998358,'http://imchon.cnees.kr','041-837-0712',46,7),
('si-S120000568','장암초등학교','충남','부여군','읍·면 지역',36.2413338429,126.8956837382,'http://jangam.cnees.kr','041-834-2624',31,7),
('si-S120000571','초촌초등학교','충남','부여군','읍·면 지역',36.2630812844,127.0241344433,'http://chochon.cnees.kr','041-832-7862',21,6),
('si-S120000575','합송초등학교','충남','부여군','읍·면 지역',36.2661240106,126.8457464021,'http://habsong.cnees.kr','041-836-7190',36,7),
('si-S120000945','가사초등학교','충남','서산시','읍·면 지역',36.7525428949,126.371874325,'http://gasa.cnees.kr','041-669-1394',54,6),
('si-S120000946','강당초등학교','충남','서산시','읍·면 지역',36.6614765502,126.4014396658,'http://kangdang.cnees.kr/','041-669-6861',29,6),
('si-S120000948','고북초등학교','충남','서산시','읍·면 지역',36.6669977293,126.5306862796,'http://gobuk-m.cnees.kr/','041-669-6305',28,6),
('si-S120000958','명지초등학교','충남','서산시','읍·면 지역',36.9718893314,126.4099873358,'http://www.smyungji.cnees.kr/','041-663-7003',49,6),
('si-S120000961','부석초등학교','충남','서산시','읍·면 지역',36.716702354,126.3925541221,'http://buseok.cnees.kr','041-664-8601',33,6),
('si-S120000962','부석초등학교간월도분교장','충남','서산시','읍·면 지역',36.6104720348,126.4192811141,null,'041-664-8602',3,2),
('si-S120002519','서산대진초등학교','충남','서산시','읍·면 지역',36.9774837044,126.3845306459,'http://ssdje.cnees.kr','041-681-7051',20,7),
('si-S120000976','언암초등학교','충남','서산시','읍·면 지역',36.7079124703,126.5110423723,'http://enam.cnees.kr','041-688-9042',57,7),
('si-S120000977','오산초등학교','충남','서산시','동 지역',36.7459431874,126.4829223766,null,'041-669-2704',31,6),
('si-S120000979','운산초등학교','충남','서산시','읍·면 지역',36.8118579602,126.5831570385,'http://unsancho.cnees.kr/','041-669-6340',31,7),
('si-S120000983','운신초등학교','충남','서산시','읍·면 지역',36.7567203003,126.5619090469,'http://www.unsin.cnees.kr','041-688-4100',29,7),
('si-S120000993','팔봉초등학교','충남','서산시','읍·면 지역',36.8273518699,126.362514718,'http://www.palbong.cnees.kr/','041-662-6018',54,6),
('si-S120001012','기산초등학교','충남','서천군','읍·면 지역',36.0741965516,126.7679598281,'http://www.kisan.cnees.kr','041-951-1014',27,7),
('si-S120001016','마동초등학교','충남','서천군','읍·면 지역',36.025177706,126.7147216788,'http://madong.cnees.kr','041-956-1330',40,7),
('si-S120001018','마산초등학교','충남','서천군','읍·면 지역',36.1210335165,126.7950409141,'https://www.cms.cnees.kr','041-953-1732',31,6),
('si-S120001021','부내초등학교','충남','서천군','읍·면 지역',36.102567569,126.6468198598,'http://bunae-e.cnees.kr','041-953-4081',31,7),
('si-S120001023','비인초등학교','충남','서천군','읍·면 지역',36.1424327402,126.6020332954,'http://biin.cnees.kr','041-952-1322',27,7),
('si-S120001027','서도초등학교','충남','서천군','읍·면 지역',36.1532118155,126.5214452427,'http://seodo.cnees.kr','041-952-0039',54,7),
('si-S120001029','서면초등학교','충남','서천군','읍·면 지역',36.1536061981,126.5554957428,'http://seomeon.cnees.kr','041-951-7578',24,7),
('si-S120001033','송림초등학교','충남','서천군','읍·면 지역',36.0293504481,126.683840332,'http://www.songrim.cnees.kr','041-956-0382',36,7),
('si-S120001035','송석초등학교','충남','서천군','읍·면 지역',36.0735305374,126.6435128018,'http://songseok.cnees.kr','041-952-7068',41,6),
('si-S120001036','시초초등학교','충남','서천군','읍·면 지역',36.1219935836,126.7518236766,'http://sicho.cnees.kr','041-952-4506',47,7),
('si-S120001039','오성초등학교','충남','서천군','읍·면 지역',36.1550402146,126.6834698854,'http://osung-e.cnees.kr','041-951-5505',26,7),
('si-S120001050','한산초등학교','충남','서천군','읍·면 지역',36.0863892,126.8049059995,'http://hansan.cnees.kr','041-951-0081',31,6),
('si-S120001051','화양초등학교','충남','서천군','읍·면 지역',36.0432388965,126.7761470483,'http://hwa-yang.cnees.kr/','041-951-1515',21,6),
('si-S120000594','관대초등학교','충남','아산시','읍·면 지역',36.8986058504,127.0367778535,null,'041-531-1590',53,7),
('si-S120000596','금성초등학교','충남','아산시','읍·면 지역',36.8446792607,126.8797610759,'http://www.keumseong.cnees.kr','041-533-4461',33,6),
('si-S120000597','남창초등학교','충남','아산시','읍·면 지역',36.921012786,127.001171669,'http://namchang.cnees.kr','041-531-8844',44,6),
('si-S120000598','도고온천초등학교','충남','아산시','읍·면 지역',36.7577902699,126.8760891502,'http://www.dgoc.cnees.kr','041-542-0029',51,6),
('si-S120000599','도고초등학교','충남','아산시','읍·면 지역',36.7465648476,126.8992948225,'http://dogo.cnees.kr','041-542-0344',48,6),
('si-S120000610','선장초등학교','충남','아산시','읍·면 지역',36.7889517485,126.8637105655,'http://www.sjsd.cnems.kr','041-542-0703',25,7),
('si-S120000621','신화초등학교','충남','아산시','읍·면 지역',36.8862443246,126.9686215908,'http://shinhwa.cnees.kr','041-542-5002',48,7),
('si-S120000622','쌍룡초등학교','충남','아산시','읍·면 지역',36.8802922847,127.0744803562,'http://ssangryong.cnees.kr','041-547-0235',34,6),
('si-S120000624','염티초등학교','충남','아산시','읍·면 지역',36.8168143872,126.9774412368,'https://yumti.cnees.kr','041-543-8005',40,6),
('si-S120000627','오목초등학교','충남','아산시','읍·면 지역',36.8085877418,126.928543175,'http://omok.cnees.kr','041-542-7263',50,7),
('si-S120000638','인주초등학교','충남','아산시','읍·면 지역',36.8760094849,126.8957378179,'http://injue.cnees.kr','041-533-1507',56,7),
('si-S120000693','고덕초등학교','충남','예산군','읍·면 지역',36.7476401057,126.7029105447,'http://www.godok.cnees.kr','041-337-8007',23,7),
('si-S120000695','구만초등학교','충남','예산군','읍·면 지역',36.7331528451,126.7329567214,'http://www.kuman.cnees.kr','041-337-8438',10,5),
('si-S120000699','대술초등학교','충남','예산군','읍·면 지역',36.6571636432,126.8952149721,'http://dsul.cnees.kr','041-333-9331',22,7),
('si-S120000700','대흥초등학교','충남','예산군','읍·면 지역',36.6073429616,126.7898898056,null,'041-332-0021',12,4),
('si-S120000707','봉산초등학교','충남','예산군','읍·면 지역',36.7489667888,126.6803979911,'https://www.bongsan.cnees.kr','041-337-1010',32,6),
('si-S120000708','삽교초등학교','충남','예산군','읍·면 지역',36.6886022011,126.7431988317,'http://www.sapkyo.cnees.kr/','041-337-2863',56,7),
('si-S120000711','수덕초등학교','충남','예산군','읍·면 지역',36.6400951059,126.6045651286,'http://sudeok.cnees.kr','041-337-6070',30,6),
('si-S120000712','시량초등학교','충남','예산군','읍·면 지역',36.6856922389,126.6434021573,'http://shiryang.cnees.kr','041-337-4043',42,7),
('si-S120000714','신암초등학교','충남','예산군','읍·면 지역',36.7328957334,126.8207565613,'http://www.sinam.cnees.kr','041-332-9010',26,6),
('si-S120000715','신양초등학교','충남','예산군','읍·면 지역',36.6022368583,126.8690825861,'http://shinyang.cnees.kr/','041-333-1943',23,7),
('si-S120000720','양신초등학교','충남','예산군','읍·면 지역',36.7063430878,126.784776908,'http://www.yangsin.cnees.kr','041-332-6865',22,8),
('si-S120000721','예덕초등학교','충남','예산군','읍·면 지역',36.778206506,126.7164411248,'http://www.yedeok.cnees.kr','041-338-8433',24,6),
('si-S120000725','오가초등학교','충남','예산군','읍·면 지역',36.6877022269,126.7938560415,'https://www.oga.cnees.kr','041-332-7321',33,7),
('si-S120000726','용동초등학교','충남','예산군','읍·면 지역',36.7023735823,126.7156097886,'http://yongdoe.es.kr','041-338-4115',47,6),
('si-S120000727','웅산초등학교','충남','예산군','읍·면 지역',36.5509199058,126.7738027384,'http://www.ungsan.cnees.kr','041-332-1560',27,7),
('si-S120000728','응봉초등학교','충남','예산군','읍·면 지역',36.6562127104,126.7700056054,'http://ungbong.cnees.kr','041-333-0040',15,6),
('si-S120000731','조림초등학교','충남','예산군','읍·면 지역',36.7385392179,126.7852289562,'http://jorim.cnees.kr','041-332-9102',33,7),
('si-S120000732','평촌초등학교','충남','예산군','읍·면 지역',36.6347122637,126.7858037042,'http://yspc.cnees.kr','041-333-9632',32,7),
('si-S120000756','광덕초등학교','충남','천안시','읍·면 지역',36.6986972266,127.1102620378,'http://kwangduk.caees.kr','041-567-0347',39,6),
('si-S120000757','대홍초등학교','충남','천안시','읍·면 지역',36.9493889887,127.1471056798,'http://www.daehong.caees.kr','041-581-2700',24,6),
('si-S120000760','도장초등학교','충남','천안시','읍·면 지역',36.7474272433,127.1804104212,'http://dojang-p.caees.kr','041-566-6433',33,6),
('si-S120000761','도하초등학교','충남','천안시','읍·면 지역',36.9484835868,127.1667364194,'http://doha.caees.kr/','041-581-5140',39,6),
('si-S120000768','보산원초등학교','충남','천안시','읍·면 지역',36.6855929173,127.0757780301,'http://bosanwon.caees.kr/','041-567-0344',35,6),
('si-S120000772','성남초등학교','충남','천안시','읍·면 지역',36.7272765558,127.2509295813,'http://snam.caees.kr','041-553-0032',36,6),
('si-S120000776','수신초등학교','충남','천안시','읍·면 지역',36.7329854057,127.2833387506,'http://sushin.caees.kr','041-522-0101',23,5),
('si-S120000777','신가초등학교','충남','천안시','읍·면 지역',36.951010801,127.1145182653,'http://singa.caees.kr','041-581-2702',37,6),
('si-S120000779','신방초등학교','충남','천안시','읍·면 지역',36.9290215348,127.0880280282,'http://www.sinbang.caees.kr','041-581-2314',52,6),
('si-S120000780','신사초등학교','충남','천안시','읍·면 지역',36.7426721553,127.238233216,'http://www.sinsa.caees.kr','041-553-0014',31,6),
('si-S120000783','양대초등학교','충남','천안시','읍·면 지역',36.9149438729,127.2262307509,'http://yangdae.caees.kr','041-584-5077',35,6),
('si-S120000785','위례초등학교','충남','천안시','읍·면 지역',36.8245848453,127.2743235257,'http://wr.caees.kr','041-554-7365',21,4),
('si-S120000786','은석초등학교','충남','천안시','읍·면 지역',36.7882498892,127.2575949002,'http://eunseok.caees.kr','041-553-3081',45,6),
('si-S120000791','천동초등학교','충남','천안시','읍·면 지역',36.7783635012,127.3479844147,'http://cheondong.caees.kr','041-554-4052',15,6),
('si-S120000811','천안업성초등학교','충남','천안시','동 지역',36.8617050086,127.1412765115,'http://www.upsung.caees.kr','041-583-3736',42,6),
('si-S120000819','행정초등학교','충남','천안시','읍·면 지역',36.6870273947,127.1570234365,'http://haengjeong.caees.kr','041-566-6503',17,5),
('si-S120000829','가남초등학교','충남','청양군','읍·면 지역',36.5170485366,126.7881424721,'http://ganam.cnees.kr','041-942-5006',51,7),
('si-S120000831','남양초등학교','충남','청양군','읍·면 지역',36.4013440628,126.7769258208,'https://www.nam-yang.cnees.kr','041-942-1445',32,7),
('si-S120000835','목면초등학교','충남','청양군','읍·면 지역',36.4212681537,127.0041089757,'http://www.mokmyun.cnees.kr','041-944-0762',29,6),
('si-S120000842','수정초등학교','충남','청양군','읍·면 지역',36.445546659,126.8283531254,'http://sujung.cnees.kr','041-942-3505',48,6),
('si-S120000848','운곡초등학교','충남','청양군','읍·면 지역',36.5248008024,126.8460963918,'https://ungok.cnees.kr','041-942-9765',19,6),
('si-S120000850','장평초등학교','충남','청양군','읍·면 지역',36.3464188649,126.8989168954,'http://jangpyung.cnees.kr','041-942-6007',20,5),
('si-S120000857','청남초등학교','충남','청양군','읍·면 지역',36.3551753107,126.9517634478,'http://cheongnam.cnees.kr','041-943-4851',21,6),
('si-S120000858','청송초등학교','충남','청양군','읍·면 지역',36.4495437588,126.7877149088,'http://cheongsong.cnees.kr','041-943-6771',36,7),
('si-S120000861','합천초등학교','충남','청양군','읍·면 지역',36.4257725188,126.7141373978,'http://habchon.cnees.kr','041-942-4014',27,5),
('si-S120001134','고남초등학교','충남','태안군','읍·면 지역',36.4264662732,126.4041408127,'http://konam.cnees.kr','041-673-5671',28,5),
('si-S120001140','근흥초등학교','충남','태안군','읍·면 지역',36.7145370066,126.2278795982,'http://www.kunhng.cnees.kr','041-673-0007',21,7),
('si-S120001141','남면초등학교','충남','태안군','읍·면 지역',36.673590944,126.299614565,'http://nammyun.cnees.kr','041-672-2006',27,7),
('si-S120001145','대기초등학교','충남','태안군','읍·면 지역',36.8002916576,126.2568875546,'http://www.daegi.cnees.kr','672-5073,672-8592',35,7),
('si-S120001146','모항초등학교','충남','태안군','읍·면 지역',36.7731169492,126.1398174769,'http://mohang.cnees.kr','041-672-9046',15,5),
('si-S120001149','방포초등학교','충남','태안군','읍·면 지역',36.5068224595,126.347449064,'http://bangpo.cnees.kr','041-673-4836',29,5),
('si-S120001150','삼성초등학교','충남','태안군','읍·면 지역',36.6221712586,126.3116437717,'http://www.samseong.cnees.kr/','041-675-4208',20,5),
('si-S120001152','소원초등학교','충남','태안군','읍·면 지역',36.7638174619,126.1938227742,'http://sowon.cnees.kr/','041-672-6005',26,6),
('si-S120001155','송암초등학교','충남','태안군','읍·면 지역',36.7356310353,126.3003321515,'http://songam.cnees.kr/','041-674-2982',50,6),
('si-S120001156','시목초등학교','충남','태안군','읍·면 지역',36.7689167847,126.2453404208,'http://shimok.cnees.kr','041-674-6809',37,6),
('si-S120001164','안중초등학교','충남','태안군','읍·면 지역',36.4739513975,126.3721247947,'http://anjung.cnees.kr','041-673-5373',20,7),
('si-S120001175','원북초등학교','충남','태안군','읍·면 지역',36.8262618086,126.2590306739,'https://wonbuk.cnees.kr','041-672-5006',50,7),
('si-S120001179','이원초등학교','충남','태안군','읍·면 지역',36.8691144972,126.2814553034,'http://iwon.cnees.kr','041-672-8789',25,6),
('si-S120001180','이원초등학교관동분교장','충남','태안군','읍·면 지역',36.9010632805,126.299578627,null,'041-672-8067',9,3),
('si-S120001185','창기초등학교','충남','태안군','읍·면 지역',36.5796904195,126.3380453762,'http://www.changgi.cnees.kr/main.do','041-673-5345',27,7),
('si-S120001210','갈산초등학교','충남','홍성군','읍·면 지역',36.6026462722,126.5541491382,'http://www.galsan.cnees.kr','041-633-7575',42,6),
('si-S120001212','결성초등학교','충남','홍성군','읍·면 지역',36.5246413976,126.5440482362,'http://gses.cnees.kr','041-642-8891',19,6),
('si-S120001218','구항초등학교','충남','홍성군','읍·면 지역',36.5840645381,126.6073540442,'http://kuhang.cnees.kr','041-631-3297',22,7),
('si-S120001219','금당초등학교','충남','홍성군','읍·면 지역',36.5685615237,126.7244843369,'http://geumdang.cnees.kr','041-633-3170',21,7),
('si-S120001220','금마초등학교','충남','홍성군','읍·면 지역',36.6137635539,126.7327385316,'http://gumma.cnees.kr','041-633-7058',42,7),
('si-S120001221','대정초등학교','충남','홍성군','읍·면 지역',36.5474450154,126.6378821081,'http://www.daejeong.cnees.kr/','041-641-0642',23,7),
('si-S120001226','배양초등학교','충남','홍성군','읍·면 지역',36.6143070211,126.7092936576,'http://baeyang.cnees.kr/','041-633-7036',37,7),
('si-S120001229','서부초등학교','충남','홍성군','읍·면 지역',36.5792061248,126.5109993455,'http://seobu.cnees.kr','041-631-1089',32,7),
('si-S120001232','신당초등학교','충남','홍성군','읍·면 지역',36.5477367101,126.4733719903,'http://sin-dang.cnees.kr','041-632-8150',15,6),
('si-S120001237','은하초등학교','충남','홍성군','읍·면 지역',36.5291635527,126.5892436619,'http://eunha.cnees.kr','041-642-4000',17,5),
('si-S120001238','장곡초등학교','충남','홍성군','읍·면 지역',36.5047481873,126.6926665471,'http://jangg.cnees.kr','041-642-5006',31,7),
('si-S110000278','감물초등학교','충북','괴산군','읍·면 지역',36.8391356132,127.8713292085,'http://school.cbe.go.kr/kammul-e','043-833-9092',37,7),
('si-S110000296','목도초등학교','충북','괴산군','읍·면 지역',36.8743293064,127.8542682361,'http://school.cbe.go.kr/mokdo-e','043-833-7283',33,7),
('si-S110000297','문광초등학교','충북','괴산군','읍·면 지역',36.7897699515,127.7833610847,'http://school.cbe.go.kr/munkwang-e','043-832-2847',48,6),
('si-S110000300','백봉초등학교','충북','괴산군','읍·면 지역',36.7071861774,127.7271289031,'https://school.cbe.go.kr/baekbong-e','043-832-9007',37,6),
('si-S110000303','보광초등학교','충북','괴산군','읍·면 지역',36.818078958,127.6499250566,'http://school.cbe.go.kr/bokwang-e/','043-836-7188',51,7),
('si-S110000311','소수초등학교','충북','괴산군','읍·면 지역',36.8544218772,127.7452530233,'http://school.cbe.go.kr/sosu-e','043-832-8005',46,7),
('si-S110000314','송면초등학교','충북','괴산군','읍·면 지역',36.6741940703,127.8622659207,'https://school.cbe.go.kr/songmyeon-e/','043-833-8308',39,6),
('si-S110000323','연풍초등학교','충북','괴산군','읍·면 지역',36.7629046982,127.9970144908,'http://school.cbe.go.kr/yunpung-e/M01','043-834-5152',33,7),
('si-S110000333','장연초등학교','충북','괴산군','읍·면 지역',36.824921692,127.9551326018,'http://school.cbe.go.kr/jangyeon-e','043-832-7181',27,6),
('si-S110000341','청안초등학교','충북','괴산군','읍·면 지역',36.7723311988,127.6392752316,'http://school.cbe.go.kr/cheongan-e','043-836-9084',43,7),
('si-S110000342','청천초등학교','충북','괴산군','읍·면 지역',36.6614542488,127.7374896407,'http://school.cbe.go.kr/cheongcheon-e','043-832-4081',25,7),
('si-S110000346','칠성초등학교','충북','괴산군','읍·면 지역',36.7889433302,127.8735769821,'http://school.cbe.go.kr/chilseong-e','043-832-5711',28,7),
('si-S110000358','가곡초등학교','충북','단양군','읍·면 지역',37.0271445264,128.3855499977,'http://school.cbe.go.kr/gagok-e/','043-422-8010',25,5),
('si-S110000364','가평초등학교','충북','단양군','읍·면 지역',37.0729604061,128.2825525153,'https://school.cbe.go.kr/kapyeong-e/M01','043-423-5255',23,4),
('si-S110000373','단천초등학교','충북','단양군','읍·면 지역',36.9266663526,128.3388065028,'http://school.cbe.go.kr/dancheon-e/','043-422-0597',19,5),
('si-S110000376','대가초등학교','충북','단양군','읍·면 지역',37.0331756742,128.2626965275,'http://school.cbe.go.kr/taega-e/M01','043-422-1987',16,5),
('si-S110000377','대강초등학교','충북','단양군','읍·면 지역',36.9223009592,128.3585575458,'http://school.cbe.go.kr/daegang-e','043-422-9416',20,5),
('si-S110000396','어상천초등학교','충북','단양군','읍·면 지역',37.1029203615,128.3579882994,'http://school.cbe.go.kr/eosangcheon-e','043-423-6007',6,3),
('si-S110000404','영춘초등학교','충북','단양군','읍·면 지역',37.0799891344,128.4832748125,'http://school.cbe.go.kr/yeongchun-e','043-423-7006',23,6),
('si-S110002321','영춘초등학교별방분교장','충북','단양군','읍·면 지역',37.0963546304,128.4158466787,'http://school.cbe.go.kr/yeongchun-e','043-422-8823',5,2),
('si-S110000422','관기초등학교','충북','보은군','읍·면 지역',36.4359992848,127.8213621219,'https://school.cbe.go.kr/kwangi-e','043-543-5093',14,5),
('si-S110000427','내북초등학교','충북','보은군','읍·면 지역',36.575802111,127.6519689617,'http://school.cbe.go.kr/cbnaebuk-e','043-542-0245',23,6),
('si-S110000452','세중초등학교','충북','보은군','읍·면 지역',36.3884024103,127.8294833126,'http://school.cbe.go.kr/sejung-e','043-542-3600',14,3),
('si-S110000454','속리초등학교','충북','보은군','읍·면 지역',36.4713280742,127.789226577,'http://school.cbe.go.kr/sokri-e','043-542-5800',42,7),
('si-S110000457','수정초등학교','충북','보은군','읍·면 지역',36.5358341943,127.821335824,'http://school.cbe.go.kr/sjeong-e','043-543-3775',23,6),
('si-S110000461','수한초등학교','충북','보은군','읍·면 지역',36.4585039602,127.701342244,'https://school.cbe.go.kr/suhan-e','043-542-4562',21,6),
('si-S110000466','종곡초등학교','충북','보은군','읍·면 지역',36.5019865913,127.749814991,'http://school.cbe.go.kr/jonggok-e','043-544-2623',37,6),
('si-S110000468','탄부초등학교','충북','보은군','읍·면 지역',36.4253002175,127.776766643,'http://school.cbe.go.kr/tanbu-e','043-542-7640, 7642',13,4),
('si-S110000470','판동초등학교','충북','보은군','읍·면 지역',36.3984299901,127.7418721436,'https://school.cbe.go.kr/pandong-e','043-543-8501',24,6),
('si-S110002322','판동초등학교송죽분교장','충북','보은군','읍·면 지역',36.4379366029,127.7348337237,'http://school.cbe.go.kr/songzuk-e','043-543-6509',5,3),
('si-S110000472','회남초등학교','충북','보은군','읍·면 지역',36.446190841,127.579729705,'http://www.hoenam.es.kr','043-542-8423',9,4),
('si-S110000478','회인초등학교','충북','보은군','읍·면 지역',36.4916408142,127.5951839551,'http://school.cbe.go.kr/hoein-e','043-542-9262',17,5),
('si-S110000527','구룡초등학교','충북','영동군','읍·면 지역',36.2640093822,127.8280724249,'http://school.cbe.go.kr/kuryong-e','043-742-9010',30,7),
('si-S110000501','매곡초등학교','충북','영동군','읍·면 지역',36.1924726761,127.9322377271,'http://school.cbe.go.kr/maegok-e','043-743-2181',14,4),
('si-S110000512','상촌초등학교','충북','영동군','읍·면 지역',36.1475962981,127.911377225,'http://school.cbe.go.kr/sangchon-e','043-743-3516',20,6),
('si-S110000519','심천초등학교','충북','영동군','읍·면 지역',36.2347237093,127.7249761685,'http://school.cbe.go.kr/shimchon-e/','043-742-6085',12,4),
('si-S110000522','양강초등학교','충북','영동군','읍·면 지역',36.1459584301,127.7470607768,'https://school.cbe.go.kr/yangkang-e','043-743-4881',14,5),
('si-S110000524','양산초등학교','충북','영동군','읍·면 지역',36.1246364625,127.666377669,'http://school.cbe.go.kr/ys2000-e','043-745-9390',9,3),
('si-S110000535','용화초등학교','충북','영동군','읍·면 지역',36.0236066206,127.7658953257,'http://www.yonghwacho.es.kr/','043-743-7006',8,3),
('si-S110001837','초강초등학교','충북','영동군','읍·면 지역',36.2168432927,127.7143616815,'https://school.cbe.go.kr/chogang-e','043-742-6260',8,4),
('si-S110000548','추풍령초등학교','충북','영동군','읍·면 지역',36.2150393845,127.9968944085,'http://school.cbe.go.kr/chupungryong-e','043-742-2781',21,5),
('si-S110000552','학산초등학교','충북','영동군','읍·면 지역',36.091936216,127.6857504467,'http://school.cbe.go.kr/haksan-e','043-743-6397',25,5),
('si-S110000566','군남초등학교','충북','옥천군','읍·면 지역',36.2781567054,127.5818014168,'http://www.good.es.kr','043-733-6357',32,7),
('si-S110000569','군서초등학교','충북','옥천군','읍·면 지역',36.2783845914,127.5272125321,'http://kunso.es.kr','043-733-5607',25,6),
('si-S110000574','동이초등학교','충북','옥천군','읍·면 지역',36.2861193085,127.6191675202,'http://school.cbe.go.kr/dongi-e','043-732-7268',29,7),
('si-S110000575','동이초등학교우산분교장','충북','옥천군','읍·면 지역',36.2777962983,127.681433609,'http://school.cbe.go.kr/dongi-e','043-732-3400',12,6),
('si-S110000580','안남초등학교','충북','옥천군','읍·면 지역',36.3553566451,127.672113418,'http://school.cbe.go.kr/annam-e','043-732-7005',20,6),
('si-S110000581','안내초등학교','충북','옥천군','읍·면 지역',36.3951559005,127.660720791,'https://school.cbe.go.kr/anne-e/','043-732-6014',13,5),
('si-S110000593','이원초등학교','충북','옥천군','읍·면 지역',36.2468242652,127.6226578717,'https://school.cbe.go.kr/iwon-e','043-732-2015',35,7),
('si-S110000597','증약초등학교','충북','옥천군','읍·면 지역',36.3342554573,127.5235790865,'http://www.jngyak.es.kr/','043-733-6311',22,6),
('si-S110000604','청산초등학교','충북','옥천군','읍·면 지역',36.3472516215,127.7934888457,'http://school.cbe.go.kr/bestedu-e','043-732-8006',17,6),
('si-S110000607','청성초등학교','충북','옥천군','읍·면 지역',36.3289382417,127.7593751438,'http://school.cbe.go.kr/okcheongseong-e','043-732-9022',19,6),
('si-S110000633','맹동초등학교','충북','음성군','읍·면 지역',36.9269718347,127.5634165818,'http://school.cbe.go.kr/maengdong-e','043-878-9013',42,8),
('si-S110000646','소이초등학교','충북','음성군','읍·면 지역',36.9153790737,127.7546503354,'http://school.cbe.go.kr/soi-e/M01/','043-872-5283',26,7),
('si-S110000650','오갑초등학교','충북','음성군','읍·면 지역',37.1122462926,127.6769888605,'http://school.cbe.go.kr/ogap-e/','043-881-3128',26,6),
('si-S110000654','원남초등학교','충북','음성군','읍·면 지역',36.8788236156,127.6537864499,'https://www.wonnam.es.kr','043-872-7046',39,7),
('si-S110000657','원당초등학교','충북','음성군','읍·면 지역',37.0741477576,127.6156998329,'http://www.won-dang.es.kr','043-878-8700',27,5),
('si-S110000660','청룡초등학교','충북','음성군','읍·면 지역',37.0004639765,127.4724652627,'http://school.cbe.go.kr/cheongryong-e','043-878-5613',15,5),
('si-S110000663','평곡초등학교','충북','음성군','읍·면 지역',36.9291323901,127.7012392938,'https://school.cbe.go.kr/pyeonggok-e','043-872-2577',43,6),
('si-S110000664','하당초등학교','충북','음성군','읍·면 지역',36.9070288226,127.6792465194,'http://school.cbe.go.kr/hadang-e/M01','043-872-3535',38,6),
('si-S110000683','금성초등학교','충북','제천시','읍·면 지역',37.0672739056,128.1654999154,'http://school.cbe.go.kr/gumsung-e','043-652-7014',16,5),
('si-S110000698','두학초등학교','충북','제천시','동 지역',37.1344167911,128.2449714674,'http://school.cbe.go.kr/duhak-e','043-643-6642',41,7),
('si-S110000701','백운초등학교','충북','제천시','읍·면 지역',37.1407611455,128.0200407713,'http://school.cbe.go.kr/paegune-e','043-652-6488',22,6),
('si-S110000706','봉양초등학교','충북','제천시','읍·면 지역',37.1362894037,128.1128672979,'http://school.cbe.go.kr/bongyang-e/','043-647-6394',48,7),
('si-S110000717','송학초등학교','충북','제천시','읍·면 지역',37.1853079359,128.2620900434,'http://school.cbe.go.kr/songhak-e','043-642-7585',40,7),
('si-S110000721','수산초등학교','충북','제천시','읍·면 지역',36.9356542891,128.1870410663,'http://school.cbe.go.kr/soosan-e','043-648-5489',11,3),
('si-S110000741','제천덕산초등학교','충북','제천시','읍·면 지역',36.9079321207,128.1698617003,'http://school.cbe.go.kr/deoksan-e/M01','043-756-7566',34,7),
('si-S110000746','청풍초등학교','충북','제천시','읍·면 지역',36.9962464727,128.1649046913,'http://chongpung.es.kr','043-648-0280',27,6),
('si-S110000753','한송초등학교','충북','제천시','읍·면 지역',36.8827292064,128.0803886822,'http://school.cbe.go.kr/hansong-e','043-653-1588',9,3),
('si-S110000757','화당초등학교','충북','제천시','읍·면 지역',37.1689895668,127.9871250458,'http://school.cbe.go.kr/hwadang-e','043-651-6491',20,4),
('si-S110000338','죽리초등학교','충북','증평군','읍·면 지역',36.7535371579,127.612152753,'http://school.cbe.go.kr/jukri-e/M01','043-838-8891',52,7),
('si-S110000769','구정초등학교','충북','진천군','읍·면 지역',36.7808949046,127.5351105165,'http://www.gujeong.es.kr','043-838-2739',29,6),
('si-S110000771','금구초등학교','충북','진천군','읍·면 지역',36.9451762533,127.4300922604,'http://school.cbe.go.kr/kumgu-e','043-536-7794',29,5),
('si-S110000775','문백초등학교','충북','진천군','읍·면 지역',36.7862549435,127.4332041836,'http://school.cbe.go.kr/munbaek-e/','043-532-7590',41,7),
('si-S110000778','백곡초등학교','충북','진천군','읍·면 지역',36.8858621432,127.359873301,'https://school.cbe.go.kr/baekgok-e','043-532-8618',44,6),
('si-S110000783','성암초등학교','충북','진천군','읍·면 지역',36.8267078465,127.4065170539,'http://school.cbe.go.kr/sungam-e/','043-532-9190',37,7),
('si-S110000795','학성초등학교','충북','진천군','읍·면 지역',36.8992096588,127.4429386564,'http://school.cbe.go.kr/haksung-e','043-533-8534',52,7),
('si-S110000808','가덕초등학교','충북','청주시','읍·면 지역',36.5785461362,127.578442871,'https://school.cbe.go.kr/gadeok-e','043-298-5481',36,6),
('si-S110000815','갈원초등학교','충북','청주시','읍·면 지역',36.5688730115,127.3964880599,'https://school.cbe.go.kr/galwon-e','043-260-6614',30,7),
('si-S110000816','강내초등학교','충북','청주시','읍·면 지역',36.5971642248,127.3568739831,'https://school.cbe.go.kr/kangnae-e','043-231-1329',33,7),
('si-S110000832','낭성초등학교','충북','청주시','읍·면 지역',36.6234023645,127.6021294217,'http://school.cbe.go.kr/nangsong-e','043-225-9957',40,7),
('si-S110000836','대길초등학교','충북','청주시','읍·면 지역',36.7324507064,127.5587767091,'http://school.cbe.go.kr/daegil-e','043-214-0221',22,5),
('si-S110000843','문의초등학교','충북','청주시','읍·면 지역',36.5186634343,127.4934781616,'https://school.cbe.go.kr/munui-e','043-297-7723',33,6),
('si-S110000845','문의초등학교도원분교장','충북','청주시','읍·면 지역',36.5178507563,127.4697824204,'https://school.cbe.go.kr/munui-e','043-221-7570',30,6),
('si-S110000848','미원초등학교','충북','청주시','읍·면 지역',36.6358027004,127.6598134642,'http://school.cbe.go.kr/miwoncho-e','043-297-1309',54,7),
('si-S110000849','미원초등학교금관분교장','충북','청주시','읍·면 지역',36.6209583943,127.7227409579,'http://www.miwoncho.es.kr/index.jsp?SCODE=S0000000036&mnu=M002','043-225-9000',4,2),
('si-S110000855','북이초등학교','충북','청주시','읍·면 지역',36.7618945367,127.5558678146,'http://www.bugi.es.kr','043-212-8502',21,6),
('si-S110000943','북일초등학교','충북','청주시','동 지역',36.6895032534,127.4857193084,'https://school.cbe.go.kr/bukil-e','043-212-7081',34,7),
('si-S110000856','비상초등학교','충북','청주시','읍·면 지역',36.7123138678,127.5825823697,'http://school.cbe.go.kr/pisang-e/M01','043-213-0345',31,6),
('si-S110000858','상봉초등학교','충북','청주시','읍·면 지역',36.6387197848,127.2865758063,'http://sangbong.es.kr','043-239-1501',30,7),
('si-S110000953','서촌초등학교','충북','청주시','동 지역',36.6505671774,127.3994741848,'http://school.cbe.go.kr/seochon-e/M01/','043-231-0374',31,6),
('si-S110000860','석성초등학교','충북','청주시','읍·면 지역',36.7488671711,127.5135677486,'http://school.cbe.go.kr/seoksung-e','043-214-0329',15,4),
('si-S110000863','수성초등학교구성분교장','충북','청주시','읍·면 지역',36.6895435946,127.5147260096,'https://school.cbe.go.kr/suseongks-e','043-214-0458',7,3),
('si-S110000865','신송초등학교','충북','청주시','읍·면 지역',36.5755225534,127.493307912,'http://school.cbe.go.kr/shinsong-e','043-298-4201',26,7),
('si-S110000873','옥포초등학교','충북','청주시','읍·면 지역',36.4968684243,127.4163985109,'http://school.cbe.go.kr/okpo-e','043-260-8286',16,4),
('si-S110000957','용담초등학교현양원분교장','충북','청주시','동 지역',36.6423022432,127.5385739745,'https://www.yongdarm.es.kr','043-253-4763',12,4),
('si-S110000888','행정초등학교','충북','청주시','읍·면 지역',36.536621837,127.5319529632,'http://school.cbe.go.kr/haengjeong-e/','043-297-5218',31,6),
('si-S110000889','현도초등학교','충북','청주시','읍·면 지역',36.4765405722,127.4270062304,'http://school.cbe.go.kr/hyundo-e','043-260-8105',23,6),
('si-S110000998','가흥초등학교','충북','충주시','읍·면 지역',37.0767776491,127.8534619747,'http://school.cbe.go.kr/gaheung-e/M01','043-855-7080',37,6),
('si-S110001006','노은초등학교','충북','충주시','읍·면 지역',37.0485445408,127.755355197,'http://school.cbe.go.kr/noeun-e','043-853-1920',32,6),
('si-S110001011','단월초등학교','충북','충주시','동 지역',36.9480749466,127.8998353109,'http://school.cbe.go.kr/danweol-e','043-851-2721',39,6),
('si-S110001012','달천초등학교','충북','충주시','동 지역',36.9633244309,127.879150683,'http://school.cbe.go.kr/dalcheon-e/','043-853-2721',33,6),
('si-S110001013','달천초등학교매현분교장','충북','충주시','읍·면 지역',36.9083260535,127.8702483906,'http://school.cbe.go.kr/dalcheon-e/','043-856-9073',17,4),
('si-S110001015','대미초등학교','충북','충주시','읍·면 지역',37.0338105409,127.9294695804,'http://school.cbe.go.kr/daemi-e/','043-853-3162',34,7),
('si-S110001020','동량초등학교','충북','충주시','읍·면 지역',37.0277571878,127.9654826102,'http://www.dongryang.es.kr','043-851-0413',39,7),
('si-S110001034','산척초등학교','충북','충주시','읍·면 지역',37.0797809579,127.9578661708,'http://school.cbe.go.kr/sancheok-e','043-853-6208',14,4),
('si-S110001045','세성초등학교','충북','충주시','읍·면 지역',36.904951737,127.9683861467,'https://school.cbe.go.kr/sesung-e','043-851-6800',39,7),
('si-S110001049','소태초등학교','충북','충주시','읍·면 지역',37.1110542828,127.8467811715,'http://school.cbe.go.kr/sotae-e/','043-855-0618',5,2),
('si-S110001053','수안보초등학교','충북','충주시','읍·면 지역',36.8449109379,127.9994280985,'http://school.cbe.go.kr/suanbo-e','043-846-2104',17,5),
('si-S110001057','수회초등학교','충북','충주시','읍·면 지역',36.8776413259,127.9742414505,'http://school.cbe.go.kr/suhoe-e','043-848-3408',19,5),
('si-S110001060','앙성초등학교','충북','충주시','읍·면 지역',37.1066100361,127.7575998197,'https://school.cbe.go.kr/angseong-e/','043-855-0788',25,7),
('si-S110001064','엄정초등학교','충북','충주시','읍·면 지역',37.0875588967,127.9161027987,'http://school.cbe.go.kr/eomjeong-e/','043-852-4500',20,5),
('si-S110001068','오석초등학교','충북','충주시','읍·면 지역',36.9994679521,127.8959694607,'https://school.cbe.go.kr/oseok-e','043-848-3882',16,5),
('si-S110001070','용원초등학교','충북','충주시','읍·면 지역',36.9955896486,127.7349342055,'http://school.cbe.go.kr/yongwon-e','043-852-0132',54,7),
('si-S110002320','용원초등학교동락분교장','충북','충주시','읍·면 지역',37.0034464561,127.6862465284,'http://','070-5220-4283',4,3),
('si-S110001075','주덕초등학교','충북','충주시','읍·면 지역',36.9762575447,127.7870519345,'https://school.cbe.go.kr/judeok-e','043-846-0020',48,8)
) as v(slug, name, area, sigungu, type, lat, lng, web, tel, st, cl)
on conflict (slug) do update set name = excluded.name, region_area = excluded.region_area, region_sigungu = excluded.region_sigungu, official_phone = excluded.official_phone, website = excluded.website, total_students = excluded.total_students, total_classes = excluded.total_classes, data_as_of = excluded.data_as_of, synced_at = excluded.synced_at, last_checked = excluded.last_checked;

insert into grade_stats (school_id, grade, students)
select s.id, v.g, v.n from (values
('si-S100000566',1,13::int),
('si-S100000566',2,10::int),
('si-S100000566',3,7::int),
('si-S100000566',4,3::int),
('si-S100000566',5,5::int),
('si-S100000566',6,6::int),
('si-S100000568',1,7::int),
('si-S100000568',2,3::int),
('si-S100000568',3,12::int),
('si-S100000568',4,9::int),
('si-S100000568',5,10::int),
('si-S100000568',6,4::int),
('si-S100000575',1,8::int),
('si-S100000575',2,6::int),
('si-S100000575',3,5::int),
('si-S100000575',4,10::int),
('si-S100000575',5,3::int),
('si-S100000575',6,12::int),
('si-S100000596',1,3::int),
('si-S100000596',2,6::int),
('si-S100000596',3,4::int),
('si-S100000596',4,10::int),
('si-S100000596',5,2::int),
('si-S100000596',6,6::int),
('si-S100000607',1,7::int),
('si-S100000607',2,7::int),
('si-S100000607',3,5::int),
('si-S100000607',4,8::int),
('si-S100000607',5,6::int),
('si-S100000607',6,9::int),
('si-S100000640',1,5::int),
('si-S100000640',2,8::int),
('si-S100000640',3,6::int),
('si-S100000640',4,12::int),
('si-S100000640',5,12::int),
('si-S100000640',6,10::int),
('si-S100000611',1,4::int),
('si-S100000611',2,6::int),
('si-S100000611',3,5::int),
('si-S100000611',4,8::int),
('si-S100000611',5,5::int),
('si-S100000611',6,6::int),
('si-S100000612',1,4::int),
('si-S100000612',2,6::int),
('si-S100000612',3,10::int),
('si-S100000612',4,6::int),
('si-S100000612',5,13::int),
('si-S100000612',6,8::int),
('si-S100000622',1,3::int),
('si-S100000622',2,5::int),
('si-S100000622',3,6::int),
('si-S100000622',4,10::int),
('si-S100000622',5,10::int),
('si-S100000622',6,6::int),
('si-S100000576',1,0::int),
('si-S100000576',2,1::int),
('si-S100000576',3,0::int),
('si-S100000576',4,0::int),
('si-S100000576',5,0::int),
('si-S100000576',6,3::int),
('si-S100000629',1,0::int),
('si-S100000629',2,9::int),
('si-S100000629',3,4::int),
('si-S100000629',4,7::int),
('si-S100000629',5,6::int),
('si-S100000629',6,4::int),
('si-S100000638',1,11::int),
('si-S100000638',2,3::int),
('si-S100000638',3,8::int),
('si-S100000638',4,9::int),
('si-S100000638',5,13::int),
('si-S100000638',6,14::int),
('si-S100000641',1,8::int),
('si-S100000641',2,6::int),
('si-S100000641',3,10::int),
('si-S100000641',4,8::int),
('si-S100000641',5,5::int),
('si-S100000641',6,5::int),
('si-S100000720',1,4::int),
('si-S100000720',2,5::int),
('si-S100000720',3,1::int),
('si-S100000720',4,6::int),
('si-S100000720',5,5::int),
('si-S100000720',6,3::int),
('si-S100000721',1,6::int),
('si-S100000721',2,3::int),
('si-S100000721',3,8::int),
('si-S100000721',4,6::int),
('si-S100000721',5,14::int),
('si-S100000721',6,12::int),
('si-S100000726',1,11::int),
('si-S100000726',2,12::int),
('si-S100000726',3,4::int),
('si-S100000726',4,10::int),
('si-S100000726',5,8::int),
('si-S100000726',6,11::int),
('si-S100000727',1,5::int),
('si-S100000727',2,1::int),
('si-S100000727',3,5::int),
('si-S100000727',4,9::int),
('si-S100000727',5,5::int),
('si-S100000727',6,12::int),
('si-S100000731',1,5::int),
('si-S100000731',2,2::int),
('si-S100000731',3,5::int),
('si-S100000731',4,6::int),
('si-S100000731',5,4::int),
('si-S100000731',6,13::int),
('si-S100000733',1,9::int),
('si-S100000733',2,9::int),
('si-S100000733',3,5::int),
('si-S100000733',4,5::int),
('si-S100000733',5,4::int),
('si-S100000733',6,10::int),
('si-S100000734',1,8::int),
('si-S100000734',2,4::int),
('si-S100000734',3,9::int),
('si-S100000734',4,7::int),
('si-S100000734',5,8::int),
('si-S100000734',6,6::int),
('si-S100000742',1,8::int),
('si-S100000742',2,3::int),
('si-S100000742',3,5::int),
('si-S100000742',4,5::int),
('si-S100000742',5,7::int),
('si-S100000742',6,5::int),
('si-S100000745',1,8::int),
('si-S100000745',2,8::int),
('si-S100000745',3,3::int),
('si-S100000745',4,13::int),
('si-S100000745',5,6::int),
('si-S100000745',6,4::int),
('si-S100000782',1,2::int),
('si-S100000782',2,0::int),
('si-S100000782',3,4::int),
('si-S100000782',4,4::int),
('si-S100000782',5,4::int),
('si-S100000782',6,11::int),
('si-S100000787',1,8::int),
('si-S100000787',2,10::int),
('si-S100000787',3,8::int),
('si-S100000787',4,6::int),
('si-S100000787',5,7::int),
('si-S100000787',6,6::int),
('si-S100000791',1,3::int),
('si-S100000791',2,7::int),
('si-S100000791',3,3::int),
('si-S100000791',4,9::int),
('si-S100000791',5,9::int),
('si-S100000791',6,9::int),
('si-S100000792',1,6::int),
('si-S100000792',2,6::int),
('si-S100000792',3,7::int),
('si-S100000792',4,12::int),
('si-S100000792',5,7::int),
('si-S100000792',6,9::int),
('si-S100000888',1,4::int),
('si-S100000888',2,2::int),
('si-S100000888',3,8::int),
('si-S100000888',4,11::int),
('si-S100000888',5,7::int),
('si-S100000888',6,11::int),
('si-S100000891',1,0::int),
('si-S100000891',2,2::int),
('si-S100000891',3,5::int),
('si-S100000891',4,3::int),
('si-S100000891',5,5::int),
('si-S100000891',6,7::int),
('si-S100000897',1,10::int),
('si-S100000897',2,6::int),
('si-S100000897',3,8::int),
('si-S100000897',4,11::int),
('si-S100000897',5,12::int),
('si-S100000897',6,5::int),
('si-S100000908',1,0::int),
('si-S100000908',2,0::int),
('si-S100000908',3,0::int),
('si-S100000908',4,0::int),
('si-S100000908',5,4::int),
('si-S100000908',6,0::int),
('si-S100000919',1,0::int),
('si-S100000919',2,0::int),
('si-S100000919',3,4::int),
('si-S100000919',4,4::int),
('si-S100000919',5,4::int),
('si-S100000919',6,3::int),
('si-S100000925',1,0::int),
('si-S100000925',2,0::int),
('si-S100000925',3,5::int),
('si-S100000925',4,7::int),
('si-S100000925',5,4::int),
('si-S100000925',6,2::int),
('si-S100000928',1,5::int),
('si-S100000928',2,5::int),
('si-S100000928',3,4::int),
('si-S100000928',4,3::int),
('si-S100000928',5,10::int),
('si-S100000928',6,5::int),
('si-S100000930',1,4::int),
('si-S100000930',2,0::int),
('si-S100000930',3,0::int),
('si-S100000930',4,5::int),
('si-S100000930',5,4::int),
('si-S100000930',6,4::int),
('si-S100000944',1,0::int),
('si-S100000944',2,3::int),
('si-S100000944',3,0::int),
('si-S100000944',4,0::int),
('si-S100000944',5,0::int),
('si-S100000944',6,5::int),
('si-S100000952',1,3::int),
('si-S100000952',2,6::int),
('si-S100000952',3,7::int),
('si-S100000952',4,4::int),
('si-S100000952',5,7::int),
('si-S100000952',6,4::int),
('si-S100000959',1,0::int),
('si-S100000959',2,0::int),
('si-S100000959',3,0::int),
('si-S100000959',4,6::int),
('si-S100000959',5,4::int),
('si-S100000959',6,4::int),
('si-S100001018',1,10::int),
('si-S100001018',2,5::int),
('si-S100001018',3,10::int),
('si-S100001018',4,7::int),
('si-S100001018',5,12::int),
('si-S100001018',6,6::int),
('si-S100001026',1,8::int),
('si-S100001026',2,6::int),
('si-S100001026',3,9::int),
('si-S100001026',4,9::int),
('si-S100001026',5,8::int),
('si-S100001026',6,8::int),
('si-S100001099',1,8::int),
('si-S100001099',2,5::int),
('si-S100001099',3,8::int),
('si-S100001099',4,11::int),
('si-S100001099',5,9::int),
('si-S100001099',6,6::int),
('si-S100001101',1,0::int),
('si-S100001101',2,3::int),
('si-S100001101',3,0::int),
('si-S100001101',4,4::int),
('si-S100001101',5,0::int),
('si-S100001101',6,2::int),
('si-S100001115',1,7::int),
('si-S100001115',2,8::int),
('si-S100001115',3,15::int),
('si-S100001115',4,6::int),
('si-S100001115',5,4::int),
('si-S100001115',6,6::int),
('si-S100001118',1,0::int),
('si-S100001118',2,3::int),
('si-S100001118',3,2::int),
('si-S100001118',4,1::int),
('si-S100001118',5,4::int),
('si-S100001118',6,3::int),
('si-S100001120',1,1::int),
('si-S100001120',2,4::int),
('si-S100001120',3,2::int),
('si-S100001120',4,5::int),
('si-S100001120',5,7::int),
('si-S100001120',6,4::int),
('si-S100001128',1,4::int),
('si-S100001128',2,0::int),
('si-S100001128',3,12::int),
('si-S100001128',4,2::int),
('si-S100001128',5,4::int),
('si-S100001128',6,6::int),
('si-S100001129',1,2::int),
('si-S100001129',2,0::int),
('si-S100001129',3,3::int),
('si-S100001129',4,3::int),
('si-S100001129',5,5::int),
('si-S100001129',6,0::int),
('si-S100001003',1,4::int),
('si-S100001003',2,3::int),
('si-S100001003',3,2::int),
('si-S100001003',4,4::int),
('si-S100001003',5,8::int),
('si-S100001003',6,8::int),
('si-S100001006',1,5::int),
('si-S100001006',2,8::int),
('si-S100001006',3,9::int),
('si-S100001006',4,10::int),
('si-S100001006',5,8::int),
('si-S100001006',6,8::int),
('si-S100001008',1,7::int),
('si-S100001008',2,6::int),
('si-S100001008',3,7::int),
('si-S100001008',4,9::int),
('si-S100001008',5,6::int),
('si-S100001008',6,8::int),
('si-S100001013',1,11::int),
('si-S100001013',2,9::int),
('si-S100001013',3,11::int),
('si-S100001013',4,6::int),
('si-S100001013',5,10::int),
('si-S100001013',6,5::int),
('si-S100001004',1,0::int),
('si-S100001004',2,0::int),
('si-S100001004',3,0::int),
('si-S100001004',4,3::int),
('si-S100001004',5,3::int),
('si-S100001004',6,0::int),
('si-S100001025',1,0::int),
('si-S100001025',2,0::int),
('si-S100001025',3,0::int),
('si-S100001025',4,3::int),
('si-S100001025',5,0::int),
('si-S100001025',6,4::int),
('si-S100001020',1,8::int),
('si-S100001020',2,13::int),
('si-S100001020',3,8::int),
('si-S100001020',4,4::int),
('si-S100001020',5,2::int),
('si-S100001020',6,7::int),
('si-S100001021',1,5::int),
('si-S100001021',2,7::int),
('si-S100001021',3,4::int),
('si-S100001021',4,4::int),
('si-S100001021',5,4::int),
('si-S100001021',6,5::int),
('si-S100001029',1,5::int),
('si-S100001029',2,5::int),
('si-S100001029',3,5::int),
('si-S100001029',4,7::int),
('si-S100001029',5,0::int),
('si-S100001029',6,6::int),
('si-S100001035',1,7::int),
('si-S100001035',2,6::int),
('si-S100001035',3,6::int),
('si-S100001035',4,6::int),
('si-S100001035',5,7::int),
('si-S100001035',6,4::int),
('si-S100001042',1,6::int),
('si-S100001042',2,12::int),
('si-S100001042',3,8::int),
('si-S100001042',4,12::int),
('si-S100001042',5,8::int),
('si-S100001042',6,8::int),
('si-S100001043',1,3::int),
('si-S100001043',2,6::int),
('si-S100001043',3,6::int),
('si-S100001043',4,8::int),
('si-S100001043',5,7::int),
('si-S100001043',6,5::int),
('si-S100001047',1,0::int),
('si-S100001047',2,4::int),
('si-S100001047',3,5::int),
('si-S100001047',4,4::int),
('si-S100001047',5,0::int),
('si-S100001047',6,2::int),
('si-S100001050',1,0::int),
('si-S100001050',2,5::int),
('si-S100001050',3,5::int),
('si-S100001050',4,7::int),
('si-S100001050',5,4::int),
('si-S100001050',6,5::int),
('si-S100001160',1,0::int),
('si-S100001160',2,0::int),
('si-S100001160',3,0::int),
('si-S100001160',4,0::int),
('si-S100001160',5,5::int),
('si-S100001160',6,2::int),
('si-S100001174',1,4::int),
('si-S100001174',2,5::int),
('si-S100001174',3,8::int),
('si-S100001174',4,10::int),
('si-S100001174',5,6::int),
('si-S100001174',6,7::int),
('si-S100001183',1,4::int),
('si-S100001183',2,5::int),
('si-S100001183',3,6::int),
('si-S100001183',4,7::int),
('si-S100001183',5,8::int),
('si-S100001183',6,10::int),
('si-S100001189',1,4::int),
('si-S100001189',2,11::int),
('si-S100001189',3,5::int),
('si-S100001189',4,10::int),
('si-S100001189',5,7::int),
('si-S100001189',6,9::int),
('si-S100001203',1,10::int),
('si-S100001203',2,7::int),
('si-S100001203',3,5::int),
('si-S100001203',4,4::int),
('si-S100001203',5,13::int),
('si-S100001203',6,7::int),
('si-S100001211',1,8::int),
('si-S100001211',2,9::int),
('si-S100001211',3,10::int),
('si-S100001211',4,9::int),
('si-S100001211',5,10::int),
('si-S100001211',6,11::int),
('si-S100001214',1,2::int),
('si-S100001214',2,4::int),
('si-S100001214',3,7::int),
('si-S100001214',4,4::int),
('si-S100001214',5,10::int),
('si-S100001214',6,5::int),
('si-S100001219',1,3::int),
('si-S100001219',2,7::int),
('si-S100001219',3,3::int),
('si-S100001219',4,3::int),
('si-S100001219',5,2::int),
('si-S100001219',6,6::int),
('si-S100001233',1,6::int),
('si-S100001233',2,6::int),
('si-S100001233',3,7::int),
('si-S100001233',4,9::int),
('si-S100001233',5,10::int),
('si-S100001233',6,5::int),
('si-S100001249',1,4::int),
('si-S100001249',2,5::int),
('si-S100001249',3,4::int),
('si-S100001249',4,13::int),
('si-S100001249',5,4::int),
('si-S100001249',6,15::int),
('si-S100001259',1,5::int),
('si-S100001259',2,10::int),
('si-S100001259',3,6::int),
('si-S100001259',4,6::int),
('si-S100001259',5,2::int),
('si-S100001259',6,9::int),
('si-S100001321',1,2::int),
('si-S100001321',2,9::int),
('si-S100001321',3,3::int),
('si-S100001321',4,6::int),
('si-S100001321',5,9::int),
('si-S100001321',6,6::int),
('si-S100001325',1,0::int),
('si-S100001325',2,0::int),
('si-S100001325',3,5::int),
('si-S100001325',4,0::int),
('si-S100001325',5,5::int),
('si-S100001325',6,7::int),
('si-S100001330',1,8::int),
('si-S100001330',2,5::int),
('si-S100001330',3,5::int),
('si-S100001330',4,3::int),
('si-S100001330',5,9::int),
('si-S100001330',6,7::int),
('si-S100001335',1,6::int),
('si-S100001335',2,9::int),
('si-S100001335',3,7::int),
('si-S100001335',4,5::int),
('si-S100001335',5,5::int),
('si-S100001335',6,7::int),
('si-S100001344',1,3::int),
('si-S100001344',2,9::int),
('si-S100001344',3,6::int),
('si-S100001344',4,12::int),
('si-S100001344',5,5::int),
('si-S100001344',6,7::int),
('si-S100001347',1,4::int),
('si-S100001347',2,6::int),
('si-S100001347',3,11::int),
('si-S100001347',4,2::int),
('si-S100001347',5,7::int),
('si-S100001347',6,6::int),
('si-S100001351',1,7::int),
('si-S100001351',2,6::int),
('si-S100001351',3,7::int),
('si-S100001351',4,5::int),
('si-S100001351',5,3::int),
('si-S100001351',6,5::int),
('si-S100001355',1,0::int),
('si-S100001355',2,6::int),
('si-S100001355',3,5::int),
('si-S100001355',4,8::int),
('si-S100001355',5,6::int),
('si-S100001355',6,9::int),
('si-S100001359',1,0::int),
('si-S100001359',2,0::int),
('si-S100001359',3,8::int),
('si-S100001359',4,0::int),
('si-S100001359',5,5::int),
('si-S100001359',6,8::int),
('si-S100001361',1,12::int),
('si-S100001361',2,4::int),
('si-S100001361',3,9::int),
('si-S100001361',4,14::int),
('si-S100001361',5,10::int),
('si-S100001361',6,6::int),
('si-S100001366',1,6::int),
('si-S100001366',2,3::int),
('si-S100001366',3,9::int),
('si-S100001366',4,8::int),
('si-S100001366',5,4::int),
('si-S100001366',6,8::int),
('si-S100001370',1,0::int),
('si-S100001370',2,4::int),
('si-S100001370',3,5::int),
('si-S100001370',4,6::int),
('si-S100001370',5,7::int),
('si-S100001370',6,5::int),
('si-S100001380',1,6::int),
('si-S100001380',2,6::int),
('si-S100001380',3,10::int),
('si-S100001380',4,6::int),
('si-S100001380',5,10::int),
('si-S100001380',6,11::int),
('si-S100001383',1,6::int),
('si-S100001383',2,10::int),
('si-S100001383',3,13::int),
('si-S100001383',4,8::int),
('si-S100001383',5,10::int),
('si-S100001383',6,4::int),
('si-S100001397',1,4::int),
('si-S100001397',2,2::int),
('si-S100001397',3,4::int),
('si-S100001397',4,5::int),
('si-S100001397',5,6::int),
('si-S100001397',6,8::int),
('si-S100001399',1,0::int),
('si-S100001399',2,2::int),
('si-S100001399',3,0::int),
('si-S100001399',4,2::int),
('si-S100001399',5,4::int),
('si-S100001399',6,5::int),
('si-S100001402',1,7::int),
('si-S100001402',2,12::int),
('si-S100001402',3,6::int),
('si-S100001402',4,7::int),
('si-S100001402',5,5::int),
('si-S100001402',6,10::int),
('si-S100001474',1,3::int),
('si-S100001474',2,1::int),
('si-S100001474',3,0::int),
('si-S100001474',4,3::int),
('si-S100001474',5,0::int),
('si-S100001474',6,4::int),
('si-S100001541',1,0::int),
('si-S100001541',2,3::int),
('si-S100001541',3,0::int),
('si-S100001541',4,0::int),
('si-S100001541',5,2::int),
('si-S100001541',6,0::int),
('si-S100001492',1,7::int),
('si-S100001492',2,6::int),
('si-S100001492',3,8::int),
('si-S100001492',4,6::int),
('si-S100001492',5,5::int),
('si-S100001492',6,7::int),
('si-S100001501',1,3::int),
('si-S100001501',2,5::int),
('si-S100001501',3,6::int),
('si-S100001501',4,13::int),
('si-S100001501',5,11::int),
('si-S100001501',6,7::int),
('si-S100001507',1,11::int),
('si-S100001507',2,12::int),
('si-S100001507',3,9::int),
('si-S100001507',4,9::int),
('si-S100001507',5,9::int),
('si-S100001507',6,7::int),
('si-S100001513',1,9::int),
('si-S100001513',2,5::int),
('si-S100001513',3,9::int),
('si-S100001513',4,2::int),
('si-S100001513',5,7::int),
('si-S100001513',6,4::int),
('si-S100001518',1,10::int),
('si-S100001518',2,8::int),
('si-S100001518',3,10::int),
('si-S100001518',4,8::int),
('si-S100001518',5,10::int),
('si-S100001518',6,4::int),
('si-S100001527',1,5::int),
('si-S100001527',2,3::int),
('si-S100001527',3,4::int),
('si-S100001527',4,0::int),
('si-S100001527',5,4::int),
('si-S100001527',6,4::int),
('si-S100001543',1,14::int),
('si-S100001543',2,2::int),
('si-S100001543',3,6::int),
('si-S100001543',4,3::int),
('si-S100001543',5,2::int),
('si-S100001543',6,7::int),
('si-S100001545',1,4::int),
('si-S100001545',2,11::int),
('si-S100001545',3,8::int),
('si-S100001545',4,3::int),
('si-S100001545',5,11::int),
('si-S100001545',6,5::int),
('si-S100001585',1,15::int),
('si-S100001585',2,10::int),
('si-S100001585',3,9::int),
('si-S100001585',4,1::int),
('si-S100001585',5,4::int),
('si-S100001585',6,9::int),
('si-S100001590',1,7::int),
('si-S100001590',2,7::int),
('si-S100001590',3,7::int),
('si-S100001590',4,16::int),
('si-S100001590',5,5::int),
('si-S100001590',6,10::int),
('si-S100001603',1,4::int),
('si-S100001603',2,6::int),
('si-S100001603',3,4::int),
('si-S100001603',4,4::int),
('si-S100001603',5,6::int),
('si-S100001603',6,4::int),
('si-S100001613',1,0::int),
('si-S100001613',2,4::int),
('si-S100001613',3,0::int),
('si-S100001613',4,4::int),
('si-S100001613',5,0::int),
('si-S100001613',6,2::int),
('si-S100001631',1,7::int),
('si-S100001631',2,4::int),
('si-S100001631',3,5::int),
('si-S100001631',4,6::int),
('si-S100001631',5,6::int),
('si-S100001631',6,4::int),
('si-S100001633',1,4::int),
('si-S100001633',2,0::int),
('si-S100001633',3,4::int),
('si-S100001633',4,0::int),
('si-S100001633',5,4::int),
('si-S100001633',6,10::int),
('si-S100001637',1,2::int),
('si-S100001637',2,7::int),
('si-S100001637',3,0::int),
('si-S100001637',4,14::int),
('si-S100001637',5,8::int),
('si-S100001637',6,14::int),
('si-S100001641',1,0::int),
('si-S100001641',2,4::int),
('si-S100001641',3,4::int),
('si-S100001641',4,0::int),
('si-S100001641',5,0::int),
('si-S100001641',6,6::int),
('si-S100001654',1,6::int),
('si-S100001654',2,4::int),
('si-S100001654',3,6::int),
('si-S100001654',4,0::int),
('si-S100001654',5,5::int),
('si-S100001654',6,5::int),
('si-S100001659',1,2::int),
('si-S100001659',2,6::int),
('si-S100001659',3,4::int),
('si-S100001659',4,4::int),
('si-S100001659',5,6::int),
('si-S100001659',6,8::int),
('si-S100001669',1,6::int),
('si-S100001669',2,5::int),
('si-S100001669',3,8::int),
('si-S100001669',4,1::int),
('si-S100001669',5,4::int),
('si-S100001669',6,6::int),
('si-S100001685',1,0::int),
('si-S100001685',2,0::int),
('si-S100001685',3,0::int),
('si-S100001685',4,0::int),
('si-S100001685',5,0::int),
('si-S100001685',6,3::int),
('si-S100001691',1,0::int),
('si-S100001691',2,0::int),
('si-S100001691',3,6::int),
('si-S100001691',4,2::int),
('si-S100001691',5,6::int),
('si-S100001691',6,3::int),
('si-S100001693',1,0::int),
('si-S100001693',2,5::int),
('si-S100001693',3,0::int),
('si-S100001693',4,4::int),
('si-S100001693',5,1::int),
('si-S100001693',6,3::int),
('si-S100001696',1,0::int),
('si-S100001696',2,0::int),
('si-S100001696',3,5::int),
('si-S100001696',4,3::int),
('si-S100001696',5,4::int),
('si-S100001696',6,4::int),
('si-S100001742',1,9::int),
('si-S100001742',2,0::int),
('si-S100001742',3,7::int),
('si-S100001742',4,4::int),
('si-S100001742',5,9::int),
('si-S100001742',6,6::int),
('si-S100001743',1,2::int),
('si-S100001743',2,0::int),
('si-S100001743',3,0::int),
('si-S100001743',4,0::int),
('si-S100001743',5,5::int),
('si-S100001743',6,3::int),
('si-S100001745',1,4::int),
('si-S100001745',2,8::int),
('si-S100001745',3,7::int),
('si-S100001745',4,4::int),
('si-S100001745',5,8::int),
('si-S100001745',6,3::int),
('si-S100001746',1,5::int),
('si-S100001746',2,4::int),
('si-S100001746',3,6::int),
('si-S100001746',4,8::int),
('si-S100001746',5,3::int),
('si-S100001746',6,0::int),
('si-S100001750',1,0::int),
('si-S100001750',2,4::int),
('si-S100001750',3,5::int),
('si-S100001750',4,4::int),
('si-S100001750',5,4::int),
('si-S100001750',6,7::int),
('si-S100001751',1,4::int),
('si-S100001751',2,5::int),
('si-S100001751',3,3::int),
('si-S100001751',4,2::int),
('si-S100001751',5,5::int),
('si-S100001751',6,5::int),
('si-S100001753',1,0::int),
('si-S100001753',2,7::int),
('si-S100001753',3,5::int),
('si-S100001753',4,10::int),
('si-S100001753',5,6::int),
('si-S100001753',6,7::int),
('si-S100001757',1,3::int),
('si-S100001757',2,0::int),
('si-S100001757',3,1::int),
('si-S100001757',4,3::int),
('si-S100001757',5,5::int),
('si-S100001757',6,4::int),
('si-S100001760',1,5::int),
('si-S100001760',2,5::int),
('si-S100001760',3,9::int),
('si-S100001760',4,5::int),
('si-S100001760',5,6::int),
('si-S100001760',6,3::int),
('si-S100001766',1,6::int),
('si-S100001766',2,7::int),
('si-S100001766',3,6::int),
('si-S100001766',4,9::int),
('si-S100001766',5,2::int),
('si-S100001766',6,10::int),
('si-S100001771',1,0::int),
('si-S100001771',2,4::int),
('si-S100001771',3,0::int),
('si-S100001771',4,3::int),
('si-S100001771',5,5::int),
('si-S100001771',6,4::int),
('si-S100001818',1,0::int),
('si-S100001818',2,5::int),
('si-S100001818',3,7::int),
('si-S100001818',4,8::int),
('si-S100001818',5,4::int),
('si-S100001818',6,7::int),
('si-S100001823',1,4::int),
('si-S100001823',2,3::int),
('si-S100001823',3,0::int),
('si-S100001823',4,0::int),
('si-S100001823',5,9::int),
('si-S100001823',6,2::int),
('si-S100001829',1,8::int),
('si-S100001829',2,2::int),
('si-S100001829',3,5::int),
('si-S100001829',4,8::int),
('si-S100001829',5,11::int),
('si-S100001829',6,9::int),
('si-S100001832',1,7::int),
('si-S100001832',2,4::int),
('si-S100001832',3,11::int),
('si-S100001832',4,4::int),
('si-S100001832',5,6::int),
('si-S100001832',6,2::int),
('si-S100001835',1,0::int),
('si-S100001835',2,0::int),
('si-S100001835',3,0::int),
('si-S100001835',4,2::int),
('si-S100001835',5,0::int),
('si-S100001835',6,1::int),
('si-S100001858',1,7::int),
('si-S100001858',2,2::int),
('si-S100001858',3,6::int),
('si-S100001858',4,5::int),
('si-S100001858',5,7::int),
('si-S100001858',6,9::int),
('si-S100001862',1,9::int),
('si-S100001862',2,8::int),
('si-S100001862',3,10::int),
('si-S100001862',4,8::int),
('si-S100001862',5,9::int),
('si-S100001862',6,8::int),
('si-S100001870',1,2::int),
('si-S100001870',2,6::int),
('si-S100001870',3,4::int),
('si-S100001870',4,4::int),
('si-S100001870',5,13::int),
('si-S100001870',6,8::int),
('si-S100001875',1,7::int),
('si-S100001875',2,7::int),
('si-S100001875',3,12::int),
('si-S100001875',4,4::int),
('si-S100001875',5,10::int),
('si-S100001875',6,4::int),
('si-S100001883',1,12::int),
('si-S100001883',2,8::int),
('si-S100001883',3,15::int),
('si-S100001883',4,5::int),
('si-S100001883',5,9::int),
('si-S100001883',6,6::int),
('si-S100001888',1,0::int),
('si-S100001888',2,5::int),
('si-S100001888',3,0::int),
('si-S100001888',4,6::int),
('si-S100001888',5,0::int),
('si-S100001888',6,4::int),
('si-S100001885',1,0::int),
('si-S100001885',2,0::int),
('si-S100001885',3,0::int),
('si-S100001885',4,0::int),
('si-S100001885',5,0::int),
('si-S100001885',6,2::int),
('si-S100001892',1,11::int),
('si-S100001892',2,2::int),
('si-S100001892',3,5::int),
('si-S100001892',4,6::int),
('si-S100001892',5,10::int),
('si-S100001892',6,12::int),
('si-S100001894',1,0::int),
('si-S100001894',2,3::int),
('si-S100001894',3,0::int),
('si-S100001894',4,2::int),
('si-S100001894',5,0::int),
('si-S100001894',6,4::int),
('si-S100001970',1,3::int),
('si-S100001970',2,0::int),
('si-S100001970',3,0::int),
('si-S100001970',4,0::int),
('si-S100001970',5,5::int),
('si-S100001970',6,3::int),
('si-S100001972',1,3::int),
('si-S100001972',2,4::int),
('si-S100001972',3,6::int),
('si-S100001972',4,2::int),
('si-S100001972',5,4::int),
('si-S100001972',6,3::int),
('si-S100001977',1,3::int),
('si-S100001977',2,0::int),
('si-S100001977',3,0::int),
('si-S100001977',4,0::int),
('si-S100001977',5,0::int),
('si-S100001977',6,3::int),
('si-S100001980',1,0::int),
('si-S100001980',2,3::int),
('si-S100001980',3,2::int),
('si-S100001980',4,4::int),
('si-S100001980',5,6::int),
('si-S100001980',6,5::int),
('si-S100001983',1,0::int),
('si-S100001983',2,5::int),
('si-S100001983',3,2::int),
('si-S100001983',4,3::int),
('si-S100001983',5,4::int),
('si-S100001983',6,5::int),
('si-S100001985',1,11::int),
('si-S100001985',2,4::int),
('si-S100001985',3,11::int),
('si-S100001985',4,3::int),
('si-S100001985',5,3::int),
('si-S100001985',6,6::int),
('si-S100001986',1,5::int),
('si-S100001986',2,0::int),
('si-S100001986',3,1::int),
('si-S100001986',4,4::int),
('si-S100001986',5,6::int),
('si-S100001986',6,7::int),
('si-S100001988',1,4::int),
('si-S100001988',2,5::int),
('si-S100001988',3,8::int),
('si-S100001988',4,7::int),
('si-S100001988',5,7::int),
('si-S100001988',6,14::int),
('si-S100002037',1,4::int),
('si-S100002037',2,5::int),
('si-S100002037',3,6::int),
('si-S100002037',4,4::int),
('si-S100002037',5,7::int),
('si-S100002037',6,5::int),
('si-S100002041',1,4::int),
('si-S100002041',2,4::int),
('si-S100002041',3,5::int),
('si-S100002041',4,5::int),
('si-S100002041',5,5::int),
('si-S100002041',6,4::int),
('si-S100002062',1,6::int),
('si-S100002062',2,6::int),
('si-S100002062',3,11::int),
('si-S100002062',4,6::int),
('si-S100002062',5,12::int),
('si-S100002062',6,7::int),
('si-S100002060',1,3::int),
('si-S100002060',2,4::int),
('si-S100002060',3,8::int),
('si-S100002060',4,5::int),
('si-S100002060',5,6::int),
('si-S100002060',6,2::int),
('si-S100002067',1,9::int),
('si-S100002067',2,9::int),
('si-S100002067',3,7::int),
('si-S100002067',4,6::int),
('si-S100002067',5,5::int),
('si-S100002067',6,4::int),
('si-S100002071',1,4::int),
('si-S100002071',2,4::int),
('si-S100002071',3,5::int),
('si-S100002071',4,2::int),
('si-S100002071',5,0::int),
('si-S100002071',6,1::int),
('si-S100002077',1,2::int),
('si-S100002077',2,5::int),
('si-S100002077',3,0::int),
('si-S100002077',4,3::int),
('si-S100002077',5,1::int),
('si-S100002077',6,7::int),
('si-S100002081',1,8::int),
('si-S100002081',2,9::int),
('si-S100002081',3,4::int),
('si-S100002081',4,4::int),
('si-S100002081',5,1::int),
('si-S100002081',6,9::int),
('si-S100002088',1,0::int),
('si-S100002088',2,3::int),
('si-S100002088',3,0::int),
('si-S100002088',4,0::int),
('si-S100002088',5,2::int),
('si-S100002088',6,0::int),
('si-S100002089',1,4::int),
('si-S100002089',2,0::int),
('si-S100002089',3,4::int),
('si-S100002089',4,0::int),
('si-S100002089',5,6::int),
('si-S100002089',6,4::int),
('si-S100002104',1,4::int),
('si-S100002104',2,3::int),
('si-S100002104',3,3::int),
('si-S100002104',4,9::int),
('si-S100002104',5,3::int),
('si-S100002104',6,4::int),
('si-S100002107',1,0::int),
('si-S100002107',2,0::int),
('si-S100002107',3,0::int),
('si-S100002107',4,2::int),
('si-S100002107',5,3::int),
('si-S100002107',6,0::int),
('si-S100002115',1,5::int),
('si-S100002115',2,11::int),
('si-S100002115',3,9::int),
('si-S100002115',4,7::int),
('si-S100002115',5,9::int),
('si-S100002115',6,6::int),
('si-S100002116',1,4::int),
('si-S100002116',2,6::int),
('si-S100002116',3,7::int),
('si-S100002116',4,13::int),
('si-S100002116',5,13::int),
('si-S100002116',6,13::int),
('si-S100002163',1,3::int),
('si-S100002163',2,5::int),
('si-S100002163',3,2::int),
('si-S100002163',4,5::int),
('si-S100002163',5,4::int),
('si-S100002163',6,4::int),
('si-S100002172',1,4::int),
('si-S100002172',2,4::int),
('si-S100002172',3,0::int),
('si-S100002172',4,5::int),
('si-S100002172',5,4::int),
('si-S100002172',6,6::int),
('si-S100002182',1,4::int),
('si-S100002182',2,2::int),
('si-S100002182',3,4::int),
('si-S100002182',4,4::int),
('si-S100002182',5,6::int),
('si-S100002182',6,5::int),
('si-S100002190',1,3::int),
('si-S100002190',2,3::int),
('si-S100002190',3,4::int),
('si-S100002190',4,8::int),
('si-S100002190',5,6::int),
('si-S100002190',6,8::int),
('si-S100002193',1,0::int),
('si-S100002193',2,3::int),
('si-S100002193',3,0::int),
('si-S100002193',4,4::int),
('si-S100002193',5,4::int),
('si-S100002193',6,0::int),
('si-S100002196',1,7::int),
('si-S100002196',2,1::int),
('si-S100002196',3,4::int),
('si-S100002196',4,6::int),
('si-S100002196',5,4::int),
('si-S100002196',6,6::int),
('si-S100002201',1,2::int),
('si-S100002201',2,4::int),
('si-S100002201',3,6::int),
('si-S100002201',4,4::int),
('si-S100002201',5,7::int),
('si-S100002201',6,4::int),
('si-S100002208',1,4::int),
('si-S100002208',2,3::int),
('si-S100002208',3,5::int),
('si-S100002208',4,4::int),
('si-S100002208',5,3::int),
('si-S100002208',6,4::int),
('si-S100002212',1,5::int),
('si-S100002212',2,9::int),
('si-S100002212',3,4::int),
('si-S100002212',4,9::int),
('si-S100002212',5,6::int),
('si-S100002212',6,3::int),
('si-S100002214',1,3::int),
('si-S100002214',2,5::int),
('si-S100002214',3,6::int),
('si-S100002214',4,7::int),
('si-S100002214',5,7::int),
('si-S100002214',6,7::int),
('si-S100002264',1,4::int),
('si-S100002264',2,5::int),
('si-S100002264',3,0::int),
('si-S100002264',4,5::int),
('si-S100002264',5,8::int),
('si-S100002264',6,0::int),
('si-S100002222',1,5::int),
('si-S100002222',2,8::int),
('si-S100002222',3,7::int),
('si-S100002222',4,7::int),
('si-S100002222',5,12::int),
('si-S100002222',6,8::int),
('si-S100002227',1,5::int),
('si-S100002227',2,3::int),
('si-S100002227',3,7::int),
('si-S100002227',4,3::int),
('si-S100002227',5,5::int),
('si-S100002227',6,5::int),
('si-S100002238',1,0::int),
('si-S100002238',2,0::int),
('si-S100002238',3,4::int),
('si-S100002238',4,0::int),
('si-S100002238',5,4::int),
('si-S100002238',6,4::int),
('si-S100002245',1,0::int),
('si-S100002245',2,0::int),
('si-S100002245',3,3::int),
('si-S100002245',4,3::int),
('si-S100002245',5,0::int),
('si-S100002245',6,0::int),
('si-S100002254',1,7::int),
('si-S100002254',2,7::int),
('si-S100002254',3,7::int),
('si-S100002254',4,5::int),
('si-S100002254',5,14::int),
('si-S100002254',6,8::int),
('si-S100002256',1,4::int),
('si-S100002256',2,7::int),
('si-S100002256',3,7::int),
('si-S100002256',4,4::int),
('si-S100002256',5,3::int),
('si-S100002256',6,3::int),
('si-S100002271',1,0::int),
('si-S100002271',2,0::int),
('si-S100002271',3,4::int),
('si-S100002271',4,4::int),
('si-S100002271',5,0::int),
('si-S100002271',6,4::int),
('si-S100002279',1,0::int),
('si-S100002279',2,5::int),
('si-S100002279',3,3::int),
('si-S100002279',4,3::int),
('si-S100002279',5,4::int),
('si-S100002279',6,0::int),
('si-S100002281',1,13::int),
('si-S100002281',2,1::int),
('si-S100002281',3,3::int),
('si-S100002281',4,12::int),
('si-S100002281',5,12::int),
('si-S100002281',6,9::int),
('si-S100002295',1,0::int),
('si-S100002295',2,5::int),
('si-S100002295',3,5::int),
('si-S100002295',4,3::int),
('si-S100002295',5,0::int),
('si-S100002295',6,2::int),
('si-S100002332',1,3::int),
('si-S100002332',2,7::int),
('si-S100002332',3,4::int),
('si-S100002332',4,13::int),
('si-S100002332',5,10::int),
('si-S100002332',6,9::int),
('si-S100002342',1,1::int),
('si-S100002342',2,0::int),
('si-S100002342',3,0::int),
('si-S100002342',4,4::int),
('si-S100002342',5,0::int),
('si-S100002342',6,5::int),
('si-S100002356',1,0::int),
('si-S100002356',2,7::int),
('si-S100002356',3,2::int),
('si-S100002356',4,4::int),
('si-S100002356',5,0::int),
('si-S100002356',6,6::int),
('si-S100002357',1,3::int),
('si-S100002357',2,0::int),
('si-S100002357',3,4::int),
('si-S100002357',4,2::int),
('si-S100002357',5,6::int),
('si-S100002357',6,7::int),
('si-S100002362',1,10::int),
('si-S100002362',2,6::int),
('si-S100002362',3,10::int),
('si-S100002362',4,1::int),
('si-S100002362',5,5::int),
('si-S100002362',6,4::int),
('si-S100002366',1,6::int),
('si-S100002366',2,4::int),
('si-S100002366',3,6::int),
('si-S100002366',4,3::int),
('si-S100002366',5,3::int),
('si-S100002366',6,4::int),
('si-S100002368',1,3::int),
('si-S100002368',2,4::int),
('si-S100002368',3,5::int),
('si-S100002368',4,0::int),
('si-S100002368',5,7::int),
('si-S100002368',6,5::int),
('si-S100002371',1,0::int),
('si-S100002371',2,4::int),
('si-S100002371',3,3::int),
('si-S100002371',4,0::int),
('si-S100002371',5,5::int),
('si-S100002371',6,6::int),
('si-S100002373',1,5::int),
('si-S100002373',2,13::int),
('si-S100002373',3,8::int),
('si-S100002373',4,9::int),
('si-S100002373',5,11::int),
('si-S100002373',6,6::int),
('si-S100002411',1,0::int),
('si-S100002411',2,0::int),
('si-S100002411',3,5::int),
('si-S100002411',4,4::int),
('si-S100002411',5,5::int),
('si-S100002411',6,5::int),
('si-S100002413',1,0::int),
('si-S100002413',2,4::int),
('si-S100002413',3,0::int),
('si-S100002413',4,4::int),
('si-S100002413',5,4::int),
('si-S100002413',6,5::int),
('si-S100002416',1,6::int),
('si-S100002416',2,3::int),
('si-S100002416',3,4::int),
('si-S100002416',4,5::int),
('si-S100002416',5,7::int),
('si-S100002416',6,7::int),
('si-S100002451',1,6::int),
('si-S100002451',2,9::int),
('si-S100002451',3,8::int),
('si-S100002451',4,5::int),
('si-S100002451',5,7::int),
('si-S100002451',6,3::int),
('si-S100002457',1,5::int),
('si-S100002457',2,5::int),
('si-S100002457',3,12::int),
('si-S100002457',4,16::int),
('si-S100002457',5,9::int),
('si-S100002457',6,9::int),
('si-S100002460',1,2::int),
('si-S100002460',2,3::int),
('si-S100002460',3,6::int),
('si-S100002460',4,8::int),
('si-S100002460',5,3::int),
('si-S100002460',6,12::int),
('si-S100002464',1,3::int),
('si-S100002464',2,3::int),
('si-S100002464',3,3::int),
('si-S100002464',4,5::int),
('si-S100002464',5,6::int),
('si-S100002464',6,5::int),
('si-S100002435',1,0::int),
('si-S100002435',2,0::int),
('si-S100002435',3,0::int),
('si-S100002435',4,0::int),
('si-S100002435',5,0::int),
('si-S100002435',6,3::int),
('si-S100002474',1,5::int),
('si-S100002474',2,6::int),
('si-S100002474',3,6::int),
('si-S100002474',4,8::int),
('si-S100002474',5,11::int),
('si-S100002474',6,9::int),
('si-S100002476',1,0::int),
('si-S100002476',2,2::int),
('si-S100002476',3,0::int),
('si-S100002476',4,4::int),
('si-S100002476',5,0::int),
('si-S100002476',6,4::int),
('si-S100002479',1,3::int),
('si-S100002479',2,5::int),
('si-S100002479',3,0::int),
('si-S100002479',4,4::int),
('si-S100002479',5,3::int),
('si-S100002479',6,5::int),
('si-S100002481',1,5::int),
('si-S100002481',2,0::int),
('si-S100002481',3,4::int),
('si-S100002481',4,2::int),
('si-S100002481',5,4::int),
('si-S100002481',6,6::int),
('si-S100002483',1,0::int),
('si-S100002483',2,3::int),
('si-S100002483',3,0::int),
('si-S100002483',4,5::int),
('si-S100002483',5,3::int),
('si-S100002483',6,3::int),
('si-S100002485',1,0::int),
('si-S100002485',2,0::int),
('si-S100002485',3,6::int),
('si-S100002485',4,0::int),
('si-S100002485',5,3::int),
('si-S100002485',6,6::int),
('si-S090000881',1,4::int),
('si-S090000881',2,4::int),
('si-S090000881',3,10::int),
('si-S090000881',4,8::int),
('si-S090000881',5,6::int),
('si-S090000881',6,11::int),
('si-S090000890',1,5::int),
('si-S090000890',2,4::int),
('si-S090000890',3,3::int),
('si-S090000890',4,5::int),
('si-S090000890',5,9::int),
('si-S090000890',6,10::int),
('si-S090000899',1,4::int),
('si-S090000899',2,6::int),
('si-S090000899',3,2::int),
('si-S090000899',4,6::int),
('si-S090000899',5,0::int),
('si-S090000899',6,8::int),
('si-S090000900',1,1::int),
('si-S090000900',2,0::int),
('si-S090000900',3,5::int),
('si-S090000900',4,3::int),
('si-S090000900',5,2::int),
('si-S090000900',6,0::int),
('si-S090000901',1,14::int),
('si-S090000901',2,5::int),
('si-S090000901',3,10::int),
('si-S090000901',4,7::int),
('si-S090000901',5,11::int),
('si-S090000901',6,5::int),
('si-S090000905',1,7::int),
('si-S090000905',2,4::int),
('si-S090000905',3,7::int),
('si-S090000905',4,5::int),
('si-S090000905',5,6::int),
('si-S090000905',6,4::int),
('si-S090000908',1,3::int),
('si-S090000908',2,4::int),
('si-S090000908',3,3::int),
('si-S090000908',4,12::int),
('si-S090000908',5,6::int),
('si-S090000908',6,9::int),
('si-S090000914',1,5::int),
('si-S090000914',2,5::int),
('si-S090000914',3,10::int),
('si-S090000914',4,8::int),
('si-S090000914',5,9::int),
('si-S090000914',6,12::int),
('si-S090000988',1,6::int),
('si-S090000988',2,8::int),
('si-S090000988',3,6::int),
('si-S090000988',4,5::int),
('si-S090000988',5,10::int),
('si-S090000988',6,16::int),
('si-S090001017',1,3::int),
('si-S090001017',2,2::int),
('si-S090001017',3,7::int),
('si-S090001017',4,8::int),
('si-S090001017',5,7::int),
('si-S090001017',6,4::int),
('si-S090001037',1,12::int),
('si-S090001037',2,11::int),
('si-S090001037',3,7::int),
('si-S090001037',4,4::int),
('si-S090001037',5,9::int),
('si-S090001037',6,9::int),
('si-S090001214',1,7::int),
('si-S090001214',2,4::int),
('si-S090001214',3,5::int),
('si-S090001214',4,6::int),
('si-S090001214',5,6::int),
('si-S090001214',6,12::int),
('si-S090001216',1,3::int),
('si-S090001216',2,4::int),
('si-S090001216',3,4::int),
('si-S090001216',4,5::int),
('si-S090001216',5,9::int),
('si-S090001216',6,5::int),
('si-S090001292',1,11::int),
('si-S090001292',2,6::int),
('si-S090001292',3,5::int),
('si-S090001292',4,8::int),
('si-S090001292',5,4::int),
('si-S090001292',6,11::int),
('si-S090001302',1,5::int),
('si-S090001302',2,10::int),
('si-S090001302',3,0::int),
('si-S090001302',4,18::int),
('si-S090001302',5,8::int),
('si-S090001302',6,17::int),
('si-S090001308',1,3::int),
('si-S090001308',2,13::int),
('si-S090001308',3,4::int),
('si-S090001308',4,11::int),
('si-S090001308',5,1::int),
('si-S090001308',6,2::int),
('si-S090001620',1,11::int),
('si-S090001620',2,9::int),
('si-S090001620',3,6::int),
('si-S090001620',4,6::int),
('si-S090001620',5,5::int),
('si-S090001620',6,6::int),
('si-S090001504',1,4::int),
('si-S090001504',2,4::int),
('si-S090001504',3,6::int),
('si-S090001504',4,6::int),
('si-S090001504',5,9::int),
('si-S090001504',6,7::int),
('si-S090001521',1,6::int),
('si-S090001521',2,8::int),
('si-S090001521',3,6::int),
('si-S090001521',4,9::int),
('si-S090001521',5,11::int),
('si-S090001521',6,15::int),
('si-S090001523',1,7::int),
('si-S090001523',2,7::int),
('si-S090001523',3,3::int),
('si-S090001523',4,5::int),
('si-S090001523',5,15::int),
('si-S090001523',6,12::int),
('si-S090001601',1,6::int),
('si-S090001601',2,8::int),
('si-S090001601',3,7::int),
('si-S090001601',4,5::int),
('si-S090001601',5,9::int),
('si-S090001601',6,5::int),
('si-S090001616',1,9::int),
('si-S090001616',2,13::int),
('si-S090001616',3,8::int),
('si-S090001616',4,12::int),
('si-S090001616',5,5::int),
('si-S090001616',6,4::int),
('si-S090001621',1,12::int),
('si-S090001621',2,9::int),
('si-S090001621',3,3::int),
('si-S090001621',4,6::int),
('si-S090001621',5,11::int),
('si-S090001621',6,11::int),
('si-S090005145',1,5::int),
('si-S090005145',2,9::int),
('si-S090005145',3,4::int),
('si-S090005145',4,10::int),
('si-S090005145',5,7::int),
('si-S090005145',6,13::int),
('si-S090001639',1,1::int),
('si-S090001639',2,7::int),
('si-S090001639',3,4::int),
('si-S090001639',4,13::int),
('si-S090001639',5,2::int),
('si-S090001639',6,10::int),
('si-S090001652',1,13::int),
('si-S090001652',2,4::int),
('si-S090001652',3,7::int),
('si-S090001652',4,12::int),
('si-S090001652',5,7::int),
('si-S090001652',6,8::int),
('si-S090001803',1,3::int),
('si-S090001803',2,6::int),
('si-S090001803',3,9::int),
('si-S090001803',4,4::int),
('si-S090001803',5,13::int),
('si-S090001803',6,16::int),
('si-S090004892',1,8::int),
('si-S090004892',2,4::int),
('si-S090004892',3,4::int),
('si-S090004892',4,6::int),
('si-S090004892',5,7::int),
('si-S090004892',6,6::int),
('si-S090002727',1,5::int),
('si-S090002727',2,2::int),
('si-S090002727',3,6::int),
('si-S090002727',4,4::int),
('si-S090002727',5,8::int),
('si-S090002727',6,11::int),
('si-S090002729',1,6::int),
('si-S090002729',2,7::int),
('si-S090002729',3,4::int),
('si-S090002729',4,15::int),
('si-S090002729',5,9::int),
('si-S090002729',6,1::int),
('si-S090002927',1,7::int),
('si-S090002927',2,9::int),
('si-S090002927',3,5::int),
('si-S090002927',4,8::int),
('si-S090002927',5,5::int),
('si-S090002927',6,7::int),
('si-S090002928',1,12::int),
('si-S090002928',2,11::int),
('si-S090002928',3,7::int),
('si-S090002928',4,10::int),
('si-S090002928',5,6::int),
('si-S090002928',6,6::int),
('si-S090002929',1,3::int),
('si-S090002929',2,4::int),
('si-S090002929',3,5::int),
('si-S090002929',4,7::int),
('si-S090002929',5,5::int),
('si-S090002929',6,3::int),
('si-S090002934',1,7::int),
('si-S090002934',2,2::int),
('si-S090002934',3,4::int),
('si-S090002934',4,6::int),
('si-S090002934',5,9::int),
('si-S090002934',6,11::int),
('si-S090002936',1,0::int),
('si-S090002936',2,0::int),
('si-S090002936',3,0::int),
('si-S090002936',4,6::int),
('si-S090002936',5,4::int),
('si-S090002936',6,0::int),
('si-S090002941',1,13::int),
('si-S090002941',2,5::int),
('si-S090002941',3,6::int),
('si-S090002941',4,7::int),
('si-S090002941',5,5::int),
('si-S090002941',6,9::int),
('si-S090002942',1,4::int),
('si-S090002942',2,9::int),
('si-S090002942',3,6::int),
('si-S090002942',4,7::int),
('si-S090002942',5,8::int),
('si-S090002942',6,5::int),
('si-S090002944',1,5::int),
('si-S090002944',2,6::int),
('si-S090002944',3,8::int),
('si-S090002944',4,9::int),
('si-S090002944',5,13::int),
('si-S090002944',6,7::int),
('si-S090002945',1,2::int),
('si-S090002945',2,8::int),
('si-S090002945',3,2::int),
('si-S090002945',4,9::int),
('si-S090002945',5,14::int),
('si-S090002945',6,4::int),
('si-S090002948',1,7::int),
('si-S090002948',2,5::int),
('si-S090002948',3,3::int),
('si-S090002948',4,14::int),
('si-S090002948',5,10::int),
('si-S090002948',6,10::int),
('si-S090002951',1,8::int),
('si-S090002951',2,7::int),
('si-S090002951',3,4::int),
('si-S090002951',4,10::int),
('si-S090002951',5,0::int),
('si-S090002951',6,1::int),
('si-S090002952',1,4::int),
('si-S090002952',2,6::int),
('si-S090002952',3,6::int),
('si-S090002952',4,2::int),
('si-S090002952',5,3::int),
('si-S090002952',6,1::int),
('si-S090002954',1,6::int),
('si-S090002954',2,4::int),
('si-S090002954',3,3::int),
('si-S090002954',4,11::int),
('si-S090002954',5,3::int),
('si-S090002954',6,9::int),
('si-S090002957',1,11::int),
('si-S090002957',2,6::int),
('si-S090002957',3,10::int),
('si-S090002957',4,5::int),
('si-S090002957',5,6::int),
('si-S090002957',6,1::int),
('si-S090002968',1,1::int),
('si-S090002968',2,7::int),
('si-S090002968',3,2::int),
('si-S090002968',4,5::int),
('si-S090002968',5,7::int),
('si-S090002968',6,6::int),
('si-S090002969',1,5::int),
('si-S090002969',2,6::int),
('si-S090002969',3,7::int),
('si-S090002969',4,5::int),
('si-S090002969',5,7::int),
('si-S090002969',6,9::int),
('si-S090001786',1,0::int),
('si-S090001786',2,2::int),
('si-S090001786',3,6::int),
('si-S090001786',4,3::int),
('si-S090001786',5,0::int),
('si-S090001786',6,5::int),
('si-S090001796',1,8::int),
('si-S090001796',2,8::int),
('si-S090001796',3,4::int),
('si-S090001796',4,4::int),
('si-S090001796',5,10::int),
('si-S090001796',6,6::int),
('si-S090001798',1,2::int),
('si-S090001798',2,4::int),
('si-S090001798',3,11::int),
('si-S090001798',4,4::int),
('si-S090001798',5,2::int),
('si-S090001798',6,3::int),
('si-S090001801',1,5::int),
('si-S090001801',2,9::int),
('si-S090001801',3,6::int),
('si-S090001801',4,4::int),
('si-S090001801',5,4::int),
('si-S090001801',6,5::int),
('si-S090001810',1,9::int),
('si-S090001810',2,5::int),
('si-S090001810',3,8::int),
('si-S090001810',4,7::int),
('si-S090001810',5,4::int),
('si-S090001810',6,5::int),
('si-S090001813',1,7::int),
('si-S090001813',2,10::int),
('si-S090001813',3,3::int),
('si-S090001813',4,9::int),
('si-S090001813',5,2::int),
('si-S090001813',6,9::int),
('si-S090003217',1,9::int),
('si-S090003217',2,5::int),
('si-S090003217',3,16::int),
('si-S090003217',4,3::int),
('si-S090003217',5,9::int),
('si-S090003217',6,11::int),
('si-S090003220',1,4::int),
('si-S090003220',2,5::int),
('si-S090003220',3,10::int),
('si-S090003220',4,6::int),
('si-S090003220',5,7::int),
('si-S090003220',6,6::int),
('si-S090003247',1,4::int),
('si-S090003247',2,9::int),
('si-S090003247',3,9::int),
('si-S090003247',4,7::int),
('si-S090003247',5,11::int),
('si-S090003247',6,8::int),
('si-S090003248',1,0::int),
('si-S090003248',2,0::int),
('si-S090003248',3,2::int),
('si-S090003248',4,3::int),
('si-S090003248',5,0::int),
('si-S090003248',6,4::int),
('si-S090003251',1,6::int),
('si-S090003251',2,6::int),
('si-S090003251',3,15::int),
('si-S090003251',4,9::int),
('si-S090003251',5,8::int),
('si-S090003251',6,9::int),
('si-S090003253',1,2::int),
('si-S090003253',2,7::int),
('si-S090003253',3,7::int),
('si-S090003253',4,6::int),
('si-S090003253',5,12::int),
('si-S090003253',6,8::int),
('si-S090003261',1,8::int),
('si-S090003261',2,5::int),
('si-S090003261',3,7::int),
('si-S090003261',4,11::int),
('si-S090003261',5,12::int),
('si-S090003261',6,8::int),
('si-S090003262',1,4::int),
('si-S090003262',2,2::int),
('si-S090003262',3,8::int),
('si-S090003262',4,6::int),
('si-S090003262',5,5::int),
('si-S090003262',6,8::int),
('si-S090006972',1,3::int),
('si-S090006972',2,4::int),
('si-S090006972',3,7::int),
('si-S090006972',4,3::int),
('si-S090006972',5,6::int),
('si-S090006972',6,14::int),
('si-S090003270',1,7::int),
('si-S090003270',2,4::int),
('si-S090003270',3,5::int),
('si-S090003270',4,8::int),
('si-S090003270',5,8::int),
('si-S090003270',6,13::int),
('si-S090003328',1,5::int),
('si-S090003328',2,6::int),
('si-S090003328',3,4::int),
('si-S090003328',4,9::int),
('si-S090003328',5,10::int),
('si-S090003328',6,12::int),
('si-S090003333',1,3::int),
('si-S090003333',2,4::int),
('si-S090003333',3,2::int),
('si-S090003333',4,3::int),
('si-S090003333',5,6::int),
('si-S090003333',6,2::int),
('si-S090003335',1,13::int),
('si-S090003335',2,8::int),
('si-S090003335',3,4::int),
('si-S090003335',4,9::int),
('si-S090003335',5,6::int),
('si-S090003335',6,8::int),
('si-S090003336',1,10::int),
('si-S090003336',2,6::int),
('si-S090003336',3,13::int),
('si-S090003336',4,3::int),
('si-S090003336',5,12::int),
('si-S090003336',6,6::int),
('si-S090003338',1,8::int),
('si-S090003338',2,6::int),
('si-S090003338',3,6::int),
('si-S090003338',4,10::int),
('si-S090003338',5,9::int),
('si-S090003338',6,6::int),
('si-S090003340',1,0::int),
('si-S090003340',2,2::int),
('si-S090003340',3,1::int),
('si-S090003340',4,4::int),
('si-S090003340',5,3::int),
('si-S090003340',6,5::int),
('si-S090003341',1,3::int),
('si-S090003341',2,6::int),
('si-S090003341',3,4::int),
('si-S090003341',4,4::int),
('si-S090003341',5,4::int),
('si-S090003341',6,8::int),
('si-S090003343',1,0::int),
('si-S090003343',2,2::int),
('si-S090003343',3,0::int),
('si-S090003343',4,2::int),
('si-S090003343',5,0::int),
('si-S090003343',6,4::int),
('si-S090003346',1,6::int),
('si-S090003346',2,7::int),
('si-S090003346',3,3::int),
('si-S090003346',4,7::int),
('si-S090003346',5,12::int),
('si-S090003346',6,9::int),
('si-S090003348',1,5::int),
('si-S090003348',2,8::int),
('si-S090003348',3,4::int),
('si-S090003348',4,9::int),
('si-S090003348',5,6::int),
('si-S090003348',6,7::int),
('si-S090003349',1,4::int),
('si-S090003349',2,4::int),
('si-S090003349',3,3::int),
('si-S090003349',4,5::int),
('si-S090003349',5,6::int),
('si-S090003349',6,4::int),
('si-S090003354',1,4::int),
('si-S090003354',2,2::int),
('si-S090003354',3,5::int),
('si-S090003354',4,6::int),
('si-S090003354',5,2::int),
('si-S090003354',6,10::int),
('si-S090003358',1,1::int),
('si-S090003358',2,4::int),
('si-S090003358',3,0::int),
('si-S090003358',4,2::int),
('si-S090003358',5,5::int),
('si-S090003358',6,6::int),
('si-S090003368',1,1::int),
('si-S090003368',2,6::int),
('si-S090003368',3,0::int),
('si-S090003368',4,7::int),
('si-S090003368',5,4::int),
('si-S090003368',6,7::int),
('si-S090003414',1,6::int),
('si-S090003414',2,1::int),
('si-S090003414',3,6::int),
('si-S090003414',4,9::int),
('si-S090003414',5,10::int),
('si-S090003414',6,11::int),
('si-S090003417',1,6::int),
('si-S090003417',2,6::int),
('si-S090003417',3,7::int),
('si-S090003417',4,5::int),
('si-S090003417',5,12::int),
('si-S090003417',6,5::int),
('si-S090003419',1,6::int),
('si-S090003419',2,9::int),
('si-S090003419',3,6::int),
('si-S090003419',4,7::int),
('si-S090003419',5,6::int),
('si-S090003419',6,4::int),
('si-S090003423',1,12::int),
('si-S090003423',2,10::int),
('si-S090003423',3,10::int),
('si-S090003423',4,0::int),
('si-S090003423',5,12::int),
('si-S090003423',6,10::int),
('si-S090003424',1,3::int),
('si-S090003424',2,6::int),
('si-S090003424',3,6::int),
('si-S090003424',4,4::int),
('si-S090003424',5,5::int),
('si-S090003424',6,6::int),
('si-S090003426',1,5::int),
('si-S090003426',2,5::int),
('si-S090003426',3,8::int),
('si-S090003426',4,9::int),
('si-S090003426',5,7::int),
('si-S090003426',6,6::int),
('si-S090003428',1,3::int),
('si-S090003428',2,3::int),
('si-S090003428',3,3::int),
('si-S090003428',4,0::int),
('si-S090003428',5,3::int),
('si-S090003428',6,3::int),
('si-S090003429',1,1::int),
('si-S090003429',2,2::int),
('si-S090003429',3,5::int),
('si-S090003429',4,5::int),
('si-S090003429',5,5::int),
('si-S090003429',6,17::int),
('si-S090003441',1,5::int),
('si-S090003441',2,4::int),
('si-S090003441',3,9::int),
('si-S090003441',4,4::int),
('si-S090003441',5,10::int),
('si-S090003441',6,13::int),
('si-S090003502',1,3::int),
('si-S090003502',2,3::int),
('si-S090003502',3,12::int),
('si-S090003502',4,9::int),
('si-S090003502',5,13::int),
('si-S090003502',6,13::int),
('si-S090003504',1,3::int),
('si-S090003504',2,6::int),
('si-S090003504',3,4::int),
('si-S090003504',4,7::int),
('si-S090003504',5,11::int),
('si-S090003504',6,8::int),
('si-S090006759',1,3::int),
('si-S090006759',2,5::int),
('si-S090006759',3,5::int),
('si-S090006759',4,10::int),
('si-S090006759',5,4::int),
('si-S090006759',6,11::int),
('si-S090003515',1,3::int),
('si-S090003515',2,3::int),
('si-S090003515',3,7::int),
('si-S090003515',4,2::int),
('si-S090003515',5,5::int),
('si-S090003515',6,4::int),
('si-S090003517',1,2::int),
('si-S090003517',2,0::int),
('si-S090003517',3,0::int),
('si-S090003517',4,2::int),
('si-S090003517',5,0::int),
('si-S090003517',6,4::int),
('si-S090004965',1,8::int),
('si-S090004965',2,8::int),
('si-S090004965',3,3::int),
('si-S090004965',4,6::int),
('si-S090004965',5,15::int),
('si-S090004965',6,7::int),
('si-S090003547',1,10::int),
('si-S090003547',2,5::int),
('si-S090003547',3,5::int),
('si-S090003547',4,7::int),
('si-S090003547',5,9::int),
('si-S090003547',6,11::int),
('si-S090003551',1,2::int),
('si-S090003551',2,6::int),
('si-S090003551',3,6::int),
('si-S090003551',4,7::int),
('si-S090003551',5,4::int),
('si-S090003551',6,4::int),
('si-S090003554',1,6::int),
('si-S090003554',2,10::int),
('si-S090003554',3,7::int),
('si-S090003554',4,9::int),
('si-S090003554',5,7::int),
('si-S090003554',6,10::int),
('si-S090003760',1,2::int),
('si-S090003760',2,4::int),
('si-S090003760',3,5::int),
('si-S090003760',4,4::int),
('si-S090003760',5,4::int),
('si-S090003760',6,5::int),
('si-S090003777',1,0::int),
('si-S090003777',2,3::int),
('si-S090003777',3,6::int),
('si-S090003777',4,4::int),
('si-S090003777',5,7::int),
('si-S090003777',6,2::int),
('si-S090003778',1,4::int),
('si-S090003778',2,7::int),
('si-S090003778',3,2::int),
('si-S090003778',4,3::int),
('si-S090003778',5,5::int),
('si-S090003778',6,3::int),
('si-S090003784',1,3::int),
('si-S090003784',2,3::int),
('si-S090003784',3,3::int),
('si-S090003784',4,1::int),
('si-S090003784',5,3::int),
('si-S090003784',6,4::int),
('si-S090003789',1,10::int),
('si-S090003789',2,10::int),
('si-S090003789',3,6::int),
('si-S090003789',4,8::int),
('si-S090003789',5,7::int),
('si-S090003789',6,7::int),
('si-S090003792',1,6::int),
('si-S090003792',2,10::int),
('si-S090003792',3,9::int),
('si-S090003792',4,6::int),
('si-S090003792',5,5::int),
('si-S090003792',6,3::int),
('si-S090003793',1,3::int),
('si-S090003793',2,4::int),
('si-S090003793',3,8::int),
('si-S090003793',4,6::int),
('si-S090003793',5,10::int),
('si-S090003793',6,7::int),
('si-S090003795',1,2::int),
('si-S090003795',2,5::int),
('si-S090003795',3,3::int),
('si-S090003795',4,7::int),
('si-S090003795',5,9::int),
('si-S090003795',6,8::int),
('si-S090003798',1,7::int),
('si-S090003798',2,10::int),
('si-S090003798',3,5::int),
('si-S090003798',4,11::int),
('si-S090003798',5,9::int),
('si-S090003798',6,11::int),
('si-S090003876',1,6::int),
('si-S090003876',2,13::int),
('si-S090003876',3,7::int),
('si-S090003876',4,6::int),
('si-S090003876',5,4::int),
('si-S090003876',6,12::int),
('si-S090003878',1,7::int),
('si-S090003878',2,10::int),
('si-S090003878',3,11::int),
('si-S090003878',4,5::int),
('si-S090003878',5,12::int),
('si-S090003878',6,6::int),
('si-S090003879',1,7::int),
('si-S090003879',2,6::int),
('si-S090003879',3,8::int),
('si-S090003879',4,7::int),
('si-S090003879',5,1::int),
('si-S090003879',6,6::int),
('si-S090003884',1,6::int),
('si-S090003884',2,1::int),
('si-S090003884',3,6::int),
('si-S090003884',4,1::int),
('si-S090003884',5,1::int),
('si-S090003884',6,3::int),
('si-S090003885',1,3::int),
('si-S090003885',2,7::int),
('si-S090003885',3,2::int),
('si-S090003885',4,7::int),
('si-S090003885',5,6::int),
('si-S090003885',6,8::int),
('si-S090003888',1,7::int),
('si-S090003888',2,5::int),
('si-S090003888',3,5::int),
('si-S090003888',4,8::int),
('si-S090003888',5,8::int),
('si-S090003888',6,5::int),
('si-S090003886',1,4::int),
('si-S090003886',2,5::int),
('si-S090003886',3,8::int),
('si-S090003886',4,13::int),
('si-S090003886',5,6::int),
('si-S090003886',6,8::int),
('si-S090003893',1,7::int),
('si-S090003893',2,10::int),
('si-S090003893',3,11::int),
('si-S090003893',4,4::int),
('si-S090003893',5,7::int),
('si-S090003893',6,5::int),
('si-S090003898',1,1::int),
('si-S090003898',2,6::int),
('si-S090003898',3,4::int),
('si-S090003898',4,8::int),
('si-S090003898',5,6::int),
('si-S090003898',6,5::int),
('si-S090003900',1,8::int),
('si-S090003900',2,3::int),
('si-S090003900',3,2::int),
('si-S090003900',4,6::int),
('si-S090003900',5,6::int),
('si-S090003900',6,3::int),
('si-S090003901',1,7::int),
('si-S090003901',2,4::int),
('si-S090003901',3,9::int),
('si-S090003901',4,8::int),
('si-S090003901',5,4::int),
('si-S090003901',6,7::int),
('si-S090003903',1,1::int),
('si-S090003903',2,2::int),
('si-S090003903',3,6::int),
('si-S090003903',4,7::int),
('si-S090003903',5,7::int),
('si-S090003903',6,4::int),
('si-S090003905',1,2::int),
('si-S090003905',2,6::int),
('si-S090003905',3,7::int),
('si-S090003905',4,3::int),
('si-S090003905',5,6::int),
('si-S090003905',6,5::int),
('si-S090003906',1,5::int),
('si-S090003906',2,12::int),
('si-S090003906',3,7::int),
('si-S090003906',4,6::int),
('si-S090003906',5,5::int),
('si-S090003906',6,8::int),
('si-S090003908',1,4::int),
('si-S090003908',2,2::int),
('si-S090003908',3,0::int),
('si-S090003908',4,3::int),
('si-S090003908',5,0::int),
('si-S090003908',6,2::int),
('si-S090003923',1,9::int),
('si-S090003923',2,11::int),
('si-S090003923',3,9::int),
('si-S090003923',4,8::int),
('si-S090003923',5,11::int),
('si-S090003923',6,8::int),
('si-S090004009',1,15::int),
('si-S090004009',2,4::int),
('si-S090004009',3,5::int),
('si-S090004009',4,9::int),
('si-S090004009',5,7::int),
('si-S090004009',6,11::int),
('si-S090008079',1,6::int),
('si-S090008079',2,3::int),
('si-S090008079',3,7::int),
('si-S090008079',4,4::int),
('si-S090008079',5,9::int),
('si-S090008079',6,5::int),
('si-S090004011',1,11::int),
('si-S090004011',2,14::int),
('si-S090004011',3,4::int),
('si-S090004011',4,4::int),
('si-S090004011',5,7::int),
('si-S090004011',6,0::int),
('si-S090004029',1,12::int),
('si-S090004029',2,6::int),
('si-S090004029',3,6::int),
('si-S090004029',4,6::int),
('si-S090004029',5,9::int),
('si-S090004029',6,8::int),
('si-S090004031',1,8::int),
('si-S090004031',2,5::int),
('si-S090004031',3,8::int),
('si-S090004031',4,9::int),
('si-S090004031',5,6::int),
('si-S090004031',6,8::int),
('si-S090004033',1,0::int),
('si-S090004033',2,2::int),
('si-S090004033',3,0::int),
('si-S090004033',4,3::int),
('si-S090004033',5,0::int),
('si-S090004033',6,3::int),
('si-S090004043',1,10::int),
('si-S090004043',2,9::int),
('si-S090004043',3,5::int),
('si-S090004043',4,7::int),
('si-S090004043',5,6::int),
('si-S090004043',6,4::int),
('si-S090004054',1,2::int),
('si-S090004054',2,3::int),
('si-S090004054',3,0::int),
('si-S090004054',4,2::int),
('si-S090004054',5,2::int),
('si-S090004054',6,0::int),
('si-S090004055',1,14::int),
('si-S090004055',2,5::int),
('si-S090004055',3,7::int),
('si-S090004055',4,5::int),
('si-S090004055',5,7::int),
('si-S090004055',6,5::int),
('si-S090004056',1,3::int),
('si-S090004056',2,4::int),
('si-S090004056',3,5::int),
('si-S090004056',4,11::int),
('si-S090004056',5,5::int),
('si-S090004056',6,10::int),
('si-S090004065',1,8::int),
('si-S090004065',2,8::int),
('si-S090004065',3,5::int),
('si-S090004065',4,5::int),
('si-S090004065',5,7::int),
('si-S090004065',6,8::int),
('si-S090004067',1,6::int),
('si-S090004067',2,4::int),
('si-S090004067',3,9::int),
('si-S090004067',4,5::int),
('si-S090004067',5,7::int),
('si-S090004067',6,9::int),
('si-S090004177',1,0::int),
('si-S090004177',2,2::int),
('si-S090004177',3,3::int),
('si-S090004177',4,2::int),
('si-S090004177',5,6::int),
('si-S090004177',6,2::int),
('si-S090004180',1,3::int),
('si-S090004180',2,5::int),
('si-S090004180',3,9::int),
('si-S090004180',4,8::int),
('si-S090004180',5,7::int),
('si-S090004180',6,14::int),
('si-S090004183',1,2::int),
('si-S090004183',2,4::int),
('si-S090004183',3,8::int),
('si-S090004183',4,3::int),
('si-S090004183',5,11::int),
('si-S090004183',6,6::int),
('si-S090004199',1,5::int),
('si-S090004199',2,5::int),
('si-S090004199',3,5::int),
('si-S090004199',4,3::int),
('si-S090004199',5,3::int),
('si-S090004199',6,3::int),
('si-S090004200',1,7::int),
('si-S090004200',2,4::int),
('si-S090004200',3,5::int),
('si-S090004200',4,5::int),
('si-S090004200',5,6::int),
('si-S090004200',6,4::int),
('si-S090004201',1,8::int),
('si-S090004201',2,8::int),
('si-S090004201',3,4::int),
('si-S090004201',4,5::int),
('si-S090004201',5,8::int),
('si-S090004201',6,8::int),
('si-S090004202',1,8::int),
('si-S090004202',2,8::int),
('si-S090004202',3,5::int),
('si-S090004202',4,7::int),
('si-S090004202',5,5::int),
('si-S090004202',6,11::int),
('si-S090004208',1,3::int),
('si-S090004208',2,4::int),
('si-S090004208',3,1::int),
('si-S090004208',4,2::int),
('si-S090004208',5,8::int),
('si-S090004208',6,5::int),
('si-S090004209',1,6::int),
('si-S090004209',2,3::int),
('si-S090004209',3,8::int),
('si-S090004209',4,2::int),
('si-S090004209',5,5::int),
('si-S090004209',6,3::int),
('si-S090004210',1,4::int),
('si-S090004210',2,2::int),
('si-S090004210',3,7::int),
('si-S090004210',4,7::int),
('si-S090004210',5,8::int),
('si-S090004210',6,8::int),
('si-S090004212',1,10::int),
('si-S090004212',2,10::int),
('si-S090004212',3,5::int),
('si-S090004212',4,7::int),
('si-S090004212',5,8::int),
('si-S090004212',6,6::int),
('si-S090004213',1,8::int),
('si-S090004213',2,4::int),
('si-S090004213',3,8::int),
('si-S090004213',4,7::int),
('si-S090004213',5,6::int),
('si-S090004213',6,7::int),
('si-S090004216',1,8::int),
('si-S090004216',2,10::int),
('si-S090004216',3,6::int),
('si-S090004216',4,7::int),
('si-S090004216',5,12::int),
('si-S090004216',6,2::int),
('si-S090004283',1,9::int),
('si-S090004283',2,7::int),
('si-S090004283',3,10::int),
('si-S090004283',4,5::int),
('si-S090004283',5,5::int),
('si-S090004283',6,6::int),
('si-S090004284',1,10::int),
('si-S090004284',2,11::int),
('si-S090004284',3,4::int),
('si-S090004284',4,5::int),
('si-S090004284',5,9::int),
('si-S090004284',6,4::int),
('si-S090004289',1,3::int),
('si-S090004289',2,5::int),
('si-S090004289',3,8::int),
('si-S090004289',4,3::int),
('si-S090004289',5,6::int),
('si-S090004289',6,6::int),
('si-S090004297',1,5::int),
('si-S090004297',2,8::int),
('si-S090004297',3,9::int),
('si-S090004297',4,3::int),
('si-S090004297',5,6::int),
('si-S090004297',6,9::int),
('si-S090004310',1,5::int),
('si-S090004310',2,8::int),
('si-S090004310',3,5::int),
('si-S090004310',4,4::int),
('si-S090004310',5,7::int),
('si-S090004310',6,2::int),
('si-S090004313',1,6::int),
('si-S090004313',2,8::int),
('si-S090004313',3,10::int),
('si-S090004313',4,11::int),
('si-S090004313',5,9::int),
('si-S090004313',6,6::int),
('si-S090004315',1,8::int),
('si-S090004315',2,7::int),
('si-S090004315',3,10::int),
('si-S090004315',4,8::int),
('si-S090004315',5,10::int),
('si-S090004315',6,14::int),
('si-S090004319',1,12::int),
('si-S090004319',2,4::int),
('si-S090004319',3,6::int),
('si-S090004319',4,5::int),
('si-S090004319',5,10::int),
('si-S090004319',6,6::int),
('si-S090004322',1,5::int),
('si-S090004322',2,0::int),
('si-S090004322',3,10::int),
('si-S090004322',4,9::int),
('si-S090004322',5,10::int),
('si-S090004322',6,12::int),
('si-S090004324',1,4::int),
('si-S090004324',2,6::int),
('si-S090004324',3,11::int),
('si-S090004324',4,10::int),
('si-S090004324',5,2::int),
('si-S090004324',6,7::int),
('si-S090004333',1,4::int),
('si-S090004333',2,0::int),
('si-S090004333',3,4::int),
('si-S090004333',4,1::int),
('si-S090004333',5,5::int),
('si-S090004333',6,2::int),
('si-S090004337',1,5::int),
('si-S090004337',2,3::int),
('si-S090004337',3,4::int),
('si-S090004337',4,7::int),
('si-S090004337',5,8::int),
('si-S090004337',6,5::int),
('si-S090004340',1,4::int),
('si-S090004340',2,9::int),
('si-S090004340',3,1::int),
('si-S090004340',4,4::int),
('si-S090004340',5,1::int),
('si-S090004340',6,4::int),
('si-S090004341',1,3::int),
('si-S090004341',2,5::int),
('si-S090004341',3,8::int),
('si-S090004341',4,6::int),
('si-S090004341',5,10::int),
('si-S090004341',6,7::int),
('si-S090004345',1,7::int),
('si-S090004345',2,4::int),
('si-S090004345',3,5::int),
('si-S090004345',4,4::int),
('si-S090004345',5,5::int),
('si-S090004345',6,5::int),
('si-S090004347',1,9::int),
('si-S090004347',2,1::int),
('si-S090004347',3,7::int),
('si-S090004347',4,7::int),
('si-S090004347',5,5::int),
('si-S090004347',6,7::int),
('si-S090004348',1,5::int),
('si-S090004348',2,8::int),
('si-S090004348',3,8::int),
('si-S090004348',4,7::int),
('si-S090004348',5,7::int),
('si-S090004348',6,16::int),
('si-S090004352',1,12::int),
('si-S090004352',2,5::int),
('si-S090004352',3,8::int),
('si-S090004352',4,11::int),
('si-S090004352',5,7::int),
('si-S090004352',6,8::int),
('si-S090004356',1,5::int),
('si-S090004356',2,5::int),
('si-S090004356',3,3::int),
('si-S090004356',4,3::int),
('si-S090004356',5,8::int),
('si-S090004356',6,3::int),
('si-S160000782',1,2::int),
('si-S160000782',2,7::int),
('si-S160000782',3,2::int),
('si-S160000782',4,12::int),
('si-S160000782',5,5::int),
('si-S160000782',6,10::int),
('si-S160000795',1,0::int),
('si-S160000795',2,2::int),
('si-S160000795',3,0::int),
('si-S160000795',4,1::int),
('si-S160000795',5,0::int),
('si-S160000795',6,2::int),
('si-S160000802',1,0::int),
('si-S160000802',2,1::int),
('si-S160000802',3,3::int),
('si-S160000802',4,0::int),
('si-S160000802',5,1::int),
('si-S160000802',6,3::int),
('si-S160000807',1,4::int),
('si-S160000807',2,0::int),
('si-S160000807',3,5::int),
('si-S160000807',4,8::int),
('si-S160000807',5,7::int),
('si-S160000807',6,13::int),
('si-S160000811',1,4::int),
('si-S160000811',2,2::int),
('si-S160000811',3,4::int),
('si-S160000811',4,8::int),
('si-S160000811',5,10::int),
('si-S160000811',6,5::int),
('si-S160000824',1,6::int),
('si-S160000824',2,2::int),
('si-S160000824',3,13::int),
('si-S160000824',4,8::int),
('si-S160000824',5,10::int),
('si-S160000824',6,8::int),
('si-S160000838',1,1::int),
('si-S160000838',2,4::int),
('si-S160000838',3,6::int),
('si-S160000838',4,4::int),
('si-S160000838',5,4::int),
('si-S160000838',6,6::int),
('si-S160000848',1,2::int),
('si-S160000848',2,3::int),
('si-S160000848',3,2::int),
('si-S160000848',4,2::int),
('si-S160000848',5,3::int),
('si-S160000848',6,7::int),
('si-S160000850',1,3::int),
('si-S160000850',2,7::int),
('si-S160000850',3,7::int),
('si-S160000850',4,9::int),
('si-S160000850',5,7::int),
('si-S160000850',6,18::int),
('si-S160000924',1,2::int),
('si-S160000924',2,2::int),
('si-S160000924',3,5::int),
('si-S160000924',4,3::int),
('si-S160000924',5,3::int),
('si-S160000924',6,1::int),
('si-S160000930',1,4::int),
('si-S160000930',2,9::int),
('si-S160000930',3,3::int),
('si-S160000930',4,8::int),
('si-S160000930',5,6::int),
('si-S160000930',6,7::int),
('si-S160000936',1,0::int),
('si-S160000936',2,3::int),
('si-S160000936',3,0::int),
('si-S160000936',4,0::int),
('si-S160000936',5,2::int),
('si-S160000936',6,5::int),
('si-S160000940',1,4::int),
('si-S160000940',2,3::int),
('si-S160000940',3,6::int),
('si-S160000940',4,8::int),
('si-S160000940',5,4::int),
('si-S160000940',6,6::int),
('si-S160000942',1,1::int),
('si-S160000942',2,1::int),
('si-S160000942',3,3::int),
('si-S160000942',4,4::int),
('si-S160000942',5,5::int),
('si-S160000942',6,4::int),
('si-S160000947',1,2::int),
('si-S160000947',2,5::int),
('si-S160000947',3,4::int),
('si-S160000947',4,7::int),
('si-S160000947',5,4::int),
('si-S160000947',6,8::int),
('si-S160000952',1,3::int),
('si-S160000952',2,3::int),
('si-S160000952',3,3::int),
('si-S160000952',4,6::int),
('si-S160000952',5,7::int),
('si-S160000952',6,5::int),
('si-S160000960',1,4::int),
('si-S160000960',2,1::int),
('si-S160000960',3,6::int),
('si-S160000960',4,4::int),
('si-S160000960',5,3::int),
('si-S160000960',6,3::int),
('si-S160000971',1,3::int),
('si-S160000971',2,2::int),
('si-S160000971',3,2::int),
('si-S160000971',4,2::int),
('si-S160000971',5,7::int),
('si-S160000971',6,12::int),
('si-S160000974',1,2::int),
('si-S160000974',2,2::int),
('si-S160000974',3,4::int),
('si-S160000974',4,7::int),
('si-S160000974',5,9::int),
('si-S160000974',6,10::int),
('si-S160000975',1,2::int),
('si-S160000975',2,3::int),
('si-S160000975',3,3::int),
('si-S160000975',4,1::int),
('si-S160000975',5,5::int),
('si-S160000975',6,1::int),
('si-S160000978',1,4::int),
('si-S160000978',2,5::int),
('si-S160000978',3,2::int),
('si-S160000978',4,9::int),
('si-S160000978',5,6::int),
('si-S160000978',6,6::int),
('si-S160001037',1,0::int),
('si-S160001037',2,2::int),
('si-S160001037',3,0::int),
('si-S160001037',4,4::int),
('si-S160001037',5,0::int),
('si-S160001037',6,6::int),
('si-S160001045',1,2::int),
('si-S160001045',2,0::int),
('si-S160001045',3,0::int),
('si-S160001045',4,3::int),
('si-S160001045',5,2::int),
('si-S160001045',6,3::int),
('si-S160001052',1,2::int),
('si-S160001052',2,4::int),
('si-S160001052',3,7::int),
('si-S160001052',4,7::int),
('si-S160001052',5,6::int),
('si-S160001052',6,14::int),
('si-S160001059',1,1::int),
('si-S160001059',2,2::int),
('si-S160001059',3,2::int),
('si-S160001059',4,0::int),
('si-S160001059',5,1::int),
('si-S160001059',6,2::int),
('si-S160001061',1,0::int),
('si-S160001061',2,0::int),
('si-S160001061',3,1::int),
('si-S160001061',4,3::int),
('si-S160001061',5,2::int),
('si-S160001061',6,2::int),
('si-S160001062',1,2::int),
('si-S160001062',2,3::int),
('si-S160001062',3,0::int),
('si-S160001062',4,3::int),
('si-S160001062',5,6::int),
('si-S160001062',6,7::int),
('si-S160001068',1,2::int),
('si-S160001068',2,3::int),
('si-S160001068',3,3::int),
('si-S160001068',4,4::int),
('si-S160001068',5,4::int),
('si-S160001068',6,3::int),
('si-S160001074',1,2::int),
('si-S160001074',2,0::int),
('si-S160001074',3,1::int),
('si-S160001074',4,1::int),
('si-S160001074',5,3::int),
('si-S160001074',6,3::int),
('si-S160001082',1,3::int),
('si-S160001082',2,4::int),
('si-S160001082',3,6::int),
('si-S160001082',4,5::int),
('si-S160001082',5,9::int),
('si-S160001082',6,3::int),
('si-S160001086',1,3::int),
('si-S160001086',2,2::int),
('si-S160001086',3,6::int),
('si-S160001086',4,0::int),
('si-S160001086',5,8::int),
('si-S160001086',6,5::int),
('si-S160001090',1,3::int),
('si-S160001090',2,0::int),
('si-S160001090',3,12::int),
('si-S160001090',4,8::int),
('si-S160001090',5,8::int),
('si-S160001090',6,9::int),
('si-S160001092',1,3::int),
('si-S160001092',2,1::int),
('si-S160001092',3,2::int),
('si-S160001092',4,1::int),
('si-S160001092',5,2::int),
('si-S160001092',6,2::int),
('si-S160001094',1,8::int),
('si-S160001094',2,4::int),
('si-S160001094',3,6::int),
('si-S160001094',4,15::int),
('si-S160001094',5,9::int),
('si-S160001094',6,16::int),
('si-S160001162',1,2::int),
('si-S160001162',2,3::int),
('si-S160001162',3,3::int),
('si-S160001162',4,6::int),
('si-S160001162',5,7::int),
('si-S160001162',6,10::int),
('si-S160001163',1,16::int),
('si-S160001163',2,5::int),
('si-S160001163',3,11::int),
('si-S160001163',4,3::int),
('si-S160001163',5,7::int),
('si-S160001163',6,4::int),
('si-S160001176',1,0::int),
('si-S160001176',2,0::int),
('si-S160001176',3,0::int),
('si-S160001176',4,5::int),
('si-S160001176',5,4::int),
('si-S160001176',6,7::int),
('si-S160001177',1,2::int),
('si-S160001177',2,6::int),
('si-S160001177',3,5::int),
('si-S160001177',4,4::int),
('si-S160001177',5,11::int),
('si-S160001177',6,10::int),
('si-S160001179',1,6::int),
('si-S160001179',2,2::int),
('si-S160001179',3,4::int),
('si-S160001179',4,5::int),
('si-S160001179',5,6::int),
('si-S160001179',6,6::int),
('si-S160001185',1,9::int),
('si-S160001185',2,8::int),
('si-S160001185',3,16::int),
('si-S160001185',4,7::int),
('si-S160001185',5,3::int),
('si-S160001185',6,10::int),
('si-S160001193',1,2::int),
('si-S160001193',2,9::int),
('si-S160001193',3,10::int),
('si-S160001193',4,15::int),
('si-S160001193',5,8::int),
('si-S160001193',6,13::int),
('si-S160001196',1,6::int),
('si-S160001196',2,11::int),
('si-S160001196',3,7::int),
('si-S160001196',4,10::int),
('si-S160001196',5,9::int),
('si-S160001196',6,8::int),
('si-S160001199',1,10::int),
('si-S160001199',2,7::int),
('si-S160001199',3,5::int),
('si-S160001199',4,11::int),
('si-S160001199',5,8::int),
('si-S160001199',6,9::int),
('si-S160001200',1,5::int),
('si-S160001200',2,10::int),
('si-S160001200',3,9::int),
('si-S160001200',4,3::int),
('si-S160001200',5,9::int),
('si-S160001200',6,10::int),
('si-S160001211',1,5::int),
('si-S160001211',2,11::int),
('si-S160001211',3,7::int),
('si-S160001211',4,11::int),
('si-S160001211',5,17::int),
('si-S160001211',6,5::int),
('si-S160001212',1,5::int),
('si-S160001212',2,7::int),
('si-S160001212',3,5::int),
('si-S160001212',4,5::int),
('si-S160001212',5,10::int),
('si-S160001212',6,11::int),
('si-S160001268',1,4::int),
('si-S160001268',2,2::int),
('si-S160001268',3,3::int),
('si-S160001268',4,5::int),
('si-S160001268',5,9::int),
('si-S160001268',6,12::int),
('si-S160001273',1,1::int),
('si-S160001273',2,3::int),
('si-S160001273',3,8::int),
('si-S160001273',4,5::int),
('si-S160001273',5,9::int),
('si-S160001273',6,9::int),
('si-S160001283',1,2::int),
('si-S160001283',2,4::int),
('si-S160001283',3,4::int),
('si-S160001283',4,1::int),
('si-S160001283',5,12::int),
('si-S160001283',6,2::int),
('si-S160001286',1,6::int),
('si-S160001286',2,4::int),
('si-S160001286',3,4::int),
('si-S160001286',4,10::int),
('si-S160001286',5,3::int),
('si-S160001286',6,11::int),
('si-S160001292',1,0::int),
('si-S160001292',2,4::int),
('si-S160001292',3,9::int),
('si-S160001292',4,5::int),
('si-S160001292',5,4::int),
('si-S160001292',6,10::int),
('si-S160001295',1,5::int),
('si-S160001295',2,5::int),
('si-S160001295',3,4::int),
('si-S160001295',4,7::int),
('si-S160001295',5,16::int),
('si-S160001295',6,5::int),
('si-S160001300',1,3::int),
('si-S160001300',2,7::int),
('si-S160001300',3,6::int),
('si-S160001300',4,4::int),
('si-S160001300',5,9::int),
('si-S160001300',6,5::int),
('si-S160001304',1,10::int),
('si-S160001304',2,3::int),
('si-S160001304',3,5::int),
('si-S160001304',4,7::int),
('si-S160001304',5,9::int),
('si-S160001304',6,8::int),
('si-S160001310',1,2::int),
('si-S160001310',2,3::int),
('si-S160001310',3,3::int),
('si-S160001310',4,2::int),
('si-S160001310',5,6::int),
('si-S160001310',6,3::int),
('si-S160001313',1,3::int),
('si-S160001313',2,0::int),
('si-S160001313',3,3::int),
('si-S160001313',4,3::int),
('si-S160001313',5,4::int),
('si-S160001313',6,1::int),
('si-S160001317',1,5::int),
('si-S160001317',2,9::int),
('si-S160001317',3,6::int),
('si-S160001317',4,11::int),
('si-S160001317',5,9::int),
('si-S160001317',6,15::int),
('si-S160001497',1,2::int),
('si-S160001497',2,6::int),
('si-S160001497',3,4::int),
('si-S160001497',4,10::int),
('si-S160001497',5,7::int),
('si-S160001497',6,4::int),
('si-S160001510',1,3::int),
('si-S160001510',2,8::int),
('si-S160001510',3,10::int),
('si-S160001510',4,8::int),
('si-S160001510',5,16::int),
('si-S160001510',6,6::int),
('si-S160001511',1,2::int),
('si-S160001511',2,5::int),
('si-S160001511',3,0::int),
('si-S160001511',4,2::int),
('si-S160001511',5,5::int),
('si-S160001511',6,0::int),
('si-S160001512',1,2::int),
('si-S160001512',2,0::int),
('si-S160001512',3,2::int),
('si-S160001512',4,5::int),
('si-S160001512',5,2::int),
('si-S160001512',6,5::int),
('si-S160001514',1,1::int),
('si-S160001514',2,0::int),
('si-S160001514',3,1::int),
('si-S160001514',4,3::int),
('si-S160001514',5,0::int),
('si-S160001514',6,3::int),
('si-S160001517',1,6::int),
('si-S160001517',2,12::int),
('si-S160001517',3,7::int),
('si-S160001517',4,8::int),
('si-S160001517',5,5::int),
('si-S160001517',6,10::int),
('si-S160001518',1,10::int),
('si-S160001518',2,4::int),
('si-S160001518',3,8::int),
('si-S160001518',4,8::int),
('si-S160001518',5,9::int),
('si-S160001518',6,13::int),
('si-S160001519',1,0::int),
('si-S160001519',2,3::int),
('si-S160001519',3,3::int),
('si-S160001519',4,4::int),
('si-S160001519',5,0::int),
('si-S160001519',6,6::int),
('si-S160001521',1,3::int),
('si-S160001521',2,2::int),
('si-S160001521',3,3::int),
('si-S160001521',4,5::int),
('si-S160001521',5,3::int),
('si-S160001521',6,9::int),
('si-S160001524',1,3::int),
('si-S160001524',2,0::int),
('si-S160001524',3,2::int),
('si-S160001524',4,4::int),
('si-S160001524',5,3::int),
('si-S160001524',6,5::int),
('si-S160001526',1,3::int),
('si-S160001526',2,5::int),
('si-S160001526',3,5::int),
('si-S160001526',4,4::int),
('si-S160001526',5,3::int),
('si-S160001526',6,7::int),
('si-S160001542',1,0::int),
('si-S160001542',2,2::int),
('si-S160001542',3,2::int),
('si-S160001542',4,5::int),
('si-S160001542',5,2::int),
('si-S160001542',6,4::int),
('si-S160001544',1,3::int),
('si-S160001544',2,2::int),
('si-S160001544',3,3::int),
('si-S160001544',4,5::int),
('si-S160001544',5,3::int),
('si-S160001544',6,11::int),
('si-S160001546',1,0::int),
('si-S160001546',2,4::int),
('si-S160001546',3,3::int),
('si-S160001546',4,3::int),
('si-S160001546',5,0::int),
('si-S160001546',6,2::int),
('si-S160001644',1,0::int),
('si-S160001644',2,2::int),
('si-S160001644',3,4::int),
('si-S160001644',4,4::int),
('si-S160001644',5,2::int),
('si-S160001644',6,4::int),
('si-S160001605',1,5::int),
('si-S160001605',2,7::int),
('si-S160001605',3,7::int),
('si-S160001605',4,6::int),
('si-S160001605',5,6::int),
('si-S160001605',6,11::int),
('si-S160001615',1,3::int),
('si-S160001615',2,4::int),
('si-S160001615',3,5::int),
('si-S160001615',4,8::int),
('si-S160001615',5,8::int),
('si-S160001615',6,14::int),
('si-S160001630',1,3::int),
('si-S160001630',2,6::int),
('si-S160001630',3,10::int),
('si-S160001630',4,8::int),
('si-S160001630',5,7::int),
('si-S160001630',6,21::int),
('si-S160001634',1,8::int),
('si-S160001634',2,7::int),
('si-S160001634',3,8::int),
('si-S160001634',4,4::int),
('si-S160001634',5,9::int),
('si-S160001634',6,8::int),
('si-S160001651',1,3::int),
('si-S160001651',2,2::int),
('si-S160001651',3,5::int),
('si-S160001651',4,7::int),
('si-S160001651',5,7::int),
('si-S160001651',6,5::int),
('si-S160001698',1,1::int),
('si-S160001698',2,2::int),
('si-S160001698',3,2::int),
('si-S160001698',4,2::int),
('si-S160001698',5,0::int),
('si-S160001698',6,3::int),
('si-S160001704',1,1::int),
('si-S160001704',2,0::int),
('si-S160001704',3,0::int),
('si-S160001704',4,0::int),
('si-S160001704',5,0::int),
('si-S160001704',6,4::int),
('si-S160001706',1,8::int),
('si-S160001706',2,4::int),
('si-S160001706',3,8::int),
('si-S160001706',4,6::int),
('si-S160001706',5,10::int),
('si-S160001706',6,10::int),
('si-S160001712',1,4::int),
('si-S160001712',2,2::int),
('si-S160001712',3,2::int),
('si-S160001712',4,6::int),
('si-S160001712',5,13::int),
('si-S160001712',6,7::int),
('si-S160001713',1,2::int),
('si-S160001713',2,0::int),
('si-S160001713',3,0::int),
('si-S160001713',4,2::int),
('si-S160001713',5,3::int),
('si-S160001713',6,4::int),
('si-S160001720',1,2::int),
('si-S160001720',2,0::int),
('si-S160001720',3,1::int),
('si-S160001720',4,0::int),
('si-S160001720',5,3::int),
('si-S160001720',6,0::int),
('si-S160001722',1,2::int),
('si-S160001722',2,0::int),
('si-S160001722',3,3::int),
('si-S160001722',4,0::int),
('si-S160001722',5,1::int),
('si-S160001722',6,2::int),
('si-S160001724',1,1::int),
('si-S160001724',2,4::int),
('si-S160001724',3,5::int),
('si-S160001724',4,2::int),
('si-S160001724',5,9::int),
('si-S160001724',6,1::int),
('si-S160001730',1,2::int),
('si-S160001730',2,2::int),
('si-S160001730',3,2::int),
('si-S160001730',4,0::int),
('si-S160001730',5,0::int),
('si-S160001730',6,2::int),
('si-S160001734',1,0::int),
('si-S160001734',2,5::int),
('si-S160001734',3,0::int),
('si-S160001734',4,2::int),
('si-S160001734',5,4::int),
('si-S160001734',6,3::int),
('si-S160001745',1,3::int),
('si-S160001745',2,2::int),
('si-S160001745',3,0::int),
('si-S160001745',4,5::int),
('si-S160001745',5,7::int),
('si-S160001745',6,7::int),
('si-S160001806',1,2::int),
('si-S160001806',2,4::int),
('si-S160001806',3,4::int),
('si-S160001806',4,14::int),
('si-S160001806',5,10::int),
('si-S160001806',6,25::int),
('si-S160001813',1,5::int),
('si-S160001813',2,6::int),
('si-S160001813',3,9::int),
('si-S160001813',4,6::int),
('si-S160001813',5,7::int),
('si-S160001813',6,7::int),
('si-S160001815',1,3::int),
('si-S160001815',2,6::int),
('si-S160001815',3,6::int),
('si-S160001815',4,6::int),
('si-S160001815',5,8::int),
('si-S160001815',6,7::int),
('si-S160001817',1,1::int),
('si-S160001817',2,0::int),
('si-S160001817',3,0::int),
('si-S160001817',4,2::int),
('si-S160001817',5,2::int),
('si-S160001817',6,1::int),
('si-S160001818',1,5::int),
('si-S160001818',2,1::int),
('si-S160001818',3,5::int),
('si-S160001818',4,7::int),
('si-S160001818',5,12::int),
('si-S160001818',6,7::int),
('si-S160001856',1,3::int),
('si-S160001856',2,6::int),
('si-S160001856',3,3::int),
('si-S160001856',4,3::int),
('si-S160001856',5,7::int),
('si-S160001856',6,3::int),
('si-S160001861',1,0::int),
('si-S160001861',2,1::int),
('si-S160001861',3,2::int),
('si-S160001861',4,0::int),
('si-S160001861',5,0::int),
('si-S160001861',6,2::int),
('si-S160001865',1,3::int),
('si-S160001865',2,1::int),
('si-S160001865',3,8::int),
('si-S160001865',4,2::int),
('si-S160001865',5,4::int),
('si-S160001865',6,5::int),
('si-S160001877',1,2::int),
('si-S160001877',2,5::int),
('si-S160001877',3,4::int),
('si-S160001877',4,3::int),
('si-S160001877',5,5::int),
('si-S160001877',6,8::int),
('si-S160001875',1,0::int),
('si-S160001875',2,2::int),
('si-S160001875',3,4::int),
('si-S160001875',4,2::int),
('si-S160001875',5,1::int),
('si-S160001875',6,3::int),
('si-S160001885',1,2::int),
('si-S160001885',2,3::int),
('si-S160001885',3,0::int),
('si-S160001885',4,3::int),
('si-S160001885',5,3::int),
('si-S160001885',6,6::int),
('si-S160001888',1,0::int),
('si-S160001888',2,2::int),
('si-S160001888',3,0::int),
('si-S160001888',4,3::int),
('si-S160001888',5,1::int),
('si-S160001888',6,1::int),
('si-S160001893',1,3::int),
('si-S160001893',2,1::int),
('si-S160001893',3,0::int),
('si-S160001893',4,2::int),
('si-S160001893',5,3::int),
('si-S160001893',6,5::int),
('si-S160001900',1,0::int),
('si-S160001900',2,3::int),
('si-S160001900',3,4::int),
('si-S160001900',4,2::int),
('si-S160001900',5,0::int),
('si-S160001900',6,0::int),
('si-S160001903',1,7::int),
('si-S160001903',2,3::int),
('si-S160001903',3,0::int),
('si-S160001903',4,1::int),
('si-S160001903',5,10::int),
('si-S160001903',6,3::int),
('si-S160001907',1,1::int),
('si-S160001907',2,4::int),
('si-S160001907',3,3::int),
('si-S160001907',4,5::int),
('si-S160001907',5,2::int),
('si-S160001907',6,2::int),
('si-S160001968',1,5::int),
('si-S160001968',2,1::int),
('si-S160001968',3,4::int),
('si-S160001968',4,2::int),
('si-S160001968',5,4::int),
('si-S160001968',6,1::int),
('si-S160002027',1,5::int),
('si-S160002027',2,4::int),
('si-S160002027',3,8::int),
('si-S160002027',4,4::int),
('si-S160002027',5,6::int),
('si-S160002027',6,10::int),
('si-S160002021',1,8::int),
('si-S160002021',2,7::int),
('si-S160002021',3,6::int),
('si-S160002021',4,4::int),
('si-S160002021',5,5::int),
('si-S160002021',6,23::int),
('si-S160002001',1,3::int),
('si-S160002001',2,4::int),
('si-S160002001',3,6::int),
('si-S160002001',4,6::int),
('si-S160002001',5,6::int),
('si-S160002001',6,10::int),
('si-S160002010',1,3::int),
('si-S160002010',2,1::int),
('si-S160002010',3,2::int),
('si-S160002010',4,4::int),
('si-S160002010',5,5::int),
('si-S160002010',6,3::int),
('si-S160002017',1,6::int),
('si-S160002017',2,5::int),
('si-S160002017',3,4::int),
('si-S160002017',4,9::int),
('si-S160002017',5,6::int),
('si-S160002017',6,9::int),
('si-S160002036',1,3::int),
('si-S160002036',2,1::int),
('si-S160002036',3,2::int),
('si-S160002036',4,3::int),
('si-S160002036',5,4::int),
('si-S160002036',6,4::int),
('si-S160002042',1,6::int),
('si-S160002042',2,4::int),
('si-S160002042',3,2::int),
('si-S160002042',4,4::int),
('si-S160002042',5,3::int),
('si-S160002042',6,3::int),
('si-S160002249',1,5::int),
('si-S160002249',2,2::int),
('si-S160002249',3,3::int),
('si-S160002249',4,7::int),
('si-S160002249',5,4::int),
('si-S160002249',6,2::int),
('si-S160002252',1,8::int),
('si-S160002252',2,10::int),
('si-S160002252',3,7::int),
('si-S160002252',4,6::int),
('si-S160002252',5,7::int),
('si-S160002252',6,4::int),
('si-S160002256',1,1::int),
('si-S160002256',2,2::int),
('si-S160002256',3,1::int),
('si-S160002256',4,5::int),
('si-S160002256',5,0::int),
('si-S160002256',6,3::int),
('si-S160002267',1,6::int),
('si-S160002267',2,4::int),
('si-S160002267',3,4::int),
('si-S160002267',4,9::int),
('si-S160002267',5,7::int),
('si-S160002267',6,6::int),
('si-S160002269',1,3::int),
('si-S160002269',2,3::int),
('si-S160002269',3,5::int),
('si-S160002269',4,3::int),
('si-S160002269',5,6::int),
('si-S160002269',6,6::int),
('si-S160002273',1,6::int),
('si-S160002273',2,3::int),
('si-S160002273',3,6::int),
('si-S160002273',4,4::int),
('si-S160002273',5,5::int),
('si-S160002273',6,5::int),
('si-S160002280',1,3::int),
('si-S160002280',2,3::int),
('si-S160002280',3,6::int),
('si-S160002280',4,10::int),
('si-S160002280',5,3::int),
('si-S160002280',6,2::int),
('si-S160002282',1,3::int),
('si-S160002282',2,4::int),
('si-S160002282',3,8::int),
('si-S160002282',4,6::int),
('si-S160002282',5,6::int),
('si-S160002282',6,3::int),
('si-S160002293',1,3::int),
('si-S160002293',2,0::int),
('si-S160002293',3,3::int),
('si-S160002293',4,3::int),
('si-S160002293',5,4::int),
('si-S160002293',6,3::int),
('si-S160002297',1,0::int),
('si-S160002297',2,4::int),
('si-S160002297',3,0::int),
('si-S160002297',4,10::int),
('si-S160002297',5,2::int),
('si-S160002297',6,6::int),
('si-S160002302',1,0::int),
('si-S160002302',2,5::int),
('si-S160002302',3,0::int),
('si-S160002302',4,3::int),
('si-S160002302',5,2::int),
('si-S160002302',6,0::int),
('si-S160002300',1,0::int),
('si-S160002300',2,0::int),
('si-S160002300',3,0::int),
('si-S160002300',4,1::int),
('si-S160002300',5,3::int),
('si-S160002300',6,4::int),
('si-S160002263',1,1::int),
('si-S160002263',2,6::int),
('si-S160002263',3,3::int),
('si-S160002263',4,3::int),
('si-S160002263',5,2::int),
('si-S160002263',6,1::int),
('si-S160001381',1,2::int),
('si-S160001381',2,6::int),
('si-S160001381',3,1::int),
('si-S160001381',4,4::int),
('si-S160001381',5,10::int),
('si-S160001381',6,4::int),
('si-S160001383',1,5::int),
('si-S160001383',2,8::int),
('si-S160001383',3,9::int),
('si-S160001383',4,7::int),
('si-S160001383',5,12::int),
('si-S160001383',6,13::int),
('si-S160001385',1,2::int),
('si-S160001385',2,5::int),
('si-S160001385',3,9::int),
('si-S160001385',4,9::int),
('si-S160001385',5,9::int),
('si-S160001385',6,3::int),
('si-S160003114',1,0::int),
('si-S160003114',2,0::int),
('si-S160003114',3,3::int),
('si-S160003114',4,2::int),
('si-S160003114',5,3::int),
('si-S160003114',6,1::int),
('si-S160001389',1,6::int),
('si-S160001389',2,8::int),
('si-S160001389',3,4::int),
('si-S160001389',4,7::int),
('si-S160001389',5,3::int),
('si-S160001389',6,5::int),
('si-S160001391',1,4::int),
('si-S160001391',2,0::int),
('si-S160001391',3,7::int),
('si-S160001391',4,4::int),
('si-S160001391',5,9::int),
('si-S160001391',6,3::int),
('si-S160002392',1,0::int),
('si-S160002392',2,6::int),
('si-S160002392',3,1::int),
('si-S160002392',4,7::int),
('si-S160002392',5,5::int),
('si-S160002392',6,8::int),
('si-S160001401',1,0::int),
('si-S160001401',2,4::int),
('si-S160001401',3,6::int),
('si-S160001401',4,2::int),
('si-S160001401',5,9::int),
('si-S160001401',6,12::int),
('si-S160002403',1,5::int),
('si-S160002403',2,4::int),
('si-S160002403',3,10::int),
('si-S160002403',4,5::int),
('si-S160002403',5,3::int),
('si-S160002403',6,15::int),
('si-S160001413',1,2::int),
('si-S160001413',2,2::int),
('si-S160001413',3,4::int),
('si-S160001413',4,8::int),
('si-S160001413',5,5::int),
('si-S160001413',6,10::int),
('si-S160002420',1,4::int),
('si-S160002420',2,3::int),
('si-S160002420',3,7::int),
('si-S160002420',4,8::int),
('si-S160002420',5,7::int),
('si-S160002420',6,6::int),
('si-S160001422',1,4::int),
('si-S160001422',2,3::int),
('si-S160001422',3,3::int),
('si-S160001422',4,2::int),
('si-S160001422',5,3::int),
('si-S160001422',6,8::int),
('si-S160001427',1,2::int),
('si-S160001427',2,0::int),
('si-S160001427',3,2::int),
('si-S160001427',4,8::int),
('si-S160001427',5,2::int),
('si-S160001427',6,4::int),
('si-S160002428',1,7::int),
('si-S160002428',2,2::int),
('si-S160002428',3,6::int),
('si-S160002428',4,5::int),
('si-S160002428',5,3::int),
('si-S160002428',6,10::int),
('si-S160002430',1,4::int),
('si-S160002430',2,4::int),
('si-S160002430',3,1::int),
('si-S160002430',4,4::int),
('si-S160002430',5,4::int),
('si-S160002430',6,6::int),
('si-S160002485',1,0::int),
('si-S160002485',2,1::int),
('si-S160002485',3,0::int),
('si-S160002485',4,2::int),
('si-S160002485',5,0::int),
('si-S160002485',6,5::int),
('si-S160002493',1,5::int),
('si-S160002493',2,2::int),
('si-S160002493',3,5::int),
('si-S160002493',4,9::int),
('si-S160002493',5,4::int),
('si-S160002493',6,6::int),
('si-S160002509',1,0::int),
('si-S160002509',2,0::int),
('si-S160002509',3,0::int),
('si-S160002509',4,2::int),
('si-S160002509',5,0::int),
('si-S160002509',6,2::int),
('si-S160002515',1,6::int),
('si-S160002515',2,6::int),
('si-S160002515',3,5::int),
('si-S160002515',4,5::int),
('si-S160002515',5,4::int),
('si-S160002515',6,5::int),
('si-S160002522',1,0::int),
('si-S160002522',2,0::int),
('si-S160002522',3,4::int),
('si-S160002522',4,0::int),
('si-S160002522',5,2::int),
('si-S160002522',6,4::int),
('si-S160002538',1,2::int),
('si-S160002538',2,0::int),
('si-S160002538',3,2::int),
('si-S160002538',4,3::int),
('si-S160002538',5,2::int),
('si-S160002538',6,2::int),
('si-S160002549',1,0::int),
('si-S160002549',2,0::int),
('si-S160002549',3,0::int),
('si-S160002549',4,0::int),
('si-S160002549',5,0::int),
('si-S160002549',6,1::int),
('si-S160002566',1,4::int),
('si-S160002566',2,5::int),
('si-S160002566',3,7::int),
('si-S160002566',4,7::int),
('si-S160002566',5,8::int),
('si-S160002566',6,12::int),
('si-S160002586',1,0::int),
('si-S160002586',2,2::int),
('si-S160002586',3,3::int),
('si-S160002586',4,0::int),
('si-S160002586',5,0::int),
('si-S160002586',6,2::int),
('si-S160002656',1,2::int),
('si-S160002656',2,1::int),
('si-S160002656',3,4::int),
('si-S160002656',4,5::int),
('si-S160002656',5,6::int),
('si-S160002656',6,5::int),
('si-S160002660',1,3::int),
('si-S160002660',2,2::int),
('si-S160002660',3,1::int),
('si-S160002660',4,4::int),
('si-S160002660',5,6::int),
('si-S160002660',6,3::int),
('si-S160002663',1,6::int),
('si-S160002663',2,1::int),
('si-S160002663',3,0::int),
('si-S160002663',4,6::int),
('si-S160002663',5,3::int),
('si-S160002663',6,5::int),
('si-S160002665',1,2::int),
('si-S160002665',2,4::int),
('si-S160002665',3,0::int),
('si-S160002665',4,4::int),
('si-S160002665',5,0::int),
('si-S160002665',6,4::int),
('si-S160002671',1,1::int),
('si-S160002671',2,0::int),
('si-S160002671',3,3::int),
('si-S160002671',4,2::int),
('si-S160002671',5,4::int),
('si-S160002671',6,4::int),
('si-S160002707',1,1::int),
('si-S160002707',2,0::int),
('si-S160002707',3,2::int),
('si-S160002707',4,0::int),
('si-S160002707',5,0::int),
('si-S160002707',6,4::int),
('si-S160002674',1,0::int),
('si-S160002674',2,2::int),
('si-S160002674',3,3::int),
('si-S160002674',4,1::int),
('si-S160002674',5,0::int),
('si-S160002674',6,1::int),
('si-S160002682',1,0::int),
('si-S160002682',2,2::int),
('si-S160002682',3,0::int),
('si-S160002682',4,0::int),
('si-S160002682',5,0::int),
('si-S160002682',6,4::int),
('si-S160002683',1,4::int),
('si-S160002683',2,5::int),
('si-S160002683',3,7::int),
('si-S160002683',4,7::int),
('si-S160002683',5,9::int),
('si-S160002683',6,12::int),
('si-S160002697',1,3::int),
('si-S160002697',2,1::int),
('si-S160002697',3,3::int),
('si-S160002697',4,3::int),
('si-S160002697',5,8::int),
('si-S160002697',6,3::int),
('si-S160002706',1,0::int),
('si-S160002706',2,2::int),
('si-S160002706',3,3::int),
('si-S160002706',4,3::int),
('si-S160002706',5,0::int),
('si-S160002706',6,4::int),
('si-S160002713',1,3::int),
('si-S160002713',2,3::int),
('si-S160002713',3,0::int),
('si-S160002713',4,4::int),
('si-S160002713',5,2::int),
('si-S160002713',6,8::int),
('si-S160002715',1,2::int),
('si-S160002715',2,0::int),
('si-S160002715',3,1::int),
('si-S160002715',4,3::int),
('si-S160002715',5,1::int),
('si-S160002715',6,0::int),
('si-S160002716',1,0::int),
('si-S160002716',2,3::int),
('si-S160002716',3,2::int),
('si-S160002716',4,2::int),
('si-S160002716',5,3::int),
('si-S160002716',6,7::int),
('si-S160002765',1,1::int),
('si-S160002765',2,4::int),
('si-S160002765',3,2::int),
('si-S160002765',4,2::int),
('si-S160002765',5,5::int),
('si-S160002765',6,2::int),
('si-S160002772',1,5::int),
('si-S160002772',2,0::int),
('si-S160002772',3,4::int),
('si-S160002772',4,7::int),
('si-S160002772',5,3::int),
('si-S160002772',6,10::int),
('si-S160002774',1,4::int),
('si-S160002774',2,4::int),
('si-S160002774',3,4::int),
('si-S160002774',4,3::int),
('si-S160002774',5,4::int),
('si-S160002774',6,10::int),
('si-S160002778',1,1::int),
('si-S160002778',2,13::int),
('si-S160002778',3,13::int),
('si-S160002778',4,7::int),
('si-S160002778',5,11::int),
('si-S160002778',6,9::int),
('si-S160002787',1,11::int),
('si-S160002787',2,9::int),
('si-S160002787',3,6::int),
('si-S160002787',4,6::int),
('si-S160002787',5,13::int),
('si-S160002787',6,0::int),
('si-S160002788',1,2::int),
('si-S160002788',2,2::int),
('si-S160002788',3,6::int),
('si-S160002788',4,6::int),
('si-S160002788',5,3::int),
('si-S160002788',6,7::int),
('si-S160002792',1,2::int),
('si-S160002792',2,3::int),
('si-S160002792',3,3::int),
('si-S160002792',4,3::int),
('si-S160002792',5,3::int),
('si-S160002792',6,5::int),
('si-S160002797',1,5::int),
('si-S160002797',2,3::int),
('si-S160002797',3,4::int),
('si-S160002797',4,6::int),
('si-S160002797',5,13::int),
('si-S160002797',6,14::int),
('si-S160002796',1,0::int),
('si-S160002796',2,1::int),
('si-S160002796',3,0::int),
('si-S160002796',4,3::int),
('si-S160002796',5,1::int),
('si-S160002796',6,0::int),
('si-S160002807',1,3::int),
('si-S160002807',2,5::int),
('si-S160002807',3,8::int),
('si-S160002807',4,7::int),
('si-S160002807',5,5::int),
('si-S160002807',6,7::int),
('si-S160002843',1,7::int),
('si-S160002843',2,6::int),
('si-S160002843',3,5::int),
('si-S160002843',4,6::int),
('si-S160002843',5,6::int),
('si-S160002843',6,4::int),
('si-S160002858',1,3::int),
('si-S160002858',2,1::int),
('si-S160002858',3,6::int),
('si-S160002858',4,4::int),
('si-S160002858',5,4::int),
('si-S160002858',6,4::int),
('si-S160002866',1,1::int),
('si-S160002866',2,3::int),
('si-S160002866',3,2::int),
('si-S160002866',4,5::int),
('si-S160002866',5,2::int),
('si-S160002866',6,3::int),
('si-S160002868',1,2::int),
('si-S160002868',2,4::int),
('si-S160002868',3,1::int),
('si-S160002868',4,7::int),
('si-S160002868',5,2::int),
('si-S160002868',6,0::int),
('si-S160002874',1,2::int),
('si-S160002874',2,3::int),
('si-S160002874',3,2::int),
('si-S160002874',4,6::int),
('si-S160002874',5,6::int),
('si-S160002874',6,7::int),
('si-S160002876',1,3::int),
('si-S160002876',2,7::int),
('si-S160002876',3,3::int),
('si-S160002876',4,1::int),
('si-S160002876',5,2::int),
('si-S160002876',6,2::int),
('si-S160002880',1,5::int),
('si-S160002880',2,2::int),
('si-S160002880',3,0::int),
('si-S160002880',4,2::int),
('si-S160002880',5,6::int),
('si-S160002880',6,13::int),
('si-S160002884',1,6::int),
('si-S160002884',2,2::int),
('si-S160002884',3,13::int),
('si-S160002884',4,3::int),
('si-S160002884',5,10::int),
('si-S160002884',6,11::int),
('si-S160002889',1,1::int),
('si-S160002889',2,2::int),
('si-S160002889',3,2::int),
('si-S160002889',4,4::int),
('si-S160002889',5,5::int),
('si-S160002889',6,8::int),
('si-S160002892',1,4::int),
('si-S160002892',2,3::int),
('si-S160002892',3,5::int),
('si-S160002892',4,4::int),
('si-S160002892',5,5::int),
('si-S160002892',6,6::int),
('si-S160002895',1,1::int),
('si-S160002895',2,5::int),
('si-S160002895',3,0::int),
('si-S160002895',4,1::int),
('si-S160002895',5,4::int),
('si-S160002895',6,6::int),
('si-S160002961',1,1::int),
('si-S160002961',2,0::int),
('si-S160002961',3,2::int),
('si-S160002961',4,4::int),
('si-S160002961',5,1::int),
('si-S160002961',6,1::int),
('si-S160002966',1,10::int),
('si-S160002966',2,0::int),
('si-S160002966',3,0::int),
('si-S160002966',4,3::int),
('si-S160002966',5,2::int),
('si-S160002966',6,12::int),
('si-S160002969',1,0::int),
('si-S160002969',2,1::int),
('si-S160002969',3,0::int),
('si-S160002969',4,3::int),
('si-S160002969',5,1::int),
('si-S160002969',6,2::int),
('si-S160002970',1,3::int),
('si-S160002970',2,3::int),
('si-S160002970',3,2::int),
('si-S160002970',4,4::int),
('si-S160002970',5,8::int),
('si-S160002970',6,1::int),
('si-S160002976',1,0::int),
('si-S160002976',2,3::int),
('si-S160002976',3,2::int),
('si-S160002976',4,2::int),
('si-S160002976',5,1::int),
('si-S160002976',6,2::int),
('si-S160002979',1,0::int),
('si-S160002979',2,1::int),
('si-S160002979',3,3::int),
('si-S160002979',4,0::int),
('si-S160002979',5,1::int),
('si-S160002979',6,2::int),
('si-S160002984',1,1::int),
('si-S160002984',2,3::int),
('si-S160002984',3,2::int),
('si-S160002984',4,7::int),
('si-S160002984',5,2::int),
('si-S160002984',6,6::int),
('si-S160002990',1,2::int),
('si-S160002990',2,2::int),
('si-S160002990',3,3::int),
('si-S160002990',4,3::int),
('si-S160002990',5,1::int),
('si-S160002990',6,4::int),
('si-S160002992',1,0::int),
('si-S160002992',2,1::int),
('si-S160002992',3,1::int),
('si-S160002992',4,3::int),
('si-S160002992',5,0::int),
('si-S160002992',6,2::int),
('si-S160002994',1,1::int),
('si-S160002994',2,4::int),
('si-S160002994',3,3::int),
('si-S160002994',4,0::int),
('si-S160002994',5,7::int),
('si-S160002994',6,6::int),
('si-S160002996',1,0::int),
('si-S160002996',2,3::int),
('si-S160002996',3,0::int),
('si-S160002996',4,2::int),
('si-S160002996',5,2::int),
('si-S160002996',6,2::int),
('si-S160003002',1,5::int),
('si-S160003002',2,3::int),
('si-S160003002',3,7::int),
('si-S160003002',4,3::int),
('si-S160003002',5,2::int),
('si-S160003002',6,3::int),
('si-S160003014',1,1::int),
('si-S160003014',2,0::int),
('si-S160003014',3,0::int),
('si-S160003014',4,3::int),
('si-S160003014',5,2::int),
('si-S160003014',6,4::int),
('si-S160003017',1,0::int),
('si-S160003017',2,1::int),
('si-S160003017',3,0::int),
('si-S160003017',4,3::int),
('si-S160003017',5,2::int),
('si-S160003017',6,0::int),
('si-S160003021',1,4::int),
('si-S160003021',2,7::int),
('si-S160003021',3,1::int),
('si-S160003021',4,3::int),
('si-S160003021',5,6::int),
('si-S160003021',6,4::int),
('si-S160002972',1,0::int),
('si-S160002972',2,2::int),
('si-S160002972',3,0::int),
('si-S160002972',4,0::int),
('si-S160002972',5,4::int),
('si-S160002972',6,1::int),
('si-S160003920',1,4::int),
('si-S160003920',2,1::int),
('si-S160003920',3,6::int),
('si-S160003920',4,7::int),
('si-S160003920',5,5::int),
('si-S160003920',6,7::int),
('si-S150001035',1,6::int),
('si-S150001035',2,7::int),
('si-S150001035',3,10::int),
('si-S150001035',4,6::int),
('si-S150001035',5,12::int),
('si-S150001035',6,10::int),
('si-S150001041',1,3::int),
('si-S150001041',2,7::int),
('si-S150001041',3,6::int),
('si-S150001041',4,4::int),
('si-S150001041',5,12::int),
('si-S150001041',6,6::int),
('si-S150001042',1,3::int),
('si-S150001042',2,6::int),
('si-S150001042',3,5::int),
('si-S150001042',4,13::int),
('si-S150001042',5,10::int),
('si-S150001042',6,19::int),
('si-S150001043',1,10::int),
('si-S150001043',2,8::int),
('si-S150001043',3,10::int),
('si-S150001043',4,5::int),
('si-S150001043',5,11::int),
('si-S150001043',6,4::int),
('si-S150001044',1,2::int),
('si-S150001044',2,7::int),
('si-S150001044',3,10::int),
('si-S150001044',4,9::int),
('si-S150001044',5,5::int),
('si-S150001044',6,6::int),
('si-S150001051',1,12::int),
('si-S150001051',2,10::int),
('si-S150001051',3,12::int),
('si-S150001051',4,14::int),
('si-S150001051',5,4::int),
('si-S150001051',6,5::int),
('si-S150001053',1,10::int),
('si-S150001053',2,5::int),
('si-S150001053',3,5::int),
('si-S150001053',4,6::int),
('si-S150001053',5,11::int),
('si-S150001053',6,9::int),
('si-S150001057',1,3::int),
('si-S150001057',2,14::int),
('si-S150001057',3,6::int),
('si-S150001057',4,8::int),
('si-S150001057',5,8::int),
('si-S150001057',6,8::int),
('si-S150001061',1,5::int),
('si-S150001061',2,8::int),
('si-S150001061',3,4::int),
('si-S150001061',4,5::int),
('si-S150001061',5,8::int),
('si-S150001061',6,14::int),
('si-S150001062',1,4::int),
('si-S150001062',2,5::int),
('si-S150001062',3,6::int),
('si-S150001062',4,7::int),
('si-S150001062',5,4::int),
('si-S150001062',6,4::int),
('si-S150001144',1,6::int),
('si-S150001144',2,5::int),
('si-S150001144',3,10::int),
('si-S150001144',4,4::int),
('si-S150001144',5,11::int),
('si-S150001144',6,15::int),
('si-S150001146',1,4::int),
('si-S150001146',2,10::int),
('si-S150001146',3,6::int),
('si-S150001146',4,5::int),
('si-S150001146',5,16::int),
('si-S150001146',6,9::int),
('si-S150001155',1,9::int),
('si-S150001155',2,5::int),
('si-S150001155',3,11::int),
('si-S150001155',4,7::int),
('si-S150001155',5,13::int),
('si-S150001155',6,7::int),
('si-S150001159',1,0::int),
('si-S150001159',2,4::int),
('si-S150001159',3,5::int),
('si-S150001159',4,5::int),
('si-S150001159',5,7::int),
('si-S150001159',6,13::int),
('si-S150001172',1,2::int),
('si-S150001172',2,5::int),
('si-S150001172',3,3::int),
('si-S150001172',4,10::int),
('si-S150001172',5,8::int),
('si-S150001172',6,6::int),
('si-S150001175',1,4::int),
('si-S150001175',2,10::int),
('si-S150001175',3,7::int),
('si-S150001175',4,9::int),
('si-S150001175',5,3::int),
('si-S150001175',6,7::int),
('si-S150001182',1,3::int),
('si-S150001182',2,6::int),
('si-S150001182',3,11::int),
('si-S150001182',4,4::int),
('si-S150001182',5,9::int),
('si-S150001182',6,11::int),
('si-S150001186',1,3::int),
('si-S150001186',2,7::int),
('si-S150001186',3,4::int),
('si-S150001186',4,8::int),
('si-S150001186',5,0::int),
('si-S150001186',6,18::int),
('si-S150001188',1,8::int),
('si-S150001188',2,5::int),
('si-S150001188',3,9::int),
('si-S150001188',4,7::int),
('si-S150001188',5,5::int),
('si-S150001188',6,2::int),
('si-S150001191',1,3::int),
('si-S150001191',2,7::int),
('si-S150001191',3,9::int),
('si-S150001191',4,4::int),
('si-S150001191',5,9::int),
('si-S150001191',6,11::int),
('si-S150001192',1,3::int),
('si-S150001192',2,4::int),
('si-S150001192',3,0::int),
('si-S150001192',4,5::int),
('si-S150001192',5,5::int),
('si-S150001192',6,4::int),
('si-S150001197',1,0::int),
('si-S150001197',2,5::int),
('si-S150001197',3,4::int),
('si-S150001197',4,4::int),
('si-S150001197',5,8::int),
('si-S150001197',6,8::int),
('si-S150001198',1,5::int),
('si-S150001198',2,4::int),
('si-S150001198',3,6::int),
('si-S150001198',4,6::int),
('si-S150001198',5,15::int),
('si-S150001198',6,7::int),
('si-S150001201',1,3::int),
('si-S150001201',2,4::int),
('si-S150001201',3,7::int),
('si-S150001201',4,9::int),
('si-S150001201',5,1::int),
('si-S150001201',6,13::int),
('si-S150001202',1,6::int),
('si-S150001202',2,5::int),
('si-S150001202',3,3::int),
('si-S150001202',4,0::int),
('si-S150001202',5,5::int),
('si-S150001202',6,7::int),
('si-S150001206',1,8::int),
('si-S150001206',2,8::int),
('si-S150001206',3,13::int),
('si-S150001206',4,8::int),
('si-S150001206',5,4::int),
('si-S150001206',6,8::int),
('si-S150001207',1,2::int),
('si-S150001207',2,3::int),
('si-S150001207',3,7::int),
('si-S150001207',4,13::int),
('si-S150001207',5,11::int),
('si-S150001207',6,9::int),
('si-S150001209',1,5::int),
('si-S150001209',2,4::int),
('si-S150001209',3,6::int),
('si-S150001209',4,6::int),
('si-S150001209',5,4::int),
('si-S150001209',6,7::int),
('si-S150001221',1,3::int),
('si-S150001221',2,1::int),
('si-S150001221',3,3::int),
('si-S150001221',4,0::int),
('si-S150001221',5,5::int),
('si-S150001221',6,0::int),
('si-S150001235',1,0::int),
('si-S150001235',2,8::int),
('si-S150001235',3,4::int),
('si-S150001235',4,9::int),
('si-S150001235',5,4::int),
('si-S150001235',6,6::int),
('si-S150001240',1,0::int),
('si-S150001240',2,5::int),
('si-S150001240',3,0::int),
('si-S150001240',4,3::int),
('si-S150001240',5,7::int),
('si-S150001240',6,7::int),
('si-S150001334',1,3::int),
('si-S150001334',2,0::int),
('si-S150001334',3,3::int),
('si-S150001334',4,3::int),
('si-S150001334',5,4::int),
('si-S150001334',6,3::int),
('si-S150001343',1,0::int),
('si-S150001343',2,0::int),
('si-S150001343',3,1::int),
('si-S150001343',4,4::int),
('si-S150001343',5,0::int),
('si-S150001343',6,4::int),
('si-S150001346',1,4::int),
('si-S150001346',2,0::int),
('si-S150001346',3,4::int),
('si-S150001346',4,7::int),
('si-S150001346',5,6::int),
('si-S150001346',6,4::int),
('si-S150001351',1,0::int),
('si-S150001351',2,2::int),
('si-S150001351',3,0::int),
('si-S150001351',4,4::int),
('si-S150001351',5,2::int),
('si-S150001351',6,6::int),
('si-S150001353',1,6::int),
('si-S150001353',2,1::int),
('si-S150001353',3,4::int),
('si-S150001353',4,7::int),
('si-S150001353',5,7::int),
('si-S150001353',6,5::int),
('si-S150001357',1,3::int),
('si-S150001357',2,0::int),
('si-S150001357',3,0::int),
('si-S150001357',4,3::int),
('si-S150001357',5,4::int),
('si-S150001357',6,4::int),
('si-S150001359',1,0::int),
('si-S150001359',2,5::int),
('si-S150001359',3,4::int),
('si-S150001359',4,3::int),
('si-S150001359',5,4::int),
('si-S150001359',6,4::int),
('si-S150001418',1,2::int),
('si-S150001418',2,7::int),
('si-S150001418',3,5::int),
('si-S150001418',4,7::int),
('si-S150001418',5,9::int),
('si-S150001418',6,8::int),
('si-S150001422',1,5::int),
('si-S150001422',2,6::int),
('si-S150001422',3,7::int),
('si-S150001422',4,11::int),
('si-S150001422',5,8::int),
('si-S150001422',6,8::int),
('si-S150001424',1,0::int),
('si-S150001424',2,3::int),
('si-S150001424',3,0::int),
('si-S150001424',4,6::int),
('si-S150001424',5,3::int),
('si-S150001424',6,6::int),
('si-S150001425',1,0::int),
('si-S150001425',2,0::int),
('si-S150001425',3,8::int),
('si-S150001425',4,5::int),
('si-S150001425',5,5::int),
('si-S150001425',6,7::int),
('si-S150001430',1,0::int),
('si-S150001430',2,4::int),
('si-S150001430',3,3::int),
('si-S150001430',4,3::int),
('si-S150001430',5,3::int),
('si-S150001430',6,7::int),
('si-S150001445',1,4::int),
('si-S150001445',2,4::int),
('si-S150001445',3,4::int),
('si-S150001445',4,4::int),
('si-S150001445',5,6::int),
('si-S150001445',6,7::int),
('si-S150001454',1,5::int),
('si-S150001454',2,0::int),
('si-S150001454',3,0::int),
('si-S150001454',4,3::int),
('si-S150001454',5,3::int),
('si-S150001454',6,3::int),
('si-S150001461',1,1::int),
('si-S150001461',2,3::int),
('si-S150001461',3,8::int),
('si-S150001461',4,7::int),
('si-S150001461',5,3::int),
('si-S150001461',6,6::int),
('si-S150001465',1,6::int),
('si-S150001465',2,2::int),
('si-S150001465',3,8::int),
('si-S150001465',4,3::int),
('si-S150001465',5,5::int),
('si-S150001465',6,2::int),
('si-S150001466',1,2::int),
('si-S150001466',2,4::int),
('si-S150001466',3,5::int),
('si-S150001466',4,3::int),
('si-S150001466',5,8::int),
('si-S150001466',6,8::int),
('si-S150001655',1,6::int),
('si-S150001655',2,5::int),
('si-S150001655',3,6::int),
('si-S150001655',4,5::int),
('si-S150001655',5,5::int),
('si-S150001655',6,7::int),
('si-S150001656',1,3::int),
('si-S150001656',2,3::int),
('si-S150001656',3,5::int),
('si-S150001656',4,4::int),
('si-S150001656',5,8::int),
('si-S150001656',6,4::int),
('si-S150001657',1,5::int),
('si-S150001657',2,8::int),
('si-S150001657',3,11::int),
('si-S150001657',4,6::int),
('si-S150001657',5,10::int),
('si-S150001657',6,4::int),
('si-S150001677',1,6::int),
('si-S150001677',2,8::int),
('si-S150001677',3,9::int),
('si-S150001677',4,11::int),
('si-S150001677',5,7::int),
('si-S150001677',6,5::int),
('si-S150001679',1,6::int),
('si-S150001679',2,8::int),
('si-S150001679',3,9::int),
('si-S150001679',4,6::int),
('si-S150001679',5,8::int),
('si-S150001679',6,10::int),
('si-S150001686',1,0::int),
('si-S150001686',2,4::int),
('si-S150001686',3,4::int),
('si-S150001686',4,0::int),
('si-S150001686',5,5::int),
('si-S150001686',6,6::int),
('si-S150001688',1,5::int),
('si-S150001688',2,4::int),
('si-S150001688',3,3::int),
('si-S150001688',4,5::int),
('si-S150001688',5,4::int),
('si-S150001688',6,2::int),
('si-S150001705',1,9::int),
('si-S150001705',2,9::int),
('si-S150001705',3,11::int),
('si-S150001705',4,11::int),
('si-S150001705',5,7::int),
('si-S150001705',6,13::int),
('si-S150001685',1,4::int),
('si-S150001685',2,5::int),
('si-S150001685',3,0::int),
('si-S150001685',4,0::int),
('si-S150001685',5,5::int),
('si-S150001685',6,9::int),
('si-S150001715',1,2::int),
('si-S150001715',2,5::int),
('si-S150001715',3,4::int),
('si-S150001715',4,6::int),
('si-S150001715',5,5::int),
('si-S150001715',6,7::int),
('si-S150001721',1,4::int),
('si-S150001721',2,0::int),
('si-S150001721',3,5::int),
('si-S150001721',4,6::int),
('si-S150001721',5,7::int),
('si-S150001721',6,7::int),
('si-S150006632',1,4::int),
('si-S150006632',2,3::int),
('si-S150006632',3,0::int),
('si-S150006632',4,3::int),
('si-S150006632',5,4::int),
('si-S150006632',6,5::int),
('si-S150001724',1,4::int),
('si-S150001724',2,0::int),
('si-S150001724',3,15::int),
('si-S150001724',4,1::int),
('si-S150001724',5,0::int),
('si-S150001724',6,2::int),
('si-S150001730',1,2::int),
('si-S150001730',2,5::int),
('si-S150001730',3,7::int),
('si-S150001730',4,7::int),
('si-S150001730',5,5::int),
('si-S150001730',6,4::int),
('si-S150001800',1,0::int),
('si-S150001800',2,3::int),
('si-S150001800',3,4::int),
('si-S150001800',4,0::int),
('si-S150001800',5,2::int),
('si-S150001800',6,8::int),
('si-S150001804',1,11::int),
('si-S150001804',2,7::int),
('si-S150001804',3,8::int),
('si-S150001804',4,4::int),
('si-S150001804',5,11::int),
('si-S150001804',6,5::int),
('si-S150001806',1,4::int),
('si-S150001806',2,5::int),
('si-S150001806',3,4::int),
('si-S150001806',4,11::int),
('si-S150001806',5,6::int),
('si-S150001806',6,7::int),
('si-S150001809',1,0::int),
('si-S150001809',2,4::int),
('si-S150001809',3,0::int),
('si-S150001809',4,5::int),
('si-S150001809',5,3::int),
('si-S150001809',6,3::int),
('si-S150001820',1,5::int),
('si-S150001820',2,4::int),
('si-S150001820',3,10::int),
('si-S150001820',4,7::int),
('si-S150001820',5,8::int),
('si-S150001820',6,2::int),
('si-S150001824',1,4::int),
('si-S150001824',2,0::int),
('si-S150001824',3,2::int),
('si-S150001824',4,5::int),
('si-S150001824',5,5::int),
('si-S150001824',6,6::int),
('si-S150001831',1,0::int),
('si-S150001831',2,3::int),
('si-S150001831',3,7::int),
('si-S150001831',4,4::int),
('si-S150001831',5,5::int),
('si-S150001831',6,4::int),
('si-S150001834',1,8::int),
('si-S150001834',2,3::int),
('si-S150001834',3,5::int),
('si-S150001834',4,6::int),
('si-S150001834',5,7::int),
('si-S150001834',6,5::int),
('si-S150001837',1,0::int),
('si-S150001837',2,0::int),
('si-S150001837',3,0::int),
('si-S150001837',4,5::int),
('si-S150001837',5,3::int),
('si-S150001837',6,7::int),
('si-S150001842',1,4::int),
('si-S150001842',2,3::int),
('si-S150001842',3,5::int),
('si-S150001842',4,6::int),
('si-S150001842',5,5::int),
('si-S150001842',6,10::int),
('si-S150001843',1,3::int),
('si-S150001843',2,5::int),
('si-S150001843',3,10::int),
('si-S150001843',4,7::int),
('si-S150001843',5,8::int),
('si-S150001843',6,14::int),
('si-S150001850',1,3::int),
('si-S150001850',2,5::int),
('si-S150001850',3,7::int),
('si-S150001850',4,8::int),
('si-S150001850',5,4::int),
('si-S150001850',6,7::int),
('si-S150001930',1,2::int),
('si-S150001930',2,3::int),
('si-S150001930',3,4::int),
('si-S150001930',4,10::int),
('si-S150001930',5,8::int),
('si-S150001930',6,7::int),
('si-S150001932',1,0::int),
('si-S150001932',2,4::int),
('si-S150001932',3,3::int),
('si-S150001932',4,2::int),
('si-S150001932',5,4::int),
('si-S150001932',6,4::int),
('si-S150001935',1,4::int),
('si-S150001935',2,0::int),
('si-S150001935',3,2::int),
('si-S150001935',4,0::int),
('si-S150001935',5,7::int),
('si-S150001935',6,6::int),
('si-S150001939',1,4::int),
('si-S150001939',2,4::int),
('si-S150001939',3,7::int),
('si-S150001939',4,3::int),
('si-S150001939',5,4::int),
('si-S150001939',6,4::int),
('si-S150001945',1,3::int),
('si-S150001945',2,6::int),
('si-S150001945',3,0::int),
('si-S150001945',4,3::int),
('si-S150001945',5,4::int),
('si-S150001945',6,4::int),
('si-S150001948',1,5::int),
('si-S150001948',2,0::int),
('si-S150001948',3,5::int),
('si-S150001948',4,2::int),
('si-S150001948',5,0::int),
('si-S150001948',6,4::int),
('si-S150001955',1,0::int),
('si-S150001955',2,3::int),
('si-S150001955',3,3::int),
('si-S150001955',4,0::int),
('si-S150001955',5,0::int),
('si-S150001955',6,4::int),
('si-S150001957',1,0::int),
('si-S150001957',2,3::int),
('si-S150001957',3,0::int),
('si-S150001957',4,5::int),
('si-S150001957',5,2::int),
('si-S150001957',6,3::int),
('si-S150001964',1,0::int),
('si-S150001964',2,0::int),
('si-S150001964',3,4::int),
('si-S150001964',4,4::int),
('si-S150001964',5,0::int),
('si-S150001964',6,2::int),
('si-S150001980',1,0::int),
('si-S150001980',2,2::int),
('si-S150001980',3,0::int),
('si-S150001980',4,0::int),
('si-S150001980',5,3::int),
('si-S150001980',6,2::int),
('si-S150002042',1,0::int),
('si-S150002042',2,0::int),
('si-S150002042',3,4::int),
('si-S150002042',4,5::int),
('si-S150002042',5,5::int),
('si-S150002042',6,2::int),
('si-S150002046',1,0::int),
('si-S150002046',2,5::int),
('si-S150002046',3,5::int),
('si-S150002046',4,4::int),
('si-S150002046',5,5::int),
('si-S150002046',6,7::int),
('si-S150002049',1,4::int),
('si-S150002049',2,6::int),
('si-S150002049',3,0::int),
('si-S150002049',4,9::int),
('si-S150002049',5,6::int),
('si-S150002049',6,4::int),
('si-S150002058',1,0::int),
('si-S150002058',2,5::int),
('si-S150002058',3,3::int),
('si-S150002058',4,0::int),
('si-S150002058',5,6::int),
('si-S150002058',6,3::int),
('si-S150002063',1,8::int),
('si-S150002063',2,3::int),
('si-S150002063',3,6::int),
('si-S150002063',4,10::int),
('si-S150002063',5,10::int),
('si-S150002063',6,6::int),
('si-S150002064',1,2::int),
('si-S150002064',2,6::int),
('si-S150002064',3,6::int),
('si-S150002064',4,6::int),
('si-S150002064',5,8::int),
('si-S150002064',6,9::int),
('si-S150002072',1,3::int),
('si-S150002072',2,5::int),
('si-S150002072',3,3::int),
('si-S150002072',4,2::int),
('si-S150002072',5,5::int),
('si-S150002072',6,4::int),
('si-S150002087',1,0::int),
('si-S150002087',2,4::int),
('si-S150002087',3,5::int),
('si-S150002087',4,3::int),
('si-S150002087',5,7::int),
('si-S150002087',6,5::int),
('si-S150002089',1,4::int),
('si-S150002089',2,9::int),
('si-S150002089',3,0::int),
('si-S150002089',4,6::int),
('si-S150002089',5,7::int),
('si-S150002089',6,10::int),
('si-S150002091',1,0::int),
('si-S150002091',2,0::int),
('si-S150002091',3,4::int),
('si-S150002091',4,4::int),
('si-S150002091',5,3::int),
('si-S150002091',6,3::int),
('si-S150002100',1,0::int),
('si-S150002100',2,4::int),
('si-S150002100',3,0::int),
('si-S150002100',4,0::int),
('si-S150002100',5,3::int),
('si-S150002100',6,5::int),
('si-S150002101',1,0::int),
('si-S150002101',2,0::int),
('si-S150002101',3,4::int),
('si-S150002101',4,4::int),
('si-S150002101',5,6::int),
('si-S150002101',6,5::int),
('si-S150002103',1,5::int),
('si-S150002103',2,4::int),
('si-S150002103',3,8::int),
('si-S150002103',4,5::int),
('si-S150002103',5,3::int),
('si-S150002103',6,6::int),
('si-S150002107',1,0::int),
('si-S150002107',2,5::int),
('si-S150002107',3,0::int),
('si-S150002107',4,4::int),
('si-S150002107',5,4::int),
('si-S150002107',6,4::int),
('si-S150002110',1,2::int),
('si-S150002110',2,4::int),
('si-S150002110',3,4::int),
('si-S150002110',4,5::int),
('si-S150002110',5,7::int),
('si-S150002110',6,8::int),
('si-S150002112',1,0::int),
('si-S150002112',2,0::int),
('si-S150002112',3,1::int),
('si-S150002112',4,3::int),
('si-S150002112',5,3::int),
('si-S150002112',6,0::int),
('si-S150002116',1,0::int),
('si-S150002116',2,5::int),
('si-S150002116',3,7::int),
('si-S150002116',4,2::int),
('si-S150002116',5,5::int),
('si-S150002116',6,4::int),
('si-S150002121',1,5::int),
('si-S150002121',2,2::int),
('si-S150002121',3,3::int),
('si-S150002121',4,5::int),
('si-S150002121',5,0::int),
('si-S150002121',6,5::int),
('si-S150002123',1,10::int),
('si-S150002123',2,5::int),
('si-S150002123',3,8::int),
('si-S150002123',4,3::int),
('si-S150002123',5,9::int),
('si-S150002123',6,7::int),
('si-S150002126',1,0::int),
('si-S150002126',2,0::int),
('si-S150002126',3,3::int),
('si-S150002126',4,2::int),
('si-S150002126',5,6::int),
('si-S150002126',6,4::int),
('si-S150002128',1,0::int),
('si-S150002128',2,0::int),
('si-S150002128',3,0::int),
('si-S150002128',4,0::int),
('si-S150002128',5,3::int),
('si-S150002128',6,0::int),
('si-S150002205',1,0::int),
('si-S150002205',2,6::int),
('si-S150002205',3,4::int),
('si-S150002205',4,4::int),
('si-S150002205',5,4::int),
('si-S150002205',6,0::int),
('si-S150002211',1,5::int),
('si-S150002211',2,2::int),
('si-S150002211',3,5::int),
('si-S150002211',4,5::int),
('si-S150002211',5,4::int),
('si-S150002211',6,6::int),
('si-S150002213',1,0::int),
('si-S150002213',2,4::int),
('si-S150002213',3,0::int),
('si-S150002213',4,4::int),
('si-S150002213',5,2::int),
('si-S150002213',6,5::int),
('si-S150002216',1,5::int),
('si-S150002216',2,4::int),
('si-S150002216',3,0::int),
('si-S150002216',4,5::int),
('si-S150002216',5,5::int),
('si-S150002216',6,4::int),
('si-S150002221',1,0::int),
('si-S150002221',2,0::int),
('si-S150002221',3,0::int),
('si-S150002221',4,5::int),
('si-S150002221',5,3::int),
('si-S150002221',6,4::int),
('si-S150002225',1,5::int),
('si-S150002225',2,0::int),
('si-S150002225',3,4::int),
('si-S150002225',4,4::int),
('si-S150002225',5,4::int),
('si-S150002225',6,0::int),
('si-S150002231',1,6::int),
('si-S150002231',2,5::int),
('si-S150002231',3,3::int),
('si-S150002231',4,2::int),
('si-S150002231',5,5::int),
('si-S150002231',6,5::int),
('si-S150002239',1,0::int),
('si-S150002239',2,4::int),
('si-S150002239',3,4::int),
('si-S150002239',4,4::int),
('si-S150002239',5,3::int),
('si-S150002239',6,5::int),
('si-S150002240',1,2::int),
('si-S150002240',2,0::int),
('si-S150002240',3,0::int),
('si-S150002240',4,0::int),
('si-S150002240',5,3::int),
('si-S150002240',6,4::int),
('si-S150002244',1,7::int),
('si-S150002244',2,4::int),
('si-S150002244',3,9::int),
('si-S150002244',4,13::int),
('si-S150002244',5,12::int),
('si-S150002244',6,7::int),
('si-S150002303',1,0::int),
('si-S150002303',2,4::int),
('si-S150002303',3,2::int),
('si-S150002303',4,4::int),
('si-S150002303',5,3::int),
('si-S150002303',6,4::int),
('si-S150002311',1,3::int),
('si-S150002311',2,0::int),
('si-S150002311',3,6::int),
('si-S150002311',4,5::int),
('si-S150002311',5,3::int),
('si-S150002311',6,7::int),
('si-S150002312',1,8::int),
('si-S150002312',2,6::int),
('si-S150002312',3,9::int),
('si-S150002312',4,8::int),
('si-S150002312',5,11::int),
('si-S150002312',6,3::int),
('si-S150002318',1,0::int),
('si-S150002318',2,0::int),
('si-S150002318',3,0::int),
('si-S150002318',4,0::int),
('si-S150002318',5,0::int),
('si-S150002318',6,2::int),
('si-S150006027',1,0::int),
('si-S150006027',2,0::int),
('si-S150006027',3,0::int),
('si-S150006027',4,3::int),
('si-S150006027',5,0::int),
('si-S150006027',6,2::int),
('si-S150002331',1,0::int),
('si-S150002331',2,0::int),
('si-S150002331',3,3::int),
('si-S150002331',4,5::int),
('si-S150002331',5,2::int),
('si-S150002331',6,3::int),
('si-S150002337',1,4::int),
('si-S150002337',2,8::int),
('si-S150002337',3,4::int),
('si-S150002337',4,4::int),
('si-S150002337',5,12::int),
('si-S150002337',6,9::int),
('si-S150002338',1,3::int),
('si-S150002338',2,3::int),
('si-S150002338',3,6::int),
('si-S150002338',4,6::int),
('si-S150002338',5,7::int),
('si-S150002338',6,5::int),
('si-S150002341',1,7::int),
('si-S150002341',2,4::int),
('si-S150002341',3,4::int),
('si-S150002341',4,13::int),
('si-S150002341',5,4::int),
('si-S150002341',6,13::int),
('si-S150002342',1,10::int),
('si-S150002342',2,10::int),
('si-S150002342',3,10::int),
('si-S150002342',4,11::int),
('si-S150002342',5,12::int),
('si-S150002342',6,3::int),
('si-S150002343',1,10::int),
('si-S150002343',2,3::int),
('si-S150002343',3,5::int),
('si-S150002343',4,10::int),
('si-S150002343',5,12::int),
('si-S150002343',6,9::int),
('si-S150002362',1,8::int),
('si-S150002362',2,8::int),
('si-S150002362',3,2::int),
('si-S150002362',4,9::int),
('si-S150002362',5,5::int),
('si-S150002362',6,7::int),
('si-S150002368',1,0::int),
('si-S150002368',2,0::int),
('si-S150002368',3,4::int),
('si-S150002368',4,0::int),
('si-S150002368',5,0::int),
('si-S150002368',6,2::int),
('si-S150002377',1,5::int),
('si-S150002377',2,3::int),
('si-S150002377',3,2::int),
('si-S150002377',4,3::int),
('si-S150002377',5,7::int),
('si-S150002377',6,7::int),
('si-S150002379',1,0::int),
('si-S150002379',2,0::int),
('si-S150002379',3,0::int),
('si-S150002379',4,3::int),
('si-S150002379',5,3::int),
('si-S150002379',6,4::int),
('si-S150002387',1,0::int),
('si-S150002387',2,0::int),
('si-S150002387',3,0::int),
('si-S150002387',4,4::int),
('si-S150002387',5,3::int),
('si-S150002387',6,2::int),
('si-S150002494',1,0::int),
('si-S150002494',2,3::int),
('si-S150002494',3,4::int),
('si-S150002494',4,3::int),
('si-S150002494',5,2::int),
('si-S150002494',6,6::int),
('si-S150002502',1,0::int),
('si-S150002502',2,0::int),
('si-S150002502',3,4::int),
('si-S150002502',4,4::int),
('si-S150002502',5,3::int),
('si-S150002502',6,3::int),
('si-S150002522',1,0::int),
('si-S150002522',2,0::int),
('si-S150002522',3,3::int),
('si-S150002522',4,0::int),
('si-S150002522',5,1::int),
('si-S150002522',6,2::int),
('si-S150002527',1,3::int),
('si-S150002527',2,4::int),
('si-S150002527',3,4::int),
('si-S150002527',4,6::int),
('si-S150002527',5,6::int),
('si-S150002527',6,3::int),
('si-S150002533',1,3::int),
('si-S150002533',2,6::int),
('si-S150002533',3,0::int),
('si-S150002533',4,4::int),
('si-S150002533',5,4::int),
('si-S150002533',6,5::int),
('si-S150002538',1,0::int),
('si-S150002538',2,3::int),
('si-S150002538',3,5::int),
('si-S150002538',4,3::int),
('si-S150002538',5,5::int),
('si-S150002538',6,3::int),
('si-S150002543',1,0::int),
('si-S150002543',2,0::int),
('si-S150002543',3,4::int),
('si-S150002543',4,3::int),
('si-S150002543',5,4::int),
('si-S150002543',6,0::int),
('si-S150002594',1,2::int),
('si-S150002594',2,3::int),
('si-S150002594',3,6::int),
('si-S150002594',4,6::int),
('si-S150002594',5,4::int),
('si-S150002594',6,6::int),
('si-S150002597',1,0::int),
('si-S150002597',2,0::int),
('si-S150002597',3,4::int),
('si-S150002597',4,3::int),
('si-S150002597',5,5::int),
('si-S150002597',6,0::int),
('si-S150002606',1,4::int),
('si-S150002606',2,4::int),
('si-S150002606',3,0::int),
('si-S150002606',4,7::int),
('si-S150002606',5,6::int),
('si-S150002606',6,13::int),
('si-S150002610',1,0::int),
('si-S150002610',2,0::int),
('si-S150002610',3,3::int),
('si-S150002610',4,4::int),
('si-S150002610',5,8::int),
('si-S150002610',6,5::int),
('si-S150002613',1,0::int),
('si-S150002613',2,3::int),
('si-S150002613',3,0::int),
('si-S150002613',4,3::int),
('si-S150002613',5,0::int),
('si-S150002613',6,0::int),
('si-S150002615',1,3::int),
('si-S150002615',2,4::int),
('si-S150002615',3,4::int),
('si-S150002615',4,5::int),
('si-S150002615',5,8::int),
('si-S150002615',6,8::int),
('si-S150002671',1,4::int),
('si-S150002671',2,8::int),
('si-S150002671',3,2::int),
('si-S150002671',4,9::int),
('si-S150002671',5,7::int),
('si-S150002671',6,10::int),
('si-S150002677',1,3::int),
('si-S150002677',2,11::int),
('si-S150002677',3,5::int),
('si-S150002677',4,4::int),
('si-S150002677',5,7::int),
('si-S150002677',6,7::int),
('si-S150002680',1,11::int),
('si-S150002680',2,2::int),
('si-S150002680',3,6::int),
('si-S150002680',4,5::int),
('si-S150002680',5,5::int),
('si-S150002680',6,10::int),
('si-S150002683',1,5::int),
('si-S150002683',2,5::int),
('si-S150002683',3,3::int),
('si-S150002683',4,0::int),
('si-S150002683',5,4::int),
('si-S150002683',6,2::int),
('si-S150002693',1,5::int),
('si-S150002693',2,7::int),
('si-S150002693',3,12::int),
('si-S150002693',4,8::int),
('si-S150002693',5,10::int),
('si-S150002693',6,7::int),
('si-S150002697',1,0::int),
('si-S150002697',2,0::int),
('si-S150002697',3,0::int),
('si-S150002697',4,1::int),
('si-S150002697',5,4::int),
('si-S150002697',6,4::int),
('si-S150002705',1,6::int),
('si-S150002705',2,10::int),
('si-S150002705',3,6::int),
('si-S150002705',4,13::int),
('si-S150002705',5,5::int),
('si-S150002705',6,8::int),
('si-S150002710',1,0::int),
('si-S150002710',2,4::int),
('si-S150002710',3,4::int),
('si-S150002710',4,6::int),
('si-S150002710',5,6::int),
('si-S150002710',6,7::int),
('si-S150002715',1,4::int),
('si-S150002715',2,4::int),
('si-S150002715',3,7::int),
('si-S150002715',4,3::int),
('si-S150002715',5,4::int),
('si-S150002715',6,6::int),
('si-S150002780',1,0::int),
('si-S150002780',2,0::int),
('si-S150002780',3,3::int),
('si-S150002780',4,0::int),
('si-S150002780',5,4::int),
('si-S150002780',6,4::int),
('si-S150002781',1,10::int),
('si-S150002781',2,0::int),
('si-S150002781',3,9::int),
('si-S150002781',4,2::int),
('si-S150002781',5,4::int),
('si-S150002781',6,4::int),
('si-S150002789',1,0::int),
('si-S150002789',2,6::int),
('si-S150002789',3,4::int),
('si-S150002789',4,3::int),
('si-S150002789',5,3::int),
('si-S150002789',6,2::int),
('si-S150002792',1,3::int),
('si-S150002792',2,0::int),
('si-S150002792',3,3::int),
('si-S150002792',4,0::int),
('si-S150002792',5,4::int),
('si-S150002792',6,4::int),
('si-S150002800',1,0::int),
('si-S150002800',2,4::int),
('si-S150002800',3,3::int),
('si-S150002800',4,0::int),
('si-S150002800',5,7::int),
('si-S150002800',6,2::int),
('si-S150002808',1,4::int),
('si-S150002808',2,7::int),
('si-S150002808',3,7::int),
('si-S150002808',4,12::int),
('si-S150002808',5,7::int),
('si-S150002808',6,11::int),
('si-S150002811',1,6::int),
('si-S150002811',2,7::int),
('si-S150002811',3,4::int),
('si-S150002811',4,3::int),
('si-S150002811',5,10::int),
('si-S150002811',6,10::int),
('si-S150002816',1,0::int),
('si-S150002816',2,0::int),
('si-S150002816',3,0::int),
('si-S150002816',4,4::int),
('si-S150002816',5,3::int),
('si-S150002816',6,3::int),
('si-S150002817',1,0::int),
('si-S150002817',2,0::int),
('si-S150002817',3,0::int),
('si-S150002817',4,2::int),
('si-S150002817',5,0::int),
('si-S150002817',6,1::int),
('si-S150002822',1,2::int),
('si-S150002822',2,4::int),
('si-S150002822',3,0::int),
('si-S150002822',4,7::int),
('si-S150002822',5,5::int),
('si-S150002822',6,4::int),
('si-S150002827',1,5::int),
('si-S150002827',2,3::int),
('si-S150002827',3,4::int),
('si-S150002827',4,4::int),
('si-S150002827',5,6::int),
('si-S150002827',6,5::int),
('si-S150002828',1,0::int),
('si-S150002828',2,0::int),
('si-S150002828',3,0::int),
('si-S150002828',4,3::int),
('si-S150002828',5,3::int),
('si-S150002828',6,3::int),
('si-S150002834',1,4::int),
('si-S150002834',2,0::int),
('si-S150002834',3,2::int),
('si-S150002834',4,4::int),
('si-S150002834',5,5::int),
('si-S150002834',6,0::int),
('si-S150002893',1,0::int),
('si-S150002893',2,5::int),
('si-S150002893',3,0::int),
('si-S150002893',4,4::int),
('si-S150002893',5,2::int),
('si-S150002893',6,4::int),
('si-S150002906',1,0::int),
('si-S150002906',2,0::int),
('si-S150002906',3,0::int),
('si-S150002906',4,1::int),
('si-S150002906',5,4::int),
('si-S150002906',6,0::int),
('si-S150002921',1,0::int),
('si-S150002921',2,1::int),
('si-S150002921',3,0::int),
('si-S150002921',4,6::int),
('si-S150002921',5,4::int),
('si-S150002921',6,2::int),
('si-S150002924',1,3::int),
('si-S150002924',2,6::int),
('si-S150002924',3,3::int),
('si-S150002924',4,5::int),
('si-S150002924',5,4::int),
('si-S150002924',6,2::int),
('si-S150002933',1,0::int),
('si-S150002933',2,4::int),
('si-S150002933',3,5::int),
('si-S150002933',4,3::int),
('si-S150002933',5,3::int),
('si-S150002933',6,5::int),
('si-S150002936',1,0::int),
('si-S150002936',2,4::int),
('si-S150002936',3,1::int),
('si-S150002936',4,6::int),
('si-S150002936',5,5::int),
('si-S150002936',6,0::int),
('si-S150002941',1,4::int),
('si-S150002941',2,6::int),
('si-S150002941',3,8::int),
('si-S150002941',4,5::int),
('si-S150002941',5,10::int),
('si-S150002941',6,10::int),
('si-S150002945',1,5::int),
('si-S150002945',2,3::int),
('si-S150002945',3,4::int),
('si-S150002945',4,4::int),
('si-S150002945',5,0::int),
('si-S150002945',6,4::int),
('si-S150003001',1,4::int),
('si-S150003001',2,0::int),
('si-S150003001',3,3::int),
('si-S150003001',4,4::int),
('si-S150003001',5,0::int),
('si-S150003001',6,4::int),
('si-S150003006',1,9::int),
('si-S150003006',2,7::int),
('si-S150003006',3,0::int),
('si-S150003006',4,10::int),
('si-S150003006',5,8::int),
('si-S150003006',6,12::int),
('si-S150003007',1,3::int),
('si-S150003007',2,4::int),
('si-S150003007',3,3::int),
('si-S150003007',4,5::int),
('si-S150003007',5,0::int),
('si-S150003007',6,5::int),
('si-S150003043',1,5::int),
('si-S150003043',2,3::int),
('si-S150003043',3,0::int),
('si-S150003043',4,6::int),
('si-S150003043',5,4::int),
('si-S150003043',6,5::int),
('si-S150003048',1,5::int),
('si-S150003048',2,8::int),
('si-S150003048',3,7::int),
('si-S150003048',4,8::int),
('si-S150003048',5,11::int),
('si-S150003048',6,11::int),
('si-S150003055',1,0::int),
('si-S150003055',2,4::int),
('si-S150003055',3,4::int),
('si-S150003055',4,2::int),
('si-S150003055',5,5::int),
('si-S150003055',6,5::int),
('si-S150003061',1,0::int),
('si-S150003061',2,2::int),
('si-S150003061',3,0::int),
('si-S150003061',4,0::int),
('si-S150003061',5,0::int),
('si-S150003061',6,0::int),
('si-S150003065',1,0::int),
('si-S150003065',2,0::int),
('si-S150003065',3,2::int),
('si-S150003065',4,0::int),
('si-S150003065',5,6::int),
('si-S150003065',6,3::int),
('si-S150003081',1,4::int),
('si-S150003081',2,3::int),
('si-S150003081',3,0::int),
('si-S150003081',4,4::int),
('si-S150003081',5,3::int),
('si-S150003081',6,5::int),
('si-S150003096',1,0::int),
('si-S150003096',2,3::int),
('si-S150003096',3,0::int),
('si-S150003096',4,1::int),
('si-S150003096',5,3::int),
('si-S150003096',6,4::int),
('si-S150003100',1,0::int),
('si-S150003100',2,0::int),
('si-S150003100',3,0::int),
('si-S150003100',4,0::int),
('si-S150003100',5,0::int),
('si-S150003100',6,3::int),
('si-S150003163',1,0::int),
('si-S150003163',2,0::int),
('si-S150003163',3,0::int),
('si-S150003163',4,2::int),
('si-S150003163',5,1::int),
('si-S150003163',6,4::int),
('si-S150003166',1,6::int),
('si-S150003166',2,4::int),
('si-S150003166',3,7::int),
('si-S150003166',4,6::int),
('si-S150003166',5,7::int),
('si-S150003166',6,9::int),
('si-S150003156',1,0::int),
('si-S150003156',2,0::int),
('si-S150003156',3,1::int),
('si-S150003156',4,0::int),
('si-S150003156',5,0::int),
('si-S150003156',6,2::int),
('si-S150003170',1,0::int),
('si-S150003170',2,3::int),
('si-S150003170',3,0::int),
('si-S150003170',4,5::int),
('si-S150003170',5,5::int),
('si-S150003170',6,6::int),
('si-S150003176',1,2::int),
('si-S150003176',2,3::int),
('si-S150003176',3,5::int),
('si-S150003176',4,0::int),
('si-S150003176',5,5::int),
('si-S150003176',6,2::int),
('si-S150003180',1,3::int),
('si-S150003180',2,9::int),
('si-S150003180',3,8::int),
('si-S150003180',4,8::int),
('si-S150003180',5,13::int),
('si-S150003180',6,8::int),
('si-S150003227',1,0::int),
('si-S150003227',2,5::int),
('si-S150003227',3,4::int),
('si-S150003227',4,9::int),
('si-S150003227',5,3::int),
('si-S150003227',6,10::int),
('si-S150003209',1,0::int),
('si-S150003209',2,0::int),
('si-S150003209',3,0::int),
('si-S150003209',4,3::int),
('si-S150003209',5,0::int),
('si-S150003209',6,2::int),
('si-S150003211',1,0::int),
('si-S150003211',2,0::int),
('si-S150003211',3,0::int),
('si-S150003211',4,2::int),
('si-S150003211',5,0::int),
('si-S150003211',6,3::int),
('si-S150003216',1,0::int),
('si-S150003216',2,0::int),
('si-S150003216',3,4::int),
('si-S150003216',4,0::int),
('si-S150003216',5,3::int),
('si-S150003216',6,0::int),
('si-S150003223',1,3::int),
('si-S150003223',2,7::int),
('si-S150003223',3,2::int),
('si-S150003223',4,5::int),
('si-S150003223',5,11::int),
('si-S150003223',6,10::int),
('si-S150003225',1,0::int),
('si-S150003225',2,4::int),
('si-S150003225',3,3::int),
('si-S150003225',4,0::int),
('si-S150003225',5,0::int),
('si-S150003225',6,4::int),
('si-S150003232',1,0::int),
('si-S150003232',2,5::int),
('si-S150003232',3,0::int),
('si-S150003232',4,5::int),
('si-S150003232',5,5::int),
('si-S150003232',6,7::int),
('si-S150003238',1,3::int),
('si-S150003238',2,0::int),
('si-S150003238',3,0::int),
('si-S150003238',4,0::int),
('si-S150003238',5,0::int),
('si-S150003238',6,4::int),
('si-S150003300',1,0::int),
('si-S150003300',2,2::int),
('si-S150003300',3,3::int),
('si-S150003300',4,0::int),
('si-S150003300',5,2::int),
('si-S150003300',6,6::int),
('si-S150003303',1,0::int),
('si-S150003303',2,3::int),
('si-S150003303',3,4::int),
('si-S150003303',4,6::int),
('si-S150003303',5,6::int),
('si-S150003303',6,8::int),
('si-S150003307',1,4::int),
('si-S150003307',2,6::int),
('si-S150003307',3,3::int),
('si-S150003307',4,8::int),
('si-S150003307',5,6::int),
('si-S150003307',6,10::int),
('si-S150003311',1,0::int),
('si-S150003311',2,0::int),
('si-S150003311',3,2::int),
('si-S150003311',4,0::int),
('si-S150003311',5,3::int),
('si-S150003311',6,3::int),
('si-S150003314',1,0::int),
('si-S150003314',2,0::int),
('si-S150003314',3,0::int),
('si-S150003314',4,3::int),
('si-S150003314',5,5::int),
('si-S150003314',6,3::int),
('si-S150003326',1,0::int),
('si-S150003326',2,3::int),
('si-S150003326',3,0::int),
('si-S150003326',4,0::int),
('si-S150003326',5,4::int),
('si-S150003326',6,3::int),
('si-S150003332',1,4::int),
('si-S150003332',2,5::int),
('si-S150003332',3,12::int),
('si-S150003332',4,8::int),
('si-S150003332',5,11::int),
('si-S150003332',6,13::int),
('si-S150003337',1,11::int),
('si-S150003337',2,4::int),
('si-S150003337',3,12::int),
('si-S150003337',4,8::int),
('si-S150003337',5,9::int),
('si-S150003337',6,10::int),
('si-S150003339',1,5::int),
('si-S150003339',2,3::int),
('si-S150003339',3,8::int),
('si-S150003339',4,8::int),
('si-S150003339',5,9::int),
('si-S150003339',6,14::int),
('si-S150003384',1,3::int),
('si-S150003384',2,3::int),
('si-S150003384',3,8::int),
('si-S150003384',4,4::int),
('si-S150003384',5,5::int),
('si-S150003384',6,6::int),
('si-S150003387',1,4::int),
('si-S150003387',2,4::int),
('si-S150003387',3,0::int),
('si-S150003387',4,0::int),
('si-S150003387',5,0::int),
('si-S150003387',6,3::int),
('si-S150003399',1,5::int),
('si-S150003399',2,5::int),
('si-S150003399',3,4::int),
('si-S150003399',4,8::int),
('si-S150003399',5,6::int),
('si-S150003399',6,7::int),
('si-S150003402',1,0::int),
('si-S150003402',2,0::int),
('si-S150003402',3,0::int),
('si-S150003402',4,0::int),
('si-S150003402',5,3::int),
('si-S150003402',6,2::int),
('si-S150003415',1,7::int),
('si-S150003415',2,5::int),
('si-S150003415',3,4::int),
('si-S150003415',4,8::int),
('si-S150003415',5,6::int),
('si-S150003415',6,8::int),
('si-S150003419',1,5::int),
('si-S150003419',2,7::int),
('si-S150003419',3,4::int),
('si-S150003419',4,3::int),
('si-S150003419',5,6::int),
('si-S150003419',6,0::int),
('si-S150003444',1,5::int),
('si-S150003444',2,5::int),
('si-S150003444',3,5::int),
('si-S150003444',4,9::int),
('si-S150003444',5,7::int),
('si-S150003444',6,4::int),
('si-S150003448',1,8::int),
('si-S150003448',2,2::int),
('si-S150003448',3,6::int),
('si-S150003448',4,9::int),
('si-S150003448',5,5::int),
('si-S150003448',6,5::int),
('si-S150003450',1,8::int),
('si-S150003450',2,2::int),
('si-S150003450',3,5::int),
('si-S150003450',4,7::int),
('si-S150003450',5,6::int),
('si-S150003450',6,14::int),
('si-S150003452',1,3::int),
('si-S150003452',2,0::int),
('si-S150003452',3,3::int),
('si-S150003452',4,6::int),
('si-S150003452',5,5::int),
('si-S150003452',6,3::int),
('si-S150003453',1,5::int),
('si-S150003453',2,6::int),
('si-S150003453',3,7::int),
('si-S150003453',4,5::int),
('si-S150003453',5,5::int),
('si-S150003453',6,9::int),
('si-S150003456',1,8::int),
('si-S150003456',2,5::int),
('si-S150003456',3,3::int),
('si-S150003456',4,8::int),
('si-S150003456',5,7::int),
('si-S150003456',6,11::int),
('si-S150003460',1,3::int),
('si-S150003460',2,1::int),
('si-S150003460',3,4::int),
('si-S150003460',4,1::int),
('si-S150003460',5,2::int),
('si-S150003460',6,6::int),
('si-S150003461',1,3::int),
('si-S150003461',2,6::int),
('si-S150003461',3,2::int),
('si-S150003461',4,6::int),
('si-S150003461',5,3::int),
('si-S150003461',6,11::int),
('si-S150003474',1,0::int),
('si-S150003474',2,10::int),
('si-S150003474',3,5::int),
('si-S150003474',4,9::int),
('si-S150003474',5,0::int),
('si-S150003474',6,5::int),
('si-S150003475',1,7::int),
('si-S150003475',2,8::int),
('si-S150003475',3,6::int),
('si-S150003475',4,7::int),
('si-S150003475',5,7::int),
('si-S150003475',6,8::int),
('si-S150003551',1,8::int),
('si-S150003551',2,4::int),
('si-S150003551',3,9::int),
('si-S150003551',4,8::int),
('si-S150003551',5,15::int),
('si-S150003551',6,7::int),
('si-S150003555',1,7::int),
('si-S150003555',2,6::int),
('si-S150003555',3,6::int),
('si-S150003555',4,4::int),
('si-S150003555',5,11::int),
('si-S150003555',6,6::int),
('si-S150003558',1,7::int),
('si-S150003558',2,7::int),
('si-S150003558',3,5::int),
('si-S150003558',4,7::int),
('si-S150003558',5,5::int),
('si-S150003558',6,10::int),
('si-S150003563',1,0::int),
('si-S150003563',2,4::int),
('si-S150003563',3,0::int),
('si-S150003563',4,3::int),
('si-S150003563',5,3::int),
('si-S150003563',6,5::int),
('si-S150003566',1,0::int),
('si-S150003566',2,2::int),
('si-S150003566',3,0::int),
('si-S150003566',4,4::int),
('si-S150003566',5,7::int),
('si-S150003566',6,4::int),
('si-S150003572',1,0::int),
('si-S150003572',2,0::int),
('si-S150003572',3,0::int),
('si-S150003572',4,2::int),
('si-S150003572',5,4::int),
('si-S150003572',6,3::int),
('si-S150003574',1,6::int),
('si-S150003574',2,1::int),
('si-S150003574',3,4::int),
('si-S150003574',4,5::int),
('si-S150003574',5,4::int),
('si-S150003574',6,3::int),
('si-S150003587',1,0::int),
('si-S150003587',2,2::int),
('si-S150003587',3,9::int),
('si-S150003587',4,12::int),
('si-S150003587',5,9::int),
('si-S150003587',6,11::int),
('si-S150003599',1,0::int),
('si-S150003599',2,4::int),
('si-S150003599',3,2::int),
('si-S150003599',4,4::int),
('si-S150003599',5,6::int),
('si-S150003599',6,4::int),
('si-S150003603',1,8::int),
('si-S150003603',2,5::int),
('si-S150003603',3,10::int),
('si-S150003603',4,7::int),
('si-S150003603',5,8::int),
('si-S150003603',6,8::int),
('si-S150003607',1,0::int),
('si-S150003607',2,4::int),
('si-S150003607',3,3::int),
('si-S150003607',4,7::int),
('si-S150003607',5,6::int),
('si-S150003607',6,6::int),
('si-S150003613',1,4::int),
('si-S150003613',2,5::int),
('si-S150003613',3,9::int),
('si-S150003613',4,11::int),
('si-S150003613',5,16::int),
('si-S150003613',6,7::int),
('si-S150003614',1,0::int),
('si-S150003614',2,2::int),
('si-S150003614',3,3::int),
('si-S150003614',4,0::int),
('si-S150003614',5,2::int),
('si-S150003614',6,4::int),
('si-S150003620',1,9::int),
('si-S150003620',2,5::int),
('si-S150003620',3,7::int),
('si-S150003620',4,12::int),
('si-S150003620',5,2::int),
('si-S150003620',6,6::int),
('si-S150003628',1,7::int),
('si-S150003628',2,7::int),
('si-S150003628',3,13::int),
('si-S150003628',4,11::int),
('si-S150003628',5,10::int),
('si-S150003628',6,7::int),
('si-S150003631',1,0::int),
('si-S150003631',2,0::int),
('si-S150003631',3,2::int),
('si-S150003631',4,5::int),
('si-S150003631',5,5::int),
('si-S150003631',6,2::int),
('si-S150003638',1,0::int),
('si-S150003638',2,3::int),
('si-S150003638',3,3::int),
('si-S150003638',4,6::int),
('si-S150003638',5,6::int),
('si-S150003638',6,7::int),
('si-S150003641',1,3::int),
('si-S150003641',2,8::int),
('si-S150003641',3,11::int),
('si-S150003641',4,8::int),
('si-S150003641',5,13::int),
('si-S150003641',6,12::int),
('si-S150003644',1,3::int),
('si-S150003644',2,8::int),
('si-S150003644',3,3::int),
('si-S150003644',4,5::int),
('si-S150003644',5,6::int),
('si-S150003644',6,7::int),
('si-S030002193',1,3::int),
('si-S030002193',2,4::int),
('si-S030002193',3,0::int),
('si-S030002193',4,7::int),
('si-S030002193',5,8::int),
('si-S030002193',6,12::int),
('si-S030002194',1,0::int),
('si-S030002194',2,2::int),
('si-S030002194',3,2::int),
('si-S030002194',4,0::int),
('si-S030002194',5,0::int),
('si-S030002194',6,0::int),
('si-S030002191',1,0::int),
('si-S030002191',2,0::int),
('si-S030002191',3,0::int),
('si-S030002191',4,2::int),
('si-S030002191',5,0::int),
('si-S030002191',6,0::int),
('si-S030000573',1,4::int),
('si-S030000573',2,10::int),
('si-S030000573',3,6::int),
('si-S030000573',4,8::int),
('si-S030000573',5,8::int),
('si-S030000573',6,7::int),
('si-S030000574',1,17::int),
('si-S030000574',2,5::int),
('si-S030000574',3,16::int),
('si-S030000574',4,5::int),
('si-S030000574',5,6::int),
('si-S030000574',6,11::int),
('si-S030000661',1,4::int),
('si-S030000661',2,8::int),
('si-S030000661',3,4::int),
('si-S030000661',4,10::int),
('si-S030000661',5,15::int),
('si-S030000661',6,10::int),
('si-S030000716',1,9::int),
('si-S030000716',2,8::int),
('si-S030000716',3,13::int),
('si-S030000716',4,7::int),
('si-S030000716',5,10::int),
('si-S030000716',6,8::int),
('si-S030000718',1,6::int),
('si-S030000718',2,2::int),
('si-S030000718',3,6::int),
('si-S030000718',4,13::int),
('si-S030000718',5,12::int),
('si-S030000718',6,10::int),
('si-S030000865',1,10::int),
('si-S030000865',2,8::int),
('si-S030000865',3,10::int),
('si-S030000865',4,9::int),
('si-S030000865',5,6::int),
('si-S030000865',6,10::int),
('si-S060000346',1,9::int),
('si-S060000346',2,9::int),
('si-S060000346',3,7::int),
('si-S060000346',4,5::int),
('si-S060000346',5,3::int),
('si-S060000346',6,5::int),
('si-S060000333',1,6::int),
('si-S060000333',2,6::int),
('si-S060000333',3,10::int),
('si-S060000333',4,7::int),
('si-S060000333',5,5::int),
('si-S060000333',6,9::int),
('si-S060000338',1,12::int),
('si-S060000338',2,9::int),
('si-S060000338',3,7::int),
('si-S060000338',4,4::int),
('si-S060000338',5,9::int),
('si-S060000338',6,10::int),
('si-S060000342',1,10::int),
('si-S060000342',2,8::int),
('si-S060000342',3,9::int),
('si-S060000342',4,8::int),
('si-S060000342',5,4::int),
('si-S060000342',6,8::int),
('si-S060000493',1,2::int),
('si-S060000493',2,1::int),
('si-S060000493',3,8::int),
('si-S060000493',4,5::int),
('si-S060000493',5,4::int),
('si-S060000493',6,4::int),
('si-S060000494',1,2::int),
('si-S060000494',2,0::int),
('si-S060000494',3,0::int),
('si-S060000494',4,2::int),
('si-S060000494',5,0::int),
('si-S060000494',6,2::int),
('si-S060000528',1,0::int),
('si-S060000528',2,2::int),
('si-S060000528',3,0::int),
('si-S060000528',4,8::int),
('si-S060000528',5,8::int),
('si-S060000528',6,5::int),
('si-S060000497',1,4::int),
('si-S060000497',2,5::int),
('si-S060000497',3,5::int),
('si-S060000497',4,9::int),
('si-S060000497',5,11::int),
('si-S060000497',6,10::int),
('si-S060001211',1,14::int),
('si-S060001211',2,10::int),
('si-S060001211',3,1::int),
('si-S060001211',4,13::int),
('si-S060001211',5,9::int),
('si-S060001211',6,8::int),
('si-S060000541',1,0::int),
('si-S060000541',2,4::int),
('si-S060000541',3,2::int),
('si-S060000541',4,6::int),
('si-S060000541',5,6::int),
('si-S060000541',6,13::int),
('si-S060000286',1,5::int),
('si-S060000286',2,7::int),
('si-S060000286',3,8::int),
('si-S060000286',4,8::int),
('si-S060000286',5,8::int),
('si-S060000286',6,4::int),
('si-S060000336',1,5::int),
('si-S060000336',2,12::int),
('si-S060000336',3,9::int),
('si-S060000336',4,11::int),
('si-S060000336',5,9::int),
('si-S060000336',6,11::int),
('si-S020001235',1,1::int),
('si-S020001235',2,7::int),
('si-S020001235',3,1::int),
('si-S020001235',4,2::int),
('si-S020001235',5,3::int),
('si-S020001235',6,2::int),
('si-S020001246',1,0::int),
('si-S020001246',2,1::int),
('si-S020001246',3,1::int),
('si-S020001246',4,0::int),
('si-S020001246',5,1::int),
('si-S020001246',6,0::int),
('si-S020001247',1,6::int),
('si-S020001247',2,3::int),
('si-S020001247',3,7::int),
('si-S020001247',4,2::int),
('si-S020001247',5,8::int),
('si-S020001247',6,1::int),
('si-S020001250',1,4::int),
('si-S020001250',2,0::int),
('si-S020001250',3,6::int),
('si-S020001250',4,2::int),
('si-S020001250',5,3::int),
('si-S020001250',6,4::int),
('si-S020001268',1,4::int),
('si-S020001268',2,2::int),
('si-S020001268',3,2::int),
('si-S020001268',4,7::int),
('si-S020001268',5,3::int),
('si-S020001268',6,9::int),
('si-S020001290',1,2::int),
('si-S020001290',2,5::int),
('si-S020001290',3,5::int),
('si-S020001290',4,9::int),
('si-S020001290',5,8::int),
('si-S020001290',6,11::int),
('si-S020000800',1,6::int),
('si-S020000800',2,3::int),
('si-S020000800',3,5::int),
('si-S020000800',4,6::int),
('si-S020000800',5,13::int),
('si-S020000800',6,5::int),
('si-S020000805',1,14::int),
('si-S020000805',2,3::int),
('si-S020000805',3,9::int),
('si-S020000805',4,3::int),
('si-S020000805',5,13::int),
('si-S020000805',6,4::int),
('si-S020000825',1,2::int),
('si-S020000825',2,3::int),
('si-S020000825',3,4::int),
('si-S020000825',4,2::int),
('si-S020000825',5,9::int),
('si-S020000825',6,2::int),
('si-S020001677',1,6::int),
('si-S020001677',2,3::int),
('si-S020001677',3,9::int),
('si-S020001677',4,7::int),
('si-S020001677',5,8::int),
('si-S020001677',6,7::int),
('si-S020001681',1,14::int),
('si-S020001681',2,4::int),
('si-S020001681',3,11::int),
('si-S020001681',4,12::int),
('si-S020001681',5,8::int),
('si-S020001681',6,10::int),
('si-S020001686',1,4::int),
('si-S020001686',2,0::int),
('si-S020001686',3,3::int),
('si-S020001686',4,8::int),
('si-S020001686',5,6::int),
('si-S020001686',6,9::int),
('si-S020001689',1,7::int),
('si-S020001689',2,6::int),
('si-S020001689',3,8::int),
('si-S020001689',4,9::int),
('si-S020001689',5,9::int),
('si-S020001689',6,10::int),
('si-S020000989',1,4::int),
('si-S020000989',2,4::int),
('si-S020000989',3,6::int),
('si-S020000989',4,11::int),
('si-S020000989',5,12::int),
('si-S020000989',6,8::int),
('si-S020001265',1,3::int),
('si-S020001265',2,5::int),
('si-S020001265',3,5::int),
('si-S020001265',4,4::int),
('si-S020001265',5,7::int),
('si-S020001265',6,10::int),
('si-S020001288',1,2::int),
('si-S020001288',2,4::int),
('si-S020001288',3,7::int),
('si-S020001288',4,6::int),
('si-S020001288',5,6::int),
('si-S020001288',6,6::int),
('si-S020001475',1,6::int),
('si-S020001475',2,3::int),
('si-S020001475',3,8::int),
('si-S020001475',4,12::int),
('si-S020001475',5,12::int),
('si-S020001475',6,12::int),
('si-S020002091',1,2::int),
('si-S020002091',2,0::int),
('si-S020002091',3,8::int),
('si-S020002091',4,9::int),
('si-S020002091',5,8::int),
('si-S020002091',6,5::int),
('si-S020001477',1,0::int),
('si-S020001477',2,4::int),
('si-S020001477',3,5::int),
('si-S020001477',4,2::int),
('si-S020001477',5,4::int),
('si-S020001477',6,6::int),
('si-S020001483',1,5::int),
('si-S020001483',2,8::int),
('si-S020001483',3,2::int),
('si-S020001483',4,10::int),
('si-S020001483',5,11::int),
('si-S020001483',6,9::int),
('si-S020001658',1,4::int),
('si-S020001658',2,7::int),
('si-S020001658',3,10::int),
('si-S020001658',4,9::int),
('si-S020001658',5,8::int),
('si-S020001658',6,9::int),
('si-S010001017',1,0::int),
('si-S010001017',2,5::int),
('si-S010001017',3,9::int),
('si-S010001017',4,8::int),
('si-S010001017',5,15::int),
('si-S010001017',6,10::int),
('si-S080000045',1,5::int),
('si-S080000045',2,2::int),
('si-S080000045',3,5::int),
('si-S080000045',4,2::int),
('si-S080000045',5,6::int),
('si-S080000045',6,5::int),
('si-S080000047',1,4::int),
('si-S080000047',2,2::int),
('si-S080000047',3,6::int),
('si-S080000047',4,6::int),
('si-S080000047',5,4::int),
('si-S080000047',6,9::int),
('si-S080000049',1,4::int),
('si-S080000049',2,2::int),
('si-S080000049',3,2::int),
('si-S080000049',4,3::int),
('si-S080000049',5,4::int),
('si-S080000049',6,8::int),
('si-S080000042',1,4::int),
('si-S080000042',2,5::int),
('si-S080000042',3,13::int),
('si-S080000042',4,10::int),
('si-S080000042',5,11::int),
('si-S080000042',6,12::int),
('si-S080000052',1,3::int),
('si-S080000052',2,7::int),
('si-S080000052',3,3::int),
('si-S080000052',4,7::int),
('si-S080000052',5,5::int),
('si-S080000052',6,10::int),
('si-S080000056',1,6::int),
('si-S080000056',2,8::int),
('si-S080000056',3,7::int),
('si-S080000056',4,7::int),
('si-S080000056',5,12::int),
('si-S080000056',6,12::int),
('si-S070000221',1,5::int),
('si-S070000221',2,0::int),
('si-S070000221',3,3::int),
('si-S070000221',4,4::int),
('si-S070000221',5,3::int),
('si-S070000221',6,6::int),
('si-S070000392',1,3::int),
('si-S070000392',2,8::int),
('si-S070000392',3,8::int),
('si-S070000392',4,4::int),
('si-S070000392',5,13::int),
('si-S070000392',6,6::int),
('si-S070000170',1,6::int),
('si-S070000170',2,9::int),
('si-S070000170',3,9::int),
('si-S070000170',4,8::int),
('si-S070000170',5,12::int),
('si-S070000170',6,16::int),
('si-S070000173',1,0::int),
('si-S070000173',2,4::int),
('si-S070000173',3,0::int),
('si-S070000173',4,5::int),
('si-S070000173',5,0::int),
('si-S070000173',6,5::int),
('si-S070000181',1,4::int),
('si-S070000181',2,7::int),
('si-S070000181',3,2::int),
('si-S070000181',4,4::int),
('si-S070000181',5,2::int),
('si-S070000181',6,4::int),
('si-S070000183',1,7::int),
('si-S070000183',2,7::int),
('si-S070000183',3,4::int),
('si-S070000183',4,4::int),
('si-S070000183',5,9::int),
('si-S070000183',6,5::int),
('si-S070000189',1,3::int),
('si-S070000189',2,4::int),
('si-S070000189',3,6::int),
('si-S070000189',4,8::int),
('si-S070000189',5,4::int),
('si-S070000189',6,7::int),
('si-S070000194',1,0::int),
('si-S070000194',2,4::int),
('si-S070000194',3,6::int),
('si-S070000194',4,2::int),
('si-S070000194',5,5::int),
('si-S070000194',6,6::int),
('si-S070000159',1,0::int),
('si-S070000159',2,0::int),
('si-S070000159',3,2::int),
('si-S070000159',4,0::int),
('si-S070000159',5,6::int),
('si-S070000159',6,6::int),
('si-S070000822',1,16::int),
('si-S070000822',2,6::int),
('si-S070000822',3,7::int),
('si-S070000822',4,2::int),
('si-S070000822',5,3::int),
('si-S070000822',6,3::int),
('si-S070000199',1,7::int),
('si-S070000199',2,2::int),
('si-S070000199',3,11::int),
('si-S070000199',4,9::int),
('si-S070000199',5,11::int),
('si-S070000199',6,12::int),
('si-S070000223',1,5::int),
('si-S070000223',2,5::int),
('si-S070000223',3,4::int),
('si-S070000223',4,7::int),
('si-S070000223',5,5::int),
('si-S070000223',6,6::int),
('si-S040000333',1,3::int),
('si-S040000333',2,1::int),
('si-S040000333',3,0::int),
('si-S040000333',4,5::int),
('si-S040000333',5,1::int),
('si-S040000333',6,7::int),
('si-S040000338',1,3::int),
('si-S040000338',2,11::int),
('si-S040000338',3,11::int),
('si-S040000338',4,7::int),
('si-S040000338',5,6::int),
('si-S040000338',6,10::int),
('si-S040000345',1,6::int),
('si-S040000345',2,10::int),
('si-S040000345',3,7::int),
('si-S040000345',4,10::int),
('si-S040000345',5,12::int),
('si-S040000345',6,7::int),
('si-S040000349',1,12::int),
('si-S040000349',2,9::int),
('si-S040000349',3,7::int),
('si-S040000349',4,10::int),
('si-S040000349',5,9::int),
('si-S040000349',6,9::int),
('si-S040000350',1,3::int),
('si-S040000350',2,3::int),
('si-S040000350',3,3::int),
('si-S040000350',4,3::int),
('si-S040000350',5,4::int),
('si-S040000350',6,0::int),
('si-S040000354',1,4::int),
('si-S040000354',2,0::int),
('si-S040000354',3,3::int),
('si-S040000354',4,3::int),
('si-S040000354',5,3::int),
('si-S040000354',6,2::int),
('si-S040000355',1,0::int),
('si-S040000355',2,0::int),
('si-S040000355',3,0::int),
('si-S040000355',4,3::int),
('si-S040000355',5,0::int),
('si-S040000355',6,0::int),
('si-S040000364',1,6::int),
('si-S040000364',2,1::int),
('si-S040000364',3,5::int),
('si-S040000364',4,7::int),
('si-S040000364',5,6::int),
('si-S040000364',6,11::int),
('si-S040000367',1,6::int),
('si-S040000367',2,5::int),
('si-S040000367',3,7::int),
('si-S040000367',4,8::int),
('si-S040000367',5,9::int),
('si-S040000367',6,13::int),
('si-S040000368',1,7::int),
('si-S040000368',2,5::int),
('si-S040000368',3,1::int),
('si-S040000368',4,0::int),
('si-S040000368',5,7::int),
('si-S040000368',6,8::int),
('si-S040000371',1,3::int),
('si-S040000371',2,4::int),
('si-S040000371',3,6::int),
('si-S040000371',4,8::int),
('si-S040000371',5,6::int),
('si-S040000371',6,4::int),
('si-S040000373',1,4::int),
('si-S040000373',2,9::int),
('si-S040000373',3,7::int),
('si-S040000373',4,6::int),
('si-S040000373',5,6::int),
('si-S040000373',6,11::int),
('si-S040000375',1,2::int),
('si-S040000375',2,0::int),
('si-S040000375',3,0::int),
('si-S040000375',4,3::int),
('si-S040000375',5,3::int),
('si-S040000375',6,0::int),
('si-S040000378',1,0::int),
('si-S040000378',2,4::int),
('si-S040000378',3,6::int),
('si-S040000378',4,5::int),
('si-S040000378',5,8::int),
('si-S040000378',6,11::int),
('si-S040001385',1,0::int),
('si-S040001385',2,1::int),
('si-S040001385',3,0::int),
('si-S040001385',4,0::int),
('si-S040001385',5,0::int),
('si-S040001385',6,1::int),
('si-S040001545',1,7::int),
('si-S040001545',2,5::int),
('si-S040001545',3,6::int),
('si-S040001545',4,7::int),
('si-S040001545',5,9::int),
('si-S040001545',6,5::int),
('si-S040000500',1,2::int),
('si-S040000500',2,3::int),
('si-S040000500',3,2::int),
('si-S040000500',4,8::int),
('si-S040000500',5,4::int),
('si-S040000500',6,5::int),
('si-S040000448',1,4::int),
('si-S040000448',2,3::int),
('si-S040000448',3,3::int),
('si-S040000448',4,5::int),
('si-S040000448',5,1::int),
('si-S040000448',6,0::int),
('si-S040000450',1,1::int),
('si-S040000450',2,0::int),
('si-S040000450',3,6::int),
('si-S040000450',4,1::int),
('si-S040000450',5,0::int),
('si-S040000450',6,4::int),
('si-S040000455',1,7::int),
('si-S040000455',2,10::int),
('si-S040000455',3,1::int),
('si-S040000455',4,6::int),
('si-S040000455',5,10::int),
('si-S040000455',6,7::int),
('si-S040000462',1,2::int),
('si-S040000462',2,2::int),
('si-S040000462',3,3::int),
('si-S040000462',4,3::int),
('si-S040000462',5,3::int),
('si-S040000462',6,5::int),
('si-S040001664',1,0::int),
('si-S040001664',2,0::int),
('si-S040001664',3,3::int),
('si-S040001664',4,4::int),
('si-S040001664',5,0::int),
('si-S040001664',6,2::int),
('si-S040001386',1,1::int),
('si-S040001386',2,0::int),
('si-S040001386',3,0::int),
('si-S040001386',4,0::int),
('si-S040001386',5,2::int),
('si-S040001386',6,0::int),
('si-S040001466',1,2::int),
('si-S040001466',2,0::int),
('si-S040001466',3,0::int),
('si-S040001466',4,0::int),
('si-S040001466',5,0::int),
('si-S040001466',6,1::int),
('si-S130000480',1,4::int),
('si-S130000480',2,4::int),
('si-S130000480',3,1::int),
('si-S130000480',4,8::int),
('si-S130000480',5,3::int),
('si-S130000480',6,7::int),
('si-S130000481',1,10::int),
('si-S130000481',2,9::int),
('si-S130000481',3,9::int),
('si-S130000481',4,6::int),
('si-S130000481',5,6::int),
('si-S130000481',6,12::int),
('si-S130000493',1,1::int),
('si-S130000493',2,3::int),
('si-S130000493',3,2::int),
('si-S130000493',4,2::int),
('si-S130000493',5,4::int),
('si-S130000493',6,3::int),
('si-S130000485',1,1::int),
('si-S130000485',2,2::int),
('si-S130000485',3,0::int),
('si-S130000485',4,0::int),
('si-S130000485',5,2::int),
('si-S130000485',6,2::int),
('si-S130000486',1,3::int),
('si-S130000486',2,0::int),
('si-S130000486',3,3::int),
('si-S130000486',4,0::int),
('si-S130000486',5,0::int),
('si-S130000486',6,4::int),
('si-S130000487',1,1::int),
('si-S130000487',2,4::int),
('si-S130000487',3,3::int),
('si-S130000487',4,5::int),
('si-S130000487',5,3::int),
('si-S130000487',6,8::int),
('si-S130000489',1,4::int),
('si-S130000489',2,0::int),
('si-S130000489',3,0::int),
('si-S130000489',4,0::int),
('si-S130000489',5,3::int),
('si-S130000489',6,5::int),
('si-S130000490',1,0::int),
('si-S130000490',2,2::int),
('si-S130000490',3,1::int),
('si-S130000490',4,2::int),
('si-S130000490',5,4::int),
('si-S130000490',6,6::int),
('si-S130000491',1,2::int),
('si-S130000491',2,8::int),
('si-S130000491',3,3::int),
('si-S130000491',4,6::int),
('si-S130000491',5,9::int),
('si-S130000491',6,21::int),
('si-S130000492',1,3::int),
('si-S130000492',2,0::int),
('si-S130000492',3,1::int),
('si-S130000492',4,0::int),
('si-S130000492',5,2::int),
('si-S130000492',6,4::int),
('si-S130000495',1,3::int),
('si-S130000495',2,1::int),
('si-S130000495',3,0::int),
('si-S130000495',4,2::int),
('si-S130000495',5,6::int),
('si-S130000495',6,7::int),
('si-S130000500',1,2::int),
('si-S130000500',2,2::int),
('si-S130000500',3,2::int),
('si-S130000500',4,2::int),
('si-S130000500',5,1::int),
('si-S130000500',6,3::int),
('si-S130000501',1,2::int),
('si-S130000501',2,5::int),
('si-S130000501',3,1::int),
('si-S130000501',4,4::int),
('si-S130000501',5,2::int),
('si-S130000501',6,5::int),
('si-S130000502',1,12::int),
('si-S130000502',2,0::int),
('si-S130000502',3,7::int),
('si-S130000502',4,5::int),
('si-S130000502',5,5::int),
('si-S130000502',6,7::int),
('si-S130000504',1,3::int),
('si-S130000504',2,4::int),
('si-S130000504',3,6::int),
('si-S130000504',4,7::int),
('si-S130000504',5,8::int),
('si-S130000504',6,8::int),
('si-S130000505',1,0::int),
('si-S130000505',2,1::int),
('si-S130000505',3,0::int),
('si-S130000505',4,2::int),
('si-S130000505',5,0::int),
('si-S130000505',6,4::int),
('si-S130000510',1,3::int),
('si-S130000510',2,3::int),
('si-S130000510',3,2::int),
('si-S130000510',4,2::int),
('si-S130000510',5,0::int),
('si-S130000510',6,6::int),
('si-S130000512',1,8::int),
('si-S130000512',2,9::int),
('si-S130000512',3,6::int),
('si-S130000512',4,4::int),
('si-S130000512',5,11::int),
('si-S130000512',6,10::int),
('si-S130000576',1,6::int),
('si-S130000576',2,6::int),
('si-S130000576',3,6::int),
('si-S130000576',4,11::int),
('si-S130000576',5,9::int),
('si-S130000576',6,10::int),
('si-S130000598',1,3::int),
('si-S130000598',2,3::int),
('si-S130000598',3,0::int),
('si-S130000598',4,3::int),
('si-S130000598',5,6::int),
('si-S130000598',6,5::int),
('si-S130000600',1,2::int),
('si-S130000600',2,3::int),
('si-S130000600',3,3::int),
('si-S130000600',4,5::int),
('si-S130000600',5,2::int),
('si-S130000600',6,0::int),
('si-S130000604',1,1::int),
('si-S130000604',2,0::int),
('si-S130000604',3,0::int),
('si-S130000604',4,1::int),
('si-S130000604',5,0::int),
('si-S130000604',6,2::int),
('si-S130000605',1,8::int),
('si-S130000605',2,8::int),
('si-S130000605',3,8::int),
('si-S130000605',4,5::int),
('si-S130000605',5,8::int),
('si-S130000605',6,4::int),
('si-S130000606',1,5::int),
('si-S130000606',2,8::int),
('si-S130000606',3,2::int),
('si-S130000606',4,4::int),
('si-S130000606',5,7::int),
('si-S130000606',6,10::int),
('si-S130000607',1,4::int),
('si-S130000607',2,0::int),
('si-S130000607',3,5::int),
('si-S130000607',4,2::int),
('si-S130000607',5,4::int),
('si-S130000607',6,6::int),
('si-S130000610',1,6::int),
('si-S130000610',2,3::int),
('si-S130000610',3,3::int),
('si-S130000610',4,8::int),
('si-S130000610',5,2::int),
('si-S130000610',6,9::int),
('si-S130000613',1,5::int),
('si-S130000613',2,7::int),
('si-S130000613',3,2::int),
('si-S130000613',4,5::int),
('si-S130000613',5,3::int),
('si-S130000613',6,8::int),
('si-S130000615',1,1::int),
('si-S130000615',2,3::int),
('si-S130000615',3,4::int),
('si-S130000615',4,5::int),
('si-S130000615',5,0::int),
('si-S130000615',6,2::int),
('si-S130000621',1,0::int),
('si-S130000621',2,4::int),
('si-S130000621',3,5::int),
('si-S130000621',4,6::int),
('si-S130000621',5,5::int),
('si-S130000621',6,6::int),
('si-S130000623',1,2::int),
('si-S130000623',2,3::int),
('si-S130000623',3,10::int),
('si-S130000623',4,4::int),
('si-S130000623',5,11::int),
('si-S130000623',6,3::int),
('si-S130000624',1,7::int),
('si-S130000624',2,11::int),
('si-S130000624',3,4::int),
('si-S130000624',4,6::int),
('si-S130000624',5,3::int),
('si-S130000624',6,7::int),
('si-S130000626',1,2::int),
('si-S130000626',2,5::int),
('si-S130000626',3,5::int),
('si-S130000626',4,10::int),
('si-S130000626',5,4::int),
('si-S130000626',6,6::int),
('si-S130000627',1,1::int),
('si-S130000627',2,6::int),
('si-S130000627',3,0::int),
('si-S130000627',4,0::int),
('si-S130000627',5,5::int),
('si-S130000627',6,5::int),
('si-S130000594',1,4::int),
('si-S130000594',2,2::int),
('si-S130000594',3,4::int),
('si-S130000594',4,3::int),
('si-S130000594',5,1::int),
('si-S130000594',6,4::int),
('si-S130000700',1,2::int),
('si-S130000700',2,3::int),
('si-S130000700',3,2::int),
('si-S130000700',4,1::int),
('si-S130000700',5,5::int),
('si-S130000700',6,3::int),
('si-S130000701',1,1::int),
('si-S130000701',2,5::int),
('si-S130000701',3,2::int),
('si-S130000701',4,2::int),
('si-S130000701',5,4::int),
('si-S130000701',6,2::int),
('si-S130000704',1,0::int),
('si-S130000704',2,1::int),
('si-S130000704',3,0::int),
('si-S130000704',4,3::int),
('si-S130000704',5,0::int),
('si-S130000704',6,0::int),
('si-S130000707',1,5::int),
('si-S130000707',2,9::int),
('si-S130000707',3,8::int),
('si-S130000707',4,11::int),
('si-S130000707',5,10::int),
('si-S130000707',6,9::int),
('si-S130000711',1,6::int),
('si-S130000711',2,5::int),
('si-S130000711',3,3::int),
('si-S130000711',4,6::int),
('si-S130000711',5,6::int),
('si-S130000711',6,2::int),
('si-S130000712',1,0::int),
('si-S130000712',2,1::int),
('si-S130000712',3,3::int),
('si-S130000712',4,0::int),
('si-S130000712',5,2::int),
('si-S130000712',6,0::int),
('si-S130000713',1,4::int),
('si-S130000713',2,3::int),
('si-S130000713',3,3::int),
('si-S130000713',4,4::int),
('si-S130000713',5,6::int),
('si-S130000713',6,14::int),
('si-S130000715',1,0::int),
('si-S130000715',2,4::int),
('si-S130000715',3,2::int),
('si-S130000715',4,4::int),
('si-S130000715',5,0::int),
('si-S130000715',6,3::int),
('si-S130000717',1,2::int),
('si-S130000717',2,0::int),
('si-S130000717',3,6::int),
('si-S130000717',4,7::int),
('si-S130000717',5,3::int),
('si-S130000717',6,2::int),
('si-S130000719',1,1::int),
('si-S130000719',2,4::int),
('si-S130000719',3,3::int),
('si-S130000719',4,7::int),
('si-S130000719',5,3::int),
('si-S130000719',6,3::int),
('si-S130000720',1,0::int),
('si-S130000720',2,0::int),
('si-S130000720',3,0::int),
('si-S130000720',4,5::int),
('si-S130000720',5,0::int),
('si-S130000720',6,0::int),
('si-S130000722',1,3::int),
('si-S130000722',2,4::int),
('si-S130000722',3,1::int),
('si-S130000722',4,4::int),
('si-S130000722',5,4::int),
('si-S130000722',6,4::int),
('si-S130000727',1,0::int),
('si-S130000727',2,0::int),
('si-S130000727',3,3::int),
('si-S130000727',4,0::int),
('si-S130000727',5,4::int),
('si-S130000727',6,5::int),
('si-S130000729',1,2::int),
('si-S130000729',2,5::int),
('si-S130000729',3,2::int),
('si-S130000729',4,7::int),
('si-S130000729',5,3::int),
('si-S130000729',6,5::int),
('si-S130000730',1,10::int),
('si-S130000730',2,1::int),
('si-S130000730',3,6::int),
('si-S130000730',4,7::int),
('si-S130000730',5,14::int),
('si-S130000730',6,13::int),
('si-S130000732',1,8::int),
('si-S130000732',2,10::int),
('si-S130000732',3,8::int),
('si-S130000732',4,6::int),
('si-S130000732',5,3::int),
('si-S130000732',6,5::int),
('si-S130000734',1,5::int),
('si-S130000734',2,7::int),
('si-S130000734',3,2::int),
('si-S130000734',4,14::int),
('si-S130000734',5,12::int),
('si-S130000734',6,9::int),
('si-S130000736',1,0::int),
('si-S130000736',2,1::int),
('si-S130000736',3,1::int),
('si-S130000736',4,3::int),
('si-S130000736',5,3::int),
('si-S130000736',6,7::int),
('si-S130000737',1,0::int),
('si-S130000737',2,1::int),
('si-S130000737',3,0::int),
('si-S130000737',4,0::int),
('si-S130000737',5,0::int),
('si-S130000737',6,1::int),
('si-S130000738',1,10::int),
('si-S130000738',2,9::int),
('si-S130000738',3,9::int),
('si-S130000738',4,13::int),
('si-S130000738',5,3::int),
('si-S130000738',6,10::int),
('si-S130000740',1,0::int),
('si-S130000740',2,3::int),
('si-S130000740',3,1::int),
('si-S130000740',4,2::int),
('si-S130000740',5,2::int),
('si-S130000740',6,5::int),
('si-S130000741',1,0::int),
('si-S130000741',2,0::int),
('si-S130000741',3,0::int),
('si-S130000741',4,4::int),
('si-S130000741',5,5::int),
('si-S130000741',6,2::int),
('si-S130000742',1,4::int),
('si-S130000742',2,0::int),
('si-S130000742',3,8::int),
('si-S130000742',4,1::int),
('si-S130000742',5,5::int),
('si-S130000742',6,1::int),
('si-S130000743',1,0::int),
('si-S130000743',2,2::int),
('si-S130000743',3,0::int),
('si-S130000743',4,0::int),
('si-S130000743',5,3::int),
('si-S130000743',6,2::int),
('si-S130000744',1,2::int),
('si-S130000744',2,4::int),
('si-S130000744',3,4::int),
('si-S130000744',4,2::int),
('si-S130000744',5,6::int),
('si-S130000744',6,1::int),
('si-S130000807',1,0::int),
('si-S130000807',2,4::int),
('si-S130000807',3,0::int),
('si-S130000807',4,2::int),
('si-S130000807',5,4::int),
('si-S130000807',6,3::int),
('si-S130000823',1,2::int),
('si-S130000823',2,2::int),
('si-S130000823',3,1::int),
('si-S130000823',4,3::int),
('si-S130000823',5,7::int),
('si-S130000823',6,3::int),
('si-S130000814',1,6::int),
('si-S130000814',2,12::int),
('si-S130000814',3,8::int),
('si-S130000814',4,9::int),
('si-S130000814',5,6::int),
('si-S130000814',6,11::int),
('si-S130000817',1,7::int),
('si-S130000817',2,4::int),
('si-S130000817',3,5::int),
('si-S130000817',4,10::int),
('si-S130000817',5,7::int),
('si-S130000817',6,9::int),
('si-S130000822',1,1::int),
('si-S130000822',2,1::int),
('si-S130000822',3,1::int),
('si-S130000822',4,2::int),
('si-S130000822',5,2::int),
('si-S130000822',6,4::int),
('si-S130000827',1,1::int),
('si-S130000827',2,1::int),
('si-S130000827',3,2::int),
('si-S130000827',4,1::int),
('si-S130000827',5,3::int),
('si-S130000827',6,2::int),
('si-S130000829',1,2::int),
('si-S130000829',2,3::int),
('si-S130000829',3,7::int),
('si-S130000829',4,6::int),
('si-S130000829',5,8::int),
('si-S130000829',6,9::int),
('si-S130000813',1,5::int),
('si-S130000813',2,2::int),
('si-S130000813',3,5::int),
('si-S130000813',4,9::int),
('si-S130000813',5,17::int),
('si-S130000813',6,6::int),
('si-S130000830',1,0::int),
('si-S130000830',2,1::int),
('si-S130000830',3,2::int),
('si-S130000830',4,6::int),
('si-S130000830',5,0::int),
('si-S130000830',6,6::int),
('si-S130000831',1,1::int),
('si-S130000831',2,5::int),
('si-S130000831',3,0::int),
('si-S130000831',4,0::int),
('si-S130000831',5,1::int),
('si-S130000831',6,2::int),
('si-S130000832',1,6::int),
('si-S130000832',2,6::int),
('si-S130000832',3,6::int),
('si-S130000832',4,8::int),
('si-S130000832',5,5::int),
('si-S130000832',6,8::int),
('si-S130000833',1,5::int),
('si-S130000833',2,2::int),
('si-S130000833',3,5::int),
('si-S130000833',4,5::int),
('si-S130000833',5,9::int),
('si-S130000833',6,8::int),
('si-S130000834',1,7::int),
('si-S130000834',2,4::int),
('si-S130000834',3,9::int),
('si-S130000834',4,10::int),
('si-S130000834',5,7::int),
('si-S130000834',6,11::int),
('si-S130000840',1,3::int),
('si-S130000840',2,5::int),
('si-S130000840',3,7::int),
('si-S130000840',4,2::int),
('si-S130000840',5,12::int),
('si-S130000840',6,7::int),
('si-S130000841',1,2::int),
('si-S130000841',2,2::int),
('si-S130000841',3,2::int),
('si-S130000841',4,2::int),
('si-S130000841',5,3::int),
('si-S130000841',6,3::int),
('si-S130000845',1,4::int),
('si-S130000845',2,5::int),
('si-S130000845',3,5::int),
('si-S130000845',4,6::int),
('si-S130000845',5,8::int),
('si-S130000845',6,8::int),
('si-S130000893',1,4::int),
('si-S130000893',2,5::int),
('si-S130000893',3,0::int),
('si-S130000893',4,5::int),
('si-S130000893',5,3::int),
('si-S130000893',6,6::int),
('si-S130000894',1,2::int),
('si-S130000894',2,7::int),
('si-S130000894',3,2::int),
('si-S130000894',4,4::int),
('si-S130000894',5,4::int),
('si-S130000894',6,4::int),
('si-S130000899',1,0::int),
('si-S130000899',2,0::int),
('si-S130000899',3,1::int),
('si-S130000899',4,1::int),
('si-S130000899',5,1::int),
('si-S130000899',6,3::int),
('si-S130000900',1,0::int),
('si-S130000900',2,1::int),
('si-S130000900',3,2::int),
('si-S130000900',4,1::int),
('si-S130000900',5,1::int),
('si-S130000900',6,1::int),
('si-S130000903',1,6::int),
('si-S130000903',2,6::int),
('si-S130000903',3,8::int),
('si-S130000903',4,11::int),
('si-S130000903',5,13::int),
('si-S130000903',6,7::int),
('si-S130000904',1,6::int),
('si-S130000904',2,5::int),
('si-S130000904',3,9::int),
('si-S130000904',4,5::int),
('si-S130000904',5,14::int),
('si-S130000904',6,10::int),
('si-S130000905',1,1::int),
('si-S130000905',2,1::int),
('si-S130000905',3,3::int),
('si-S130000905',4,2::int),
('si-S130000905',5,5::int),
('si-S130000905',6,3::int),
('si-S130000934',1,6::int),
('si-S130000934',2,6::int),
('si-S130000934',3,7::int),
('si-S130000934',4,7::int),
('si-S130000934',5,8::int),
('si-S130000934',6,12::int),
('si-S130000937',1,3::int),
('si-S130000937',2,6::int),
('si-S130000937',3,1::int),
('si-S130000937',4,6::int),
('si-S130000937',5,5::int),
('si-S130000937',6,3::int),
('si-S130000941',1,0::int),
('si-S130000941',2,4::int),
('si-S130000941',3,4::int),
('si-S130000941',4,0::int),
('si-S130000941',5,4::int),
('si-S130000941',6,0::int),
('si-S130000944',1,3::int),
('si-S130000944',2,1::int),
('si-S130000944',3,1::int),
('si-S130000944',4,6::int),
('si-S130000944',5,3::int),
('si-S130000944',6,3::int),
('si-S130000947',1,3::int),
('si-S130000947',2,0::int),
('si-S130000947',3,0::int),
('si-S130000947',4,3::int),
('si-S130000947',5,3::int),
('si-S130000947',6,2::int),
('si-S130000948',1,7::int),
('si-S130000948',2,6::int),
('si-S130000948',3,6::int),
('si-S130000948',4,8::int),
('si-S130000948',5,7::int),
('si-S130000948',6,4::int),
('si-S130000949',1,3::int),
('si-S130000949',2,5::int),
('si-S130000949',3,4::int),
('si-S130000949',4,3::int),
('si-S130000949',5,0::int),
('si-S130000949',6,6::int),
('si-S130000952',1,2::int),
('si-S130000952',2,5::int),
('si-S130000952',3,3::int),
('si-S130000952',4,7::int),
('si-S130000952',5,11::int),
('si-S130000952',6,9::int),
('si-S130000956',1,1::int),
('si-S130000956',2,1::int),
('si-S130000956',3,1::int),
('si-S130000956',4,3::int),
('si-S130000956',5,2::int),
('si-S130000956',6,2::int),
('si-S130000957',1,3::int),
('si-S130000957',2,0::int),
('si-S130000957',3,2::int),
('si-S130000957',4,2::int),
('si-S130000957',5,3::int),
('si-S130000957',6,6::int),
('si-S130000959',1,2::int),
('si-S130000959',2,0::int),
('si-S130000959',3,2::int),
('si-S130000959',4,3::int),
('si-S130000959',5,2::int),
('si-S130000959',6,1::int),
('si-S130000964',1,0::int),
('si-S130000964',2,2::int),
('si-S130000964',3,0::int),
('si-S130000964',4,2::int),
('si-S130000964',5,2::int),
('si-S130000964',6,1::int),
('si-S130000966',1,0::int),
('si-S130000966',2,7::int),
('si-S130000966',3,1::int),
('si-S130000966',4,4::int),
('si-S130000966',5,8::int),
('si-S130000966',6,11::int),
('si-S130000967',1,6::int),
('si-S130000967',2,1::int),
('si-S130000967',3,3::int),
('si-S130000967',4,1::int),
('si-S130000967',5,8::int),
('si-S130000967',6,8::int),
('si-S130000968',1,2::int),
('si-S130000968',2,3::int),
('si-S130000968',3,3::int),
('si-S130000968',4,3::int),
('si-S130000968',5,2::int),
('si-S130000968',6,5::int),
('si-S130001009',1,1::int),
('si-S130001009',2,4::int),
('si-S130001009',3,4::int),
('si-S130001009',4,1::int),
('si-S130001009',5,3::int),
('si-S130001009',6,6::int),
('si-S130001010',1,3::int),
('si-S130001010',2,5::int),
('si-S130001010',3,2::int),
('si-S130001010',4,1::int),
('si-S130001010',5,3::int),
('si-S130001010',6,1::int),
('si-S130001013',1,3::int),
('si-S130001013',2,1::int),
('si-S130001013',3,4::int),
('si-S130001013',4,6::int),
('si-S130001013',5,2::int),
('si-S130001013',6,4::int),
('si-S130001014',1,2::int),
('si-S130001014',2,4::int),
('si-S130001014',3,7::int),
('si-S130001014',4,6::int),
('si-S130001014',5,5::int),
('si-S130001014',6,4::int),
('si-S130001015',1,3::int),
('si-S130001015',2,6::int),
('si-S130001015',3,4::int),
('si-S130001015',4,7::int),
('si-S130001015',5,6::int),
('si-S130001015',6,8::int),
('si-S130001019',1,4::int),
('si-S130001019',2,0::int),
('si-S130001019',3,0::int),
('si-S130001019',4,8::int),
('si-S130001019',5,4::int),
('si-S130001019',6,0::int),
('si-S130001020',1,1::int),
('si-S130001020',2,0::int),
('si-S130001020',3,4::int),
('si-S130001020',4,4::int),
('si-S130001020',5,4::int),
('si-S130001020',6,4::int),
('si-S130001022',1,3::int),
('si-S130001022',2,5::int),
('si-S130001022',3,4::int),
('si-S130001022',4,0::int),
('si-S130001022',5,8::int),
('si-S130001022',6,3::int),
('si-S130001024',1,6::int),
('si-S130001024',2,8::int),
('si-S130001024',3,5::int),
('si-S130001024',4,3::int),
('si-S130001024',5,4::int),
('si-S130001024',6,7::int),
('si-S130001025',1,7::int),
('si-S130001025',2,4::int),
('si-S130001025',3,5::int),
('si-S130001025',4,8::int),
('si-S130001025',5,7::int),
('si-S130001025',6,5::int),
('si-S130001026',1,3::int),
('si-S130001026',2,8::int),
('si-S130001026',3,3::int),
('si-S130001026',4,6::int),
('si-S130001026',5,3::int),
('si-S130001026',6,8::int),
('si-S130001027',1,5::int),
('si-S130001027',2,8::int),
('si-S130001027',3,6::int),
('si-S130001027',4,9::int),
('si-S130001027',5,8::int),
('si-S130001027',6,6::int),
('si-S130001028',1,2::int),
('si-S130001028',2,6::int),
('si-S130001028',3,2::int),
('si-S130001028',4,6::int),
('si-S130001028',5,3::int),
('si-S130001028',6,0::int),
('si-S130001058',1,2::int),
('si-S130001058',2,7::int),
('si-S130001058',3,1::int),
('si-S130001058',4,4::int),
('si-S130001058',5,1::int),
('si-S130001058',6,5::int),
('si-S130001059',1,5::int),
('si-S130001059',2,0::int),
('si-S130001059',3,2::int),
('si-S130001059',4,5::int),
('si-S130001059',5,6::int),
('si-S130001059',6,6::int),
('si-S130001064',1,3::int),
('si-S130001064',2,8::int),
('si-S130001064',3,3::int),
('si-S130001064',4,10::int),
('si-S130001064',5,9::int),
('si-S130001064',6,8::int),
('si-S130001065',1,3::int),
('si-S130001065',2,0::int),
('si-S130001065',3,0::int),
('si-S130001065',4,4::int),
('si-S130001065',5,0::int),
('si-S130001065',6,4::int),
('si-S130001066',1,0::int),
('si-S130001066',2,8::int),
('si-S130001066',3,4::int),
('si-S130001066',4,7::int),
('si-S130001066',5,4::int),
('si-S130001066',6,9::int),
('si-S130001067',1,1::int),
('si-S130001067',2,4::int),
('si-S130001067',3,2::int),
('si-S130001067',4,7::int),
('si-S130001067',5,5::int),
('si-S130001067',6,3::int),
('si-S130001068',1,0::int),
('si-S130001068',2,4::int),
('si-S130001068',3,4::int),
('si-S130001068',4,5::int),
('si-S130001068',5,1::int),
('si-S130001068',6,4::int),
('si-S130001070',1,3::int),
('si-S130001070',2,8::int),
('si-S130001070',3,2::int),
('si-S130001070',4,9::int),
('si-S130001070',5,3::int),
('si-S130001070',6,7::int),
('si-S130001072',1,5::int),
('si-S130001072',2,7::int),
('si-S130001072',3,7::int),
('si-S130001072',4,7::int),
('si-S130001072',5,9::int),
('si-S130001072',6,10::int),
('si-S130001073',1,10::int),
('si-S130001073',2,8::int),
('si-S130001073',3,6::int),
('si-S130001073',4,5::int),
('si-S130001073',5,9::int),
('si-S130001073',6,10::int),
('si-S130001061',1,7::int),
('si-S130001061',2,7::int),
('si-S130001061',3,7::int),
('si-S130001061',4,8::int),
('si-S130001061',5,10::int),
('si-S130001061',6,17::int),
('si-S130001079',1,4::int),
('si-S130001079',2,4::int),
('si-S130001079',3,10::int),
('si-S130001079',4,6::int),
('si-S130001079',5,8::int),
('si-S130001079',6,8::int),
('si-S130001080',1,8::int),
('si-S130001080',2,5::int),
('si-S130001080',3,2::int),
('si-S130001080',4,12::int),
('si-S130001080',5,8::int),
('si-S130001080',6,6::int),
('si-S130001081',1,2::int),
('si-S130001081',2,6::int),
('si-S130001081',3,3::int),
('si-S130001081',4,3::int),
('si-S130001081',5,6::int),
('si-S130001081',6,4::int),
('si-S130001083',1,5::int),
('si-S130001083',2,5::int),
('si-S130001083',3,4::int),
('si-S130001083',4,8::int),
('si-S130001083',5,6::int),
('si-S130001083',6,8::int),
('si-S130001084',1,2::int),
('si-S130001084',2,2::int),
('si-S130001084',3,4::int),
('si-S130001084',4,2::int),
('si-S130001084',5,3::int),
('si-S130001084',6,1::int),
('si-S130001087',1,7::int),
('si-S130001087',2,8::int),
('si-S130001087',3,5::int),
('si-S130001087',4,7::int),
('si-S130001087',5,9::int),
('si-S130001087',6,4::int),
('si-S130001088',1,0::int),
('si-S130001088',2,0::int),
('si-S130001088',3,3::int),
('si-S130001088',4,7::int),
('si-S130001088',5,2::int),
('si-S130001088',6,6::int),
('si-S130001090',1,8::int),
('si-S130001090',2,6::int),
('si-S130001090',3,8::int),
('si-S130001090',4,8::int),
('si-S130001090',5,9::int),
('si-S130001090',6,8::int),
('si-S130001153',1,0::int),
('si-S130001153',2,0::int),
('si-S130001153',3,5::int),
('si-S130001153',4,3::int),
('si-S130001153',5,4::int),
('si-S130001153',6,2::int),
('si-S130001154',1,0::int),
('si-S130001154',2,3::int),
('si-S130001154',3,0::int),
('si-S130001154',4,5::int),
('si-S130001154',5,0::int),
('si-S130001154',6,3::int),
('si-S130001155',1,2::int),
('si-S130001155',2,1::int),
('si-S130001155',3,2::int),
('si-S130001155',4,2::int),
('si-S130001155',5,2::int),
('si-S130001155',6,4::int),
('si-S130001156',1,0::int),
('si-S130001156',2,3::int),
('si-S130001156',3,4::int),
('si-S130001156',4,1::int),
('si-S130001156',5,5::int),
('si-S130001156',6,3::int),
('si-S130001157',1,0::int),
('si-S130001157',2,0::int),
('si-S130001157',3,0::int),
('si-S130001157',4,1::int),
('si-S130001157',5,5::int),
('si-S130001157',6,4::int),
('si-S130001158',1,0::int),
('si-S130001158',2,2::int),
('si-S130001158',3,0::int),
('si-S130001158',4,2::int),
('si-S130001158',5,0::int),
('si-S130001158',6,3::int),
('si-S130001160',1,6::int),
('si-S130001160',2,5::int),
('si-S130001160',3,6::int),
('si-S130001160',4,8::int),
('si-S130001160',5,12::int),
('si-S130001160',6,2::int),
('si-S130001162',1,4::int),
('si-S130001162',2,0::int),
('si-S130001162',3,3::int),
('si-S130001162',4,2::int),
('si-S130001162',5,4::int),
('si-S130001162',6,4::int),
('si-S130001169',1,8::int),
('si-S130001169',2,5::int),
('si-S130001169',3,6::int),
('si-S130001169',4,7::int),
('si-S130001169',5,6::int),
('si-S130001169',6,6::int),
('si-S130001170',1,0::int),
('si-S130001170',2,1::int),
('si-S130001170',3,0::int),
('si-S130001170',4,0::int),
('si-S130001170',5,1::int),
('si-S130001170',6,2::int),
('si-S130001172',1,3::int),
('si-S130001172',2,4::int),
('si-S130001172',3,3::int),
('si-S130001172',4,7::int),
('si-S130001172',5,5::int),
('si-S130001172',6,5::int),
('si-S130001173',1,0::int),
('si-S130001173',2,4::int),
('si-S130001173',3,0::int),
('si-S130001173',4,0::int),
('si-S130001173',5,5::int),
('si-S130001173',6,4::int),
('si-S130001174',1,0::int),
('si-S130001174',2,0::int),
('si-S130001174',3,3::int),
('si-S130001174',4,1::int),
('si-S130001174',5,4::int),
('si-S130001174',6,0::int),
('si-S130001175',1,6::int),
('si-S130001175',2,6::int),
('si-S130001175',3,5::int),
('si-S130001175',4,7::int),
('si-S130001175',5,10::int),
('si-S130001175',6,12::int),
('si-S130001176',1,0::int),
('si-S130001176',2,4::int),
('si-S130001176',3,0::int),
('si-S130001176',4,2::int),
('si-S130001176',5,0::int),
('si-S130001176',6,2::int),
('si-S130001177',1,0::int),
('si-S130001177',2,0::int),
('si-S130001177',3,1::int),
('si-S130001177',4,0::int),
('si-S130001177',5,2::int),
('si-S130001177',6,2::int),
('si-S130001179',1,0::int),
('si-S130001179',2,2::int),
('si-S130001179',3,1::int),
('si-S130001179',4,2::int),
('si-S130001179',5,5::int),
('si-S130001179',6,2::int),
('si-S130001180',1,1::int),
('si-S130001180',2,4::int),
('si-S130001180',3,6::int),
('si-S130001180',4,3::int),
('si-S130001180',5,11::int),
('si-S130001180',6,8::int),
('si-S130001182',1,8::int),
('si-S130001182',2,5::int),
('si-S130001182',3,8::int),
('si-S130001182',4,7::int),
('si-S130001182',5,8::int),
('si-S130001182',6,12::int),
('si-S130001183',1,6::int),
('si-S130001183',2,3::int),
('si-S130001183',3,13::int),
('si-S130001183',4,3::int),
('si-S130001183',5,9::int),
('si-S130001183',6,9::int),
('si-S130001195',1,7::int),
('si-S130001195',2,3::int),
('si-S130001195',3,3::int),
('si-S130001195',4,9::int),
('si-S130001195',5,3::int),
('si-S130001195',6,10::int),
('si-S130001197',1,5::int),
('si-S130001197',2,3::int),
('si-S130001197',3,2::int),
('si-S130001197',4,3::int),
('si-S130001197',5,3::int),
('si-S130001197',6,6::int),
('si-S130001200',1,6::int),
('si-S130001200',2,3::int),
('si-S130001200',3,8::int),
('si-S130001200',4,8::int),
('si-S130001200',5,11::int),
('si-S130001200',6,10::int),
('si-S130001207',1,3::int),
('si-S130001207',2,7::int),
('si-S130001207',3,5::int),
('si-S130001207',4,4::int),
('si-S130001207',5,8::int),
('si-S130001207',6,5::int),
('si-S130001208',1,4::int),
('si-S130001208',2,3::int),
('si-S130001208',3,6::int),
('si-S130001208',4,10::int),
('si-S130001208',5,8::int),
('si-S130001208',6,13::int),
('si-S130001209',1,4::int),
('si-S130001209',2,1::int),
('si-S130001209',3,1::int),
('si-S130001209',4,4::int),
('si-S130001209',5,3::int),
('si-S130001209',6,3::int),
('si-S130001212',1,1::int),
('si-S130001212',2,3::int),
('si-S130001212',3,3::int),
('si-S130001212',4,5::int),
('si-S130001212',5,4::int),
('si-S130001212',6,6::int),
('si-S130001213',1,3::int),
('si-S130001213',2,2::int),
('si-S130001213',3,1::int),
('si-S130001213',4,4::int),
('si-S130001213',5,3::int),
('si-S130001213',6,5::int),
('si-S130001308',1,0::int),
('si-S130001308',2,2::int),
('si-S130001308',3,0::int),
('si-S130001308',4,5::int),
('si-S130001308',5,3::int),
('si-S130001308',6,2::int),
('si-S130001311',1,7::int),
('si-S130001311',2,5::int),
('si-S130001311',3,13::int),
('si-S130001311',4,14::int),
('si-S130001311',5,8::int),
('si-S130001311',6,7::int),
('si-S130001313',1,5::int),
('si-S130001313',2,4::int),
('si-S130001313',3,6::int),
('si-S130001313',4,10::int),
('si-S130001313',5,4::int),
('si-S130001313',6,10::int),
('si-S130001314',1,0::int),
('si-S130001314',2,0::int),
('si-S130001314',3,1::int),
('si-S130001314',4,3::int),
('si-S130001314',5,0::int),
('si-S130001314',6,0::int),
('si-S130001324',1,0::int),
('si-S130001324',2,4::int),
('si-S130001324',3,5::int),
('si-S130001324',4,5::int),
('si-S130001324',5,7::int),
('si-S130001324',6,5::int),
('si-S130001316',1,4::int),
('si-S130001316',2,3::int),
('si-S130001316',3,3::int),
('si-S130001316',4,3::int),
('si-S130001316',5,6::int),
('si-S130001316',6,1::int),
('si-S130001318',1,2::int),
('si-S130001318',2,2::int),
('si-S130001318',3,1::int),
('si-S130001318',4,5::int),
('si-S130001318',5,6::int),
('si-S130001318',6,3::int),
('si-S130001320',1,0::int),
('si-S130001320',2,2::int),
('si-S130001320',3,0::int),
('si-S130001320',4,2::int),
('si-S130001320',5,4::int),
('si-S130001320',6,0::int),
('si-S130001322',1,2::int),
('si-S130001322',2,6::int),
('si-S130001322',3,6::int),
('si-S130001322',4,6::int),
('si-S130001322',5,12::int),
('si-S130001322',6,11::int),
('si-S130001323',1,1::int),
('si-S130001323',2,0::int),
('si-S130001323',3,0::int),
('si-S130001323',4,2::int),
('si-S130001323',5,0::int),
('si-S130001323',6,1::int),
('si-S130001325',1,4::int),
('si-S130001325',2,3::int),
('si-S130001325',3,6::int),
('si-S130001325',4,6::int),
('si-S130001325',5,5::int),
('si-S130001325',6,11::int),
('si-S130001328',1,3::int),
('si-S130001328',2,4::int),
('si-S130001328',3,4::int),
('si-S130001328',4,7::int),
('si-S130001328',5,5::int),
('si-S130001328',6,8::int),
('si-S130001329',1,1::int),
('si-S130001329',2,3::int),
('si-S130001329',3,4::int),
('si-S130001329',4,2::int),
('si-S130001329',5,6::int),
('si-S130001329',6,3::int),
('si-S130001352',1,1::int),
('si-S130001352',2,3::int),
('si-S130001352',3,2::int),
('si-S130001352',4,3::int),
('si-S130001352',5,6::int),
('si-S130001352',6,6::int),
('si-S130001353',1,3::int),
('si-S130001353',2,3::int),
('si-S130001353',3,2::int),
('si-S130001353',4,5::int),
('si-S130001353',5,3::int),
('si-S130001353',6,7::int),
('si-S130001358',1,3::int),
('si-S130001358',2,4::int),
('si-S130001358',3,3::int),
('si-S130001358',4,4::int),
('si-S130001358',5,2::int),
('si-S130001358',6,8::int),
('si-S130001359',1,0::int),
('si-S130001359',2,0::int),
('si-S130001359',3,3::int),
('si-S130001359',4,0::int),
('si-S130001359',5,0::int),
('si-S130001359',6,5::int),
('si-S130001360',1,5::int),
('si-S130001360',2,4::int),
('si-S130001360',3,3::int),
('si-S130001360',4,4::int),
('si-S130001360',5,5::int),
('si-S130001360',6,4::int),
('si-S130001361',1,4::int),
('si-S130001361',2,3::int),
('si-S130001361',3,2::int),
('si-S130001361',4,3::int),
('si-S130001361',5,1::int),
('si-S130001361',6,8::int),
('si-S130001368',1,1::int),
('si-S130001368',2,4::int),
('si-S130001368',3,2::int),
('si-S130001368',4,3::int),
('si-S130001368',5,4::int),
('si-S130001368',6,2::int),
('si-S130001427',1,3::int),
('si-S130001427',2,1::int),
('si-S130001427',3,7::int),
('si-S130001427',4,7::int),
('si-S130001427',5,3::int),
('si-S130001427',6,8::int),
('si-S130001436',1,2::int),
('si-S130001436',2,3::int),
('si-S130001436',3,0::int),
('si-S130001436',4,5::int),
('si-S130001436',5,4::int),
('si-S130001436',6,5::int),
('si-S130001456',1,2::int),
('si-S130001456',2,3::int),
('si-S130001456',3,7::int),
('si-S130001456',4,7::int),
('si-S130001456',5,8::int),
('si-S130001456',6,7::int),
('si-S130001460',1,8::int),
('si-S130001460',2,5::int),
('si-S130001460',3,13::int),
('si-S130001460',4,8::int),
('si-S130001460',5,13::int),
('si-S130001460',6,5::int),
('si-S130001468',1,9::int),
('si-S130001468',2,7::int),
('si-S130001468',3,4::int),
('si-S130001468',4,8::int),
('si-S130001468',5,15::int),
('si-S130001468',6,13::int),
('si-S130001474',1,6::int),
('si-S130001474',2,8::int),
('si-S130001474',3,6::int),
('si-S130001474',4,6::int),
('si-S130001474',5,7::int),
('si-S130001474',6,8::int),
('si-S130001604',1,2::int),
('si-S130001604',2,1::int),
('si-S130001604',3,2::int),
('si-S130001604',4,4::int),
('si-S130001604',5,4::int),
('si-S130001604',6,3::int),
('si-S130001605',1,2::int),
('si-S130001605',2,6::int),
('si-S130001605',3,5::int),
('si-S130001605',4,1::int),
('si-S130001605',5,5::int),
('si-S130001605',6,4::int),
('si-S130001607',1,5::int),
('si-S130001607',2,4::int),
('si-S130001607',3,7::int),
('si-S130001607',4,7::int),
('si-S130001607',5,7::int),
('si-S130001607',6,8::int),
('si-S130001608',1,4::int),
('si-S130001608',2,0::int),
('si-S130001608',3,10::int),
('si-S130001608',4,8::int),
('si-S130001608',5,6::int),
('si-S130001608',6,10::int),
('si-S130001609',1,2::int),
('si-S130001609',2,1::int),
('si-S130001609',3,1::int),
('si-S130001609',4,1::int),
('si-S130001609',5,0::int),
('si-S130001609',6,1::int),
('si-S130001611',1,3::int),
('si-S130001611',2,10::int),
('si-S130001611',3,9::int),
('si-S130001611',4,6::int),
('si-S130001611',5,10::int),
('si-S130001611',6,6::int),
('si-S130001612',1,6::int),
('si-S130001612',2,5::int),
('si-S130001612',3,5::int),
('si-S130001612',4,6::int),
('si-S130001612',5,3::int),
('si-S130001612',6,9::int),
('si-S130001616',1,0::int),
('si-S130001616',2,3::int),
('si-S130001616',3,2::int),
('si-S130001616',4,3::int),
('si-S130001616',5,0::int),
('si-S130001616',6,4::int),
('si-S130001618',1,6::int),
('si-S130001618',2,1::int),
('si-S130001618',3,11::int),
('si-S130001618',4,5::int),
('si-S130001618',5,5::int),
('si-S130001618',6,3::int),
('si-S130001620',1,4::int),
('si-S130001620',2,3::int),
('si-S130001620',3,1::int),
('si-S130001620',4,2::int),
('si-S130001620',5,4::int),
('si-S130001620',6,6::int),
('si-S130001622',1,6::int),
('si-S130001622',2,6::int),
('si-S130001622',3,3::int),
('si-S130001622',4,5::int),
('si-S130001622',5,3::int),
('si-S130001622',6,4::int),
('si-S130001623',1,6::int),
('si-S130001623',2,2::int),
('si-S130001623',3,1::int),
('si-S130001623',4,3::int),
('si-S130001623',5,6::int),
('si-S130001623',6,2::int),
('si-S130001624',1,6::int),
('si-S130001624',2,3::int),
('si-S130001624',3,4::int),
('si-S130001624',4,9::int),
('si-S130001624',5,8::int),
('si-S130001624',6,11::int),
('si-S130001629',1,0::int),
('si-S130001629',2,0::int),
('si-S130001629',3,0::int),
('si-S130001629',4,0::int),
('si-S130001629',5,3::int),
('si-S130001629',6,4::int),
('si-S130001630',1,4::int),
('si-S130001630',2,1::int),
('si-S130001630',3,3::int),
('si-S130001630',4,2::int),
('si-S130001630',5,1::int),
('si-S130001630',6,4::int),
('si-S130001632',1,4::int),
('si-S130001632',2,6::int),
('si-S130001632',3,3::int),
('si-S130001632',4,4::int),
('si-S130001632',5,3::int),
('si-S130001632',6,6::int),
('si-S130001636',1,1::int),
('si-S130001636',2,3::int),
('si-S130001636',3,6::int),
('si-S130001636',4,8::int),
('si-S130001636',5,7::int),
('si-S130001636',6,6::int),
('si-S130001637',1,4::int),
('si-S130001637',2,5::int),
('si-S130001637',3,0::int),
('si-S130001637',4,5::int),
('si-S130001637',5,5::int),
('si-S130001637',6,5::int),
('si-S130001638',1,0::int),
('si-S130001638',2,3::int),
('si-S130001638',3,0::int),
('si-S130001638',4,0::int),
('si-S130001638',5,4::int),
('si-S130001638',6,4::int),
('si-S130001639',1,6::int),
('si-S130001639',2,8::int),
('si-S130001639',3,3::int),
('si-S130001639',4,7::int),
('si-S130001639',5,9::int),
('si-S130001639',6,8::int),
('si-S130001645',1,4::int),
('si-S130001645',2,5::int),
('si-S130001645',3,1::int),
('si-S130001645',4,7::int),
('si-S130001645',5,5::int),
('si-S130001645',6,12::int),
('si-S130001646',1,2::int),
('si-S130001646',2,0::int),
('si-S130001646',3,4::int),
('si-S130001646',4,3::int),
('si-S130001646',5,4::int),
('si-S130001646',6,1::int),
('si-S130001647',1,6::int),
('si-S130001647',2,5::int),
('si-S130001647',3,5::int),
('si-S130001647',4,7::int),
('si-S130001647',5,9::int),
('si-S130001647',6,5::int),
('si-S130001721',1,4::int),
('si-S130001721',2,2::int),
('si-S130001721',3,2::int),
('si-S130001721',4,3::int),
('si-S130001721',5,3::int),
('si-S130001721',6,2::int),
('si-S130001722',1,4::int),
('si-S130001722',2,6::int),
('si-S130001722',3,7::int),
('si-S130001722',4,12::int),
('si-S130001722',5,6::int),
('si-S130001722',6,7::int),
('si-S130001723',1,5::int),
('si-S130001723',2,3::int),
('si-S130001723',3,5::int),
('si-S130001723',4,4::int),
('si-S130001723',5,4::int),
('si-S130001723',6,6::int),
('si-S130001727',1,0::int),
('si-S130001727',2,0::int),
('si-S130001727',3,1::int),
('si-S130001727',4,1::int),
('si-S130001727',5,0::int),
('si-S130001727',6,1::int),
('si-S130001728',1,3::int),
('si-S130001728',2,1::int),
('si-S130001728',3,0::int),
('si-S130001728',4,3::int),
('si-S130001728',5,2::int),
('si-S130001728',6,3::int),
('si-S130001730',1,4::int),
('si-S130001730',2,1::int),
('si-S130001730',3,6::int),
('si-S130001730',4,4::int),
('si-S130001730',5,3::int),
('si-S130001730',6,3::int),
('si-S130001731',1,2::int),
('si-S130001731',2,3::int),
('si-S130001731',3,3::int),
('si-S130001731',4,5::int),
('si-S130001731',5,3::int),
('si-S130001731',6,6::int),
('si-S130001734',1,3::int),
('si-S130001734',2,5::int),
('si-S130001734',3,8::int),
('si-S130001734',4,10::int),
('si-S130001734',5,5::int),
('si-S130001734',6,9::int),
('si-S130001737',1,2::int),
('si-S130001737',2,0::int),
('si-S130001737',3,1::int),
('si-S130001737',4,3::int),
('si-S130001737',5,2::int),
('si-S130001737',6,2::int),
('si-S170000292',1,5::int),
('si-S170000292',2,6::int),
('si-S170000292',3,7::int),
('si-S170000292',4,8::int),
('si-S170000292',5,12::int),
('si-S170000292',6,4::int),
('si-S170000299',1,8::int),
('si-S170000299',2,5::int),
('si-S170000299',3,7::int),
('si-S170000299',4,11::int),
('si-S170000299',5,9::int),
('si-S170000299',6,11::int),
('si-S170000294',1,0::int),
('si-S170000294',2,0::int),
('si-S170000294',3,1::int),
('si-S170000294',4,0::int),
('si-S170000294',5,0::int),
('si-S170000294',6,0::int),
('si-S170000300',1,5::int),
('si-S170000300',2,9::int),
('si-S170000300',3,6::int),
('si-S170000300',4,17::int),
('si-S170000300',5,7::int),
('si-S170000300',6,13::int),
('si-S170000303',1,5::int),
('si-S170000303',2,9::int),
('si-S170000303',3,6::int),
('si-S170000303',4,7::int),
('si-S170000303',5,7::int),
('si-S170000303',6,9::int),
('si-S170000317',1,8::int),
('si-S170000317',2,10::int),
('si-S170000317',3,10::int),
('si-S170000317',4,6::int),
('si-S170000317',5,7::int),
('si-S170000317',6,8::int),
('si-S170000319',1,7::int),
('si-S170000319',2,9::int),
('si-S170000319',3,6::int),
('si-S170000319',4,11::int),
('si-S170000319',5,15::int),
('si-S170000319',6,6::int),
('si-S170000320',1,6::int),
('si-S170000320',2,8::int),
('si-S170000320',3,3::int),
('si-S170000320',4,5::int),
('si-S170000320',5,7::int),
('si-S170000320',6,5::int),
('si-S170000322',1,9::int),
('si-S170000322',2,6::int),
('si-S170000322',3,5::int),
('si-S170000322',4,9::int),
('si-S170000322',5,11::int),
('si-S170000322',6,8::int),
('si-S170000323',1,9::int),
('si-S170000323',2,11::int),
('si-S170000323',3,10::int),
('si-S170000323',4,8::int),
('si-S170000323',5,10::int),
('si-S170000323',6,8::int),
('si-S170000327',1,6::int),
('si-S170000327',2,8::int),
('si-S170000327',3,2::int),
('si-S170000327',4,14::int),
('si-S170000327',5,11::int),
('si-S170000327',6,17::int),
('si-S170000328',1,3::int),
('si-S170000328',2,8::int),
('si-S170000328',3,10::int),
('si-S170000328',4,11::int),
('si-S170000328',5,8::int),
('si-S170000328',6,10::int),
('si-S170000333',1,11::int),
('si-S170000333',2,5::int),
('si-S170000333',3,8::int),
('si-S170000333',4,10::int),
('si-S170000333',5,8::int),
('si-S170000333',6,13::int),
('si-S170000338',1,2::int),
('si-S170000338',2,5::int),
('si-S170000338',3,6::int),
('si-S170000338',4,5::int),
('si-S170000338',5,10::int),
('si-S170000338',6,10::int),
('si-S170000343',1,3::int),
('si-S170000343',2,5::int),
('si-S170000343',3,7::int),
('si-S170000343',4,6::int),
('si-S170000343',5,12::int),
('si-S170000343',6,6::int),
('si-S170000178',1,5::int),
('si-S170000178',2,9::int),
('si-S170000178',3,7::int),
('si-S170000178',4,8::int),
('si-S170000178',5,10::int),
('si-S170000178',6,5::int),
('si-S170000179',1,3::int),
('si-S170000179',2,8::int),
('si-S170000179',3,5::int),
('si-S170000179',4,8::int),
('si-S170000179',5,13::int),
('si-S170000179',6,9::int),
('si-S170000180',1,8::int),
('si-S170000180',2,8::int),
('si-S170000180',3,10::int),
('si-S170000180',4,12::int),
('si-S170000180',5,12::int),
('si-S170000180',6,7::int),
('si-S170000217',1,7::int),
('si-S170000217',2,8::int),
('si-S170000217',3,7::int),
('si-S170000217',4,20::int),
('si-S170000217',5,10::int),
('si-S170000217',6,8::int),
('si-S170000191',1,8::int),
('si-S170000191',2,7::int),
('si-S170000191',3,9::int),
('si-S170000191',4,9::int),
('si-S170000191',5,10::int),
('si-S170000191',6,13::int),
('si-S170000198',1,8::int),
('si-S170000198',2,12::int),
('si-S170000198',3,7::int),
('si-S170000198',4,6::int),
('si-S170000198',5,8::int),
('si-S170000198',6,3::int),
('si-S170000223',1,0::int),
('si-S170000223',2,0::int),
('si-S170000223',3,4::int),
('si-S170000223',4,0::int),
('si-S170000223',5,4::int),
('si-S170000223',6,0::int),
('si-S170000206',1,7::int),
('si-S170000206',2,3::int),
('si-S170000206',3,0::int),
('si-S170000206',4,3::int),
('si-S170000206',5,5::int),
('si-S170000206',6,4::int),
('si-S170000229',1,0::int),
('si-S170000229',2,0::int),
('si-S170000229',3,0::int),
('si-S170000229',4,1::int),
('si-S170000229',5,0::int),
('si-S170000229',6,2::int),
('si-S170000210',1,9::int),
('si-S170000210',2,7::int),
('si-S170000210',3,10::int),
('si-S170000210',4,8::int),
('si-S170000210',5,13::int),
('si-S170000210',6,10::int),
('si-S170000211',1,6::int),
('si-S170000211',2,3::int),
('si-S170000211',3,9::int),
('si-S170000211',4,9::int),
('si-S170000211',5,12::int),
('si-S170000211',6,13::int),
('si-S170000227',1,4::int),
('si-S170000227',2,4::int),
('si-S170000227',3,4::int),
('si-S170000227',4,5::int),
('si-S170000227',5,13::int),
('si-S170000227',6,1::int),
('si-S120000293',1,4::int),
('si-S120000293',2,2::int),
('si-S120000293',3,3::int),
('si-S120000293',4,1::int),
('si-S120000293',5,1::int),
('si-S120000293',6,4::int),
('si-S120000294',1,3::int),
('si-S120000294',2,7::int),
('si-S120000294',3,2::int),
('si-S120000294',4,7::int),
('si-S120000294',5,3::int),
('si-S120000294',6,9::int),
('si-S120000296',1,5::int),
('si-S120000296',2,2::int),
('si-S120000296',3,4::int),
('si-S120000296',4,15::int),
('si-S120000296',5,7::int),
('si-S120000296',6,8::int),
('si-S120000302',1,5::int),
('si-S120000302',2,7::int),
('si-S120000302',3,3::int),
('si-S120000302',4,5::int),
('si-S120000302',5,3::int),
('si-S120000302',6,5::int),
('si-S120000304',1,3::int),
('si-S120000304',2,8::int),
('si-S120000304',3,8::int),
('si-S120000304',4,6::int),
('si-S120000304',5,11::int),
('si-S120000304',6,10::int),
('si-S120000312',1,1::int),
('si-S120000312',2,2::int),
('si-S120000312',3,2::int),
('si-S120000312',4,2::int),
('si-S120000312',5,2::int),
('si-S120000312',6,5::int),
('si-S120000315',1,2::int),
('si-S120000315',2,4::int),
('si-S120000315',3,4::int),
('si-S120000315',4,5::int),
('si-S120000315',5,3::int),
('si-S120000315',6,4::int),
('si-S120000317',1,2::int),
('si-S120000317',2,4::int),
('si-S120000317',3,4::int),
('si-S120000317',4,7::int),
('si-S120000317',5,4::int),
('si-S120000317',6,6::int),
('si-S120000323',1,4::int),
('si-S120000323',2,5::int),
('si-S120000323',3,6::int),
('si-S120000323',4,9::int),
('si-S120000323',5,6::int),
('si-S120000323',6,5::int),
('si-S120000326',1,7::int),
('si-S120000326',2,11::int),
('si-S120000326',3,9::int),
('si-S120000326',4,6::int),
('si-S120000326',5,11::int),
('si-S120000326',6,7::int),
('si-S120000330',1,4::int),
('si-S120000330',2,1::int),
('si-S120000330',3,5::int),
('si-S120000330',4,3::int),
('si-S120000330',5,6::int),
('si-S120000330',6,9::int),
('si-S120000332',1,6::int),
('si-S120000332',2,11::int),
('si-S120000332',3,4::int),
('si-S120000332',4,6::int),
('si-S120000332',5,4::int),
('si-S120000332',6,3::int),
('si-S120000338',1,3::int),
('si-S120000338',2,6::int),
('si-S120000338',3,5::int),
('si-S120000338',4,7::int),
('si-S120000338',5,5::int),
('si-S120000338',6,5::int),
('si-S120000343',1,11::int),
('si-S120000343',2,4::int),
('si-S120000343',3,8::int),
('si-S120000343',4,7::int),
('si-S120000343',5,7::int),
('si-S120000343',6,19::int),
('si-S120000345',1,4::int),
('si-S120000345',2,4::int),
('si-S120000345',3,3::int),
('si-S120000345',4,4::int),
('si-S120000345',5,6::int),
('si-S120000345',6,10::int),
('si-S120000348',1,0::int),
('si-S120000348',2,3::int),
('si-S120000348',3,1::int),
('si-S120000348',4,8::int),
('si-S120000348',5,5::int),
('si-S120000348',6,6::int),
('si-S120000353',1,4::int),
('si-S120000353',2,4::int),
('si-S120000353',3,5::int),
('si-S120000353',4,4::int),
('si-S120000353',5,8::int),
('si-S120000353',6,9::int),
('si-S120000360',1,2::int),
('si-S120000360',2,3::int),
('si-S120000360',3,3::int),
('si-S120000360',4,6::int),
('si-S120000360',5,3::int),
('si-S120000360',6,8::int),
('si-S120000362',1,3::int),
('si-S120000362',2,3::int),
('si-S120000362',3,4::int),
('si-S120000362',4,0::int),
('si-S120000362',5,6::int),
('si-S120000362',6,1::int),
('si-S120000364',1,2::int),
('si-S120000364',2,2::int),
('si-S120000364',3,2::int),
('si-S120000364',4,2::int),
('si-S120000364',5,2::int),
('si-S120000364',6,7::int),
('si-S120000366',1,5::int),
('si-S120000366',2,5::int),
('si-S120000366',3,5::int),
('si-S120000366',4,3::int),
('si-S120000366',5,6::int),
('si-S120000366',6,8::int),
('si-S120000376',1,3::int),
('si-S120000376',2,3::int),
('si-S120000376',3,5::int),
('si-S120000376',4,4::int),
('si-S120000376',5,1::int),
('si-S120000376',6,3::int),
('si-S120000386',1,3::int),
('si-S120000386',2,0::int),
('si-S120000386',3,6::int),
('si-S120000386',4,3::int),
('si-S120000386',5,2::int),
('si-S120000386',6,7::int),
('si-S120000378',1,0::int),
('si-S120000378',2,0::int),
('si-S120000378',3,0::int),
('si-S120000378',4,0::int),
('si-S120000378',5,0::int),
('si-S120000378',6,3::int),
('si-S120000389',1,0::int),
('si-S120000389',2,3::int),
('si-S120000389',3,5::int),
('si-S120000389',4,4::int),
('si-S120000389',5,3::int),
('si-S120000389',6,2::int),
('si-S120000392',1,3::int),
('si-S120000392',2,6::int),
('si-S120000392',3,7::int),
('si-S120000392',4,6::int),
('si-S120000392',5,10::int),
('si-S120000392',6,7::int),
('si-S120000395',1,0::int),
('si-S120000395',2,3::int),
('si-S120000395',3,5::int),
('si-S120000395',4,2::int),
('si-S120000395',5,3::int),
('si-S120000395',6,3::int),
('si-S120000399',1,0::int),
('si-S120000399',2,2::int),
('si-S120000399',3,3::int),
('si-S120000399',4,3::int),
('si-S120000399',5,2::int),
('si-S120000399',6,6::int),
('si-S120000402',1,1::int),
('si-S120000402',2,3::int),
('si-S120000402',3,3::int),
('si-S120000402',4,5::int),
('si-S120000402',5,6::int),
('si-S120000402',6,3::int),
('si-S120000405',1,2::int),
('si-S120000405',2,2::int),
('si-S120000405',3,2::int),
('si-S120000405',4,2::int),
('si-S120000405',5,1::int),
('si-S120000405',6,4::int),
('si-S120000406',1,2::int),
('si-S120000406',2,3::int),
('si-S120000406',3,1::int),
('si-S120000406',4,4::int),
('si-S120000406',5,4::int),
('si-S120000406',6,4::int),
('si-S120000410',1,1::int),
('si-S120000410',2,0::int),
('si-S120000410',3,1::int),
('si-S120000410',4,5::int),
('si-S120000410',5,3::int),
('si-S120000410',6,3::int),
('si-S120000414',1,3::int),
('si-S120000414',2,4::int),
('si-S120000414',3,3::int),
('si-S120000414',4,5::int),
('si-S120000414',5,7::int),
('si-S120000414',6,5::int),
('si-S120000440',1,3::int),
('si-S120000440',2,2::int),
('si-S120000440',3,5::int),
('si-S120000440',4,8::int),
('si-S120000440',5,4::int),
('si-S120000440',6,5::int),
('si-S120000441',1,5::int),
('si-S120000441',2,1::int),
('si-S120000441',3,5::int),
('si-S120000441',4,2::int),
('si-S120000441',5,3::int),
('si-S120000441',6,5::int),
('si-S120000442',1,4::int),
('si-S120000442',2,6::int),
('si-S120000442',3,7::int),
('si-S120000442',4,2::int),
('si-S120000442',5,6::int),
('si-S120000442',6,9::int),
('si-S120000443',1,1::int),
('si-S120000443',2,3::int),
('si-S120000443',3,6::int),
('si-S120000443',4,6::int),
('si-S120000443',5,4::int),
('si-S120000443',6,9::int),
('si-S120000448',1,2::int),
('si-S120000448',2,3::int),
('si-S120000448',3,7::int),
('si-S120000448',4,6::int),
('si-S120000448',5,2::int),
('si-S120000448',6,9::int),
('si-S120000461',1,7::int),
('si-S120000461',2,10::int),
('si-S120000461',3,13::int),
('si-S120000461',4,10::int),
('si-S120000461',5,7::int),
('si-S120000461',6,7::int),
('si-S120000462',1,7::int),
('si-S120000462',2,11::int),
('si-S120000462',3,9::int),
('si-S120000462',4,5::int),
('si-S120000462',5,11::int),
('si-S120000462',6,5::int),
('si-S120000469',1,4::int),
('si-S120000469',2,3::int),
('si-S120000469',3,3::int),
('si-S120000469',4,7::int),
('si-S120000469',5,10::int),
('si-S120000469',6,5::int),
('si-S120000473',1,0::int),
('si-S120000473',2,2::int),
('si-S120000473',3,9::int),
('si-S120000473',4,2::int),
('si-S120000473',5,9::int),
('si-S120000473',6,9::int),
('si-S120000476',1,8::int),
('si-S120000476',2,6::int),
('si-S120000476',3,8::int),
('si-S120000476',4,9::int),
('si-S120000476',5,15::int),
('si-S120000476',6,9::int),
('si-S120000487',1,6::int),
('si-S120000487',2,8::int),
('si-S120000487',3,13::int),
('si-S120000487',4,7::int),
('si-S120000487',5,12::int),
('si-S120000487',6,5::int),
('si-S120000489',1,10::int),
('si-S120000489',2,6::int),
('si-S120000489',3,6::int),
('si-S120000489',4,9::int),
('si-S120000489',5,7::int),
('si-S120000489',6,5::int),
('si-S120000491',1,11::int),
('si-S120000491',2,11::int),
('si-S120000491',3,16::int),
('si-S120000491',4,6::int),
('si-S120000491',5,6::int),
('si-S120000491',6,6::int),
('si-S120000495',1,2::int),
('si-S120000495',2,3::int),
('si-S120000495',3,4::int),
('si-S120000495',4,6::int),
('si-S120000495',5,4::int),
('si-S120000495',6,9::int),
('si-S120000886',1,3::int),
('si-S120000886',2,2::int),
('si-S120000886',3,4::int),
('si-S120000886',4,4::int),
('si-S120000886',5,9::int),
('si-S120000886',6,7::int),
('si-S120000893',1,1::int),
('si-S120000893',2,3::int),
('si-S120000893',3,3::int),
('si-S120000893',4,10::int),
('si-S120000893',5,3::int),
('si-S120000893',6,10::int),
('si-S120000897',1,5::int),
('si-S120000897',2,5::int),
('si-S120000897',3,6::int),
('si-S120000897',4,8::int),
('si-S120000897',5,5::int),
('si-S120000897',6,10::int),
('si-S120000898',1,0::int),
('si-S120000898',2,0::int),
('si-S120000898',3,0::int),
('si-S120000898',4,0::int),
('si-S120000898',5,0::int),
('si-S120000898',6,1::int),
('si-S120000908',1,9::int),
('si-S120000908',2,8::int),
('si-S120000908',3,12::int),
('si-S120000908',4,9::int),
('si-S120000908',5,6::int),
('si-S120000908',6,9::int),
('si-S120000909',1,1::int),
('si-S120000909',2,7::int),
('si-S120000909',3,4::int),
('si-S120000909',4,7::int),
('si-S120000909',5,3::int),
('si-S120000909',6,4::int),
('si-S120000916',1,4::int),
('si-S120000916',2,9::int),
('si-S120000916',3,9::int),
('si-S120000916',4,8::int),
('si-S120000916',5,9::int),
('si-S120000916',6,12::int),
('si-S120000917',1,4::int),
('si-S120000917',2,3::int),
('si-S120000917',3,6::int),
('si-S120000917',4,10::int),
('si-S120000917',5,3::int),
('si-S120000917',6,4::int),
('si-S120000918',1,6::int),
('si-S120000918',2,4::int),
('si-S120000918',3,5::int),
('si-S120000918',4,6::int),
('si-S120000918',5,11::int),
('si-S120000918',6,8::int),
('si-S120000921',1,5::int),
('si-S120000921',2,4::int),
('si-S120000921',3,5::int),
('si-S120000921',4,7::int),
('si-S120000921',5,5::int),
('si-S120000921',6,8::int),
('si-S120000922',1,6::int),
('si-S120000922',2,5::int),
('si-S120000922',3,3::int),
('si-S120000922',4,2::int),
('si-S120000922',5,8::int),
('si-S120000922',6,3::int),
('si-S120000924',1,7::int),
('si-S120000924',2,10::int),
('si-S120000924',3,12::int),
('si-S120000924',4,8::int),
('si-S120000924',5,6::int),
('si-S120000924',6,5::int),
('si-S120000927',1,8::int),
('si-S120000927',2,3::int),
('si-S120000927',3,3::int),
('si-S120000927',4,14::int),
('si-S120000927',5,10::int),
('si-S120000927',6,10::int),
('si-S120001067',1,3::int),
('si-S120001067',2,2::int),
('si-S120001067',3,1::int),
('si-S120001067',4,5::int),
('si-S120001067',5,4::int),
('si-S120001067',6,13::int),
('si-S120001072',1,0::int),
('si-S120001072',2,3::int),
('si-S120001072',3,5::int),
('si-S120001072',4,0::int),
('si-S120001072',5,3::int),
('si-S120001072',6,1::int),
('si-S120001078',1,7::int),
('si-S120001078',2,3::int),
('si-S120001078',3,4::int),
('si-S120001078',4,2::int),
('si-S120001078',5,1::int),
('si-S120001078',6,2::int),
('si-S120001084',1,5::int),
('si-S120001084',2,0::int),
('si-S120001084',3,6::int),
('si-S120001084',4,6::int),
('si-S120001084',5,2::int),
('si-S120001084',6,3::int),
('si-S120002594',1,6::int),
('si-S120002594',2,4::int),
('si-S120002594',3,7::int),
('si-S120002594',4,2::int),
('si-S120002594',5,1::int),
('si-S120002594',6,4::int),
('si-S120001090',1,3::int),
('si-S120001090',2,0::int),
('si-S120001090',3,2::int),
('si-S120001090',4,2::int),
('si-S120001090',5,4::int),
('si-S120001090',6,7::int),
('si-S120001091',1,2::int),
('si-S120001091',2,4::int),
('si-S120001091',3,2::int),
('si-S120001091',4,5::int),
('si-S120001091',5,6::int),
('si-S120001091',6,6::int),
('si-S120001096',1,0::int),
('si-S120001096',2,2::int),
('si-S120001096',3,0::int),
('si-S120001096',4,1::int),
('si-S120001096',5,3::int),
('si-S120001096',6,2::int),
('si-S120001089',1,1::int),
('si-S120001089',2,0::int),
('si-S120001089',3,5::int),
('si-S120001089',4,1::int),
('si-S120001089',5,3::int),
('si-S120001089',6,0::int),
('si-S120001098',1,5::int),
('si-S120001098',2,4::int),
('si-S120001098',3,2::int),
('si-S120001098',4,5::int),
('si-S120001098',5,10::int),
('si-S120001098',6,12::int),
('si-S120001100',1,5::int),
('si-S120001100',2,6::int),
('si-S120001100',3,6::int),
('si-S120001100',4,7::int),
('si-S120001100',5,6::int),
('si-S120001100',6,9::int),
('si-S120001102',1,3::int),
('si-S120001102',2,1::int),
('si-S120001102',3,4::int),
('si-S120001102',4,2::int),
('si-S120001102',5,5::int),
('si-S120001102',6,4::int),
('si-S120001106',1,4::int),
('si-S120001106',2,5::int),
('si-S120001106',3,2::int),
('si-S120001106',4,3::int),
('si-S120001106',5,4::int),
('si-S120001106',6,4::int),
('si-S120001107',1,1::int),
('si-S120001107',2,5::int),
('si-S120001107',3,0::int),
('si-S120001107',4,3::int),
('si-S120001107',5,6::int),
('si-S120001107',6,6::int),
('si-S120001110',1,3::int),
('si-S120001110',2,2::int),
('si-S120001110',3,11::int),
('si-S120001110',4,3::int),
('si-S120001110',5,4::int),
('si-S120001110',6,6::int),
('si-S120001112',1,9::int),
('si-S120001112',2,7::int),
('si-S120001112',3,8::int),
('si-S120001112',4,8::int),
('si-S120001112',5,13::int),
('si-S120001112',6,6::int),
('si-S120001113',1,0::int),
('si-S120001113',2,3::int),
('si-S120001113',3,1::int),
('si-S120001113',4,3::int),
('si-S120001113',5,6::int),
('si-S120001113',6,7::int),
('si-S120001115',1,0::int),
('si-S120001115',2,0::int),
('si-S120001115',3,0::int),
('si-S120001115',4,2::int),
('si-S120001115',5,0::int),
('si-S120001115',6,3::int),
('si-S120001116',1,7::int),
('si-S120001116',2,3::int),
('si-S120001116',3,5::int),
('si-S120001116',4,7::int),
('si-S120001116',5,8::int),
('si-S120001116',6,10::int),
('si-S120001117',1,3::int),
('si-S120001117',2,1::int),
('si-S120001117',3,1::int),
('si-S120001117',4,6::int),
('si-S120001117',5,2::int),
('si-S120001117',6,5::int),
('si-S120001118',1,6::int),
('si-S120001118',2,6::int),
('si-S120001118',3,13::int),
('si-S120001118',4,9::int),
('si-S120001118',5,4::int),
('si-S120001118',6,6::int),
('si-S120001099',1,0::int),
('si-S120001099',2,0::int),
('si-S120001099',3,1::int),
('si-S120001099',4,0::int),
('si-S120001099',5,0::int),
('si-S120001099',6,1::int),
('si-S120000520',1,0::int),
('si-S120000520',2,1::int),
('si-S120000520',3,1::int),
('si-S120000520',4,4::int),
('si-S120000520',5,6::int),
('si-S120000520',6,0::int),
('si-S120000521',1,6::int),
('si-S120000521',2,6::int),
('si-S120000521',3,1::int),
('si-S120000521',4,13::int),
('si-S120000521',5,8::int),
('si-S120000521',6,5::int),
('si-S120000527',1,1::int),
('si-S120000527',2,0::int),
('si-S120000527',3,4::int),
('si-S120000527',4,4::int),
('si-S120000527',5,3::int),
('si-S120000527',6,8::int),
('si-S120000530',1,2::int),
('si-S120000530',2,4::int),
('si-S120000530',3,2::int),
('si-S120000530',4,7::int),
('si-S120000530',5,9::int),
('si-S120000530',6,4::int),
('si-S120000535',1,3::int),
('si-S120000535',2,5::int),
('si-S120000535',3,2::int),
('si-S120000535',4,2::int),
('si-S120000535',5,10::int),
('si-S120000535',6,6::int),
('si-S120000537',1,2::int),
('si-S120000537',2,6::int),
('si-S120000537',3,9::int),
('si-S120000537',4,8::int),
('si-S120000537',5,10::int),
('si-S120000537',6,16::int),
('si-S120000544',1,4::int),
('si-S120000544',2,3::int),
('si-S120000544',3,6::int),
('si-S120000544',4,5::int),
('si-S120000544',5,9::int),
('si-S120000544',6,10::int),
('si-S120000543',1,2::int),
('si-S120000543',2,2::int),
('si-S120000543',3,0::int),
('si-S120000543',4,0::int),
('si-S120000543',5,2::int),
('si-S120000543',6,3::int),
('si-S120000546',1,3::int),
('si-S120000546',2,4::int),
('si-S120000546',3,2::int),
('si-S120000546',4,4::int),
('si-S120000546',5,5::int),
('si-S120000546',6,7::int),
('si-S120000548',1,0::int),
('si-S120000548',2,1::int),
('si-S120000548',3,1::int),
('si-S120000548',4,8::int),
('si-S120000548',5,2::int),
('si-S120000548',6,4::int),
('si-S120000552',1,0::int),
('si-S120000552',2,2::int),
('si-S120000552',3,1::int),
('si-S120000552',4,2::int),
('si-S120000552',5,2::int),
('si-S120000552',6,2::int),
('si-S120000554',1,4::int),
('si-S120000554',2,1::int),
('si-S120000554',3,1::int),
('si-S120000554',4,1::int),
('si-S120000554',5,3::int),
('si-S120000554',6,3::int),
('si-S120000555',1,0::int),
('si-S120000555',2,2::int),
('si-S120000555',3,2::int),
('si-S120000555',4,3::int),
('si-S120000555',5,3::int),
('si-S120000555',6,3::int),
('si-S120000558',1,6::int),
('si-S120000558',2,4::int),
('si-S120000558',3,6::int),
('si-S120000558',4,8::int),
('si-S120000558',5,11::int),
('si-S120000558',6,10::int),
('si-S120000563',1,5::int),
('si-S120000563',2,7::int),
('si-S120000563',3,7::int),
('si-S120000563',4,10::int),
('si-S120000563',5,5::int),
('si-S120000563',6,11::int),
('si-S120000568',1,4::int),
('si-S120000568',2,4::int),
('si-S120000568',3,2::int),
('si-S120000568',4,6::int),
('si-S120000568',5,3::int),
('si-S120000568',6,10::int),
('si-S120000571',1,4::int),
('si-S120000571',2,1::int),
('si-S120000571',3,5::int),
('si-S120000571',4,2::int),
('si-S120000571',5,6::int),
('si-S120000571',6,3::int),
('si-S120000575',1,4::int),
('si-S120000575',2,2::int),
('si-S120000575',3,6::int),
('si-S120000575',4,5::int),
('si-S120000575',5,6::int),
('si-S120000575',6,9::int),
('si-S120000945',1,5::int),
('si-S120000945',2,8::int),
('si-S120000945',3,12::int),
('si-S120000945',4,15::int),
('si-S120000945',5,4::int),
('si-S120000945',6,10::int),
('si-S120000946',1,2::int),
('si-S120000946',2,2::int),
('si-S120000946',3,1::int),
('si-S120000946',4,8::int),
('si-S120000946',5,8::int),
('si-S120000946',6,8::int),
('si-S120000948',1,1::int),
('si-S120000948',2,0::int),
('si-S120000948',3,7::int),
('si-S120000948',4,8::int),
('si-S120000948',5,3::int),
('si-S120000948',6,7::int),
('si-S120000958',1,5::int),
('si-S120000958',2,9::int),
('si-S120000958',3,4::int),
('si-S120000958',4,8::int),
('si-S120000958',5,7::int),
('si-S120000958',6,16::int),
('si-S120000961',1,1::int),
('si-S120000961',2,0::int),
('si-S120000961',3,3::int),
('si-S120000961',4,6::int),
('si-S120000961',5,9::int),
('si-S120000961',6,8::int),
('si-S120000962',1,0::int),
('si-S120000962',2,0::int),
('si-S120000962',3,0::int),
('si-S120000962',4,2::int),
('si-S120000962',5,1::int),
('si-S120000962',6,0::int),
('si-S120002519',1,0::int),
('si-S120002519',2,2::int),
('si-S120002519',3,4::int),
('si-S120002519',4,1::int),
('si-S120002519',5,5::int),
('si-S120002519',6,4::int),
('si-S120000976',1,7::int),
('si-S120000976',2,12::int),
('si-S120000976',3,9::int),
('si-S120000976',4,9::int),
('si-S120000976',5,8::int),
('si-S120000976',6,10::int),
('si-S120000977',1,4::int),
('si-S120000977',2,5::int),
('si-S120000977',3,9::int),
('si-S120000977',4,4::int),
('si-S120000977',5,4::int),
('si-S120000977',6,5::int),
('si-S120000979',1,2::int),
('si-S120000979',2,4::int),
('si-S120000979',3,2::int),
('si-S120000979',4,5::int),
('si-S120000979',5,10::int),
('si-S120000979',6,4::int),
('si-S120000983',1,1::int),
('si-S120000983',2,8::int),
('si-S120000983',3,2::int),
('si-S120000983',4,4::int),
('si-S120000983',5,8::int),
('si-S120000983',6,4::int),
('si-S120000993',1,5::int),
('si-S120000993',2,11::int),
('si-S120000993',3,6::int),
('si-S120000993',4,13::int),
('si-S120000993',5,10::int),
('si-S120000993',6,9::int),
('si-S120001012',1,4::int),
('si-S120001012',2,2::int),
('si-S120001012',3,2::int),
('si-S120001012',4,7::int),
('si-S120001012',5,2::int),
('si-S120001012',6,5::int),
('si-S120001016',1,4::int),
('si-S120001016',2,2::int),
('si-S120001016',3,5::int),
('si-S120001016',4,9::int),
('si-S120001016',5,3::int),
('si-S120001016',6,14::int),
('si-S120001018',1,4::int),
('si-S120001018',2,4::int),
('si-S120001018',3,5::int),
('si-S120001018',4,5::int),
('si-S120001018',5,4::int),
('si-S120001018',6,9::int),
('si-S120001021',1,5::int),
('si-S120001021',2,5::int),
('si-S120001021',3,4::int),
('si-S120001021',4,5::int),
('si-S120001021',5,2::int),
('si-S120001021',6,8::int),
('si-S120001023',1,2::int),
('si-S120001023',2,6::int),
('si-S120001023',3,4::int),
('si-S120001023',4,2::int),
('si-S120001023',5,7::int),
('si-S120001023',6,4::int),
('si-S120001027',1,4::int),
('si-S120001027',2,8::int),
('si-S120001027',3,5::int),
('si-S120001027',4,5::int),
('si-S120001027',5,14::int),
('si-S120001027',6,15::int),
('si-S120001029',1,5::int),
('si-S120001029',2,4::int),
('si-S120001029',3,3::int),
('si-S120001029',4,1::int),
('si-S120001029',5,4::int),
('si-S120001029',6,6::int),
('si-S120001033',1,4::int),
('si-S120001033',2,2::int),
('si-S120001033',3,9::int),
('si-S120001033',4,5::int),
('si-S120001033',5,6::int),
('si-S120001033',6,9::int),
('si-S120001035',1,4::int),
('si-S120001035',2,5::int),
('si-S120001035',3,8::int),
('si-S120001035',4,8::int),
('si-S120001035',5,8::int),
('si-S120001035',6,8::int),
('si-S120001036',1,9::int),
('si-S120001036',2,7::int),
('si-S120001036',3,7::int),
('si-S120001036',4,5::int),
('si-S120001036',5,11::int),
('si-S120001036',6,4::int),
('si-S120001039',1,3::int),
('si-S120001039',2,6::int),
('si-S120001039',3,3::int),
('si-S120001039',4,6::int),
('si-S120001039',5,4::int),
('si-S120001039',6,3::int),
('si-S120001050',1,4::int),
('si-S120001050',2,4::int),
('si-S120001050',3,4::int),
('si-S120001050',4,5::int),
('si-S120001050',5,5::int),
('si-S120001050',6,9::int),
('si-S120001051',1,2::int),
('si-S120001051',2,3::int),
('si-S120001051',3,2::int),
('si-S120001051',4,4::int),
('si-S120001051',5,5::int),
('si-S120001051',6,5::int),
('si-S120000594',1,4::int),
('si-S120000594',2,18::int),
('si-S120000594',3,9::int),
('si-S120000594',4,9::int),
('si-S120000594',5,6::int),
('si-S120000594',6,7::int),
('si-S120000596',1,1::int),
('si-S120000596',2,6::int),
('si-S120000596',3,3::int),
('si-S120000596',4,6::int),
('si-S120000596',5,7::int),
('si-S120000596',6,10::int),
('si-S120000597',1,7::int),
('si-S120000597',2,8::int),
('si-S120000597',3,8::int),
('si-S120000597',4,7::int),
('si-S120000597',5,8::int),
('si-S120000597',6,6::int),
('si-S120000598',1,10::int),
('si-S120000598',2,10::int),
('si-S120000598',3,7::int),
('si-S120000598',4,9::int),
('si-S120000598',5,10::int),
('si-S120000598',6,5::int),
('si-S120000599',1,7::int),
('si-S120000599',2,7::int),
('si-S120000599',3,9::int),
('si-S120000599',4,3::int),
('si-S120000599',5,9::int),
('si-S120000599',6,13::int),
('si-S120000610',1,4::int),
('si-S120000610',2,1::int),
('si-S120000610',3,7::int),
('si-S120000610',4,2::int),
('si-S120000610',5,4::int),
('si-S120000610',6,5::int),
('si-S120000621',1,7::int),
('si-S120000621',2,6::int),
('si-S120000621',3,6::int),
('si-S120000621',4,10::int),
('si-S120000621',5,7::int),
('si-S120000621',6,7::int),
('si-S120000622',1,1::int),
('si-S120000622',2,6::int),
('si-S120000622',3,5::int),
('si-S120000622',4,7::int),
('si-S120000622',5,8::int),
('si-S120000622',6,7::int),
('si-S120000624',1,5::int),
('si-S120000624',2,4::int),
('si-S120000624',3,5::int),
('si-S120000624',4,3::int),
('si-S120000624',5,15::int),
('si-S120000624',6,8::int),
('si-S120000627',1,4::int),
('si-S120000627',2,4::int),
('si-S120000627',3,8::int),
('si-S120000627',4,11::int),
('si-S120000627',5,14::int),
('si-S120000627',6,8::int),
('si-S120000638',1,3::int),
('si-S120000638',2,12::int),
('si-S120000638',3,4::int),
('si-S120000638',4,9::int),
('si-S120000638',5,12::int),
('si-S120000638',6,14::int),
('si-S120000693',1,2::int),
('si-S120000693',2,4::int),
('si-S120000693',3,1::int),
('si-S120000693',4,2::int),
('si-S120000693',5,4::int),
('si-S120000693',6,7::int),
('si-S120000695',1,0::int),
('si-S120000695',2,3::int),
('si-S120000695',3,1::int),
('si-S120000695',4,1::int),
('si-S120000695',5,1::int),
('si-S120000695',6,4::int),
('si-S120000699',1,2::int),
('si-S120000699',2,4::int),
('si-S120000699',3,1::int),
('si-S120000699',4,5::int),
('si-S120000699',5,3::int),
('si-S120000699',6,5::int),
('si-S120000700',1,3::int),
('si-S120000700',2,3::int),
('si-S120000700',3,0::int),
('si-S120000700',4,2::int),
('si-S120000700',5,4::int),
('si-S120000700',6,0::int),
('si-S120000707',1,5::int),
('si-S120000707',2,6::int),
('si-S120000707',3,7::int),
('si-S120000707',4,6::int),
('si-S120000707',5,3::int),
('si-S120000707',6,5::int),
('si-S120000708',1,6::int),
('si-S120000708',2,7::int),
('si-S120000708',3,3::int),
('si-S120000708',4,13::int),
('si-S120000708',5,13::int),
('si-S120000708',6,11::int),
('si-S120000711',1,2::int),
('si-S120000711',2,4::int),
('si-S120000711',3,2::int),
('si-S120000711',4,5::int),
('si-S120000711',5,9::int),
('si-S120000711',6,8::int),
('si-S120000712',1,6::int),
('si-S120000712',2,3::int),
('si-S120000712',3,8::int),
('si-S120000712',4,8::int),
('si-S120000712',5,6::int),
('si-S120000712',6,9::int),
('si-S120000714',1,3::int),
('si-S120000714',2,2::int),
('si-S120000714',3,4::int),
('si-S120000714',4,7::int),
('si-S120000714',5,0::int),
('si-S120000714',6,7::int),
('si-S120000715',1,3::int),
('si-S120000715',2,1::int),
('si-S120000715',3,6::int),
('si-S120000715',4,4::int),
('si-S120000715',5,3::int),
('si-S120000715',6,3::int),
('si-S120000720',1,0::int),
('si-S120000720',2,2::int),
('si-S120000720',3,2::int),
('si-S120000720',4,4::int),
('si-S120000720',5,3::int),
('si-S120000720',6,4::int),
('si-S120000721',1,5::int),
('si-S120000721',2,1::int),
('si-S120000721',3,2::int),
('si-S120000721',4,7::int),
('si-S120000721',5,5::int),
('si-S120000721',6,4::int),
('si-S120000725',1,3::int),
('si-S120000725',2,3::int),
('si-S120000725',3,6::int),
('si-S120000725',4,8::int),
('si-S120000725',5,6::int),
('si-S120000725',6,6::int),
('si-S120000726',1,11::int),
('si-S120000726',2,12::int),
('si-S120000726',3,4::int),
('si-S120000726',4,2::int),
('si-S120000726',5,13::int),
('si-S120000726',6,5::int),
('si-S120000727',1,4::int),
('si-S120000727',2,2::int),
('si-S120000727',3,8::int),
('si-S120000727',4,1::int),
('si-S120000727',5,6::int),
('si-S120000727',6,3::int),
('si-S120000728',1,0::int),
('si-S120000728',2,2::int),
('si-S120000728',3,2::int),
('si-S120000728',4,5::int),
('si-S120000728',5,4::int),
('si-S120000728',6,1::int),
('si-S120000731',1,4::int),
('si-S120000731',2,1::int),
('si-S120000731',3,7::int),
('si-S120000731',4,4::int),
('si-S120000731',5,7::int),
('si-S120000731',6,8::int),
('si-S120000732',1,3::int),
('si-S120000732',2,2::int),
('si-S120000732',3,4::int),
('si-S120000732',4,6::int),
('si-S120000732',5,5::int),
('si-S120000732',6,9::int),
('si-S120000756',1,2::int),
('si-S120000756',2,0::int),
('si-S120000756',3,6::int),
('si-S120000756',4,8::int),
('si-S120000756',5,11::int),
('si-S120000756',6,10::int),
('si-S120000757',1,3::int),
('si-S120000757',2,5::int),
('si-S120000757',3,1::int),
('si-S120000757',4,3::int),
('si-S120000757',5,4::int),
('si-S120000757',6,8::int),
('si-S120000760',1,3::int),
('si-S120000760',2,4::int),
('si-S120000760',3,3::int),
('si-S120000760',4,9::int),
('si-S120000760',5,9::int),
('si-S120000760',6,5::int),
('si-S120000761',1,8::int),
('si-S120000761',2,6::int),
('si-S120000761',3,4::int),
('si-S120000761',4,5::int),
('si-S120000761',5,8::int),
('si-S120000761',6,8::int),
('si-S120000768',1,6::int),
('si-S120000768',2,3::int),
('si-S120000768',3,9::int),
('si-S120000768',4,8::int),
('si-S120000768',5,5::int),
('si-S120000768',6,4::int),
('si-S120000772',1,4::int),
('si-S120000772',2,7::int),
('si-S120000772',3,5::int),
('si-S120000772',4,7::int),
('si-S120000772',5,5::int),
('si-S120000772',6,8::int),
('si-S120000776',1,6::int),
('si-S120000776',2,3::int),
('si-S120000776',3,6::int),
('si-S120000776',4,3::int),
('si-S120000776',5,5::int),
('si-S120000776',6,0::int),
('si-S120000777',1,2::int),
('si-S120000777',2,9::int),
('si-S120000777',3,8::int),
('si-S120000777',4,7::int),
('si-S120000777',5,5::int),
('si-S120000777',6,6::int),
('si-S120000779',1,12::int),
('si-S120000779',2,14::int),
('si-S120000779',3,4::int),
('si-S120000779',4,10::int),
('si-S120000779',5,7::int),
('si-S120000779',6,5::int),
('si-S120000780',1,7::int),
('si-S120000780',2,5::int),
('si-S120000780',3,6::int),
('si-S120000780',4,4::int),
('si-S120000780',5,5::int),
('si-S120000780',6,4::int),
('si-S120000783',1,6::int),
('si-S120000783',2,4::int),
('si-S120000783',3,7::int),
('si-S120000783',4,5::int),
('si-S120000783',5,3::int),
('si-S120000783',6,10::int),
('si-S120000785',1,1::int),
('si-S120000785',2,0::int),
('si-S120000785',3,0::int),
('si-S120000785',4,7::int),
('si-S120000785',5,6::int),
('si-S120000785',6,7::int),
('si-S120000786',1,10::int),
('si-S120000786',2,7::int),
('si-S120000786',3,5::int),
('si-S120000786',4,8::int),
('si-S120000786',5,6::int),
('si-S120000786',6,9::int),
('si-S120000791',1,0::int),
('si-S120000791',2,3::int),
('si-S120000791',3,1::int),
('si-S120000791',4,1::int),
('si-S120000791',5,5::int),
('si-S120000791',6,1::int),
('si-S120000811',1,10::int),
('si-S120000811',2,4::int),
('si-S120000811',3,5::int),
('si-S120000811',4,9::int),
('si-S120000811',5,7::int),
('si-S120000811',6,7::int),
('si-S120000819',1,3::int),
('si-S120000819',2,0::int),
('si-S120000819',3,3::int),
('si-S120000819',4,4::int),
('si-S120000819',5,4::int),
('si-S120000819',6,3::int),
('si-S120000829',1,10::int),
('si-S120000829',2,5::int),
('si-S120000829',3,5::int),
('si-S120000829',4,11::int),
('si-S120000829',5,12::int),
('si-S120000829',6,8::int),
('si-S120000831',1,5::int),
('si-S120000831',2,4::int),
('si-S120000831',3,2::int),
('si-S120000831',4,6::int),
('si-S120000831',5,8::int),
('si-S120000831',6,4::int),
('si-S120000835',1,4::int),
('si-S120000835',2,5::int),
('si-S120000835',3,3::int),
('si-S120000835',4,6::int),
('si-S120000835',5,6::int),
('si-S120000835',6,5::int),
('si-S120000842',1,8::int),
('si-S120000842',2,3::int),
('si-S120000842',3,4::int),
('si-S120000842',4,10::int),
('si-S120000842',5,9::int),
('si-S120000842',6,14::int),
('si-S120000848',1,2::int),
('si-S120000848',2,3::int),
('si-S120000848',3,4::int),
('si-S120000848',4,2::int),
('si-S120000848',5,4::int),
('si-S120000848',6,4::int),
('si-S120000850',1,0::int),
('si-S120000850',2,4::int),
('si-S120000850',3,4::int),
('si-S120000850',4,3::int),
('si-S120000850',5,5::int),
('si-S120000850',6,4::int),
('si-S120000857',1,4::int),
('si-S120000857',2,2::int),
('si-S120000857',3,7::int),
('si-S120000857',4,2::int),
('si-S120000857',5,2::int),
('si-S120000857',6,4::int),
('si-S120000858',1,3::int),
('si-S120000858',2,5::int),
('si-S120000858',3,4::int),
('si-S120000858',4,6::int),
('si-S120000858',5,4::int),
('si-S120000858',6,8::int),
('si-S120000861',1,0::int),
('si-S120000861',2,3::int),
('si-S120000861',3,9::int),
('si-S120000861',4,2::int),
('si-S120000861',5,7::int),
('si-S120000861',6,6::int),
('si-S120001134',1,0::int),
('si-S120001134',2,3::int),
('si-S120001134',3,4::int),
('si-S120001134',4,7::int),
('si-S120001134',5,4::int),
('si-S120001134',6,10::int),
('si-S120001140',1,1::int),
('si-S120001140',2,2::int),
('si-S120001140',3,4::int),
('si-S120001140',4,1::int),
('si-S120001140',5,3::int),
('si-S120001140',6,9::int),
('si-S120001141',1,5::int),
('si-S120001141',2,6::int),
('si-S120001141',3,2::int),
('si-S120001141',4,6::int),
('si-S120001141',5,3::int),
('si-S120001141',6,2::int),
('si-S120001145',1,1::int),
('si-S120001145',2,2::int),
('si-S120001145',3,6::int),
('si-S120001145',4,4::int),
('si-S120001145',5,7::int),
('si-S120001145',6,10::int),
('si-S120001146',1,2::int),
('si-S120001146',2,0::int),
('si-S120001146',3,3::int),
('si-S120001146',4,2::int),
('si-S120001146',5,4::int),
('si-S120001146',6,4::int),
('si-S120001149',1,3::int),
('si-S120001149',2,8::int),
('si-S120001149',3,0::int),
('si-S120001149',4,6::int),
('si-S120001149',5,5::int),
('si-S120001149',6,7::int),
('si-S120001150',1,4::int),
('si-S120001150',2,2::int),
('si-S120001150',3,0::int),
('si-S120001150',4,5::int),
('si-S120001150',5,3::int),
('si-S120001150',6,6::int),
('si-S120001152',1,1::int),
('si-S120001152',2,4::int),
('si-S120001152',3,6::int),
('si-S120001152',4,4::int),
('si-S120001152',5,2::int),
('si-S120001152',6,9::int),
('si-S120001155',1,5::int),
('si-S120001155',2,9::int),
('si-S120001155',3,7::int),
('si-S120001155',4,10::int),
('si-S120001155',5,7::int),
('si-S120001155',6,12::int),
('si-S120001156',1,5::int),
('si-S120001156',2,7::int),
('si-S120001156',3,5::int),
('si-S120001156',4,9::int),
('si-S120001156',5,9::int),
('si-S120001156',6,2::int),
('si-S120001164',1,2::int),
('si-S120001164',2,3::int),
('si-S120001164',3,0::int),
('si-S120001164',4,4::int),
('si-S120001164',5,5::int),
('si-S120001164',6,3::int),
('si-S120001175',1,1::int),
('si-S120001175',2,11::int),
('si-S120001175',3,6::int),
('si-S120001175',4,7::int),
('si-S120001175',5,6::int),
('si-S120001175',6,13::int),
('si-S120001179',1,4::int),
('si-S120001179',2,2::int),
('si-S120001179',3,2::int),
('si-S120001179',4,7::int),
('si-S120001179',5,6::int),
('si-S120001179',6,4::int),
('si-S120001180',1,0::int),
('si-S120001180',2,0::int),
('si-S120001180',3,2::int),
('si-S120001180',4,3::int),
('si-S120001180',5,4::int),
('si-S120001180',6,0::int),
('si-S120001185',1,3::int),
('si-S120001185',2,1::int),
('si-S120001185',3,7::int),
('si-S120001185',4,4::int),
('si-S120001185',5,6::int),
('si-S120001185',6,3::int),
('si-S120001210',1,5::int),
('si-S120001210',2,3::int),
('si-S120001210',3,8::int),
('si-S120001210',4,4::int),
('si-S120001210',5,14::int),
('si-S120001210',6,8::int),
('si-S120001212',1,0::int),
('si-S120001212',2,0::int),
('si-S120001212',3,2::int),
('si-S120001212',4,4::int),
('si-S120001212',5,4::int),
('si-S120001212',6,5::int),
('si-S120001218',1,1::int),
('si-S120001218',2,3::int),
('si-S120001218',3,3::int),
('si-S120001218',4,4::int),
('si-S120001218',5,3::int),
('si-S120001218',6,5::int),
('si-S120001219',1,3::int),
('si-S120001219',2,2::int),
('si-S120001219',3,2::int),
('si-S120001219',4,2::int),
('si-S120001219',5,1::int),
('si-S120001219',6,5::int),
('si-S120001220',1,4::int),
('si-S120001220',2,4::int),
('si-S120001220',3,6::int),
('si-S120001220',4,10::int),
('si-S120001220',5,1::int),
('si-S120001220',6,13::int),
('si-S120001221',1,2::int),
('si-S120001221',2,1::int),
('si-S120001221',3,6::int),
('si-S120001221',4,8::int),
('si-S120001221',5,1::int),
('si-S120001221',6,3::int),
('si-S120001226',1,5::int),
('si-S120001226',2,3::int),
('si-S120001226',3,2::int),
('si-S120001226',4,8::int),
('si-S120001226',5,7::int),
('si-S120001226',6,10::int),
('si-S120001229',1,2::int),
('si-S120001229',2,3::int),
('si-S120001229',3,4::int),
('si-S120001229',4,6::int),
('si-S120001229',5,7::int),
('si-S120001229',6,7::int),
('si-S120001232',1,1::int),
('si-S120001232',2,3::int),
('si-S120001232',3,1::int),
('si-S120001232',4,5::int),
('si-S120001232',5,3::int),
('si-S120001232',6,2::int),
('si-S120001237',1,4::int),
('si-S120001237',2,4::int),
('si-S120001237',3,0::int),
('si-S120001237',4,3::int),
('si-S120001237',5,4::int),
('si-S120001237',6,2::int),
('si-S120001238',1,2::int),
('si-S120001238',2,3::int),
('si-S120001238',3,5::int),
('si-S120001238',4,4::int),
('si-S120001238',5,4::int),
('si-S120001238',6,7::int),
('si-S110000278',1,2::int),
('si-S110000278',2,6::int),
('si-S110000278',3,7::int),
('si-S110000278',4,9::int),
('si-S110000278',5,5::int),
('si-S110000278',6,6::int),
('si-S110000296',1,2::int),
('si-S110000296',2,4::int),
('si-S110000296',3,3::int),
('si-S110000296',4,5::int),
('si-S110000296',5,5::int),
('si-S110000296',6,12::int),
('si-S110000297',1,11::int),
('si-S110000297',2,4::int),
('si-S110000297',3,7::int),
('si-S110000297',4,11::int),
('si-S110000297',5,6::int),
('si-S110000297',6,9::int),
('si-S110000300',1,4::int),
('si-S110000300',2,8::int),
('si-S110000300',3,4::int),
('si-S110000300',4,7::int),
('si-S110000300',5,4::int),
('si-S110000300',6,10::int),
('si-S110000303',1,6::int),
('si-S110000303',2,11::int),
('si-S110000303',3,7::int),
('si-S110000303',4,8::int),
('si-S110000303',5,12::int),
('si-S110000303',6,5::int),
('si-S110000311',1,3::int),
('si-S110000311',2,7::int),
('si-S110000311',3,3::int),
('si-S110000311',4,7::int),
('si-S110000311',5,11::int),
('si-S110000311',6,11::int),
('si-S110000314',1,6::int),
('si-S110000314',2,5::int),
('si-S110000314',3,7::int),
('si-S110000314',4,4::int),
('si-S110000314',5,8::int),
('si-S110000314',6,9::int),
('si-S110000323',1,3::int),
('si-S110000323',2,5::int),
('si-S110000323',3,8::int),
('si-S110000323',4,3::int),
('si-S110000323',5,7::int),
('si-S110000323',6,5::int),
('si-S110000333',1,3::int),
('si-S110000333',2,3::int),
('si-S110000333',3,4::int),
('si-S110000333',4,6::int),
('si-S110000333',5,4::int),
('si-S110000333',6,7::int),
('si-S110000341',1,5::int),
('si-S110000341',2,7::int),
('si-S110000341',3,11::int),
('si-S110000341',4,4::int),
('si-S110000341',5,5::int),
('si-S110000341',6,10::int),
('si-S110000342',1,1::int),
('si-S110000342',2,4::int),
('si-S110000342',3,3::int),
('si-S110000342',4,3::int),
('si-S110000342',5,6::int),
('si-S110000342',6,2::int),
('si-S110000346',1,5::int),
('si-S110000346',2,4::int),
('si-S110000346',3,1::int),
('si-S110000346',4,4::int),
('si-S110000346',5,6::int),
('si-S110000346',6,6::int),
('si-S110000358',1,4::int),
('si-S110000358',2,6::int),
('si-S110000358',3,5::int),
('si-S110000358',4,5::int),
('si-S110000358',5,5::int),
('si-S110000358',6,0::int),
('si-S110000364',1,5::int),
('si-S110000364',2,0::int),
('si-S110000364',3,5::int),
('si-S110000364',4,0::int),
('si-S110000364',5,5::int),
('si-S110000364',6,8::int),
('si-S110000373',1,3::int),
('si-S110000373',2,0::int),
('si-S110000373',3,4::int),
('si-S110000373',4,0::int),
('si-S110000373',5,4::int),
('si-S110000373',6,5::int),
('si-S110000376',1,3::int),
('si-S110000376',2,3::int),
('si-S110000376',3,4::int),
('si-S110000376',4,0::int),
('si-S110000376',5,3::int),
('si-S110000376',6,0::int),
('si-S110000377',1,0::int),
('si-S110000377',2,5::int),
('si-S110000377',3,2::int),
('si-S110000377',4,7::int),
('si-S110000377',5,0::int),
('si-S110000377',6,5::int),
('si-S110000396',1,0::int),
('si-S110000396',2,1::int),
('si-S110000396',3,0::int),
('si-S110000396',4,3::int),
('si-S110000396',5,2::int),
('si-S110000396',6,0::int),
('si-S110000404',1,0::int),
('si-S110000404',2,4::int),
('si-S110000404',3,4::int),
('si-S110000404',4,5::int),
('si-S110000404',5,4::int),
('si-S110000404',6,5::int),
('si-S110002321',1,0::int),
('si-S110002321',2,0::int),
('si-S110002321',3,0::int),
('si-S110002321',4,0::int),
('si-S110002321',5,2::int),
('si-S110002321',6,3::int),
('si-S110000422',1,0::int),
('si-S110000422',2,3::int),
('si-S110000422',3,0::int),
('si-S110000422',4,4::int),
('si-S110000422',5,3::int),
('si-S110000422',6,2::int),
('si-S110000427',1,3::int),
('si-S110000427',2,4::int),
('si-S110000427',3,4::int),
('si-S110000427',4,4::int),
('si-S110000427',5,4::int),
('si-S110000427',6,4::int),
('si-S110000452',1,3::int),
('si-S110000452',2,7::int),
('si-S110000452',3,0::int),
('si-S110000452',4,4::int),
('si-S110000452',5,0::int),
('si-S110000452',6,0::int),
('si-S110000454',1,2::int),
('si-S110000454',2,8::int),
('si-S110000454',3,4::int),
('si-S110000454',4,4::int),
('si-S110000454',5,12::int),
('si-S110000454',6,8::int),
('si-S110000457',1,2::int),
('si-S110000457',2,7::int),
('si-S110000457',3,3::int),
('si-S110000457',4,4::int),
('si-S110000457',5,0::int),
('si-S110000457',6,4::int),
('si-S110000461',1,0::int),
('si-S110000461',2,5::int),
('si-S110000461',3,2::int),
('si-S110000461',4,4::int),
('si-S110000461',5,3::int),
('si-S110000461',6,3::int),
('si-S110000466',1,5::int),
('si-S110000466',2,5::int),
('si-S110000466',3,7::int),
('si-S110000466',4,7::int),
('si-S110000466',5,3::int),
('si-S110000466',6,10::int),
('si-S110000468',1,0::int),
('si-S110000468',2,5::int),
('si-S110000468',3,0::int),
('si-S110000468',4,0::int),
('si-S110000468',5,2::int),
('si-S110000468',6,4::int),
('si-S110000470',1,2::int),
('si-S110000470',2,4::int),
('si-S110000470',3,0::int),
('si-S110000470',4,7::int),
('si-S110000470',5,0::int),
('si-S110000470',6,5::int),
('si-S110002322',1,0::int),
('si-S110002322',2,0::int),
('si-S110002322',3,2::int),
('si-S110002322',4,0::int),
('si-S110002322',5,0::int),
('si-S110002322',6,2::int),
('si-S110000472',1,0::int),
('si-S110000472',2,0::int),
('si-S110000472',3,0::int),
('si-S110000472',4,4::int),
('si-S110000472',5,2::int),
('si-S110000472',6,2::int),
('si-S110000478',1,0::int),
('si-S110000478',2,3::int),
('si-S110000478',3,0::int),
('si-S110000478',4,4::int),
('si-S110000478',5,3::int),
('si-S110000478',6,4::int),
('si-S110000527',1,4::int),
('si-S110000527',2,3::int),
('si-S110000527',3,6::int),
('si-S110000527',4,4::int),
('si-S110000527',5,6::int),
('si-S110000527',6,6::int),
('si-S110000501',1,3::int),
('si-S110000501',2,0::int),
('si-S110000501',3,0::int),
('si-S110000501',4,0::int),
('si-S110000501',5,5::int),
('si-S110000501',6,3::int),
('si-S110000512',1,2::int),
('si-S110000512',2,0::int),
('si-S110000512',3,2::int),
('si-S110000512',4,6::int),
('si-S110000512',5,5::int),
('si-S110000512',6,4::int),
('si-S110000519',1,4::int),
('si-S110000519',2,0::int),
('si-S110000519',3,4::int),
('si-S110000519',4,0::int),
('si-S110000519',5,0::int),
('si-S110000519',6,3::int),
('si-S110000522',1,0::int),
('si-S110000522',2,0::int),
('si-S110000522',3,3::int),
('si-S110000522',4,2::int),
('si-S110000522',5,4::int),
('si-S110000522',6,3::int),
('si-S110000524',1,0::int),
('si-S110000524',2,4::int),
('si-S110000524',3,2::int),
('si-S110000524',4,0::int),
('si-S110000524',5,0::int),
('si-S110000524',6,3::int),
('si-S110000535',1,0::int),
('si-S110000535',2,3::int),
('si-S110000535',3,3::int),
('si-S110000535',4,0::int),
('si-S110000535',5,2::int),
('si-S110000535',6,0::int),
('si-S110001837',1,0::int),
('si-S110001837',2,0::int),
('si-S110001837',3,1::int),
('si-S110001837',4,0::int),
('si-S110001837',5,1::int),
('si-S110001837',6,5::int),
('si-S110000548',1,4::int),
('si-S110000548',2,4::int),
('si-S110000548',3,0::int),
('si-S110000548',4,5::int),
('si-S110000548',5,2::int),
('si-S110000548',6,6::int),
('si-S110000552',1,0::int),
('si-S110000552',2,7::int),
('si-S110000552',3,7::int),
('si-S110000552',4,4::int),
('si-S110000552',5,5::int),
('si-S110000552',6,2::int),
('si-S110000566',1,3::int),
('si-S110000566',2,4::int),
('si-S110000566',3,2::int),
('si-S110000566',4,10::int),
('si-S110000566',5,0::int),
('si-S110000566',6,6::int),
('si-S110000569',1,5::int),
('si-S110000569',2,0::int),
('si-S110000569',3,6::int),
('si-S110000569',4,3::int),
('si-S110000569',5,4::int),
('si-S110000569',6,5::int),
('si-S110000574',1,2::int),
('si-S110000574',2,3::int),
('si-S110000574',3,5::int),
('si-S110000574',4,4::int),
('si-S110000574',5,8::int),
('si-S110000574',6,4::int),
('si-S110000575',1,1::int),
('si-S110000575',2,0::int),
('si-S110000575',3,2::int),
('si-S110000575',4,2::int),
('si-S110000575',5,3::int),
('si-S110000575',6,3::int),
('si-S110000580',1,0::int),
('si-S110000580',2,2::int),
('si-S110000580',3,4::int),
('si-S110000580',4,4::int),
('si-S110000580',5,2::int),
('si-S110000580',6,5::int),
('si-S110000581',1,0::int),
('si-S110000581',2,2::int),
('si-S110000581',3,0::int),
('si-S110000581',4,3::int),
('si-S110000581',5,3::int),
('si-S110000581',6,4::int),
('si-S110000593',1,4::int),
('si-S110000593',2,9::int),
('si-S110000593',3,4::int),
('si-S110000593',4,7::int),
('si-S110000593',5,5::int),
('si-S110000593',6,5::int),
('si-S110000597',1,3::int),
('si-S110000597',2,4::int),
('si-S110000597',3,6::int),
('si-S110000597',4,2::int),
('si-S110000597',5,0::int),
('si-S110000597',6,4::int),
('si-S110000604',1,3::int),
('si-S110000604',2,3::int),
('si-S110000604',3,0::int),
('si-S110000604',4,2::int),
('si-S110000604',5,3::int),
('si-S110000604',6,5::int),
('si-S110000607',1,2::int),
('si-S110000607',2,4::int),
('si-S110000607',3,4::int),
('si-S110000607',4,6::int),
('si-S110000607',5,0::int),
('si-S110000607',6,2::int),
('si-S110000633',1,7::int),
('si-S110000633',2,4::int),
('si-S110000633',3,1::int),
('si-S110000633',4,3::int),
('si-S110000633',5,11::int),
('si-S110000633',6,8::int),
('si-S110000646',1,3::int),
('si-S110000646',2,7::int),
('si-S110000646',3,2::int),
('si-S110000646',4,3::int),
('si-S110000646',5,4::int),
('si-S110000646',6,3::int),
('si-S110000650',1,3::int),
('si-S110000650',2,0::int),
('si-S110000650',3,0::int),
('si-S110000650',4,8::int),
('si-S110000650',5,7::int),
('si-S110000650',6,4::int),
('si-S110000654',1,10::int),
('si-S110000654',2,3::int),
('si-S110000654',3,3::int),
('si-S110000654',4,7::int),
('si-S110000654',5,7::int),
('si-S110000654',6,6::int),
('si-S110000657',1,0::int),
('si-S110000657',2,3::int),
('si-S110000657',3,5::int),
('si-S110000657',4,5::int),
('si-S110000657',5,6::int),
('si-S110000657',6,8::int),
('si-S110000660',1,2::int),
('si-S110000660',2,3::int),
('si-S110000660',3,0::int),
('si-S110000660',4,0::int),
('si-S110000660',5,4::int),
('si-S110000660',6,4::int),
('si-S110000663',1,5::int),
('si-S110000663',2,5::int),
('si-S110000663',3,4::int),
('si-S110000663',4,13::int),
('si-S110000663',5,12::int),
('si-S110000663',6,4::int),
('si-S110000664',1,7::int),
('si-S110000664',2,5::int),
('si-S110000664',3,6::int),
('si-S110000664',4,8::int),
('si-S110000664',5,11::int),
('si-S110000664',6,1::int),
('si-S110000683',1,0::int),
('si-S110000683',2,1::int),
('si-S110000683',3,4::int),
('si-S110000683',4,4::int),
('si-S110000683',5,0::int),
('si-S110000683',6,4::int),
('si-S110000698',1,7::int),
('si-S110000698',2,7::int),
('si-S110000698',3,6::int),
('si-S110000698',4,5::int),
('si-S110000698',5,7::int),
('si-S110000698',6,6::int),
('si-S110000701',1,6::int),
('si-S110000701',2,0::int),
('si-S110000701',3,3::int),
('si-S110000701',4,4::int),
('si-S110000701',5,2::int),
('si-S110000701',6,5::int),
('si-S110000706',1,2::int),
('si-S110000706',2,6::int),
('si-S110000706',3,7::int),
('si-S110000706',4,9::int),
('si-S110000706',5,10::int),
('si-S110000706',6,10::int),
('si-S110000717',1,6::int),
('si-S110000717',2,5::int),
('si-S110000717',3,5::int),
('si-S110000717',4,8::int),
('si-S110000717',5,5::int),
('si-S110000717',6,9::int),
('si-S110000721',1,4::int),
('si-S110000721',2,0::int),
('si-S110000721',3,0::int),
('si-S110000721',4,0::int),
('si-S110000721',5,4::int),
('si-S110000721',6,3::int),
('si-S110000741',1,6::int),
('si-S110000741',2,6::int),
('si-S110000741',3,6::int),
('si-S110000741',4,5::int),
('si-S110000741',5,5::int),
('si-S110000741',6,4::int),
('si-S110000746',1,4::int),
('si-S110000746',2,1::int),
('si-S110000746',3,4::int),
('si-S110000746',4,7::int),
('si-S110000746',5,5::int),
('si-S110000746',6,6::int),
('si-S110000753',1,0::int),
('si-S110000753',2,2::int),
('si-S110000753',3,0::int),
('si-S110000753',4,3::int),
('si-S110000753',5,0::int),
('si-S110000753',6,4::int),
('si-S110000757',1,0::int),
('si-S110000757',2,6::int),
('si-S110000757',3,0::int),
('si-S110000757',4,6::int),
('si-S110000757',5,5::int),
('si-S110000757',6,3::int),
('si-S110000338',1,13::int),
('si-S110000338',2,10::int),
('si-S110000338',3,4::int),
('si-S110000338',4,8::int),
('si-S110000338',5,7::int),
('si-S110000338',6,6::int),
('si-S110000769',1,5::int),
('si-S110000769',2,4::int),
('si-S110000769',3,4::int),
('si-S110000769',4,8::int),
('si-S110000769',5,2::int),
('si-S110000769',6,6::int),
('si-S110000771',1,0::int),
('si-S110000771',2,4::int),
('si-S110000771',3,6::int),
('si-S110000771',4,3::int),
('si-S110000771',5,11::int),
('si-S110000771',6,5::int),
('si-S110000775',1,13::int),
('si-S110000775',2,5::int),
('si-S110000775',3,3::int),
('si-S110000775',4,5::int),
('si-S110000775',5,5::int),
('si-S110000775',6,7::int),
('si-S110000778',1,6::int),
('si-S110000778',2,10::int),
('si-S110000778',3,11::int),
('si-S110000778',4,3::int),
('si-S110000778',5,6::int),
('si-S110000778',6,8::int),
('si-S110000783',1,5::int),
('si-S110000783',2,7::int),
('si-S110000783',3,8::int),
('si-S110000783',4,5::int),
('si-S110000783',5,3::int),
('si-S110000783',6,4::int),
('si-S110000795',1,6::int),
('si-S110000795',2,10::int),
('si-S110000795',3,10::int),
('si-S110000795',4,8::int),
('si-S110000795',5,9::int),
('si-S110000795',6,7::int),
('si-S110000808',1,6::int),
('si-S110000808',2,5::int),
('si-S110000808',3,5::int),
('si-S110000808',4,5::int),
('si-S110000808',5,6::int),
('si-S110000808',6,9::int),
('si-S110000815',1,5::int),
('si-S110000815',2,4::int),
('si-S110000815',3,5::int),
('si-S110000815',4,1::int),
('si-S110000815',5,5::int),
('si-S110000815',6,5::int),
('si-S110000816',1,7::int),
('si-S110000816',2,2::int),
('si-S110000816',3,4::int),
('si-S110000816',4,7::int),
('si-S110000816',5,4::int),
('si-S110000816',6,5::int),
('si-S110000832',1,5::int),
('si-S110000832',2,7::int),
('si-S110000832',3,7::int),
('si-S110000832',4,7::int),
('si-S110000832',5,7::int),
('si-S110000832',6,4::int),
('si-S110000836',1,4::int),
('si-S110000836',2,0::int),
('si-S110000836',3,5::int),
('si-S110000836',4,4::int),
('si-S110000836',5,6::int),
('si-S110000836',6,3::int),
('si-S110000843',1,0::int),
('si-S110000843',2,4::int),
('si-S110000843',3,2::int),
('si-S110000843',4,7::int),
('si-S110000843',5,6::int),
('si-S110000843',6,9::int),
('si-S110000845',1,3::int),
('si-S110000845',2,3::int),
('si-S110000845',3,5::int),
('si-S110000845',4,6::int),
('si-S110000845',5,6::int),
('si-S110000845',6,7::int),
('si-S110000848',1,5::int),
('si-S110000848',2,3::int),
('si-S110000848',3,7::int),
('si-S110000848',4,10::int),
('si-S110000848',5,15::int),
('si-S110000848',6,12::int),
('si-S110000849',1,0::int),
('si-S110000849',2,0::int),
('si-S110000849',3,0::int),
('si-S110000849',4,0::int),
('si-S110000849',5,2::int),
('si-S110000849',6,2::int),
('si-S110000855',1,1::int),
('si-S110000855',2,0::int),
('si-S110000855',3,3::int),
('si-S110000855',4,4::int),
('si-S110000855',5,4::int),
('si-S110000855',6,5::int),
('si-S110000943',1,6::int),
('si-S110000943',2,6::int),
('si-S110000943',3,3::int),
('si-S110000943',4,5::int),
('si-S110000943',5,4::int),
('si-S110000943',6,6::int),
('si-S110000856',1,1::int),
('si-S110000856',2,5::int),
('si-S110000856',3,4::int),
('si-S110000856',4,7::int),
('si-S110000856',5,5::int),
('si-S110000856',6,9::int),
('si-S110000858',1,5::int),
('si-S110000858',2,6::int),
('si-S110000858',3,5::int),
('si-S110000858',4,3::int),
('si-S110000858',5,5::int),
('si-S110000858',6,2::int),
('si-S110000953',1,7::int),
('si-S110000953',2,7::int),
('si-S110000953',3,4::int),
('si-S110000953',4,7::int),
('si-S110000953',5,4::int),
('si-S110000953',6,2::int),
('si-S110000860',1,0::int),
('si-S110000860',2,5::int),
('si-S110000860',3,4::int),
('si-S110000860',4,3::int),
('si-S110000860',5,0::int),
('si-S110000860',6,3::int),
('si-S110000863',1,0::int),
('si-S110000863',2,0::int),
('si-S110000863',3,0::int),
('si-S110000863',4,2::int),
('si-S110000863',5,3::int),
('si-S110000863',6,2::int),
('si-S110000865',1,4::int),
('si-S110000865',2,2::int),
('si-S110000865',3,4::int),
('si-S110000865',4,3::int),
('si-S110000865',5,3::int),
('si-S110000865',6,4::int),
('si-S110000873',1,0::int),
('si-S110000873',2,4::int),
('si-S110000873',3,0::int),
('si-S110000873',4,3::int),
('si-S110000873',5,4::int),
('si-S110000873',6,5::int),
('si-S110000957',1,0::int),
('si-S110000957',2,4::int),
('si-S110000957',3,0::int),
('si-S110000957',4,2::int),
('si-S110000957',5,0::int),
('si-S110000957',6,2::int),
('si-S110000888',1,3::int),
('si-S110000888',2,6::int),
('si-S110000888',3,8::int),
('si-S110000888',4,3::int),
('si-S110000888',5,7::int),
('si-S110000888',6,4::int),
('si-S110000889',1,3::int),
('si-S110000889',2,7::int),
('si-S110000889',3,0::int),
('si-S110000889',4,5::int),
('si-S110000889',5,4::int),
('si-S110000889',6,3::int),
('si-S110000998',1,3::int),
('si-S110000998',2,4::int),
('si-S110000998',3,9::int),
('si-S110000998',4,7::int),
('si-S110000998',5,6::int),
('si-S110000998',6,8::int),
('si-S110001006',1,6::int),
('si-S110001006',2,3::int),
('si-S110001006',3,5::int),
('si-S110001006',4,8::int),
('si-S110001006',5,5::int),
('si-S110001006',6,5::int),
('si-S110001011',1,1::int),
('si-S110001011',2,11::int),
('si-S110001011',3,4::int),
('si-S110001011',4,8::int),
('si-S110001011',5,7::int),
('si-S110001011',6,8::int),
('si-S110001012',1,4::int),
('si-S110001012',2,6::int),
('si-S110001012',3,5::int),
('si-S110001012',4,8::int),
('si-S110001012',5,3::int),
('si-S110001012',6,7::int),
('si-S110001013',1,0::int),
('si-S110001013',2,0::int),
('si-S110001013',3,7::int),
('si-S110001013',4,4::int),
('si-S110001013',5,4::int),
('si-S110001013',6,2::int),
('si-S110001015',1,3::int),
('si-S110001015',2,3::int),
('si-S110001015',3,3::int),
('si-S110001015',4,6::int),
('si-S110001015',5,6::int),
('si-S110001015',6,9::int),
('si-S110001020',1,1::int),
('si-S110001020',2,7::int),
('si-S110001020',3,5::int),
('si-S110001020',4,10::int),
('si-S110001020',5,10::int),
('si-S110001020',6,5::int),
('si-S110001034',1,0::int),
('si-S110001034',2,0::int),
('si-S110001034',3,4::int),
('si-S110001034',4,0::int),
('si-S110001034',5,5::int),
('si-S110001034',6,4::int),
('si-S110001045',1,7::int),
('si-S110001045',2,2::int),
('si-S110001045',3,4::int),
('si-S110001045',4,8::int),
('si-S110001045',5,6::int),
('si-S110001045',6,7::int),
('si-S110001049',1,2::int),
('si-S110001049',2,0::int),
('si-S110001049',3,3::int),
('si-S110001049',4,0::int),
('si-S110001049',5,0::int),
('si-S110001049',6,0::int),
('si-S110001053',1,2::int),
('si-S110001053',2,0::int),
('si-S110001053',3,0::int),
('si-S110001053',4,5::int),
('si-S110001053',5,3::int),
('si-S110001053',6,5::int),
('si-S110001057',1,0::int),
('si-S110001057',2,3::int),
('si-S110001057',3,0::int),
('si-S110001057',4,5::int),
('si-S110001057',5,3::int),
('si-S110001057',6,5::int),
('si-S110001060',1,2::int),
('si-S110001060',2,4::int),
('si-S110001060',3,3::int),
('si-S110001060',4,3::int),
('si-S110001060',5,3::int),
('si-S110001060',6,7::int),
('si-S110001064',1,0::int),
('si-S110001064',2,2::int),
('si-S110001064',3,7::int),
('si-S110001064',4,1::int),
('si-S110001064',5,6::int),
('si-S110001064',6,4::int),
('si-S110001068',1,4::int),
('si-S110001068',2,5::int),
('si-S110001068',3,2::int),
('si-S110001068',4,4::int),
('si-S110001068',5,0::int),
('si-S110001068',6,1::int),
('si-S110001070',1,12::int),
('si-S110001070',2,5::int),
('si-S110001070',3,12::int),
('si-S110001070',4,7::int),
('si-S110001070',5,9::int),
('si-S110001070',6,7::int),
('si-S110002320',1,0::int),
('si-S110002320',2,0::int),
('si-S110002320',3,0::int),
('si-S110002320',4,1::int),
('si-S110002320',5,0::int),
('si-S110002320',6,2::int),
('si-S110001075',1,4::int),
('si-S110001075',2,2::int),
('si-S110001075',3,6::int),
('si-S110001075',4,3::int),
('si-S110001075',5,13::int),
('si-S110001075',6,16::int)
) as v(slug, g, n) join schools s on s.slug = v.slug
on conflict (school_id, grade) do update set students = excluded.students;

select count(*) as "전국 작은학교(전남·광주 밖) 데이터베이스 등록 수" from schools where region_area not in ('광주권', '전남권') and source = '학교알리미 공개용 데이터';

-- ===== supabase/migrations/0007_news.sql =====
-- 0007 소식피드·선한 광고·유튜브 대표영상 (2026-12-06)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run (여러 번 실행해도 안전)
-- 원칙: 관리자가 학교 수정을 승인할 때만 소식·무료 홍보가 생김. 사진·영상 파일은 저장하지 않고 유튜브 영상 ID만 저장.

alter table schools add column if not exists youtube_id text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$');
alter table schools add column if not exists youtube_title text check (youtube_title is null or char_length(youtube_title) <= 60);
alter table schools add column if not exists promotion_until timestamptz;   -- 선한 광고 종료 시각(이 시각 전까지 광고 후보)
alter table schools add column if not exists last_verified_at timestamptz;  -- 학교가 정보를 마지막으로 확인(승인)한 시각

create table if not exists school_news (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  kind text not null check (kind in ('new', 'program', 'profile', 'care', 'consult', 'stats', 'video')),
  title text not null check (char_length(title) <= 80),
  summary text not null default '' check (char_length(summary) <= 200),
  tags text[] not null default '{}',
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists school_news_recent on school_news (created_at desc) where is_public;
create index if not exists school_news_school on school_news (school_id, created_at desc);

alter table school_news enable row level security;
drop policy if exists "공개 소식 읽기" on school_news;
create policy "공개 소식 읽기" on school_news for select using (is_public and exists (select 1 from schools s where s.id = school_id and s.is_published) or has_role('admin'));
drop policy if exists "관리자 소식 쓰기" on school_news;
create policy "관리자 소식 쓰기" on school_news for all using (has_role('admin')) with check (has_role('admin'));

grant select, insert, update, delete on school_news to anon, authenticated;

-- ===== supabase/migrations/0008_visits.sql =====
-- 0008 유입 집계 (2026-12-06): 학교 화면 방문·공유 버튼 누름을 날짜·출처별 숫자로만 셈.
-- IP·브라우저 정보·쿠키·방문자 구분 값은 저장하지 않음. 여러 번 실행해도 안전.

create table if not exists visit_daily (
  day date not null default current_date,
  school_id uuid not null references schools(id) on delete cascade,
  kind text not null check (kind in ('view', 'share')),
  source text not null check (source in ('direct', 'search', 'sns', 'internal', 'qr', 'banner', 'share', 'card', 'ad', 'feed', 'other')),
  count integer not null default 0,
  primary key (day, school_id, kind, source)
);
create index if not exists visit_daily_school on visit_daily (school_id, day desc);

alter table visit_daily enable row level security;
-- 숫자는 관리자와 그 학교를 고친 담당자(승인된 제출이 있는 사람)만 봄. 쓰기는 아래 함수로만.
drop policy if exists "방문 숫자 읽기" on visit_daily;
create policy "방문 숫자 읽기" on visit_daily for select using (
  has_role('admin') or exists (select 1 from school_submissions s where s.target_school_id = visit_daily.school_id and s.submitted_by = auth.uid() and s.status = 'approved')
);
revoke insert, update, delete on visit_daily from anon, authenticated;
grant select on visit_daily to authenticated;

create or replace function count_visit(p_slug text, p_kind text, p_source text) returns void
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if p_kind not in ('view', 'share') then return; end if;
  if p_source not in ('direct', 'search', 'sns', 'internal', 'qr', 'banner', 'share', 'card', 'ad', 'feed', 'other') then p_source := 'other'; end if;
  select id into sid from schools where slug = p_slug and is_published;
  if sid is null then return; end if;
  insert into visit_daily (day, school_id, kind, source, count) values ((now() at time zone 'Asia/Seoul')::date, sid, p_kind, p_source, 1)
  on conflict (day, school_id, kind, source) do update set count = visit_daily.count + 1;
end $$;
revoke all on function count_visit(text, text, text) from public;
grant execute on function count_visit(text, text, text) to anon, authenticated;

-- 0010 응원 한마디(학교 댓글) 끄기 (2026-12-07)
-- 화면에서 응원 한마디 기능을 없앴습니다. 표(school_comments)와 이미 남은 글은 지우지 않고 보존하되,
-- 누구나 새 글을 쓰거나 남은 글을 읽던 권한은 닫습니다. 관리자 지우기 권한만 남깁니다.
-- 표가 없는 데이터베이스(운영 서버는 0005를 실행한 적 없음, 2026-12-07 확인)에서는 아무 일도 하지 않습니다. 여러 번 실행해도 괜찮습니다.
do $$
begin
  if to_regclass('public.school_comments') is null then return; end if;
  drop policy if exists "댓글 쓰기" on school_comments;
  drop policy if exists "댓글 보기" on school_comments;
  drop policy if exists "댓글 보기(관리자)" on school_comments;
  create policy "댓글 보기(관리자)" on school_comments for select using (has_role('admin'));
end $$;

-- ===== 0011 교육과정 발췌본 보관함·항목별 승인·읽기 전용 열쇠 (2026-12-09) =====
-- 0011: 교육과정 발췌본 보관함 + 관리자 항목별 승인 + Claude 읽기 전용 열쇠 (2026-12-09)
-- Supabase → SQL Editor 에 통째로 붙여넣고 Run. 여러 번 실행해도 괜찮습니다.

-- 1) 교육과정 발췌본 PDF 비공개 보관함. 공개 주소 없음. 올린 사람과 관리자만 열 수 있음. 한 파일 50MB, PDF만.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('curriculum', 'curriculum', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "교육과정 올리기" on storage.objects;
create policy "교육과정 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'curriculum' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "교육과정 보기" on storage.objects;
create policy "교육과정 보기" on storage.objects for select to authenticated
  using (bucket_id = 'curriculum' and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role('admin')));

-- 2) 관리자 항목별 승인 + 다듬은 글 넣기: 승인 전에 '지금 그대로 둘' 항목을 제출 내용에서 지금 공개 값으로 바꿔 둠
create or replace function admin_set_submission_payload(sub_id uuid, new_payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role('admin') then raise exception '관리자만 할 수 있습니다'; end if;
  update school_submissions set payload = new_payload, updated_at = now()
   where id = sub_id and status in ('pending', 'needs_changes');
  if not found then raise exception '고칠 수 없는 제출입니다'; end if;
  insert into audit_logs (actor_id, action, target_table, target_id, diff)
    values (auth.uid(), 'pick_fields', 'school_submissions', sub_id::text, null);
end $$;
revoke all on function admin_set_submission_payload(uuid, jsonb) from public, anon;
grant execute on function admin_set_submission_payload(uuid, jsonb) to authenticated;

-- 3) Claude 읽기 전용 열쇠: 승인 대기 중인 교육과정 발췌 글자와 지금 제출 내용만 읽을 수 있음(쓰기·개인정보 없음).
--    열쇠 값은 표에 해시로만 저장. 열쇠 등록 SQL 한 줄은 Claude가 따로 알려 드림(열쇠 원문은 여기 적지 않음).
create extension if not exists pgcrypto with schema extensions;
create table if not exists reader_tokens (token_hash text primary key, note text, created_at timestamptz not null default now());
alter table reader_tokens enable row level security; -- 정책 없음 = 사이트·API로는 아무도 못 읽음

create or replace function reader_pending_curriculum(token text) returns setof jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from reader_tokens where token_hash = encode(extensions.digest(token, 'sha256'), 'hex')) then
    raise exception '열쇠가 맞지 않습니다';
  end if;
  return query
    select jsonb_build_object(
      'id', s.id, 'status', s.status, 'created_at', s.created_at, 'school', s.payload->>'name', 'slug', sc.slug,
      'curriculum', (s.payload->'curriculum_meta') - 'path',
      'submitted', jsonb_build_object('slogan', s.payload->'slogan', 'tags', s.payload->'tags', 'intro', s.payload->'intro', 'programs', s.payload->'programs'))
    from school_submissions s left join schools sc on sc.id = s.target_school_id
    where s.status in ('pending', 'needs_changes') and s.payload->'curriculum_meta' is not null
    order by s.created_at desc limit 20;
end $$;
revoke all on function reader_pending_curriculum(text) from public;
grant execute on function reader_pending_curriculum(text) to anon, authenticated;
