-- 학교 홈페이지 자동 초안 (0001 다음에 SQL Editor 에서 실행)
-- 학교 홈페이지 공개 페이지에서 모은 글로 만든 소개 초안. 원문은 저장하지 않고 출처 URL·제목·수집 시각과 분석 결과만 저장합니다.
-- 관리자가 '공개'로 바꾼 초안만, 그리고 학교가 직접 고친 적이 없는 학교에서만 공개 화면에 "자동 작성 초안"으로 보입니다.
create table if not exists school_auto_drafts (
  school_id uuid primary key references schools(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  method text not null check (method in ('ai', 'keyword')),
  analysis jsonb not null,
  sources jsonb not null check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) > 0),
  attachments jsonb not null default '[]',
  collected_at timestamptz not null,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz
);
alter table school_auto_drafts enable row level security;
drop policy if exists "자동 초안 읽기" on school_auto_drafts;
-- 공개된 초안은 누구나, 아직 검토 전 초안은 로그인한 학교 담당자(양식에서 불러오기)와 관리자만
create policy "자동 초안 읽기" on school_auto_drafts for select using (
  (status = 'published' and exists (select 1 from schools s where s.id = school_id and s.is_published))
  or (status = 'draft' and auth.uid() is not null)
  or has_role('admin'));
drop policy if exists "자동 초안 관리" on school_auto_drafts;
create policy "자동 초안 관리" on school_auto_drafts for all using (has_role('admin')) with check (has_role('admin'));
drop policy if exists "관리자 기록 쓰기" on audit_logs;
create policy "관리자 기록 쓰기" on audit_logs for insert with check (has_role('admin') and actor_id = auth.uid());
