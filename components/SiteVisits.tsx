import type { SiteVisitRow } from '@/lib/admin-view';

// 관리자 화면: 사이트 전체 방문(모든 화면, 중복 포함) 요약
const SEC: Record<string, string> = { home: '첫 화면', find: '학교 찾기', school: '학교 화면', promo: '홍보 카드', news: '소식', support: '지원정책', games: '놀이터', favorites: '관심학교', about: '소개·처리방침', staff: '학교 담당자', other: '기타' };
const SRC: Record<string, string> = { direct: '주소 직접', search: '검색', sns: 'SNS', internal: '사이트 안 이동', qr: 'QR', banner: '배너', share: '공유', card: '공유 카드', ad: '선한 광고', feed: '소식', other: '기타' };
const kst = (offsetDays = 0) => new Date(Date.now() + 9 * 3600_000 - offsetDays * 86400_000).toISOString().slice(0, 10);
const n = (x: number) => x.toLocaleString('ko-KR');

export default function SiteVisits({ rows }: { rows: SiteVisitRow[] | null }) {
  if (!rows) return <p className="meta">사이트 전체 방문 기록 표가 아직 없어요. (supabase/migrations/0014_site_visits.sql 실행 필요)</p>;
  const sum = (f: (r: SiteVisitRow) => boolean) => rows.filter(f).reduce((a, r) => a + r.count, 0);
  const today = kst(0), yday = kst(1), d7 = kst(6), d30 = kst(29);
  const group = (key: 'section' | 'source', since: string) => {
    const m = new Map<string, number>();
    rows.filter((r) => r.day >= since).forEach((r) => m.set(r[key], (m.get(r[key]) || 0) + r.count));
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const days = [...Array(14)].map((_, i) => kst(i)).map((d) => [d, sum((r) => r.day === d)] as const);
  const outside = sum((r) => r.day >= d30 && r.source !== 'internal');
  return (
    <>
      <dl className="hero-stats home-stats">
        <div><dt>오늘</dt><dd>{n(sum((r) => r.day === today))}<small>회</small></dd></div>
        <div><dt>최근 7일</dt><dd>{n(sum((r) => r.day >= d7))}<small>회</small></dd></div>
        <div><dt>누적</dt><dd>{n(sum(() => true))}<small>회</small></dd></div>
      </dl>
      <p>어제 {n(sum((r) => r.day === yday))}회 · 최근 30일 {n(sum((r) => r.day >= d30))}회 (그중 밖에서 들어온 첫 화면 {n(outside)}회)</p>
      <p><b>화면별(30일)</b> {group('section', d30).map(([k, v]) => `${SEC[k] || k} ${n(v)}`).join(' · ') || '없음'}</p>
      <p><b>출처별(30일)</b> {group('source', d30).map(([k, v]) => `${SRC[k] || k} ${n(v)}`).join(' · ') || '없음'}</p>
      <p className="meta">날짜별: {days.map(([d, v]) => `${d.slice(5)} ${v}`).join(' · ')}</p>
      <p className="meta">화면이 열릴 때마다 1회로 셉니다. 같은 사람이 여러 화면을 옮겨 다니거나 새로 고치면 그만큼 늘어나요(중복 포함). 12-10 이전 숫자는 학교 화면 방문만 옮겨 담은 것이고, 게임 화면은 놀이터로 함께 셉니다. IP·쿠키·개인 정보는 저장하지 않습니다.</p>
    </>
  );
}
