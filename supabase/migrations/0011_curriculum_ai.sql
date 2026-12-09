-- 0011: 교육과정 PDF 보관함 + AI 다듬기 '학교당 하루 1번' + 관리자 항목별 승인 (2026-12-09)
-- Supabase → SQL Editor 에 통째로 붙여넣고 Run. 여러 번 실행해도 괜찮습니다.

-- 1) AI 사용 기록에 '어느 학교' 칸 추가 (하루 1번 제한을 학교 기준으로 셈)
alter table ai_usage add column if not exists school_key text;
alter table ai_usage add column if not exists result jsonb; -- 그날 만든 결과(다시 불러오기용, 문서 원문은 저장 안 함)
create index if not exists ai_usage_school_at on ai_usage (school_key, at);
drop policy if exists "AI 사용 결과 저장" on ai_usage;
create policy "AI 사용 결과 저장" on ai_usage for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "AI 사용 취소" on ai_usage;
create policy "AI 사용 취소" on ai_usage for delete to authenticated using (user_id = auth.uid() and result is null);

-- 2) 교육과정 PDF 비공개 보관함. 공개 주소 없음. 올린 사람과 관리자만 열 수 있음. 한 파일 50MB, PDF만.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('curriculum', 'curriculum', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "교육과정 올리기" on storage.objects;
create policy "교육과정 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'curriculum' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "교육과정 보기" on storage.objects;
create policy "교육과정 보기" on storage.objects for select to authenticated
  using (bucket_id = 'curriculum' and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role('admin')));

-- 3) 관리자 항목별 승인: 승인 전에 '지금 그대로 둘' 항목을 제출 내용에서 지금 공개 값으로 바꿔 둠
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

-- 4) 이 학교가 오늘(한국 시간) AI 다듬기를 이미 썼는지 — 다른 담당자 기록도 세야 해서 함수로 확인
create or replace function ai_school_used_today(key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from ai_usage where school_key = key
                 and at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'));
$$;
revoke all on function ai_school_used_today(text) from public, anon;
grant execute on function ai_school_used_today(text) to authenticated;
