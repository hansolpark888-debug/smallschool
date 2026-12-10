import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSchools } from '@/lib/data';
import { AREAS, groupOf, isJeonnamGwangju } from '@/lib/regions';
import { REAL_META, isStandard } from '@/lib/real-schools';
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
  // 학교 수·학생 수는 60명 이하 기준 학교만('특별 추가' 학교는 목록에만 보이고 숫자에선 뺌)
  const std = list.filter(isStandard);
  const students = std.reduce((a, s) => a + (s.total_students || 0), 0);
  return { area, list, groups, students, count: std.length };
}

export async function generateMetadata({ params }: { params: Promise<{ area: string }> }): Promise<Metadata> {
  const d = await load((await params).area);
  if (!d) return { title: '지역을 찾을 수 없음', robots: { index: false } };
  const title = `${d.area} 작은학교 ${d.count}곳`;
  const description = `${d.area} 전교생 ${REAL_META.max_students}명 이하 초등학교 ${d.count}곳(학생 ${d.students.toLocaleString('ko-KR')}명)을 시·군·구별로 모았습니다. 학교알리미 ${REAL_META.year} 공시 기준.`;
  return { title, description, alternates: { canonical: areaPath(d.area) }, openGraph: { title, description, url: areaPath(d.area) } };
}

export default async function RegionPage({ params }: { params: Promise<{ area: string }> }) {
  const d = await load((await params).area);
  if (!d) notFound();
  const detailed = isJeonnamGwangju(d.area);
  return (
    <>
      <nav className="meta"><Link href="/schools">학교 찾기</Link> › {d.area}</nav>
      <h1>{d.area} 작은학교 {d.count}곳</h1>
      <p className="meta">전교생 {REAL_META.max_students}명 이하 초등학교 · 학생 {d.students.toLocaleString('ko-KR')}명 · {d.groups.length}개 시·군·구</p>
      {detailed ? null : <p className="meta">학교 소개와 특색교육은 차례로 정리하고 있어요.</p>}
      <p className="row"><Link className="btn small" href={`/schools?area=${encodeURIComponent(d.area)}`}>지도로 보기</Link></p>
      {d.groups.map(([sg, list]) => (
        <section className="section" key={sg} id={`sg-${encodeURIComponent(sg)}`}>
          <h2>{sg} <span className="meta">{list.filter(isStandard).length}곳</span></h2>
          <ul className="region-list">
            {list.map((s) => (
              <li key={s.slug}><Link href={`/schools/${s.slug}`}>{s.name}</Link> {s.special_add ? <span className="badge special">특별 추가</span> : null} <span className="meta">학생 {s.total_students ?? '—'}명{s.tags.length ? ` · ${s.tags.slice(0, 3).join(', ')}` : ''}</span></li>
            ))}
          </ul>
        </section>
      ))}
      <p className="meta">다른 지역: {Object.keys(AREAS).filter((a) => a !== d.area).map((a, i) => <span key={a}>{i ? ' · ' : ''}<Link href={areaPath(a)}>{a}</Link></span>)}</p>
    </>
  );
}
