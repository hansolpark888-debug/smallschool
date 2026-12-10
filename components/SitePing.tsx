'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { visitSource } from './visit';

// 사이트 전체 방문 세기 (2026-12-10): 화면이 열릴 때마다 1씩, 같은 화면을 다시 열어도 다시 셈(중복 포함).
// 저장하는 건 날짜·화면 묶음·출처 종류 숫자뿐. 쿠키·IP·방문자 구분 값 없음.
let first = true;
export function sectionOf(p: string): string {
  if (p === '/') return 'home';
  const seg = p.split('/').filter(Boolean);
  if (seg[0] === 'schools') return seg.length === 1 ? 'find' : seg[2] === 'promo' ? 'promo' : 'school';
  const map: Record<string, string> = { regions: 'find', lists: 'find', stats: 'find', prefs: 'find', news: 'news', support: 'support', games: 'games', game: 'games', cheer: 'games', favorites: 'favorites', about: 'about', privacy: 'about', school: 'staff', login: 'staff' };
  return map[seg[0]] || 'other';
}
export default function SitePing() {
  const path = usePathname() || '/';
  useEffect(() => {
    if (/^\/(admin|auth|api)(\/|$)/.test(path)) return;
    const source = first ? visitSource() : 'internal';
    first = false;
    const body = JSON.stringify({ page: sectionOf(path), source });
    try { if (navigator.sendBeacon?.('/api/visit', new Blob([body], { type: 'text/plain' }))) return; } catch { /* */ }
    fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => null);
  }, [path]);
  return null;
}
