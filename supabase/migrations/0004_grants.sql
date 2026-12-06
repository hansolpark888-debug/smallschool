-- 새 Supabase 프로젝트는 SQL 로 만든 표에 사이트(anon/authenticated) 권한을 자동으로 주지 않을 수 있음 (2026-12-06 실제 배포에서 permission denied 확인).
-- 누가 무엇을 읽고 쓸지는 모든 표에 켜 둔 RLS 규칙이 정하므로, 여기서는 문만 열어 둠.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;
