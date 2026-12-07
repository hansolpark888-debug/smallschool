-- 0010 응원 한마디(학교 댓글) 끄기 (2026-12-07)
-- 화면에서 응원 한마디 기능을 없앴습니다. 표(school_comments)와 이미 남은 글은 지우지 않고 보존하되,
-- 누구나 새 글을 쓰거나 남은 글을 읽던 권한은 닫습니다. 관리자 지우기 권한만 남깁니다.
-- 표가 없는 데이터베이스(운영 서버는 0005를 실행한 적 없음, 2026-12-07 확인)에서는 아무 일도 하지 않습니다. 여러 번 실행해도 괜찮습니다.
do $$
begin
  if to_regclass('public.school_comments') is null then return; end if;
  drop policy if exists "댓글 쓰기" on school_comments;
  drop policy if exists "댓글 보기" on school_comments;
  drop policy if exists "댓글 보기(관리자)" on school_comments;
  create policy "댓글 보기(관리자)" on school_comments for select using (has_role('admin'));
end $$;
