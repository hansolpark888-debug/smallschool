-- 0007 소식피드·선한 광고·유튜브 대표영상 (2026-12-06)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run (여러 번 실행해도 안전)
-- 원칙: 관리자가 학교 수정을 승인할 때만 소식·무료 홍보가 생김. 사진·영상 파일은 저장하지 않고 유튜브 영상 ID만 저장.

alter table schools add column if not exists youtube_id text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$');
alter table schools add column if not exists youtube_title text check (youtube_title is null or char_length(youtube_title) <= 60);
alter table schools add column if not exists promotion_until timestamptz;   -- 선한 광고 종료 시각(이 시각 전까지 광고 후보)
alter table schools add column if not exists last_verified_at timestamptz;  -- 학교가 정보를 마지막으로 확인(승인)한 시각

create table if not exists school_news (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  kind text not null check (kind in ('new', 'program', 'profile', 'care', 'consult', 'stats', 'video')),
  title text not null check (char_length(title) <= 80),
  summary text not null default '' check (char_length(summary) <= 200),
  tags text[] not null default '{}',
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists school_news_recent on school_news (created_at desc) where is_public;
create index if not exists school_news_school on school_news (school_id, created_at desc);

alter table school_news enable row level security;
drop policy if exists "공개 소식 읽기" on school_news;
create policy "공개 소식 읽기" on school_news for select using (is_public and exists (select 1 from schools s where s.id = school_id and s.is_published) or has_role('admin'));
drop policy if exists "관리자 소식 쓰기" on school_news;
create policy "관리자 소식 쓰기" on school_news for all using (has_role('admin')) with check (has_role('admin'));

grant select, insert, update, delete on school_news to anon, authenticated;
