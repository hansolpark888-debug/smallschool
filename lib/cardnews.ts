// 카드뉴스 소식 (2026-12-10~): 블로그·인스타에 올린 카드뉴스를 사이트 소식에도 쌓아 둠
// - 자료: data/cardnews.json (새 것은 scripts/cardnews/add.py 로 추가), 그림: public/news/cards/<id>/01.jpg …
// - 순서: 다른 학교 소식·묻고 답하기와 함께 날짜순. 올린 뒤 14일은 앞쪽, 그 뒤엔 '오늘의 작은학교' 뒤로 자연스럽게 밀려남.
import type { NewsItem } from './news';
import STORIES from '@/data/cardnews.json';

interface CardStory { id: string; date: string; title: string; summary: string; tags: string[]; href?: string; link_label?: string; alts: string[] }

export function cardNews(list: CardStory[] = STORIES as CardStory[]): NewsItem[] {
  return list.map((s) => ({
    id: 'cards-' + s.id, school_id: '', kind: 'cards', title: s.title, summary: s.summary, tags: s.tags || [], created_at: s.date, school: null,
    href: s.href, link_label: s.link_label,
    cards: s.alts.map((alt, i) => ({ src: `/news/cards/${s.id}/${String(i + 1).padStart(2, '0')}.jpg`, alt })),
  }));
}
