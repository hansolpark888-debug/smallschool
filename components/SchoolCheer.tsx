'use client';
/* 학교 응원 (2026-12-07). 2026-12-11: 순위·점수 대신 이번 주 응원 횟수만(학교끼리 비교되지 않게). 응원 한마디 자리에, 작은학교 게임에서 이 학교에 보탠 이번 주 점수를 보여 줌.
   자료: /api/game (game_weekly 표, 합계만 저장). 순위 서버가 없으면(데모 모드 등) 점수 줄만 숨기고 응원하기 버튼은 보여 줌.
   2026-12-08 사용자 요청: 학교 화면 맨 마지막에 응원하기 (학생이 자기 학교 찾아 점수 올리게).
   '게임으로 응원하러 가기'를 누르면 이 학교를 기기에 잠시 기억해, 게임 끝 화면(public/games/board.js)의 응원할 학교 칸에 미리 넣음. */
import { useEffect, useState } from 'react';

type Mine = { plays: number } | null;
const n = (v: number) => v.toLocaleString('ko-KR');

export default function SchoolCheer({ slug, name }: { slug: string; name: string }) {
  const [state, setState] = useState<'wait' | 'off' | 'on'>('wait');
  const [mine, setMine] = useState<Mine>(null);
  const short = name.replace(/등학교$/, '');

  useEffect(() => {
    let live = true;
    fetch(`/api/game?school=${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (!live) return; if (!d?.ready) { setState('off'); return; } setMine(d.mySchool && d.mySchool.plays > 0 ? d.mySchool : null); setState('on'); })
      .catch(() => live && setState('off'));
    return () => { live = false; };
  }, [slug]);

  const remember = () => { try { localStorage.setItem('ieum-cheer-school', JSON.stringify({ slug, t: Date.now() })); } catch { /* 저장 못 해도 게임은 그대로 */ } };

  return (
    <section className="section cheer" aria-labelledby="cheer-h"><h2 id="cheer-h">{short} 응원하기</h2>
      {state !== 'on' ? null : mine ? (
        <p className="cheer-score"><strong>{`이번 주 응원 ${n(mine.plays)}번`}</strong></p>
      ) : (
        <p className="cheer-score">이번 주 첫 응원을 보내 주세요!</p>
      )}
      <p className="meta">게임을 한 판 할 때마다 이 학교 응원이 하나씩 보태져요.</p>
      <div className="row"><a className="btn" href="/games" onClick={remember}>게임하고 응원하기 ›</a><a className="btn ghost" href="/cheer">응원 모아보기</a></div>
    </section>
  );
}
