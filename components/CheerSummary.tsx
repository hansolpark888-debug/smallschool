'use client';
/* 놀이터 화면 위 '이번 주 응원 점수판' 요약 (2026-12-09). 누르면 전체 점수판 /cheer.
   자료: /api/game (이번 주 지역·학교 상위). 순위 서버가 없으면(데모 모드) 카드를 숨김. */
import Link from 'next/link';
import { useEffect, useState } from 'react';

type R = { key: string; score: number; name?: string };
const n = (v: number) => v.toLocaleString('ko-KR');

export default function CheerSummary() {
  const [d, setD] = useState<{ sido: R[]; school: R[] } | null | 'off'>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/game', { cache: 'no-store' }).then((r) => r.json())
      .then((x) => { if (live) setD(x?.ready ? { sido: x.sido.filter((r: R) => r.score > 0), school: x.school.filter((r: R) => r.score > 0) } : 'off'); })
      .catch(() => live && setD('off'));
    return () => { live = false; };
  }, []);
  if (d === 'off') return null;
  const list = (xs: R[] | undefined, label: (r: R) => string) => (
    <ol>{(xs || []).slice(0, 3).map((r, i) => <li key={r.key}><em>{i + 1}</em><span>{label(r)}</span><small>{n(r.score)}</small></li>)}</ol>
  );
  return (
    <Link className="cheer-sum" href="/cheer" aria-label="응원 점수판 전체 보기">
      <span className="cheer-sum-h"><b>이번 주 응원 점수판</b><span>전체 보기 ›</span></span>
      {d && !d.sido.length ? <p className="cheer-sum-empty">이번 주 첫 응원을 기다리고 있어요.</p> : (
        <div className="cheer-sum-cols">
          <div><h3>지역</h3>{list(d?.sido, (r) => r.key)}</div>
          <div><h3>학교</h3>{d && !d.school.length ? <p className="cheer-sum-empty">아직 없어요</p> : list(d?.school, (r) => (r.name || r.key).replace(/초등학교/, '초'))}</div>
        </div>
      )}
    </Link>
  );
}
