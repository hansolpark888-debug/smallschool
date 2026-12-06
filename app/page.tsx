import Link from 'next/link';
import SchoolCard from '@/components/SchoolCard';
import HeroArt from '@/components/HeroArt';
import { getPolicies, getSchools } from '@/lib/data';
import { REGIONS, TAG_GROUPS } from '@/lib/sample-data';
import { isDemoMode, useSampleSchools } from '@/lib/config';
import { REAL_META } from '@/lib/real-schools';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [schools, policies] = await Promise.all([getSchools(), getPolicies()]);
  // 둘러볼 학교 3곳: 열 때마다 무작위, 첫 실증학교 광주중앙초는 항상 그중 하나(자리도 무작위) (사용자 요청 2026-12-06)
  const PINNED = '광주중앙초등학교';
  const pool = schools.filter((s) => s.name !== PINNED);
  const recent: typeof schools = [];
  while (recent.length < 2 && pool.length) recent.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  const pin = schools.find((s) => s.name === PINNED);
  if (pin) recent.splice(Math.floor(Math.random() * (recent.length + 1)), 0, pin);
  const counts: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};
  schools.forEach((s) => { counts[s.region_sigungu] = (counts[s.region_sigungu] || 0) + 1; s.tags.forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; }); });
  const hp = REAL_META.enriched?.homepage;
  const total = schools.reduce((a, s) => a + (s.total_students || 0), 0);
  const realDemo = isDemoMode && !useSampleSchools;
  return (
    <>
      <section className="hero"><div className="hero-card hero-navy">
        <HeroArt>
          <div className="hero-copy">
            <p className="hero-lock"><svg viewBox="6 0 68 76" width="22" height="25" aria-hidden="true"><g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M18 34V72h44V34" stroke="#fff" strokeWidth="8" /><circle cx="40" cy="45" r="8" fill="#ffd23f" /><path d="M26 72c0-11 6-17 14-17s14 6 14 17z" fill="#ffd23f" /><path d="M10 37 40 15l30 22" stroke="#fff" strokeWidth="9" /></g></svg>작은학교 이음</p>
            <h1>작아도 <em>오지게</em> 키우는 학교</h1>
            <p className="hero-sub">전남광주 작은학교를 한눈에 찾아보세요</p>
          </div>
        </HeroArt>
        <dl className="hero-stats">
          <div><dt>작은 초등학교</dt><dd>{schools.length}<small>곳</small></dd></div>
          <div><dt>학생</dt><dd>{total.toLocaleString('ko-KR')}<small>명</small></dd></div>
          <div><dt>지원 정책</dt><dd>{policies.length}<small>건</small></dd></div>
        </dl>
        <p className="meta hero-src">{isDemoMode ? (useSampleSchools ? '가상 예시' : `학교알리미 ${REAL_META.year} 공시 · 학생 ${REAL_META.max_students}명 이하`) : '등록된 학교'}</p>
        <form className="search" role="search" action="/schools">
          <input id="home-q" name="q" type="search" placeholder="학교, 지역, 활동(승마·요트…)" aria-label="학교 검색" />
          <button className="btn" type="submit">찾기</button>
        </form>
      </div></section>
      <section className="section"><h2>지역으로 찾기</h2>
        <div className="area-list">{Object.keys(REGIONS).map((a) => {
          const n = REGIONS[a].reduce((m, sg) => m + (counts[sg] || 0), 0);
          return (
            <details className="area" key={a}>
              <summary><b>{a}</b><span className="meta">{REGIONS[a].length}개 {a === '광주권' ? '구' : '시·군'} · 학교 {n}곳</span></summary>
              <div className="chips">{REGIONS[a].map((sg) => <Link key={sg} className={'chip' + (counts[sg] ? '' : ' chip-dim')} href={`/schools?sigungu=${encodeURIComponent(sg)}`}>{sg}{counts[sg] ? <span className="chip-n">{counts[sg]}</span> : null}</Link>)}</div>
            </details>
          );
        })}</div>
      </section>
      <section className="section"><h2>관심 분야로 찾기</h2>
        <div className="tag-groups">{TAG_GROUPS.map((g) => <div className="tag-group" key={g.name}><span className="tg-name">{g.name}</span>
          <div className="chips">{g.tags.filter((t) => tagCounts[t]).map((t) => <Link key={t} className={'chip' + (tagCounts[t] ? '' : ' chip-dim')} href={`/schools?tag=${encodeURIComponent(t)}`}>{t}{tagCounts[t] ? <span className="chip-n">{tagCounts[t]}</span> : null}</Link>)}</div></div>)}</div>
      </section>
      <Link className="support-cta" href="/support"><span><b>전학·정주 지원 정책 {policies.length}건</b><br /><span className="meta">농산어촌유학 체류비, 시·군 전입 지원 · 출처와 확인일 표시</span></span><span aria-hidden="true">›</span></Link>
      <section className="section">
        <div className="toolbar"><h2>둘러볼 학교</h2><Link href="/schools">전체 보기</Link></div>
        <div className="list">{recent.map((s) => <SchoolCard key={s.slug} s={s} />)}</div>
        <p className="meta">볼 때마다 바뀌어요 · 추천 순위 아님</p>
      </section>
    </>
  );
}
