-- 광주중앙초 돌봄·늘봄 비용 안내 바로잡기 (2026-12-08, 교사 확인)
-- 늘봄학교는 전액 무료, 돌봄교실은 간식비 부담. 앱 자료(data/real-schools.json)에 이미 반영됨.
-- 운영 DB에 예전 돌봄 안내가 남아 앱 자료를 덮는 경우에만 실행하세요. 비우면 앱 자료의 새 안내가 보입니다.
update school_profiles
set care = null
where school_id = (select id from schools where slug = 'si-S050000233');

select care is null as care_from_app from school_profiles
where school_id = (select id from schools where slug = 'si-S050000233');
