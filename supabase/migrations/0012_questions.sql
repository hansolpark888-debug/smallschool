-- 0012 묻고 답하기 (2026-12-09): 누구나 운영자에게 공개 질문, 운영자가 확인·답변한 글만 소식에 보임.
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run (여러 번 실행해도 안전)
-- 받는 것: 별명(20자)·질문(800자)·작성 시각뿐. 로그인·이메일·IP·기기 정보는 저장하지 않습니다.

create table if not exists site_questions (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 1 and 20),
  body text not null check (char_length(body) between 5 and 800),
  status text not null default 'pending' check (status in ('pending', 'public', 'hidden')), -- 확인 전 / 공개 / 숨김
  answer text check (answer is null or char_length(answer) <= 2000),
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists site_questions_public on site_questions (created_at desc) where status = 'public';

-- 1분당 받는 질문 수 상한(도배 막기)
create table if not exists question_minute (minute timestamptz primary key, n integer not null default 0);

alter table site_questions enable row level security;
alter table question_minute enable row level security;
drop policy if exists "공개 질문 읽기" on site_questions;
create policy "공개 질문 읽기" on site_questions for select using (status = 'public' or has_role('admin'));
drop policy if exists "관리자 질문 관리" on site_questions;
create policy "관리자 질문 관리" on site_questions for all using (has_role('admin')) with check (has_role('admin'));
revoke all on site_questions from anon;
grant select on site_questions to anon;
grant select, update, delete on site_questions to authenticated; -- 실제로는 위 정책 때문에 관리자만 고치고 지움
revoke all on question_minute from anon, authenticated;

-- 질문 보내기: 확인 전(pending) 상태로만 들어감
create or replace function submit_question(p_nickname text, p_body text) returns text
language plpgsql security definer set search_path = public as $$
declare
  m timestamptz := date_trunc('minute', now());
  cnt integer;
  waiting integer;
begin
  p_nickname := btrim(coalesce(p_nickname, '')); p_body := btrim(coalesce(p_body, ''));
  if char_length(p_nickname) < 1 or char_length(p_nickname) > 20 then return 'bad_name'; end if;
  if char_length(p_body) < 5 or char_length(p_body) > 800 then return 'bad_body'; end if;
  insert into question_minute (minute, n) values (m, 1) on conflict (minute) do update set n = question_minute.n + 1 returning n into cnt;
  if cnt > 20 then return 'busy'; end if;
  delete from question_minute where minute < now() - interval '1 hour';
  select count(*) into waiting from site_questions where status = 'pending';
  if waiting >= 300 then return 'busy'; end if;
  insert into site_questions (nickname, body) values (p_nickname, p_body);
  return 'ok';
end $$;
revoke all on function submit_question(text, text) from public;
grant execute on function submit_question(text, text) to anon, authenticated;
