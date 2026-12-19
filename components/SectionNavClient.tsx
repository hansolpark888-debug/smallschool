'use client';
/* 바로가기 메뉴: 지금 보고 있는 칸을 검은 칩으로 표시(SEED 고른 칩). 움직임 줄이기 설정이면 부드러운 스크롤 없이 바로 이동. */
import { useEffect, useRef, useState } from 'react';
import { Ico, type IconName } from './SectionIcons';

export default function SectionNav({ items }: { items: { id: string; label: string; icon: IconName }[] }) {
  const [cur, setCur] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const els = items.map((x) => document.getElementById(x.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setCur(vis[0].target.id);
    }, { rootMargin: '-64px 0px -60% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  useEffect(() => {
    // 고른 칩이 메뉴 밖에 있으면 옆으로 보이게
    const a = cur ? nav.current?.querySelector<HTMLElement>(`a[href="#${cur}"]`) : null;
    const n = nav.current;
    if (a && n) n.scrollLeft = a.offsetLeft - 16;
  }, [cur]);
  return (
    <nav className="sec-nav" aria-label="이 화면 바로가기" ref={nav}>
      {items.map((x) => <a key={x.id} href={`#${x.id}`} aria-current={cur === x.id ? 'true' : undefined}><Ico name={x.icon} size={15} />{x.label}</a>)}
    </nav>
  );
}
