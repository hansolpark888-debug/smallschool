-- 0011: 교육과정 발췌본 보관함 + 관리자 항목별 승인 + Claude 읽기 전용 열쇠 (2026-12-09)
-- Supabase → SQL Editor 에 통째로 붙여넣고 Run. 여러 번 실행해도 괜찮습니다.

-- 1) 교육과정 발췌본 PDF 비공개 보관함. 공개 주소 없음. 올린 사람과 관리자만 열 수 있음. 한 파일 50MB, PDF만.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('curriculum', 'curriculum', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "교육과정 올리기" on storage.objects;
create policy "교육과정 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'curriculum' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "교육과정 보기" on storage.objects;
create policy "교육과정 보기" on storage.objects for select to authenticated
  using (bucket_id = 'curriculum' and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role('admin')));

-- 2) 관리자 항목별 승인 + 다듬은 글 넣기: 승인 전에 '지금 그대로 둘' 항목을 제출 내용에서 지금 공개 값으로 바꿔 둠
create or replace function admin_set_submission_payload(sub_id uuid, new_payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role('admin') then raise exception '관리자만 할 수 있습니다'; end if;
  update school_submissions set payload = new_payload, updated_at = now()
   where id = sub_id and status in ('pending', 'needs_changes');
  if not found then raise exception '고칠 수 없는 제출입니다'; end if;
  insert into audit_logs (actor_id, action, target_table, target_id, diff)
    values (auth.uid(), 'pick_fields', 'school_submissions', sub_id::text, null);
end $$;
revoke all on function admin_set_submission_payload(uuid, jsonb) from public, anon;
grant execute on function admin_set_submission_payload(uuid, jsonb) to authenticated;

-- 3) Claude 읽기 전용 열쇠: 승인 대기 중인 교육과정 발췌 글자와 지금 제출 내용만 읽을 수 있음(쓰기·개인정보 없음).
--    열쇠 값은 표에 해시로만 저장. 열쇠 등록 SQL 한 줄은 Claude가 따로 알려 드림(열쇠 원문은 여기 적지 않음).
create extension if not exists pgcrypto with schema extensions;
create table if not exists reader_tokens (token_hash text primary key, note text, created_at timestamptz not null default now());
alter table reader_tokens enable row level security; -- 정책 없음 = 사이트·API로는 아무도 못 읽음

create or replace function reader_pending_curriculum(token text) returns setof jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from reader_tokens where token_hash = encode(extensions.digest(token, 'sha256'), 'hex')) then
    raise exception '열쇠가 맞지 않습니다';
  end if;
  return query
    select jsonb_build_object(
      'id', s.id, 'status', s.status, 'created_at', s.created_at, 'school', s.payload->>'name', 'slug', sc.slug,
      'curriculum', (s.payload->'curriculum_meta') - 'path',
      'submitted', jsonb_build_object('slogan', s.payload->'slogan', 'tags', s.payload->'tags', 'intro', s.payload->'intro', 'programs', s.payload->'programs'))
    from school_submissions s left join schools sc on sc.id = s.target_school_id
    where s.status in ('pending', 'needs_changes') and s.payload->'curriculum_meta' is not null
    order by s.created_at desc limit 20;
end $$;
revoke all on function reader_pending_curriculum(text) from public;
grant execute on function reader_pending_curriculum(text) to anon, authenticated;
