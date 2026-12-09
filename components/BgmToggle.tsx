'use client';
/* 상단바 소리 버튼 (2026-12-09): 첫 화면 장면에 있던 소리 버튼을 위로 올림. 기본은 꺼짐.
   한 번 켜 두면 기기에 기억해서, 다음에 들어왔을 때 화면 어디든 처음 누르는 순간 다시 흘러나옴
   (브라우저는 사용자가 누르기 전에는 소리를 못 내게 막기 때문). */
import { useEffect, useRef, useState } from 'react';
import { BGM_KEY, startBgm, stopBgm } from '@/lib/bgm';

export default function BgmToggle() {
  const [on, setOn] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem(BGM_KEY) === '1'; } catch { /* 저장 막힘 */ }
    if (!saved) return;
    setOn(true);
    const evs = ['pointerup', 'touchend', 'keydown'] as const;
    const go = (e: Event) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return; // 버튼 자체는 버튼이 처리
      off(); startBgm();
    };
    const off = () => evs.forEach((n) => document.removeEventListener(n, go, true));
    evs.forEach((n) => document.addEventListener(n, go, true));
    return off;
  }, []);

  const toggle = () => {
    const next = !on;
    if (next) { if (!startBgm()) return; } else stopBgm();
    setOn(next);
    try { localStorage.setItem(BGM_KEY, next ? '1' : '0'); } catch { /* 저장 못 해도 소리는 그대로 */ }
  };

  return (
    <button ref={ref} type="button" className={'bgm-btn' + (on ? ' on' : '')} onClick={toggle}
      aria-pressed={on} aria-label={on ? '소리 끄기' : '소리 켜기 (동물 소리·잔잔한 음악)'} title={on ? '소리 끄기' : '소리 켜기'}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
        {on
          ? <><path className="bgm-w1" d="M15.5 9.2a4 4 0 0 1 0 5.6" /><path className="bgm-w2" d="M18.2 6.6a7.6 7.6 0 0 1 0 10.8" /></>
          : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
      </svg>
    </button>
  );
}
