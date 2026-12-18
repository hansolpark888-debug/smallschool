import SchoolFinder from '@/components/SchoolFinder';
import { getMiddleSchools } from '@/lib/data';
import { TAGS } from '@/lib/sample-data';
import { AREAS } from '@/lib/regions';
import { toLite } from '@/lib/lite';
import { SCHOOL_TYPES } from '@/lib/school-types';
import { MIDDLE_META } from '@/lib/middle-schools';
import { shuffle } from '@/lib/news';
import LevelTabs from '@/components/LevelTabs';
import { REAL_SCHOOLS, isStandard } from '@/lib/real-schools';

// 작은 중학교 찾기 (2026-12-18 사용자 결정: 중학교도 초등과 같은 기준 '전교생 60명 이하'로 먼저, 고등학교는 나중에)
export const dynamic = 'force-dynamic';
export const metadata = { title: '작은 중학교 찾기', description: '전국 전교생 60명 이하 작은 중학교를 지역·지도로 찾아보세요. 작은 초등학교를 졸업하면 이어지는 중학교도 함께 볼 수 있어요.', alternates: { canonical: '/middle' } };

export default async function MiddlePage() {
  const schools = await getMiddleSchools();
  const total = schools.reduce((a, s) => a + (s.total_students || 0), 0);
  const tags = TAGS.filter((t) => schools.some((s) => s.tags.includes(t)));
  const stats = `작은 중학교 ${schools.length}곳 · 학생 ${total.toLocaleString('ko-KR')}명 · 전교생 ${MIDDLE_META.max_students}명 이하 · 학교알리미 ${MIDDLE_META.year} 공시`;
  return (
    <>
      <LevelTabs now="mid" elem={REAL_SCHOOLS.filter(isStandard).length} mid={schools.length} />
      <SchoolFinder schools={shuffle(schools).map((s) => toLite(s))} regions={AREAS} tags={tags} types={SCHOOL_TYPES} stats={stats} storeKey="ieum.filters.middle" extraLinks={false} title="작은 중학교 찾기" />
      <section className="section">
        <h2>중학교는 어떻게 배정되나요?</h2>
        <p>중학교는 교육감이 정한 <b>학교군</b>(중학교 여러 곳을 묶은 구역, 지원·추첨)이나 <b>중학구</b>(중학교 한 곳만 있는 구역, 추첨 없이)로 배정해요. 많은 지역이 <b>졸업하는 초등학교</b>가 속한 구역을 기준으로 배정하고, 작은학교로 주소를 옮기지 않고 전학 온 아이에게 따로 정한 규칙(자유학구 등)이 있는 곳도 있어요.</p>
        <p>그래서 작은 초등학교 화면에서 &lsquo;졸업하면 이어지는 중학교&rsquo;를 함께 보여 드려요. 시·도와 해마다 세부 방식이 다르니 정확한 배정은 관할 교육지원청에 꼭 확인해 주세요.</p>
        <p className="meta">근거: 초·중등교육법 시행령 제68조(중학교 입학방법) · 학구도 공공데이터 2026.9(중학교 학교군·중학구)</p>
      </section>
    </>
  );
}
