-- 0014 사이트 전체 방문 집계 (2026-12-10): 모든 화면이 열릴 때마다 1씩 셈(중복 포함, 사용자 요청 "당분간 중복 카운팅 괜찮음").
-- 날짜·화면 묶음·출처 종류별 숫자만 저장. IP·쿠키·방문자 구분 값은 저장하지 않음. 여러 번 실행해도 안전.

create table if not exists site_visit_daily (
  day date not null default current_date,
  section text not null,
  source text not null,
  count integer not null default 0,
  primary key (day, section, source)
);
alter table site_visit_daily enable row level security;
revoke all on site_visit_daily from anon, authenticated;

create or replace function count_page(p_section text, p_source text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_section is null or p_section !~ '^[a-z-]{1,20}$' then p_section := 'other'; end if;
  if p_source not in ('direct', 'search', 'sns', 'internal', 'qr', 'banner', 'share', 'card', 'ad', 'feed', 'other') then p_source := 'other'; end if;
  insert into site_visit_daily (day, section, source, count) values ((now() at time zone 'Asia/Seoul')::date, p_section, p_source, 1)
  on conflict (day, section, source) do update set count = site_visit_daily.count + 1;
end $$;
revoke all on function count_page(text, text) from public;
grant execute on function count_page(text, text) to anon, authenticated;

-- 관리자(메일 로그인) 또는 숫자 PIN 보기 열쇠가 있을 때만 날짜별 숫자를 돌려줌
create or replace function site_visit_stats(token text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not (has_role('admin') or (token is not null and exists (select 1 from admin_view_sessions
      where token_hash = encode(extensions.digest(token, 'sha256'), 'hex') and expires_at > now()))) then
    return null;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('day', day, 'section', section, 'source', source, 'count', count)) from site_visit_daily), '[]'::jsonb);
end $$;
revoke all on function site_visit_stats(text) from public;
grant execute on function site_visit_stats(text) to anon, authenticated;

-- 이전 기록 옮겨 담기: 12-07부터 센 학교 화면 방문을 '학교 화면'으로 한 번만 넣음
insert into site_visit_daily (day, section, source, count)
select day, 'school', source, sum(count) from visit_daily where kind = 'view' group by day, source
on conflict (day, section, source) do nothing;
