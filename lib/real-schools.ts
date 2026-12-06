// 실제 학교: 학교알리미(schoolinfo.go.kr) 공개용 데이터에서 학생 60명 이하 초등학교만 고른 목록.
// 만들기: node scripts/import-schoolinfo.mjs ... --out data/real-schools.json  (README "실제 학교 자료" 참고)
// 분야(tags)는 scripts/enrich-schoolinfo.mjs 가 근거(tag_basis)와 함께 붙입니다. 소개·통학은 자료에 없어 비워 둡니다(화면에 "확인 안 됨").
import raw from '@/data/real-schools.json';
import type { School } from './types';

type RawSchool = Omit<School, 'intro' | 'care' | 'transport' | 'consultation'> & { intro: string; care: string; transport: string; consultation: string };
const data = raw as unknown as { meta: { year: string; downloaded: string; max_students: number; source: string; count: number; tag_counts?: Record<string, number>; enriched?: { homepage: { read: number; tried: number } | null } }; schools: RawSchool[] };

export const REAL_META = data.meta;
export const REAL_SCHOOLS: School[] = data.schools.map((s) => ({
  ...s,
  intro: s.intro || null,
  care: s.care || null,
  transport: s.transport || null,
  consultation: s.consultation || null
}));
export const REAL_SCHOOL_TYPES = ['읍·면 지역', '동 지역'];
