import Link from 'next/link';
import NewsFeed from '@/components/NewsFeed';
import { getNews, getPolicies, getPromos } from '@/lib/data';
import { adFor, shuffle, type NewsItem } from '@/lib/news';

export const dynamic = 'force-dynamic';
export const metadata = { title: '작은학교 소식', description: '전국 작은학교가 새로 알린 특색교육·학교 소개·홍보영상 소식을 모아 봅니다.', alternates: { canonical: '/news' } };

// 소식피드: 학교가 정보를 고쳐 관리자 확인을 받으면 저절로 생기는 소식 + 선한 광고 + 확인된 지원정책
export default async function NewsPage() {
  const [news, promos, policies] = await Promise.all([getNews(), getPromos(), getPolicies()]);
  // 지원정책은 확인일이 있는 것 중 최근 3건만(소식의 5% 남짓)
  const pol: NewsItem[] = policies.map((p) => ({ ...p, checked_at: p.checked_at || (p as { last_checked?: string }).last_checked })).filter((p) => p.checked_at).sort((a, b) => (b.checked_at! > a.checked_at! ? 1 : -1)).slice(0, 3)
    .map((p) => ({ id: 'policy-' + p.id, school_id: '', kind: 'policy', title: p.title, summary: `${p.agency} · ${p.summary}`.slice(0, 120), tags: [p.category], created_at: p.checked_at!, school: null, href: `/support#policy-${p.id}` }));
  const items = [...news, ...pol].sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
  const ads = shuffle(promos).map(adFor);
  return (
    <>
      <h1>작은학교의 새로운 이야기</h1>
      <p className="meta">학교가 직접 고친 정보만 소식이 돼요 · 최신순</p>
      <NewsFeed items={items} ads={ads} />
      <aside className="news-cta">
        <p><b>우리 학교 이야기를 알려 주세요.</b><br />학교 정보를 새로 고치면 소식에 올라가고, 작은학교 이음이 2주 동안 무료로 홍보해 드려요.</p>
        <Link className="btn small" href="/school">우리 학교 알리기 ›</Link>
      </aside>
    </>
  );
}
