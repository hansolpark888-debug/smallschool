import Link from 'next/link';
// 학교 찾기 화면 위 학교급 탭 (2026-12-18 사용자 결정: 학교 중심, 초·중 탭으로 나눠 보기)
export default function LevelTabs({ now, elem, mid }: { now: 'elem' | 'mid'; elem: number; mid: number }) {
  return (
    <nav className="level-tabs" aria-label="학교급">
      <Link href="/schools" aria-current={now === 'elem' ? 'page' : undefined}>초등학교 {elem.toLocaleString('ko-KR')}</Link>
      <Link href="/middle" aria-current={now === 'mid' ? 'page' : undefined}>중학교 {mid.toLocaleString('ko-KR')}</Link>
    </nav>
  );
}
