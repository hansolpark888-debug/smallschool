-- 작은학교 이음 데이터베이스 한 번에 만들기 (Supabase SQL Editor 에 통째로 붙여 넣고 Run)
-- 순서: 0001 표·권한 → 0002 자동 초안 → 0003 학교 유형 → 0004 사이트 접근 권한 → 0005 학교 댓글 → 지원정책 → 실제 학교 272곳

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

