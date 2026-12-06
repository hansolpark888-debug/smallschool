import Link from 'next/link';
import SchoolCard from '@/components/SchoolCard';
import HeroArt from '@/components/HeroArt';
import { getPolicies, getSchools } from '@/lib/data';
import { TAG_GROUPS } from '@/lib/sample-data';
import { REGIONS, sidoLabel } from '@/lib/regions';
import { isDemoMode, useSampleSchools } from '@/lib/config';
import { REAL_META } from '@/lib/real-schools';

export const dynamic = 'force-dynamic';

// 첫 화면(휴대폰 한 화면)은 입구 두 개, 아래로 내리면 숫자·지역·분야·정책·둘러볼 학교 (사용자 요청 2026-12-06)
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
  schools.forEach((s) => { const k = s.region_sido + '|' + s.region_sigungu; counts[k] = (counts[k] || 0) + 1; counts[s.region_sido] = (counts[s.region_sido] || 0) + 1; s.tags.forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; }); });
  const total = schools.reduce((a, s) => a + (s.total_students || 0), 0);
  return (
    <>
      <section className="hero hero-min"><div className="hero-card hero-navy">
        <HeroArt>
          <div className="hero-copy">
            <p className="hero-area"><b>{schools.some((x) => !['광주권', '전남권'].includes(x.region_sido)) ? '전국' : '전남·광주'}</b> 작은학교 {schools.length.toLocaleString('ko-KR')}곳</p>
            <p className="hero-lock"><svg viewBox="0 0 64 56" width="24" height="21" aria-hidden="true"><path d="M6 24 32 6l26 18" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="24" cy="38" r="11" fill="none" stroke="#ffc933" strokeWidth="6" /><circle cx="40" cy="38" r="11" fill="none" stroke="#fff" strokeWidth="6" /></svg>작은학교 이음</p>
            <h1>작아서 <em>더 크게</em> 자라는 학교</h1>
            <p className="hero-sub">찾는 가족과 기다리는 학교를 잇습니다</p>
          </div>
        </HeroArt>
        <div className="bridge">
          <Link className="bridge-side" href="/schools"><svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true"><g fill="none" stroke="#1b3a8c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="14" cy="11" r="5" /><path d="M5 34c0-9 4-14 9-14s9 5 9 14" /></g><circle cx="29" cy="20" r="4" fill="#ffd23f" /><path d="M22 35c0-6 3-9 7-9s7 3 7 9z" fill="#ffd23f" /></svg><span className="bridge-who">학부모·학생</span><b>우리 아이에게<br />맞는 학교 찾기</b><span className="bridge-go">학교 찾기 ›</span></Link>
          <span className="bridge-knot" aria-hidden="true"><i /><i /></span>
          <Link className="bridge-side" href="/school"><svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true"><path d="M10 30 32 12l22 18v24H10z" fill="none" stroke="#1b3a8c" strokeWidth="6" strokeLinejoin="round" /><circle cx="32" cy="40" r="7" fill="#ffc933" /></svg><span className="bridge-who">작은학교</span><b>우리 학교<br />홍보하기</b><span className="bridge-go">학교 알리기 ›</span></Link>
        </div>
      </div></section>
      <section className="home-more">
        <dl className="hero-stats home-stats">
          <div><dt>작은 초등학교</dt><dd>{schools.length}<small>곳</small></dd></div>
          <div><dt>학생</dt><dd>{total.toLocaleString('ko-KR')}<small>명</small></dd></div>
          <div><dt>지원 정책<small> 전남·광주</small></dt><dd>{policies.length}<small>건</small></dd></div>
        </dl>
        <p className="meta">{isDemoMode && useSampleSchools ? '가상 예시' : `학교알리미 ${REAL_META.year} 공시 · 학생 ${REAL_META.max_students}명 이하`}</p>
      </section>
      <section className="section"><h2>지역으로 찾기</h2>
        <div className="area-list">{Object.keys(REGIONS).filter((a) => counts[a]).map((a) => {
          const sgs = REGIONS[a].filter((sg) => counts[a + '|' + sg]);
          return (
            <details className="area" key={a}>
              <summary><b>{sidoLabel(a)}</b><span className="meta">학교 {counts[a]}곳{sgs.length > 1 ? ` · ${sgs.length}개 시·군·구` : ''}</span></summary>
              <div className="chips"><Link className="chip" href={`/schools?area=${encodeURIComponent(a)}`}>{sidoLabel(a)} 전체<span className="chip-n">{counts[a]}</span></Link>{sgs.map((sg) => <Link key={sg} className="chip" href={`/schools?area=${encodeURIComponent(a)}&sigungu=${encodeURIComponent(sg)}`}>{sg}<span className="chip-n">{counts[a + '|' + sg]}</span></Link>)}</div>
            </details>
          );
        })}</div>
      </section>
      <section className="section"><h2>관심 분야로 찾기</h2>
        <details className="area"><summary><b>분야 고르기</b><span className="meta">예술·자연·몸·디지털 등</span></summary><div className="tag-groups">{TAG_GROUPS.map((g) => <div className="tag-group" key={g.name}><span className="tg-name">{g.name}</span>
          <div className="chips">{g.tags.filter((t) => tagCounts[t]).map((t) => <Link key={t} className={'chip' + (tagCounts[t] ? '' : ' chip-dim')} href={`/schools?tag=${encodeURIComponent(t)}`}>{t}{tagCounts[t] ? <span className="chip-n">{tagCounts[t]}</span> : null}</Link>)}</div></div>)}</div></details>
      </section>
      <Link className="support-cta" href="/support"><span><b>전학·정주 지원 정책 {policies.length}건</b> <span className="meta">전남·광주</span><br /><span className="meta">농산어촌유학 체류비, 시·군 전입 지원 · 출처와 확인일 표시</span></span><span aria-hidden="true">›</span></Link>
      <section className="section">
        <div className="toolbar"><h2>둘러볼 학교</h2><Link href="/schools">전체 보기</Link></div>
        <div className="list">{recent.map((s) => <SchoolCard key={s.slug} s={s} />)}</div>
        <p className="meta">볼 때마다 바뀌어요 · 추천 순위 아님</p>
      </section>
    </>
  );
}
