-- 0017 비둘기 OX 퀴즈: 새 문제 때 가운데 선 위에 비둘기를 위에서 아래까지 고르게 세움 (2026-12-15)
create or replace function quiz_gather() returns trigger language plpgsql security definer set search_path = public as $$
declare n integer; cols integer; rws integer;
begin
  if new.phase = 'question' and (old.phase is distinct from 'question' or old.q_index is distinct from new.q_index or old.stage is distinct from new.stage) then
    select count(*) into n from quiz_players
      where game_id = new.id and ((new.stage = 'prelim' and status = 'alive') or (new.stage = 'final' and status = 'finalist'));
    if n > 0 then
      cols := case when n > 14 then 3 when n > 7 then 2 else 1 end;
      rws := ceil(n::numeric / cols);
      with r as (
        select id, row_number() over (order by md5(id::text || new.q_index::text || new.stage)) - 1 as k
        from quiz_players
        where game_id = new.id and ((new.stage = 'prelim' and status = 'alive') or (new.stage = 'final' and status = 'finalist'))
      )
      update quiz_players p set
        side = 'C',
        u = ((r.k % cols) - (cols - 1) / 2.0) * 1.0,
        v = -11 + ((r.k / cols) + case when (r.k % cols) % 2 = 1 then 0.5 else 0 end) * (22.0 / greatest(1, rws))
      from r where p.id = r.id;
    end if;
  end if;
  return new;
end $$;
