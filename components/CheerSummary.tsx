'use client';
/* 놀이터 화면 위 '이번 주 응원이 모인 학교' 요약 (2026-12-09 점수판으로 시작). 누르면 전체 /cheer.
   2026-12-11 사용자 결정: 순위·점수·지역 합계 없이, 응원이 모인 학교 이름 몇 곳을 열 때마다 무작위로 보여 줌.
   자료: /api/game. 서버가 없으면(데모 모드) 카드를 숨김. */
import Link from 'next/link';
import { useEffect, useState } from 'react';

type R = { key: string; name: string };
const SHOW = 6;
const pick = (xs: R[]) => { const b = [...xs]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b.slice(0, SHOW); };

export default function CheerSummary() {
  const [d, setD] = useState<{ count: number; names: R[] } | null | 'off'>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/game', { cache: 'no-store' }).then((r) => r.json())
      .then((x) => { if (live) setD(x?.ready ? { count: x.schools.length, names: pick(x.schools) } : 'off'); })
      .catch(() => live && setD('off'));
    return () => { live = false; };
  }, []);
  if (d === 'off') return null;
  return (
    <Link className="cheer-sum" href="/cheer" aria-label="이번 주 응원이 모인 학교 모두 보기">
      <span className="cheer-sum-h"><b>이번 주 응원이 모인 학교</b><span>모두 보기 ›</span></span>
      {d && !d.count ? <p className="cheer-sum-empty">이번 주 첫 응원을 기다리고 있어요.</p> : d ? (
        <>
          <p>{`이번 주 ${d.count.toLocaleString('ko-KR')}곳에 응원이 모였어요`}</p>
          <ul className="cheer-sum-names">{d.names.map((r) => <li key={r.key}>{r.name.replace(/초등학교/, '초')}</li>)}</ul>
        </>
      ) : null}
    </Link>
  );
}
