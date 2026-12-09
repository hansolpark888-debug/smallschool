-- 0013 관리자 화면 '보기 전용' 숫자 PIN (2026-12-09)
-- 승인·답변·숨기기 같은 쓰기는 여전히 메일 로그인한 관리자만 됩니다. PIN 으로는 읽기만 합니다.
-- PIN 은 bcrypt 해시로만 저장, 5번 틀리면 15분 잠금, 성공 없이 20번 틀리면 관리자가 PIN 을 새로 정할 때까지 잠금.
-- 보기 열쇠(토큰)는 해시로만 저장, 12시간 뒤 만료. 여러 번 실행해도 안전.

create table if not exists admin_view_pin (
  id integer primary key default 1 check (id = 1),
  pin_hash text not null,
  fails integer not null default 0,        -- 연속으로 틀린 수(5가 되면 15분 잠금 후 0)
  fails_total integer not null default 0,  -- 마지막 성공 이후 틀린 총수(20이면 PIN 새로 정할 때까지 잠금)
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists admin_view_sessions (
  token_hash text primary key,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table admin_view_pin enable row level security;
alter table admin_view_sessions enable row level security;
revoke all on admin_view_pin from anon, authenticated;
revoke all on admin_view_sessions from anon, authenticated;

-- 관리자(메일 로그인)가 6자리 PIN 정하기. 새로 정하면 잠금이 풀리고 기존 보기 열쇠는 모두 끊김.
create or replace function admin_set_view_pin(pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not has_role('admin') then raise exception '관리자만 PIN 을 정할 수 있습니다'; end if;
  if pin is null or pin !~ '^[0-9]{6}$' then raise exception 'PIN 은 숫자 6자리로 정해 주세요'; end if;
  if pin ~ '^(.)\1{5}$' or pin in ('123456', '654321', '012345', '543210') then raise exception '너무 쉬운 숫자예요. 다른 6자리로 정해 주세요'; end if;
  insert into admin_view_pin (id, pin_hash) values (1, extensions.crypt(pin, extensions.gen_salt('bf', 10)))
  on conflict (id) do update set pin_hash = excluded.pin_hash, fails = 0, fails_total = 0, locked_until = null, updated_at = now();
  update admin_view_sessions set expires_at = now() where expires_at > now();
  insert into audit_logs (actor_id, action, target_table, target_id) values (auth.uid(), 'set_view_pin', 'admin_view_pin', '1');
end $$;

create or replace function admin_view_pin_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r admin_view_pin;
begin
  if not has_role('admin') then raise exception '관리자만 볼 수 있습니다'; end if;
  select * into r from admin_view_pin where id = 1;
  return jsonb_build_object('set', r.id is not null, 'locked_until', r.locked_until, 'fails_total', coalesce(r.fails_total, 0), 'updated_at', r.updated_at);
end $$;

-- PIN 확인. 틀린 횟수 기록이 되돌려지지 않도록 예외 대신 결과(jsonb)로 알려 줌.
create or replace function admin_pin_open(pin text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare r admin_view_pin; tok text;
begin
  select * into r from admin_view_pin where id = 1 for update;
  if r.id is null then return jsonb_build_object('ok', false, 'reason', 'no_pin'); end if;
  if r.fails_total >= 20 then return jsonb_build_object('ok', false, 'reason', 'blocked'); end if;
  if r.locked_until is not null and r.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'until', r.locked_until);
  end if;
  if pin is null or pin !~ '^[0-9]{6}$' or extensions.crypt(pin, r.pin_hash) <> r.pin_hash then
    if r.fails + 1 >= 5 then
      update admin_view_pin set fails = 0, fails_total = fails_total + 1, locked_until = now() + interval '15 minutes' where id = 1;
      return jsonb_build_object('ok', false, 'reason', 'locked', 'until', now() + interval '15 minutes');
    end if;
    update admin_view_pin set fails = fails + 1, fails_total = fails_total + 1 where id = 1;
    return jsonb_build_object('ok', false, 'reason', 'wrong', 'left', 5 - (r.fails + 1));
  end if;
  update admin_view_pin set fails = 0, fails_total = 0, locked_until = null where id = 1;
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into admin_view_sessions (token_hash, expires_at) values (encode(extensions.digest(tok, 'sha256'), 'hex'), now() + interval '12 hours');
  return jsonb_build_object('ok', true, 'token', tok);
end $$;

create or replace function admin_view_close(token text) returns void
language sql security definer set search_path = public, extensions as $$
  update admin_view_sessions set expires_at = now() where token_hash = encode(extensions.digest(token, 'sha256'), 'hex') and expires_at > now();
$$;

-- 보기 전용 자료 한 번에. 관리자 화면과 같은 모양(제출·대상 학교·소식·질문·방문·기록). 교육과정 발췌 글자·PDF 위치는 뺌.
create or replace function admin_view_snapshot(token text, sub_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare subs jsonb; ids uuid[];
begin
  if token is null or not exists (select 1 from admin_view_sessions where token_hash = encode(extensions.digest(token, 'sha256'), 'hex') and expires_at > now()) then
    return null;
  end if;
  select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('payload', case when s.payload ? 'curriculum_meta' and jsonb_typeof(s.payload->'curriculum_meta') = 'object'
            then jsonb_set(s.payload, '{curriculum_meta}', (s.payload->'curriculum_meta') - 'text' - 'path') else s.payload end) order by s.created_at), '[]'::jsonb),
         array_agg(s.target_school_id) filter (where s.target_school_id is not null)
    into subs, ids
    from school_submissions s
   where case when sub_status = 'open' then s.status::text in ('pending', 'needs_changes') else s.status::text = sub_status end;
  return jsonb_build_object(
    'subs', subs,
    'targets', coalesce((select jsonb_agg(to_jsonb(sc) || jsonb_build_object(
        'school_profiles', (select to_jsonb(p) from school_profiles p where p.school_id = sc.id),
        'grade_stats', coalesce((select jsonb_agg(jsonb_build_object('grade', g.grade, 'students', g.students)) from grade_stats g where g.school_id = sc.id), '[]'::jsonb),
        'school_stat_overrides', coalesce((select jsonb_agg(jsonb_build_object('field', o.field, 'value', o.value)) from school_stat_overrides o where o.school_id = sc.id), '[]'::jsonb)))
      from schools sc where sc.id = any(coalesce(ids, '{}'))), '[]'::jsonb),
    'news', coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
        select jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'is_public', n.is_public, 'created_at', n.created_at, 'school_id', n.school_id,
               'schools', jsonb_build_object('name', sc.name, 'youtube_id', sc.youtube_id)) x
          from school_news n left join schools sc on sc.id = n.school_id order by n.created_at desc limit 30) t), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
        select jsonb_build_object('id', q.id, 'nickname', q.nickname, 'body', q.body, 'answer', q.answer, 'status', q.status, 'created_at', q.created_at) x
          from site_questions q order by q.created_at desc limit 60) t), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('kind', v.kind, 'source', v.source, 'count', v.count)) from visit_daily v where v.day >= current_date - 30), '[]'::jsonb),
    'logs', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
        select jsonb_build_object('id', l.id, 'action', l.action, 'target_table', l.target_table, 'target_id', l.target_id, 'at', l.at) x
          from audit_logs l order by l.at desc limit 20) t), '[]'::jsonb)
  );
end $$;

revoke all on function admin_set_view_pin(text) from public, anon;
revoke all on function admin_view_pin_status() from public, anon;
revoke all on function admin_pin_open(text) from public;
revoke all on function admin_view_close(text) from public;
revoke all on function admin_view_snapshot(text, text) from public;
grant execute on function admin_set_view_pin(text) to authenticated;
grant execute on function admin_view_pin_status() to authenticated;
grant execute on function admin_pin_open(text) to anon, authenticated;
grant execute on function admin_view_close(text) to anon, authenticated;
grant execute on function admin_view_snapshot(text, text) to anon, authenticated;
