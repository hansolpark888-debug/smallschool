-- 0006: 전국판 — 시도 값 허용 (광주·전남은 기존 '광주권'·'전남권' 그대로)
-- 여러 번 실행해도 같은 결과가 됩니다.
alter table schools drop constraint if exists schools_region_area_check;
alter table schools add constraint schools_region_area_check
  check (region_area in ('광주권', '전남권', '서울', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'));
