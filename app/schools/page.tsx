import SchoolFinder from '@/components/SchoolFinder';
import { getSchools } from '@/lib/data';
import { TAGS } from '@/lib/sample-data';
import { AREAS } from '@/lib/regions';
import { toLite } from '@/lib/lite';
import { SCHOOL_TYPES } from '@/lib/school-types';
import { isDemoMode, useSampleSchools } from '@/lib/config';
import { REAL_META, isStandard } from '@/lib/real-schools';
import Link from 'next/link';
import { areaPath } from '@/lib/seo';
import { groupOf } from '@/lib/regions';
import { shuffle } from '@/lib/news';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학교 찾기', description: '전국 전교생 60명 이하 작은 초등학교를 지역·관심 분야·지도로 찾아보세요.', alternates: { canonical: '/schools' } };

export default async function SchoolsPage() {
  const schools = await getSchools();
  // 첫 화면에서 옮겨 온 숫자 한 줄 (2026-12-06)
  const std = schools.filter(isStandard);
  const total = std.reduce((a, s) => a + (s.total_students || 0), 0);
  const stats = `작은 초등학교 ${std.length}곳 · 학생 ${total.toLocaleString('ko-KR')}명` + (isDemoMode && useSampleSchools ? ' · 가상 예시' : ` · 전교생 ${REAL_META.max_students}명 이하`);
  return (
    <>
      {/* Suspense 로 감싸면 React 가 큰 목록을 '나중에 끼워 넣기'로 따로 보내, 휴대폰에서 아래 링크 묶음만 먼저 보이는 일이 있어(2026-12-08) 첫 화면에 바로 그립니다 */}
      {/* 학교 순서는 열 때마다 무작위(2026-12-11 사용자 결정: 늘 위에 뜨는 학교가 없게, 순서가 순위처럼 보이지 않게). 검색·필터 결과도 이 순서를 따름 */}
      <SchoolFinder schools={shuffle(schools).map((s) => toLite(s))} regions={AREAS} tags={TAGS} types={SCHOOL_TYPES} stats={stats} />
      <nav className="section meta" aria-label="시·도별 학교 목록"><Link href="/stats">전국 작은학교 통계</Link> · <Link href="/lists/city">도시형 작은학교</Link> · <Link href="/lists/rural-study">농산어촌 유학 학교</Link><br />시·도별 목록: {Object.keys(AREAS).filter((a) => schools.some((s) => groupOf(s.region_sido) === a)).map((a, i) => <span key={a}>{i ? ' · ' : ''}<Link href={areaPath(a)}>{a}</Link></span>)}</nav>
    </>
  );
}
