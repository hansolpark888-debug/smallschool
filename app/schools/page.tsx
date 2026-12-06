import { Suspense } from 'react';
import SchoolFinder from '@/components/SchoolFinder';
import { getSchools } from '@/lib/data';
import { TAGS } from '@/lib/sample-data';
import { REGIONS } from '@/lib/regions';
import { toLite } from '@/lib/lite';
import { SCHOOL_TYPES } from '@/lib/school-types';
import { isDemoMode, useSampleSchools } from '@/lib/config';
import { REAL_META } from '@/lib/real-schools';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학교 찾기' };

export default async function SchoolsPage() {
  const schools = await getSchools();
  // 첫 화면에서 옮겨 온 숫자 한 줄 (2026-12-06)
  const total = schools.reduce((a, s) => a + (s.total_students || 0), 0);
  const stats = `작은 초등학교 ${schools.length}곳 · 학생 ${total.toLocaleString('ko-KR')}명` + (isDemoMode && useSampleSchools ? ' · 가상 예시' : ` · 학교알리미 ${REAL_META.year} 공시, 학생 ${REAL_META.max_students}명 이하`);
  return (
    <>
      <Suspense fallback={<p className="meta">불러오는 중…</p>}>
        <SchoolFinder schools={schools.map((s) => toLite(s))} regions={REGIONS} tags={TAGS} types={SCHOOL_TYPES} stats={stats} />
      </Suspense>
    </>
  );
}
