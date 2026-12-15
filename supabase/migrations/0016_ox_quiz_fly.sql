-- 0016 비둘기 OX 퀴즈: 버튼 대신 지도를 눌러 비둘기를 날려 보내는 방식 (2026-12-15)
alter table quiz_players add column if not exists u real not null default 0;
alter table quiz_players add column if not exists v real not null default 0;

-- 비둘기를 운동장의 (u, v) 지점으로 날려 보냄. u<0 은 O 구역, u>0 은 X 구역, 가운데 선(|u|<1.5)은 무응답.
create or replace function quiz_fly(p_player uuid, p_secret text, p_u real, p_v real) returns text
language plpgsql security definer set search_path = public as $$
declare pl quiz_players; g quiz_games; uu real; vv real; sd text;
begin
  if p_u is null or p_v is null or p_u <> p_u or p_v <> p_v then return 'bad'; end if;
  pl := quiz_check(p_player, p_secret);
  if pl.id is null then return 'not_found'; end if;
  select * into g from quiz_games where id = pl.game_id;
  if (g.stage = 'prelim' and pl.status <> 'alive') or (g.stage = 'final' and pl.status <> 'finalist') then return 'not_playing'; end if;
  if g.phase = 'champion' then return 'closed'; end if;
  if g.phase = 'question' and now() > g.ends_at + interval '300 milliseconds' then return 'closed'; end if;
  if now() - pl.moved_at < interval '250 milliseconds' then return 'slow'; end if;
  uu := greatest(-22, least(22, p_u));
  vv := greatest(-12, least(12, p_v));
  sd := case when uu < -1.5 then 'O' when uu > 1.5 then 'X' else 'C' end;
  if g.phase = 'question' then
    update quiz_players set u = uu, v = vv, side = sd, moved_at = now() where id = pl.id;
  else
    update quiz_players set u = uu, v = vv, moved_at = now() where id = pl.id;
  end if;
  return sd;
end $$;
revoke all on function quiz_fly(uuid, text, real, real) from public;
grant execute on function quiz_fly(uuid, text, real, real) to anon, authenticated;

-- 새 문제가 열리면 참가 중인 비둘기는 모두 가운데 선으로 모임
create or replace function quiz_gather() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.phase = 'question' and (old.phase is distinct from 'question' or old.q_index is distinct from new.q_index or old.stage is distinct from new.stage) then
    update quiz_players set u = 0, side = 'C'
      where game_id = new.id and ((new.stage = 'prelim' and status = 'alive') or (new.stage = 'final' and status = 'finalist'));
  end if;
  return new;
end $$;
drop trigger if exists quiz_gather on quiz_games;
create trigger quiz_gather after update on quiz_games for each row execute function quiz_gather();
