import Link from 'next/link';
import SchoolCard from '@/components/SchoolCard';
import HeroArt from '@/components/HeroArt';
import { getMiddleSchools, getNews, getPolicies, getPromos, getSchools } from '@/lib/data';
import { nextMiddleOf } from '@/lib/middle-schools';
import { NewsCard } from '@/components/NewsFeed';
import GoodAd from '@/components/GoodAd';
import { adFor, dailyIntros, mixDaily, shuffle } from '@/lib/news';
import { listNews } from '@/lib/lists';
import { AREAS, groupOf } from '@/lib/regions';

export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: '/' } };

// 첫 화면(휴대폰 한 화면)은 입구 두 개, 아래로 내리면 숫자·지역·분야·정책·둘러볼 학교 (사용자 요청 2026-12-06)
export default async function Home() {
  const [schools, policies, news, promos, middles] = await Promise.all([getSchools(), getPolicies(), getNews(3), getPromos(), getMiddleSchools()]);
  const ad = promos.length ? adFor(shuffle(promos)[0]) : null;
  // 학교 소식이 3개가 안 되면 '오늘의 작은학교'(이미 정리된 소개글)로 채움
  const homeNews = news.length >= 3 ? news : [...news, ...mixDaily(dailyIntros(schools, groupOf, { perGroup: 1, skip: new Set(news.flatMap((n) => (n.school ? [n.school.slug] : []))) }), listNews(schools)).slice(0, 3 - news.length)];
  // 둘러볼 학교 3곳: 열 때마다 무작위, 첫 실증학교 광주중앙초는 항상 그중 하나(자리도 무작위) (사용자 요청 2026-12-06)
  const PINNED = '광주중앙초등학교';
  const pool = schools.filter((s) => s.name !== PINNED);
  const recent: typeof schools = [];
  while (recent.length < 2 && pool.length) recent.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  const pin = schools.find((s) => s.name === PINNED);
  if (pin) recent.splice(Math.floor(Math.random() * (recent.length + 1)), 0, pin);
  const counts: Record<string, number> = {};
  schools.forEach((s) => { if (s.special_add) return; const g = groupOf(s.region_sido); const k = g + '|' + s.region_sigungu; counts[k] = (counts[k] || 0) + 1; counts[g] = (counts[g] || 0) + 1; });
  // 작은 중학교 (2026-12-18 사용자 결정: 학교 중심, 초등→중학교로 이어지는 '9년 작은학교'를 보여 줌)
  const midCounts: Record<string, number> = {};
  middles.forEach((s) => { const g = groupOf(s.region_sido); midCounts[g] = (midCounts[g] || 0) + 1; });
  const elemN = schools.filter((x) => !x.special_add).length;
  const midBySlug = new Map(middles.map((m) => [m.slug, m]));
  const pairs = schools.flatMap((e) => {
    if (e.special_add) return [];
    const n = nextMiddleOf(e.public_id || e.id);
    const m = n && n.middle_count === 1 && n.middle[0]?.id ? midBySlug.get(n.middle[0].id) : null;
    return m ? [{ e, m, km: n!.middle[0].km }] : [];
  });
  const pairCount = schools.filter((e) => !e.special_add && nextMiddleOf(e.public_id || e.id)?.middle.some((m) => m.id)).length;
  const pair = pairs.length ? pairs[Math.floor(Math.random() * pairs.length)] : null;
  return (
    <>
      <section className="hero hero-min"><div className="hero-card hero-navy">
        <HeroArt>
          <div className="hero-copy">
            <p className="hero-area"><b>{schools.some((x) => !['광주권', '전남권'].includes(x.region_sido)) ? '전국' : '전남광주'}</b> 작은학교 {(elemN + middles.length).toLocaleString('ko-KR')}곳</p>
            <h1>작아서 <em>더 크게</em> 자라는 학교</h1>
            <p className="hero-sub">작은학교를 찾는 가족과<br />아이를 기다리는 초·중학교를 잇습니다</p>
          </div>
        </HeroArt>
        {/* 입구 단추 글씨는 구글 검색 설명에 이어 붙어 보이지 않게 제외 (2026-12-07) */}
        <div className="bridge" data-nosnippet="">
          <Link className="bridge-side" href="/match"><svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true"><g fill="none" stroke="#1b3a8c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="14" cy="11" r="5" /><path d="M5 34c0-9 4-14 9-14s9 5 9 14" /></g><circle cx="29" cy="20" r="4" fill="#ffd23f" /><path d="M22 35c0-6 3-9 7-9s7 3 7 9z" fill="#ffd23f" /></svg><span className="bridge-who">학부모·학생</span><b>우리 아이에게<br />맞는 학교 찾기</b><span className="bridge-go">학교 찾기 ›</span></Link>
          <span className="bridge-knot" aria-hidden="true"><i /><i /></span>
          <Link className="bridge-side" href="/school"><svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true"><path d="M10 30 32 12l22 18v24H10z" fill="none" stroke="#1b3a8c" strokeWidth="6" strokeLinejoin="round" /><circle cx="32" cy="40" r="7" fill="#ffc933" /></svg><span className="bridge-who">작은학교</span><b>우리 학교<br />홍보하기</b><span className="bridge-go">학교 알리기 ›</span></Link>
        </div>
        {middles.length ? <nav className="level-row" aria-label="학교급으로 찾기"><Link href="/schools">작은 초등학교 <b>{elemN.toLocaleString('ko-KR')}</b></Link><Link href="/middle">작은 중학교 <b>{middles.length.toLocaleString('ko-KR')}</b></Link></nav> : null}
      </div></section>
      {pair ? (
        <section className="section nine-years">
          <h2>초등부터 중학교까지,<br />9년을 작은학교에서</h2>
          <p className="meta">작은 초등학교 {pairCount.toLocaleString('ko-KR')}곳은 졸업하면 작은 중학교로 이어져요. 오늘 둘러볼 곳이에요.</p>
          <div className="nine-pair">
            <Link className="nine-school" href={`/schools/${pair.e.slug}`}><span className="meta">{pair.e.region_sigungu} · 초등학교</span><b>{pair.e.name}</b><span>학생 {pair.e.total_students}명</span></Link>
            <span className="nine-arrow" aria-hidden="true">›</span>
            <Link className="nine-school mid" href={`/schools/${pair.m.slug}`}><span className="meta">{pair.km != null ? `약 ${pair.km}km` : ''} · 중학교</span><b>{pair.m.name}</b><span>학생 {pair.m.total_students}명</span></Link>
          </div>
          <p className="meta">학구도 공공데이터 2026.9 기준 · 정확한 배정은 교육지원청에 확인 · 볼 때마다 바뀌어요</p>
        </section>) : null}
      <section className="section home-news">
        <div className="toolbar"><h2>작은학교의 새로운 소식</h2><Link href="/news">전체 보기</Link></div>
        {homeNews.length || ad ? <div className="news-list">{homeNews.map((n) => <NewsCard key={n.id} n={n} />)}{ad ? <GoodAd ad={ad} /> : null}</div> : null}
        {!ad ? <aside className="news-cta"><p><b>학교 담당자 선생님께</b><br />선한 광고는 모든 작은학교를 차례로 한 번씩 소개해요. 따로 준비할 것은 없어요.</p><Link className="btn small" href="/school">학교 담당자 화면 ›</Link></aside> : null}
      </section>
      <section className="section"><h2>지역으로 찾기</h2>
        <div className="area-grid">{Object.keys(AREAS).filter((a) => counts[a]).map((a) => (
          <Link className={a === "전남광주" ? "area-tile wide" : "area-tile"} key={a} href={`/schools?area=${encodeURIComponent(a)}`}><b>{a}</b><span>{midCounts[a] ? <>초 <strong>{counts[a]}</strong> · 중 <strong>{midCounts[a]}</strong></> : <>초 <strong>{counts[a]}</strong></>}</span></Link>
        ))}</div>
      </section>
      <Link className="support-cta" href="/support"><span><b>전학·정주 지원 정책 {policies.length}건</b> <span className="meta">전국</span><br /><span className="meta">농산어촌유학 체류비, 공동통학구역, 시·군 전입 지원 · 출처와 확인일 표시</span></span><span aria-hidden="true">›</span></Link>
      <section className="section">
        <div className="toolbar"><h2>둘러볼 학교</h2><Link href="/schools">전체 보기</Link></div>
        <div className="list">{recent.map((s) => <SchoolCard key={s.slug} s={s} />)}</div>
        <p className="meta">볼 때마다 바뀌어요 · 추천 순위 아님</p>
      </section>
    </>
  );
}
