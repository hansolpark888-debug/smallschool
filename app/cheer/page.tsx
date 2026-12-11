import Link from 'next/link';
import { loadCheered } from '@/lib/cheer';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: '이번 주 응원이 모인 학교',
  description: '놀이터 게임 한 판으로 보낸 응원이 이번 주 어느 작은학교에 모였는지 지역별로 모아 봅니다.',
  alternates: { canonical: '/cheer' }
};

// 응원 모아보기 (2026-12-09 점수판으로 시작). 자료 lib/cheer.ts
// 2026-12-11 사용자 결정: 학교끼리 비교·경쟁으로 보이지 않게 순위·점수·지역 합계를 빼고, 응원이 모인 학교를 지역별 가나다순으로만.
const short = (s: string) => s.replace(/초등학교/, '초');

export default async function CheerPage() {
  const data = await loadCheered();
  return (
    <div className="cheer-page">
      <h1>이번 주 응원이 모인 학교</h1>
      <p className="games-sub">놀이터 게임 한 판이 작은학교 응원이 돼요. 순위는 없어요. 매주 월요일에 새로 모아요.</p>

      {!data ? (
        <p className="cheer-empty">지금은 응원 소식을 불러올 수 없어요. 잠시 뒤에 다시 열어 주세요.</p>
      ) : !data.count ? (
        <p className="cheer-empty">이번 주 첫 응원을 기다리고 있어요!</p>
      ) : (
        <>
          <p className="cheer-total"><b>{`이번 주 ${data.count.toLocaleString('ko-KR')}곳에 응원이 모였어요`}</b>{data.plays ? ` · 응원 ${data.plays.toLocaleString('ko-KR')}번` : null}</p>
          {data.groups.map(([sido, list]) => (
            <section className="cheer-card" key={sido} aria-label={sido}><h2>{sido} <span className="meta">{`${list.length}곳`}</span></h2>
              <ul className="cheer-names">{list.map((s) => <li key={s.key}><Link href={`/schools/${s.key}`}><b>{short(s.name)}</b><span>{s.sg}</span></Link></li>)}</ul>
            </section>
          ))}
          <p className="meta">학교 이름은 가나다순이에요.</p>
        </>
      )}

      <div className="cheer-cta">
        <Link className="btn" href="/games">게임하고 응원 보태기 ›</Link>
        <p className="meta">학교 화면 맨 아래 &lsquo;응원하기&rsquo;에서도 응원할 수 있어요.</p>
      </div>
    </div>
  );
}
