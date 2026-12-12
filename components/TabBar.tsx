'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  // 2026-12-12 사용자 "학교 소식이 아예 사라져버렸어" → 소식 탭 되살림(6칸). 지원정책은 소식과 헷갈리지 않게 선물 상자 아이콘
  { href: '/', label: '홈', match: (p: string) => p === '/', icon: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z' },
  { href: '/schools', label: '학교 찾기', match: (p: string) => p.startsWith('/schools') || p.startsWith('/regions') || p.startsWith('/lists') || p.startsWith('/stats') || p.startsWith('/prefs'), icon: 'M9 4l6 2 6-2v16l-6 2-6-2-6 2V6z M9 4v16 M15 6v16' },
  { href: '/news', label: '소식', match: (p: string) => p.startsWith('/news'), icon: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M9 9h6 M9 13h6 M9 17h3' },
  { href: '/support', label: '지원정책', match: (p: string) => p.startsWith('/support'), icon: 'M4 9h16v4H4z M5 13h14v7H5z M12 9v11 M12 9C10.5 5.5 6.5 5 6.5 7.3S10 9 12 9c2 0 5.5-.4 5.5-1.7S13.5 5.5 12 9' },
  { href: '/games', label: '놀이터', match: (p: string) => p === '/game' || p.startsWith('/games') || p.startsWith('/cheer'), icon: 'M6.5 7.5h11A4.5 4.5 0 0 1 22 12l.6 4.2a2.6 2.6 0 0 1-4.6 2l-2-2.7H8l-2 2.7a2.6 2.6 0 0 1-4.6-2L2 12a4.5 4.5 0 0 1 4.5-4.5z M7.5 10v4 M5.5 12h4 M15.5 10.4a1 1 0 1 1 0 2a1 1 0 1 1 0-2z M18 12.4a1 1 0 1 1 0 2a1 1 0 1 1 0-2z' },
  { href: '/favorites', label: '관심학교', match: (p: string) => p.startsWith('/favorites'), icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' },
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
