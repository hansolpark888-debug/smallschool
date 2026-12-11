import Link from 'next/link';
import { getSchools } from '@/lib/data';
import { REAL_META, isStandard } from '@/lib/real-schools';
import { groupOf, SIDO_ORDER } from '@/lib/regions';
import { areaPath } from '@/lib/seo';
import { LISTS } from '@/lib/lists';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: '전국 작은학교 통계',
  description: `전국 전교생 ${REAL_META.max_students}명 이하 초등학교 수와 학생 수를 시·도별, 학교 규모별로 정리했습니다. 학교알리미 ${REAL_META.year} 공시 기준.`,
  alternates: { canonical: '/stats' }
};

// 전국 작은학교 통계: 앱 안 학교알리미 공시 자료만으로 계산(추정·전망 없음)
export default async function StatsPage() {
  const all = (await getSchools()).filter((s) => s.verification_status !== 'sample' && isStandard(s));
  const sum = (xs: typeof all) => xs.reduce((a, s) => a + (s.total_students || 0), 0);
  const total = sum(all);
  const rows = SIDO_ORDER.map((a) => { const xs = all.filter((s) => groupOf(s.region_sido) === a); return { a, n: xs.length, st: sum(xs), city: xs.filter((s) => s.type === '동 지역').length }; }).filter((r) => r.n).sort((x, y) => y.n - x.n);
  const max = Math.max(...rows.map((r) => r.n));
  const bands = [[0, 10], [11, 20], [21, 30], [31, 40], [41, 50], [51, 60]].map(([lo, hi]) => ({ label: lo === 0 ? '10명 이하' : `${lo}~${hi}명`, n: all.filter((s) => s.total_students != null && s.total_students >= lo && s.total_students <= hi).length }));
  const bmax = Math.max(...bands.map((b) => b.n));
  const city = all.filter((s) => s.type === '동 지역').length;
  return (
    <>
      <h1>전국 작은학교 통계</h1>
      <p className="meta">전교생 {REAL_META.max_students}명 이하 초등학교(분교 포함) · {REAL_META.year}년 기준</p>
      <dl className="hero-stats home-stats">
        <div><dt>작은 초등학교</dt><dd>{all.length.toLocaleString('ko-KR')}<small>곳</small></dd></div>
        <div><dt>학생</dt><dd>{total.toLocaleString('ko-KR')}<small>명</small></dd></div>
        <div><dt>학교당 평균</dt><dd>{(total / all.length).toFixed(1)}<small>명</small></dd></div>
      </dl>

      <section className="section"><h2>시·도별 작은학교</h2>
        <div className="bars" role="list">{rows.map((r) => (
          <Link className="bar-row" role="listitem" key={r.a} href={areaPath(r.a)}><span className="bar-l">{r.a}</span><span className="bar"><i style={{ width: `${(r.n / max) * 100}%` }} /></span><span className="bar-v">{r.n}곳 · {r.st.toLocaleString('ko-KR')}명</span></Link>))}</div>
        </section>

      <section className="section"><h2>학교 규모(전교생 수)</h2>
        <div className="bars" role="list">{bands.map((b) => (
          <div className="bar-row" role="listitem" key={b.label}><span className="bar-l">{b.label}</span><span className="bar"><i style={{ width: `${(b.n / bmax) * 100}%` }} /></span><span className="bar-v">{b.n}곳</span></div>))}</div>
      </section>

      <section className="section"><h2>도시와 농산어촌</h2>
        <p>도시(동 지역) <b>{city}곳</b> · 읍·면 지역 <b>{all.length - city}곳</b>. 작은학교의 {Math.round(((all.length - city) / all.length) * 100)}%가 읍·면에 있지만, 도시 한가운데에도 작은학교가 있어요.</p>
        <p className="row">{LISTS.map((l) => <Link key={l.slug} className="btn secondary small" href={`/lists/${l.slug}`}>{l.title} 목록</Link>)}</p>
      </section>
      <section className="section"><h2>지역별 응원 점수</h2>
        <p>놀이터 게임으로 모인 지역·학교별 응원 점수는 <Link href="/cheer">응원 점수판</Link>에서 볼 수 있어요.</p>
      </section>
      <p className="meta">통폐합·휴교로 학교 수는 달라질 수 있어요.</p>
    </>
  );
}
