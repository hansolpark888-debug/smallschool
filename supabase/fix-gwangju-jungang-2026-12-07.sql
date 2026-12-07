-- 광주중앙초 특색교육 바로잡기 (2026-12-07, 교사 확인)
-- 운영 DB에 승인된 학교 정보가 앱 자료 위에 덮여 옛 분야(독서·토론·소인수학급 등)가 보이는 것을 고칩니다.
-- 분야는 새 목록으로, 소개글은 비워서 앱 자료(새 소개글)를 쓰게 합니다. 돌봄·상담 안내는 그대로 둡니다.
update school_profiles
set education_tags = array['숲·생태','텃밭·농사','음악·오케스트라','국악·전통','연극·뮤지컬','미술·공예','마을연계','영화·영상제작','돌봄'],
    introduction = null
where school_id = (select id from schools where slug = 'si-S050000233');

select education_tags, introduction is null as intro_from_app, care, consultation_guide, school_edited_at
from school_profiles where school_id = (select id from schools where slug = 'si-S050000233');
