import Link from 'next/link';
import { loadBoard } from '@/lib/cheer';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: '작은학교 응원 점수판',
  description: '이번 주 지역별·학교별 작은학교 응원 점수. 놀이터 게임 한 판이 우리 지역과 우리 학교 응원 점수로 쌓여요.',
  alternates: { canonical: '/cheer' }
};

// 응원 점수판 (2026-12-09): 게임을 안 해도 이번 주 지역·학교 응원 점수를 보는 간단한 화면. 자료 lib/cheer.ts
// 사용자 요청으로 간단하게: 이번 주만, 지역 5곳(나머지는 펼치기) + 학교 10곳.
const n = (v: number) => v.toLocaleString('ko-KR');
const short = (s: string) => s.replace(/초등학교/, '초');

export default async function CheerPage() {
  const board = await loadBoard('week');
  const regions = (board?.regions || []).filter((r) => r.score > 0);
  const rmax = Math.max(1, ...regions.map((r) => r.score));
  const schools = (board?.schools || []).slice(0, 10);
  const bar = (r: { key: string; score: number }, i: number) => (
    <div className={'bar-row' + (i < 3 ? ' podium' : '')} role="listitem" key={r.key}>
      <span className="bar-l"><em>{i + 1}</em>{r.key}</span>
      <span className="bar"><i style={{ width: `${(r.score / rmax) * 100}%` }} /></span>
      <span className="bar-v">{n(r.score)}점</span>
    </div>
  );

  return (
    <div className="cheer-page">
      <h1>이번 주 응원 점수판</h1>
      <p className="games-sub">놀이터 게임 한 판이 우리 지역과 우리 학교 응원 점수로 쌓여요. 매주 월요일에 새로 시작해요.</p>

      {!board ? (
        <p className="cheer-empty">지금은 응원 점수를 불러올 수 없어요. 잠시 뒤에 다시 열어 주세요.</p>
      ) : !regions.length ? (
        <p className="cheer-empty">이번 주 첫 응원을 기다리고 있어요!</p>
      ) : (
        <>
          <section className="cheer-card" aria-labelledby="cr-h"><h2 id="cr-h">지역</h2>
            <div className="bars cheer-bars" role="list">{regions.slice(0, 5).map(bar)}</div>
            {regions.length > 5 ? (
              <details className="cheer-more"><summary>나머지 지역 보기</summary>
                <div className="bars cheer-bars" role="list">{regions.slice(5).map((r, i) => bar(r, i + 5))}</div>
              </details>
            ) : null}
          </section>

          <section className="cheer-card" aria-labelledby="cs-h"><h2 id="cs-h">학교</h2>
            {schools.length ? (
              <ol className="cheer-list">{schools.map((s, i) => (
                <li key={s.key} className={i < 3 ? 'podium' : undefined}>
                  <span className="cr-rank">{i + 1}</span>
                  <Link className="cr-name" href={`/schools/${s.key}`}><b>{short(s.name)}</b><span>{s.sido} {s.sg}</span></Link>
                  <span className="cr-score"><b>{n(s.score)}</b>점</span>
                </li>))}</ol>
            ) : <p className="meta">아직 응원받은 학교가 없어요.</p>}
          </section>
        </>
      )}

      <div className="cheer-cta">
        <Link className="btn" href="/games">게임하고 응원 보태기 ›</Link>
        <p className="meta">우리 학교 점수는 학교 화면 맨 아래에서도 볼 수 있어요.</p>
      </div>
    </div>
  );
}
