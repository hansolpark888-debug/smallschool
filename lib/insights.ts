// 학교 화면 '아이 한 명에게 돌아가는 것'·'해마다 전학 온 아이들' 자료.
// data/school-insights.json 은 scripts/build-insights.py 가 학교알리미 공개용 데이터와 학구도 공공데이터로 만듭니다.
// 학교끼리 순위·비교는 만들지 않고, 그 학교 화면에서만 보여 줍니다.
import raw from '@/data/school-insights.json';
import rawMiddle from '@/data/middle/middle-insights.json';

export type Insight = {
  per_child?: {
    teacher?: { students: number; teachers: number };
    books?: { per: number; total: number };
    field?: { per: number; total: number };
  };
  /** [학년도, 전입 학생 수] (2022~2025학년도) */
  moved_in?: [number, number][];
  /** 중학교: 한 해 수업일수(학년 가운데 가장 긴 값) */
  school_days?: number;
  /** 중학교: 장학금 수혜 건수(2026 공시) */
  scholarships?: number;
};

const data = raw as unknown as { meta: { made: string }; schools: Record<string, Insight> };
const middle = rawMiddle as unknown as { meta: { made: string }; schools: Record<string, Insight> };

/** 앱 안 기본 자료의 학교 번호(si-…)로 찾습니다. 데이터베이스 모드에서는 public_id 를 넘겨 주세요. */
export function getInsight(id: string | undefined | null): Insight | null {
  if (!id) return null;
  return data.schools[id] || middle.schools[id] || null;
}

/** 2025 교육기본통계 초등학교 교원 1인당 학생 수(교육부·한국교육개발원, 2025-04-01 기준) */
export const NATIONAL_STUDENTS_PER_TEACHER = 12.1;
/** 초등학교 보통 교실 한 칸 넓이(약 9m×7.5m) */
export const CLASSROOM_M2 = 67.5;
