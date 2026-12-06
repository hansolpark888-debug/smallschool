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
