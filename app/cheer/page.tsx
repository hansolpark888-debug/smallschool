import Link from 'next/link';
import { loadBoard, weekOf, SIDOS, SCHOOLS, type Period } from '@/lib/cheer';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: '작은학교 응원 점수판',
  description: '지역별·학교별 작은학교 응원 점수를 한눈에. 놀이터 게임 한 판이 우리 지역과 우리 학교 응원 점수로 쌓여요.',
  alternates: { canonical: '/cheer' }
};

// 응원 점수판 (2026-12-09): 게임을 안 해도 지역·학교별 응원 점수를 볼 수 있는 화면. 자료 lib/cheer.ts
const n = (v: number) => v.toLocaleString('ko-KR');
const PERIODS: { k: Period; label: string }[] = [{ k: 'week', label: '이번 주' }, { k: 'last', label: '지난주' }, { k: 'all', label: '전체 누적' }];
const md = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일`; };
const short = (s: string) => s.replace(/초등학교/, '초');

export default async function CheerPage({ searchParams }: { searchParams: Promise<{ w?: string; sido?: string }> }) {
  const sp = await searchParams;
  const period: Period = sp.w === 'last' || sp.w === 'all' ? sp.w : 'week';
  const sido = sp.sido && SIDOS.includes(sp.sido) ? sp.sido : '';
  const board = await loadBoard(period);
  const href = (p: Period, s = sido, hash = '') => { const q = new URLSearchParams(); if (p !== 'week') q.set('w', p); if (s) q.set('sido', s); const t = q.toString(); return `/cheer${t ? '?' + t : ''}${hash}`; };
  const when = period === 'week' ? `${md(weekOf())}(월)부터 지금까지` : period === 'last' ? `${md(weekOf(1))}(월)부터 일주일` : '처음부터 지금까지';

  const regions = board?.regions || [];
  const rmax = Math.max(1, ...regions.map((r) => r.score));
  const list = (board?.schools || []).filter((s) => !sido || s.sido === sido);
  const top = list.slice(0, 20);
  const smax = Math.max(1, ...top.map((s) => s.score));
  const inArea = sido ? [...SCHOOLS.values()].filter((s) => s.sido === sido).length : SCHOOLS.size;

  return (
    <div className="cheer-page">
      <h1>작은학교 응원 점수판</h1>
      <p className="games-sub">게임을 하지 않아도 볼 수 있어요. 놀이터에서 한 판 할 때마다 그 점수가 지역과 학교 응원 점수로 쌓여요.</p>

      <nav className="seg" aria-label="기간">
        {PERIODS.map((p) => <Link key={p.k} href={href(p.k)} aria-current={p.k === period ? 'page' : undefined} scroll={false}>{p.label}</Link>)}
      </nav>
      <p className="meta cheer-when">{when}</p>

      {!board ? (
        <p className="cheer-empty">지금은 응원 점수를 불러올 수 없어요. 잠시 뒤에 다시 열어 주세요.</p>
      ) : (
        <>
          <dl className="hero-stats home-stats">
            <div><dt>응원 점수</dt><dd>{n(board.total)}<small>점</small></dd></div>
            <div><dt>응원 횟수</dt><dd>{n(board.plays)}<small>번</small></dd></div>
            <div><dt>응원받은 학교</dt><dd>{n(board.schools.length)}<small>곳</small></dd></div>
          </dl>

          <section className="section" aria-labelledby="cr-h"><h2 id="cr-h">지역 대항전</h2>
            <p className="meta">지역을 누르면 그 지역 학교 순위를 볼 수 있어요.</p>
            <div className="bars cheer-bars" role="list">{regions.map((r, i) => (
              <Link role="listitem" key={r.key} href={href(period, sido === r.key ? '' : r.key, '#schools')} scroll={false}
                className={'bar-row' + (sido === r.key ? ' on' : '') + (r.score && i < 3 ? ' podium' : '')}>
                <span className="bar-l"><em>{r.score ? i + 1 : '–'}</em>{r.key}</span>
                <span className="bar"><i style={{ width: `${(r.score / rmax) * 100}%` }} /></span>
                <span className="bar-v">{r.score ? `${n(r.score)}점` : '응원 기다려요'}</span>
              </Link>))}</div>
          </section>

          <section className="section" id="schools" aria-labelledby="cs-h"><h2 id="cs-h">학교 응원 순위{sido ? ` · ${sido}` : ''}</h2>
            <div className="chips cheer-chips">
              <Link className="chip" href={href(period, "", "#schools")} scroll={false} aria-current={!sido ? 'true' : undefined}>전국</Link>
              {SIDOS.map((s) => <Link className="chip" key={s} href={href(period, s, "#schools")} scroll={false} aria-current={sido === s ? 'true' : undefined}>{s}</Link>)}
            </div>
            <p className="meta">{sido || '전국'} 작은학교 {n(inArea)}곳 중 <b>{n(list.length)}곳</b>이 응원을 받았어요.</p>
            {top.length ? (
              <ol className="cheer-list">{top.map((s, i) => (
                <li key={s.key} className={i < 3 ? 'podium' : undefined}>
                  <span className="cr-rank">{i + 1}</span>
                  <Link className="cr-name" href={`/schools/${s.key}`}><b>{short(s.name)}</b><span>{s.sido} {s.sg}</span></Link>
                  <span className="cr-score"><b>{n(s.score)}</b>점<span className="bar"><i style={{ width: `${(s.score / smax) * 100}%` }} /></span></span>
                </li>))}</ol>
            ) : (
              <p className="cheer-empty">아직 응원받은 학교가 없어요. 첫 응원을 보내 주세요!</p>
            )}
            {list.length > top.length ? <p className="meta">위 20곳만 보여요. 우리 학교 점수는 학교 화면 맨 아래 &lsquo;응원하기&rsquo;에서 볼 수 있어요.</p> : null}
          </section>
        </>
      )}

      <div className="cheer-cta">
        <Link className="btn" href="/games">게임하고 응원 보태기 ›</Link>
        <p className="meta">점수는 판마다 기록하지 않고 주·지역·학교별 합계만 저장해요(이름·IP는 저장하지 않아요). 이번 주 순위는 매주 월요일 0시에 새로 시작해요.</p>
      </div>
    </div>
  );
}
