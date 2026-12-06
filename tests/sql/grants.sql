-- Supabase 는 public 표에 anon/authenticated 권한을 기본으로 주고 RLS 로 막습니다. 같은 조건을 재현.
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage on all sequences in schema public to anon, authenticated;
