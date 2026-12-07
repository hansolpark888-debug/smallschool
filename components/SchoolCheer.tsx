'use client';
/* 학교 응원 점수 (2026-12-07). 응원 한마디 자리에, 작은학교 게임에서 이 학교에 보탠 이번 주 점수를 보여 줌.
   자료: /api/game (game_weekly 표, 합계만 저장). 순위 서버가 없으면(데모 모드 등) 칸을 보여 주지 않음.
   '게임으로 응원하러 가기'를 누르면 이 학교를 기기에 잠시 기억해, 게임 끝 화면(public/games/board.js)의 응원할 학교 칸에 미리 넣음. */
import { useEffect, useState } from 'react';

type Mine = { score: number; plays: number; rank: number } | null;
const n = (v: number) => v.toLocaleString('ko-KR');

export default function SchoolCheer({ slug, name }: { slug: string; name: string }) {
  const [state, setState] = useState<'wait' | 'off' | 'on'>('wait');
  const [mine, setMine] = useState<Mine>(null);
  const short = name.replace(/등학교$/, '');

  useEffect(() => {
    let live = true;
    fetch(`/api/game?school=${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (!live) return; if (!d?.ready) { setState('off'); return; } setMine(d.mySchool && d.mySchool.score > 0 ? d.mySchool : null); setState('on'); })
      .catch(() => live && setState('off'));
    return () => { live = false; };
  }, [slug]);

  if (state !== 'on') return null;
  const remember = () => { try { localStorage.setItem('ieum-cheer-school', JSON.stringify({ slug, t: Date.now() })); } catch { /* 저장 못 해도 게임은 그대로 */ } };

  return (
    <section className="section cheer" aria-labelledby="cheer-h"><h2 id="cheer-h">이번 주 응원 점수</h2>
      {mine ? (
        <p className="cheer-score"><b>{short}</b> 응원 <strong>{n(mine.score)}점</strong> <span className="meta">· 전국 {n(mine.rank)}위 · {n(mine.plays)}판</span></p>
      ) : (
        <p className="cheer-score">이번 주 <b>{short}</b>의 첫 응원을 보내 주세요! 게임 한 판이면 바로 점수가 쌓여요.</p>
      )}
      <div className="row"><a className="btn" href="/games" onClick={remember}>게임으로 응원하러 가기</a></div>
      <p className="meta">통학버스·폴짝 등굣길·박 터뜨리기·별빛 잇기, 네 게임 어디서든 끝 화면에서 이 학교에 응원 점수를 보탤 수 있고 모두 합쳐져요. 점수는 월요일마다 새로 시작하고, 이름·연락처는 저장하지 않아요.</p>
    </section>
  );
}
