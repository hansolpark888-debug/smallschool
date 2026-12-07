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
