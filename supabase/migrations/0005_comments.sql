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
