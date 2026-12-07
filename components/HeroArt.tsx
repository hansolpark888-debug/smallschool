'use client';
/* 첫 화면 장면 (2026-12-06 v10: 3D 글자 없이 장면 위에 로고·슬로건을 얹음 / v9): 3D 섬마을(학교·통학버스·강아지·고양이·오리·토끼·새, 카메라 구도 5가지).
   three.js 와 장면 코드는 public/vendor/ 에서 이 화면에서만 불러옵니다. WebGL 이 안 되면 아래 SVG 장면이 그대로 보입니다. */
import { useEffect, useRef, useState } from 'react';

type Api = { stop: () => void };
declare global { interface Window { THREE?: unknown; startIeum3D?: (c: HTMLCanvasElement, t: unknown, o?: { lift?: number }) => Api | null; __ieum3dLoad?: Promise<void> } }

function loadScript(src: string) {
  return new Promise<void>((ok, fail) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => ok(); s.onerror = () => fail(new Error(src)); document.head.appendChild(s); });
}

export default function HeroArt({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);
  // 3D 를 불러오는 동안에는 하늘색 바탕만 보이고, 옛 2D 그림은 3D 가 안 될 때만 보여 줌(처음 열 때 옛 그림이 번쩍이지 않게, 2026-12-06)
  const [fail, setFail] = useState(false);
  useEffect(() => {
    let api: Api | null = null, dead = false;
    // 가볍게 (2026-12-07 점검 나3): 처음엔 정지 그림(/hero-poster.jpg, 약 45KB)을 보여 주고,
    // 화면이 다 뜬 뒤 한가할 때 3D(약 700KB)를 불러옴. 데이터 절약 모드·느린 통신이면 3D 를 아예 안 불러옴.
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || /(^|-)(2g|3g)$/.test(conn?.effectiveType || '')) return;
    const start = () => {
      if (dead) return;
      window.__ieum3dLoad ??= loadScript('/vendor/three.min.js').then(() => loadScript('/vendor/ieum3d.js'));
      window.__ieum3dLoad.then(() => {
        if (dead || !ref.current || !window.startIeum3D) return;
        api = window.startIeum3D(ref.current, window.THREE, { lift: 0.4 });
        if (api) setOn(true); else setFail(true);
      }).catch(() => setFail(true));
    };
    const idle = () => ('requestIdleCallback' in window ? window.requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 300));
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
    return () => { dead = true; window.removeEventListener('load', idle); api?.stop(); };
  }, []);
  return (
    <div className={'hero-stage hero-tall' + (on ? ' is-3d' : '') + (fail ? ' is-2d' : '')}>
      <svg className="hero-scene" viewBox="0 0 338 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false"><circle className="hs-sun" cx="44" cy="36" r="13" fill="#ffd45c" /><g className="hs-cloud" fill="#ffffff"><rect x="0" y="22" width="34" height="10" rx="5" /><rect x="10" y="15" width="18" height="12" rx="6" /></g><path d="M0 110C40 78 84 80 124 102 158 84 200 84 240 106V150H0z" fill="#c9dbf6" /><path d="M250 112h88v38h-88z" fill="#a9c6f0" /><path d="M282 113c6-10 18-10 24 0z" fill="#c9dbf6" /><path className="hs-wave" d="M258 124q6-4 12 0t12 0 12 0 12 0 12 0 12 0 12 0M262 136q6-4 12 0t12 0 12 0 12 0 12 0 12 0" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" /><path d="M0 118h250v32H0z" fill="#d9e7fb" /><path d="M0 134h250" stroke="#ffffff" strokeWidth="2" strokeDasharray="10 8" /><path className="hs-link" d="M40 92Q110 18 196 60" fill="none" stroke="#1b3a8c" strokeWidth="2.5" strokeLinecap="round" /><g stroke="#1b3a8c" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"><path d="M24 125V104l16-12 16 12v21z" fill="#ffffff" /><rect x="34" y="108" width="12" height="10" rx="1.5" fill="#ffd45c" /><path d="M166 125V82h60v43z" fill="#ffffff" /><path d="M160 85l36-22 36 22" fill="none" /><path d="M196 63V48" fill="none" /><path className="hs-flag" d="M196 48.5h12l-3.5 4 3.5 4h-12z" fill="#ffd45c" strokeWidth="1.5" /><rect className="hs-win" x="174" y="92" width="11" height="10" rx="1.5" fill="#e6effc" /><rect className="hs-win" x="207" y="92" width="11" height="10" rx="1.5" fill="#e6effc" /><rect x="189" y="104" width="14" height="21" rx="2" fill="#ffd45c" /></g><g className="hs-bus"><g className="hs-bob"><rect x="54" y="114" width="36" height="16" rx="4" fill="#ffd45c" stroke="#1b3a8c" strokeWidth="2" /><rect x="59" y="117" width="7" height="5" rx="1" fill="#1b3a8c" /><rect x="69" y="117" width="7" height="5" rx="1" fill="#1b3a8c" /><rect x="79" y="117" width="7" height="5" rx="1" fill="#1b3a8c" /><circle cx="63" cy="131" r="3.5" fill="#1b3a8c" /><circle cx="82" cy="131" r="3.5" fill="#1b3a8c" /></g></g></svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="hero-poster" src="/hero-poster.jpg" alt="" aria-hidden="true" fetchPriority="high" />
      <canvas ref={ref} className="hero-3d" role="img" aria-label="작은 섬마을 학교. 통학버스와 강아지가 달리고, 지붕 위 고양이와 바다의 오리 가족이 보입니다." />
      <div className="hero-veil" />
      {children}
    </div>
  );
}
