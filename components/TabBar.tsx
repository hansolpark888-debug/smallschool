'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/', label: '홈', match: (p: string) => p === '/', icon: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z' },
  { href: '/schools', label: '학교지도', match: (p: string) => p.startsWith('/schools'), icon: 'M9 4l6 2 6-2v16l-6 2-6-2-6 2V6z M9 4v16 M15 6v16' },
  { href: '/support', label: '지원정책', match: (p: string) => p.startsWith('/support'), icon: 'M4 10l8-6 8 6M6 10v9h12v-9M10 19v-5h4v5' },
  { href: '/favorites', label: '관심학교', match: (p: string) => p.startsWith('/favorites'), icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' },
  { href: '/prefs', label: '나의 조건', match: (p: string) => p.startsWith('/prefs'), icon: 'M4 6h16M4 12h10M4 18h6' }
];

export default function TabBar() {
  const path = usePathname() || '/';
  const active = TABS.findIndex((t) => t.match(path));
  return (
    <nav className="tabbar" aria-label="주요 메뉴" style={{ ['--active' as string]: Math.max(0, active) }} data-none={active < 0 ? '' : undefined}>
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.match(path) ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.icon} /></svg><span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
