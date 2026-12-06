import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSchools } from '@/lib/data';
import { AREAS, groupOf, isJeonnamGwangju } from '@/lib/regions';
import { REAL_META } from '@/lib/real-schools';
import { areaPath } from '@/lib/seo';

export const dynamic = 'force-dynamic';

// 시·도별 작은학교 목록. 검색엔진과 공유용 고유 주소(/regions/전남광주). 지도·필터는 학교 찾기 화면에서.
async function load(raw: string) {
  const area = groupOf(decodeURIComponent(raw));
  if (!AREAS[area]) return null;
  const list = (await getSchools()).filter((s) => groupOf(s.region_sido) === area && s.verification_status !== 'sample');
  if (!list.length) return null;
  const bySg = new Map<string, typeof list>();
  for (const sg of AREAS[area]) bySg.set(sg, []);
  for (const s of list) { if (!bySg.has(s.region_sigungu)) bySg.set(s.region_sigungu, []); bySg.get(s.region_sigungu)!.push(s); }
  const groups = [...bySg].filter(([, v]) => v.length).map(([sg, v]) => [sg, v.sort((a, b) => a.name.localeCompare(b.name, 'ko'))] as const);
  const students = list.reduce((a, s) => a + (s.total_students || 0), 0);
  return { area, list, groups, students };
}

export async function generateMetadata({ params }: { params: Promise<{ area: string }> }): Promise<Metadata> {
  const d = await load((await params).area);
  if (!d) return { title: '지역을 찾을 수 없음', robots: { index: false } };
  const title = `${d.area} 작은학교 ${d.list.length}곳`;
  const description = `${d.area} 전교생 ${REAL_META.max_students}명 이하 초등학교 ${d.list.length}곳(학생 ${d.students.toLocaleString('ko-KR')}명)을 시·군·구별로 모았습니다. 학교알리미 ${REAL_META.year} 공시 기준.`;
  return { title, description, alternates: { canonical: areaPath(d.area) }, openGraph: { title, description, url: areaPath(d.area) } };
}

export default async function RegionPage({ params }: { params: Promise<{ area: string }> }) {
  const d = await load((await params).area);
  if (!d) notFound();
  const detailed = isJeonnamGwangju(d.area);
  return (
    <>
      <nav className="meta"><Link href="/schools">학교 찾기</Link> › {d.area}</nav>
      <h1>{d.area} 작은학교 {d.list.length}곳</h1>
      <p className="meta">전교생 {REAL_META.max_students}명 이하 초등학교 · 학생 {d.students.toLocaleString('ko-KR')}명 · {d.groups.length}개 시·군·구 · 학교알리미 {REAL_META.year} 공시</p>
      {detailed ? null : <p className="meta">이 지역은 학교알리미 공시 정보부터 보여 드려요. 학교 소개와 특색교육은 차례로 정리하고 있어요. 분야가 비어 있으면 &lsquo;아직 확인 전&rsquo;이라는 뜻이에요(운영하지 않는다는 뜻이 아님).</p>}
      <p className="row"><Link className="btn small" href={`/schools?area=${encodeURIComponent(d.area)}`}>지도로 보기</Link></p>
      {d.groups.map(([sg, list]) => (
        <section className="section" key={sg} id={`sg-${encodeURIComponent(sg)}`}>
          <h2>{sg} <span className="meta">{list.length}곳</span></h2>
          <ul className="region-list">
            {list.map((s) => (
              <li key={s.slug}><Link href={`/schools/${s.slug}`}>{s.name}</Link> <span className="meta">학생 {s.total_students ?? '—'}명{s.tags.length ? ` · ${s.tags.slice(0, 3).join(', ')}` : ''}</span></li>
            ))}
          </ul>
        </section>
      ))}
      <p className="meta">다른 지역: {Object.keys(AREAS).filter((a) => a !== d.area).map((a, i) => <span key={a}>{i ? ' · ' : ''}<Link href={areaPath(a)}>{a}</Link></span>)}</p>
    </>
  );
}
