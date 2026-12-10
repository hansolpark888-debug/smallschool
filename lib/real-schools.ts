// 실제 학교: 학교알리미(schoolinfo.go.kr) 공개용 데이터에서 학생 60명 이하 초등학교만 고른 목록.
//  - data/real-schools.json: 전남·광주 272곳. 소개글·특색교육·학구 해설까지 정리 (scripts/import-schoolinfo.mjs + enrich-schoolinfo.mjs)
//  - data/national-schools.json: 그 밖의 전국 1,459곳. 공시 기본 정보 (scripts/import-national.mjs) + 소개글·분야·특색 (scripts/merge-national-intros.py, 학교알리미 특색사업 계획서·홈페이지 근거)
// 소개·통학 등 자료에 없는 칸은 비워 두고 화면에서 '아직 정리 전'으로 보입니다. 꾸며 넣지 않습니다.
import raw from '@/data/real-schools.json';
import natRaw from '@/data/national-schools.json';
// 특별 추가: 60명 기준 밖이지만 사용자가 특별히 소개하기로 한 학교(scripts/build-special-schools.py). 통계·학교 수에는 넣지 않음
import specialRaw from '@/data/special-schools.json';
// 학구도 안내서비스 학교 번호(이 학교 화면으로 바로 열기). scripts/match-schoolzone-ids.py 로 학교 이름 검색 결과를 좌표로 맞춘 값.
import zoneIds from '@/data/hakgu/schoolzone-ids.json';
import type { School } from './types';

type RawSchool = Omit<School, 'intro' | 'care' | 'transport' | 'consultation' | 'catchment'> & { intro: string; care: string; transport: string; consultation: string; catchment: string };
type Meta = { year: string; downloaded: string; max_students: number; source: string; count: number; tag_counts?: Record<string, number>; enriched?: { homepage: { read: number; tried: number } | null } };
const data = raw as unknown as { meta: Meta; schools: RawSchool[] };
const nat = natRaw as unknown as { meta: Meta; schools: RawSchool[] };
const special = specialRaw as unknown as { schools: RawSchool[] };

export const REAL_META = { ...data.meta, count: data.schools.length + nat.schools.length, jn_count: data.schools.length, national_downloaded: nat.meta.downloaded, special_count: special.schools.length };
const ZONE_IDS = zoneIds as Record<string, string>;
const zoneUrl = (s: RawSchool) => ZONE_IDS[s.id] ? `https://schoolzone.emac.kr/gis/gis.do?schoolId=${ZONE_IDS[s.id]}&schoolClass=SICATC1002` : s.schoolzone_url;
const fix = (s: RawSchool): School => ({
  ...s,
  schoolzone_url: zoneUrl(s),
  intro: s.intro || null,
  care: s.care || null,
  transport: s.transport || null,
  consultation: s.consultation || null,
  catchment: s.catchment || null
});
export const REAL_SCHOOLS: School[] = [...data.schools.map(fix), ...nat.schools.map(fix), ...special.schools.map(fix)];
/** 60명 이하 기준 학교만(통계·학교 수용). '특별 추가' 학교는 뺌 */
export const isStandard = (s: Pick<School, 'special_add'>) => !s.special_add;
export const REAL_SCHOOL_TYPES = ['읍·면 지역', '동 지역'];
