import Link from 'next/link';
import NewsFeed from '@/components/NewsFeed';
import { getNews, getPolicies, getPromos, getQuestions, getSchools } from '@/lib/data';
import AskBox from '@/components/AskBox';
import { adFor, dailyIntros, mixDaily, shuffle, withDailyIntros, type NewsItem } from '@/lib/news';
import { listNews } from '@/lib/lists';
import { groupOf } from '@/lib/regions';
import { cardNews } from '@/lib/cardnews';

export const dynamic = 'force-dynamic';
export const metadata = { title: '작은학교 소식', description: '전국 작은학교가 새로 알린 특색교육·홍보영상 소식과 날마다 바뀌는 오늘의 작은학교 소개를 모아 봅니다.', alternates: { canonical: '/news' } };

// 소식피드: 학교가 정보를 고쳐 관리자 확인을 받으면 저절로 생기는 소식 + 선한 광고 + 확인된 지원정책
export default async function NewsPage() {
  const [news, promos, policies, schools, qna] = await Promise.all([getNews(), getPromos(), getPolicies(), getSchools(), getQuestions()]);
  // 지원정책은 확인일이 있는 것 중 최근 3건만(소식의 5% 남짓)
  const pol: NewsItem[] = policies.map((p) => ({ ...p, checked_at: p.checked_at || (p as { last_checked?: string }).last_checked })).filter((p) => p.checked_at).sort((a, b) => (b.checked_at! > a.checked_at! ? 1 : -1)).slice(0, 3)
    .map((p) => ({ id: 'policy-' + p.id, school_id: '', kind: 'policy', title: p.title, summary: `${p.agency} · ${p.summary}`.slice(0, 120), tags: [p.category], created_at: p.checked_at!, school: null, href: `/support#policy-${p.id}` }));
  // 학교가 아직 고치지 않았어도: 지역마다 2곳씩 날마다 바뀌는 '오늘의 작은학교'(이미 정리된 소개글)
  const intros = dailyIntros(schools, groupOf, { perGroup: 2, skip: new Set(news.flatMap((n) => (n.school ? [n.school.slug] : []))) });
  // 묻고 답하기(2026-12-09 사용자: 소식 목록에 바로 섞기): 최근 14일 글은 학교 소식과 함께 맨 앞쪽, 오래된 글은 뒤쪽에 날짜순
  const items = withDailyIntros([...news, ...qna], mixDaily(intros, listNews(schools), pol));
  // 카드뉴스(2026-12-10): 올린 뒤 14일 동안은 소식 목록 맨 위 첫 번째 칸, 그 뒤엔 날짜순 뒤쪽
  const cut = Date.now() - 14 * 86400_000, cards = cardNews();
  items.unshift(...cards.filter((c) => Date.parse(c.created_at) >= cut));
  items.push(...cards.filter((c) => Date.parse(c.created_at) < cut));
  const ads = shuffle(promos).map(adFor);
  return (
    <>
      <h1>작은학교의 새로운 이야기</h1>
      <p className="meta">학교가 새로 알린 소식과, 날마다 바뀌는 오늘의 작은학교를 모았어요 · <Link href="/games">쉬어가기: 작은학교 게임 ›</Link></p>
      <AskBox />
      <NewsFeed items={items} ads={ads} />
      <aside className="news-cta">
        <p><b>우리 학교 이야기를 알려 주세요.</b><br />학교 정보를 새로 고치면 소식에 올라가고, 작은학교 이음이 2주 동안 무료로 홍보해 드려요.</p>
        <Link className="btn small" href="/school">우리 학교 알리기 ›</Link>
      </aside>
    </>
  );
}
