-- 0009 통학버스 게임 순위 (2026-12-07): 지역 대항전·학교 응원.
-- 판마다 줄을 남기지 않고 '이번 주 · 지역(또는 학교)별 합계'만 셉니다.
-- 이름·로그인·IP·기기 정보는 저장하지 않습니다. 여러 번 실행해도 안전.

create table if not exists game_weekly (
  week date not null,                                   -- 그 주 월요일(한국 시각)
  kind text not null check (kind in ('sido', 'school')),
  key text not null check (char_length(key) between 1 and 40), -- 시·도 이름 또는 학교 slug
  plays integer not null default 0,
  score bigint not null default 0,
  primary key (week, kind, key)
);
create index if not exists game_weekly_rank on game_weekly (week, kind, score desc);

-- 서버 전체에 1분당 받는 판 수 상한 (장난으로 숫자를 부풀리는 것 막기)
create table if not exists game_minute (
  minute timestamptz primary key,
  n integer not null default 0
);

alter table game_weekly enable row level security;
alter table game_minute enable row level security;
drop policy if exists "게임 순위 보기" on game_weekly;
create policy "게임 순위 보기" on game_weekly for select using (true);
revoke insert, update, delete on game_weekly from anon, authenticated;
revoke all on game_minute from anon, authenticated;
grant select on game_weekly to anon, authenticated;

create or replace function submit_game(p_score integer, p_sido text, p_slug text) returns text
language plpgsql security definer set search_path = public as $$
declare
  wk date := date_trunc('week', now() at time zone 'Asia/Seoul')::date;
  m timestamptz := date_trunc('minute', now());
  cnt integer;
begin
  if p_score is null or p_score < 0 or p_score > 40000 then return 'bad_score'; end if;
  if p_sido is null or p_sido !~ '^[가-힣]{2,6}$' then return 'bad_sido'; end if;
  if p_slug is not null and p_slug !~ '^si-S[0-9]{6,12}$' then return 'bad_school'; end if;
  insert into game_minute (minute, n) values (m, 1) on conflict (minute) do update set n = game_minute.n + 1 returning n into cnt;
  if cnt > 300 then return 'busy'; end if;
  delete from game_minute where minute < now() - interval '1 hour';
  insert into game_weekly (week, kind, key, plays, score) values (wk, 'sido', p_sido, 1, p_score)
    on conflict (week, kind, key) do update set plays = game_weekly.plays + 1, score = game_weekly.score + excluded.score;
  if p_slug is not null then
    insert into game_weekly (week, kind, key, plays, score) values (wk, 'school', p_slug, 1, p_score)
      on conflict (week, kind, key) do update set plays = game_weekly.plays + 1, score = game_weekly.score + excluded.score;
  end if;
  return 'ok';
end $$;
revoke all on function submit_game(integer, text, text) from public;
grant execute on function submit_game(integer, text, text) to anon, authenticated;
