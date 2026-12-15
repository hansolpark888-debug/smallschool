-- 0015 비둘기 OX 퀴즈 (2026-12-15): 교직원 행사용 실시간 OX 퀴즈.
-- 참가자는 로그인 없이 닉네임으로 들어오고, 폰에서 O/X를 고르면 대형 화면의 비둘기가 그쪽으로 걸어갑니다.
-- 정답은 공개 전까지 아무도 읽을 수 없는 표(quiz_keys)에만 있습니다. 여러 번 실행해도 안전.

create table if not exists quiz_games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9-]{3,20}$'),
  title text not null default '비둘기 OX 퀴즈',
  stage text not null default 'prelim' check (stage in ('prelim', 'final')),
  phase text not null default 'lobby' check (phase in ('lobby', 'question', 'reveal', 'board', 'final_intro', 'champion')),
  q_index integer not null default -1,
  q_no integer not null default 0,
  q_total integer not null default 0,
  q_text text,
  answer text check (answer in ('O', 'X')),
  explain text,
  seconds integer not null default 15 check (seconds between 5 and 120),
  started_at timestamptz,
  ends_at timestamptz,
  finalists integer not null default 5 check (finalists between 1 and 30),
  o_count integer not null default 0,
  x_count integer not null default 0,
  out_names text[] not null default '{}',
  banner text,
  updated_at timestamptz not null default now()
);

create table if not exists quiz_secrets (
  game_id uuid primary key references quiz_games(id) on delete cascade,
  host_pin text not null
);

create table if not exists quiz_keys (
  game_id uuid not null references quiz_games(id) on delete cascade,
  stage text not null check (stage in ('prelim', 'final')),
  idx integer not null,
  q text not null check (char_length(q) between 1 and 200),
  a text not null check (a in ('O', 'X')),
  e text check (char_length(e) <= 200),
  primary key (game_id, stage, idx)
);

create table if not exists quiz_players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references quiz_games(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 10),
  color integer not null default 0 check (color between 0 and 29),
  side text not null default 'C' check (side in ('C', 'O', 'X')),
  score integer not null default 0,
  status text not null default 'alive' check (status in ('alive', 'finalist', 'out', 'champion')),
  out_round integer,
  joined_at timestamptz not null default now(),
  moved_at timestamptz not null default now()
);
create unique index if not exists quiz_players_name on quiz_players (game_id, lower(name));

create table if not exists quiz_player_keys (
  player_id uuid primary key references quiz_players(id) on delete cascade,
  secret text not null
);

create table if not exists quiz_chat (
  id bigserial primary key,
  game_id uuid not null references quiz_games(id) on delete cascade,
  player_id uuid references quiz_players(id) on delete set null,
  name text not null,
  color integer not null default 0,
  body text not null check (char_length(body) between 1 and 80),
  created_at timestamptz not null default now()
);
create index if not exists quiz_chat_game on quiz_chat (game_id, id desc);

alter table quiz_games enable row level security;
alter table quiz_secrets enable row level security;
alter table quiz_keys enable row level security;
alter table quiz_players enable row level security;
alter table quiz_player_keys enable row level security;
alter table quiz_chat enable row level security;

drop policy if exists "퀴즈 진행 상황 보기" on quiz_games;
create policy "퀴즈 진행 상황 보기" on quiz_games for select using (true);
drop policy if exists "퀴즈 참가자 보기" on quiz_players;
create policy "퀴즈 참가자 보기" on quiz_players for select using (true);
drop policy if exists "퀴즈 채팅 보기" on quiz_chat;
create policy "퀴즈 채팅 보기" on quiz_chat for select using (true);

revoke all on quiz_games, quiz_players, quiz_chat, quiz_secrets, quiz_keys, quiz_player_keys from anon, authenticated;
grant select on quiz_games, quiz_players, quiz_chat to anon, authenticated;

-- 실시간 알림 (이미 들어 있으면 건너뜀)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'quiz_games') then
    alter publication supabase_realtime add table quiz_games;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'quiz_players') then
    alter publication supabase_realtime add table quiz_players;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'quiz_chat') then
    alter publication supabase_realtime add table quiz_chat;
  end if;
end $$;
-- 참가자가 나가면(삭제) 화면에서도 지울 수 있게 옛 값 전체를 보냄
alter table quiz_players replica identity full;

-- 서버 시각 (폰마다 시계가 달라도 남은 시간을 똑같이 보이게)
create or replace function quiz_now() returns timestamptz language sql stable as $$ select now() $$;
grant execute on function quiz_now() to anon, authenticated;

create or replace function quiz_check(p_player uuid, p_secret text) returns quiz_players
language plpgsql security definer set search_path = public as $$
declare pl quiz_players;
begin
  select p.* into pl from quiz_players p join quiz_player_keys k on k.player_id = p.id
   where p.id = p_player and k.secret = p_secret;
  return pl;
end $$;
revoke all on function quiz_check(uuid, text) from public, anon, authenticated;

-- 참가: 같은 이름이 이미 있으면 'name_taken'
create or replace function quiz_join(p_code text, p_name text, p_color integer) returns json
language plpgsql security definer set search_path = public as $$
declare
  g quiz_games;
  nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  sec text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  pid uuid;
  st text := 'alive';
begin
  select * into g from quiz_games where code = p_code;
  if g.id is null then return json_build_object('error', 'no_game'); end if;
  if char_length(nm) < 1 or char_length(nm) > 10 then return json_build_object('error', 'bad_name'); end if;
  if (select count(*) from quiz_players where game_id = g.id) >= 60 then return json_build_object('error', 'full'); end if;
  if exists (select 1 from quiz_players where game_id = g.id and lower(name) = lower(nm)) then
    return json_build_object('error', 'name_taken');
  end if;
  if g.stage = 'final' then st := 'out'; end if; -- 결승 중에 들어오면 지붕에서 구경
  insert into quiz_players (game_id, name, color, status) values (g.id, nm, greatest(0, least(29, coalesce(p_color, 0))), st)
    returning id into pid;
  insert into quiz_player_keys values (pid, sec);
  return json_build_object('player_id', pid, 'secret', sec, 'game_id', g.id);
end $$;

-- 다시 접속(새로 고침): 비밀값이 맞으면 내 정보
create or replace function quiz_resume(p_player uuid, p_secret text) returns json
language plpgsql security definer set search_path = public as $$
declare pl quiz_players;
begin
  pl := quiz_check(p_player, p_secret);
  if pl.id is null then return json_build_object('error', 'not_found'); end if;
  return row_to_json(pl);
end $$;

-- O / X / 가운데(C)로 이동: 문제가 열려 있는 동안만
create or replace function quiz_move(p_player uuid, p_secret text, p_side text) returns text
language plpgsql security definer set search_path = public as $$
declare pl quiz_players; g quiz_games;
begin
  if p_side not in ('O', 'X', 'C') then return 'bad_side'; end if;
  pl := quiz_check(p_player, p_secret);
  if pl.id is null then return 'not_found'; end if;
  select * into g from quiz_games where id = pl.game_id;
  if g.phase <> 'question' or now() > g.ends_at + interval '400 milliseconds' then return 'closed'; end if;
  if (g.stage = 'prelim' and pl.status <> 'alive') or (g.stage = 'final' and pl.status <> 'finalist') then return 'not_playing'; end if;
  if pl.side = p_side then return 'ok'; end if;
  update quiz_players set side = p_side, moved_at = now() where id = pl.id;
  return 'ok';
end $$;

create or replace function quiz_say(p_player uuid, p_secret text, p_body text) returns text
language plpgsql security definer set search_path = public as $$
declare pl quiz_players; b text := btrim(coalesce(p_body, '')); last timestamptz;
begin
  pl := quiz_check(p_player, p_secret);
  if pl.id is null then return 'not_found'; end if;
  if char_length(b) < 1 then return 'empty'; end if;
  b := left(b, 80);
  select max(created_at) into last from quiz_chat where player_id = pl.id;
  if last is not null and now() - last < interval '1200 milliseconds' then return 'slow'; end if;
  insert into quiz_chat (game_id, player_id, name, color, body) values (pl.game_id, pl.id, pl.name, pl.color, b);
  return 'ok';
end $$;

-- 진행자 동작. p_pin이 맞아야 합니다.
create or replace function quiz_host(p_code text, p_pin text, p_action text, p_arg jsonb default '{}'::jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  g quiz_games;
  k quiz_keys;
  n integer;
  cutoff integer;
  alive_left integer;
  wrong integer;
  item jsonb;
  i integer;
  nm text[];
begin
  select * into g from quiz_games where code = p_code for update;
  if g.id is null then return json_build_object('error', 'no_game'); end if;
  if not exists (select 1 from quiz_secrets where game_id = g.id and host_pin = p_pin) then
    return json_build_object('error', 'bad_pin');
  end if;

  if p_action = 'check' then
    return json_build_object('ok', true);

  elsif p_action = 'questions' then
    -- 문제 목록 읽기 (진행자만)
    return json_build_object('ok', true,
      'prelim', coalesce((select json_agg(json_build_object('q', q, 'a', a, 'e', e) order by idx) from quiz_keys where game_id = g.id and stage = 'prelim'), '[]'::json),
      'final', coalesce((select json_agg(json_build_object('q', q, 'a', a, 'e', e) order by idx) from quiz_keys where game_id = g.id and stage = 'final'), '[]'::json));

  elsif p_action = 'save_questions' then
    delete from quiz_keys where game_id = g.id;
    i := 0;
    for item in select * from jsonb_array_elements(coalesce(p_arg->'prelim', '[]'::jsonb)) loop
      insert into quiz_keys values (g.id, 'prelim', i, left(btrim(item->>'q'), 200), upper(item->>'a'), nullif(left(btrim(coalesce(item->>'e', '')), 200), ''));
      i := i + 1;
    end loop;
    i := 0;
    for item in select * from jsonb_array_elements(coalesce(p_arg->'final', '[]'::jsonb)) loop
      insert into quiz_keys values (g.id, 'final', i, left(btrim(item->>'q'), 200), upper(item->>'a'), nullif(left(btrim(coalesce(item->>'e', '')), 200), ''));
      i := i + 1;
    end loop;
    update quiz_games set q_total = (select count(*) from quiz_keys where game_id = g.id and stage = g.stage), updated_at = now() where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'settings' then
    update quiz_games set
      title = coalesce(nullif(left(btrim(p_arg->>'title'), 40), ''), title),
      seconds = coalesce(least(120, greatest(5, (p_arg->>'seconds')::integer)), seconds),
      finalists = coalesce(least(30, greatest(1, (p_arg->>'finalists')::integer)), finalists),
      updated_at = now()
    where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'banner' then
    update quiz_games set banner = nullif(left(btrim(coalesce(p_arg->>'text', '')), 60), ''), updated_at = now() where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'next' then
    if g.phase = 'champion' then return json_build_object('error', 'ended'); end if;
    select * into k from quiz_keys where game_id = g.id and stage = g.stage and idx = g.q_index + 1;
    if k.q is null then return json_build_object('error', 'no_more'); end if;
    update quiz_players set side = 'C' where game_id = g.id;
    update quiz_games set phase = 'question', q_index = k.idx, q_no = k.idx + 1,
      q_total = (select count(*) from quiz_keys where game_id = g.id and stage = g.stage),
      q_text = k.q, answer = null, explain = null, o_count = 0, x_count = 0, out_names = '{}',
      started_at = now(), ends_at = now() + make_interval(secs => g.seconds), updated_at = now()
    where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'reveal' then
    if g.phase <> 'question' then return json_build_object('error', 'not_question'); end if;
    select * into k from quiz_keys where game_id = g.id and stage = g.stage and idx = g.q_index;
    if g.stage = 'prelim' then
      update quiz_players set score = score + 10 where game_id = g.id and status = 'alive' and side = k.a;
      select count(*) filter (where side = 'O'), count(*) filter (where side = 'X') into i, n
        from quiz_players where game_id = g.id and status = 'alive';
      update quiz_games set phase = 'reveal', answer = k.a, explain = k.e, o_count = i, x_count = n, ends_at = least(ends_at, now()), updated_at = now() where id = g.id;
    else
      select count(*) filter (where side = 'O'), count(*) filter (where side = 'X'),
             count(*) filter (where side <> k.a), count(*)
        into i, n, wrong, alive_left
        from quiz_players where game_id = g.id and status = 'finalist';
      nm := '{}';
      if wrong < alive_left then
        -- 틀린(또는 고르지 않은) 비둘기는 지붕으로
        select coalesce(array_agg(name order by name), '{}') into nm from quiz_players
          where game_id = g.id and status = 'finalist' and side <> k.a;
        update quiz_players set status = 'out', out_round = g.q_no
          where game_id = g.id and status = 'finalist' and side <> k.a;
      end if;
      update quiz_games set phase = 'reveal', answer = k.a, explain = k.e, o_count = i, x_count = n,
        out_names = nm, ends_at = least(ends_at, now()), updated_at = now() where id = g.id;
      if (select count(*) from quiz_players where game_id = g.id and status = 'finalist') = 1 then
        update quiz_players set status = 'champion' where game_id = g.id and status = 'finalist';
      end if;
      return json_build_object('ok', true, 'answer', k.a, 'out', nm, 'all_wrong', wrong = alive_left);
    end if;
    return json_build_object('ok', true, 'answer', k.a);

  elsif p_action = 'board' then
    update quiz_games set phase = 'board', updated_at = now() where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'to_final' then
    if g.stage = 'final' then return json_build_object('error', 'already_final'); end if;
    n := coalesce((p_arg->>'finalists')::integer, g.finalists);
    -- n등의 점수와 같은 사람은 모두 결승 진출
    select score into cutoff from quiz_players where game_id = g.id and status = 'alive'
      order by score desc offset greatest(0, n - 1) limit 1;
    if cutoff is null then
      update quiz_players set status = 'finalist' where game_id = g.id and status = 'alive';
    else
      update quiz_players set status = case when score >= cutoff then 'finalist' else 'out' end, out_round = case when score >= cutoff then null else 0 end
        where game_id = g.id and status = 'alive';
    end if;
    update quiz_players set side = 'C' where game_id = g.id;
    update quiz_games set stage = 'final', phase = 'final_intro', finalists = n, q_index = -1, q_no = 0,
      q_total = (select count(*) from quiz_keys where game_id = g.id and stage = 'final'),
      q_text = null, answer = null, explain = null, out_names = '{}', updated_at = now()
    where id = g.id;
    return json_build_object('ok', true, 'finalists', (select count(*) from quiz_players where game_id = g.id and status = 'finalist'));

  elsif p_action = 'finish' then
    -- 결승을 여기서 끝냄: 남은 결승 진출자 모두 우승(공동 우승)
    update quiz_players set status = 'champion' where game_id = g.id and status = 'finalist';
    update quiz_games set phase = 'champion', updated_at = now() where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'champion' then
    update quiz_games set phase = 'champion', updated_at = now() where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'kick' then
    delete from quiz_players where game_id = g.id and id = (p_arg->>'player_id')::uuid;
    return json_build_object('ok', true);

  elsif p_action = 'clear_chat' then
    delete from quiz_chat where game_id = g.id;
    update quiz_games set updated_at = now() where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'reset' then
    -- 처음부터 다시 (문제는 그대로, 참가자와 채팅은 지움)
    delete from quiz_chat where game_id = g.id;
    delete from quiz_players where game_id = g.id;
    update quiz_games set stage = 'prelim', phase = 'lobby', q_index = -1, q_no = 0,
      q_total = (select count(*) from quiz_keys where game_id = g.id and stage = 'prelim'),
      q_text = null, answer = null, explain = null, o_count = 0, x_count = 0, out_names = '{}', banner = null,
      started_at = null, ends_at = null, updated_at = now()
    where id = g.id;
    return json_build_object('ok', true);

  elsif p_action = 'restart_scores' then
    -- 참가자는 그대로 두고 점수·상태만 처음으로
    update quiz_players set score = 0, status = 'alive', out_round = null, side = 'C' where game_id = g.id;
    update quiz_games set stage = 'prelim', phase = 'lobby', q_index = -1, q_no = 0,
      q_total = (select count(*) from quiz_keys where game_id = g.id and stage = 'prelim'),
      q_text = null, answer = null, explain = null, o_count = 0, x_count = 0, out_names = '{}',
      started_at = null, ends_at = null, updated_at = now()
    where id = g.id;
    return json_build_object('ok', true);
  end if;

  return json_build_object('error', 'bad_action');
end $$;

revoke all on function quiz_join(text, text, integer) from public;
revoke all on function quiz_resume(uuid, text) from public;
revoke all on function quiz_move(uuid, text, text) from public;
revoke all on function quiz_say(uuid, text, text) from public;
revoke all on function quiz_host(text, text, text, jsonb) from public;
grant execute on function quiz_join(text, text, integer) to anon, authenticated;
grant execute on function quiz_resume(uuid, text) to anon, authenticated;
grant execute on function quiz_move(uuid, text, text) to anon, authenticated;
grant execute on function quiz_say(uuid, text, text) to anon, authenticated;
grant execute on function quiz_host(text, text, text, jsonb) to anon, authenticated;
