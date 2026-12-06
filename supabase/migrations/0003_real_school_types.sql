-- 0003: 실제 학교(학교알리미 공개용 데이터) 유형 허용
-- 학교알리미 자료로는 섬 학교·도심 여부를 알 수 없어, 주소로 나눈 "읍·면 지역 / 동 지역"을 씁니다.
-- 여러 번 실행해도 같은 결과가 됩니다.
alter table schools drop constraint if exists schools_type_check;
alter table schools add constraint schools_type_check
  check (type in ('도심 소규모', '농산어촌', '도서(섬)', '읍·면 지역', '동 지역'));
