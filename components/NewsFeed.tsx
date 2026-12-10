'use client';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { interleave, isAd, type Ad, type NewsItem } from '@/lib/news';
import { groupOf, sidoLabel } from '@/lib/regions';
import { K, lsGet } from './local';
import GoodAd from './GoodAd';
import GamePromo from './GamePromo';

type Filter = 'all' | 'area' | 'fav' | 'video';
const KIND_LABEL: Record<string, string> = { new: '새 학교', program: '특색교육 갱신', profile: '학교 소개 갱신', care: '돌봄·통학 갱신', consult: '입학·전학 안내', stats: '학생 현황 갱신', video: '새 학교영상', policy: '지원정책', intro: '오늘의 작은학교', collection: '모아보기', qna: '묻고 답하기', cards: '카드뉴스' };
const PAGE = 10;

function when(iso: string) {
  const d = new Date(iso), now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400_000);
  return days <= 0 ? '오늘' : days === 1 ? '어제' : days < 7 ? `${days}일 전` : `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export function NewsCard({ n }: { n: NewsItem }) {
  if (n.qna) return (
    <article className="news-card news-qna">
      <p className="news-meta"><span className="news-kind">묻고 답하기</span> · <time dateTime={n.created_at} suppressHydrationWarning>{when(n.created_at)}</time></p>
      <div className="qna-q"><span className="qna-mark">Q</span><div><p className="qna-who">{n.qna.nickname}</p><p className="qna-text">{n.title}</p></div></div>
      {n.qna.answer ? (
        <div className="qna-a"><span className="qna-mark">A</span><div><p className="qna-who"><b>운영자</b> 답변</p><p className="qna-text">{n.qna.answer}</p></div></div>
      ) : <p className="meta qna-wait">운영자가 답변을 준비하고 있어요.</p>}
    </article>
  );
  if (n.cards) return <CardStory n={n} />;
  const href = n.href || (n.school ? `/schools/${n.school.slug}?utm_source=ieum&utm_medium=feed` : '/');
  return (
    <article className={`news-card news-${n.kind}`}>
      <p className="news-meta"><span className="news-kind">{KIND_LABEL[n.kind] || '소식'}</span>{n.kind === 'intro' || n.kind === 'collection' ? null : <> · <time dateTime={n.created_at} suppressHydrationWarning>{when(n.created_at)}</time></>}</p>
      {n.school ? <p className="news-school"><b>{n.school.name}</b> <span className="meta">{sidoLabel(n.school.region_sido)} {n.school.region_sigungu}</span></p> : null}
      <h3 className="news-title">{n.title}</h3>
      {n.summary ? <p className="news-sum">{n.summary}</p> : null}
      {n.tags.length ? <div className="tags">{n.tags.map((t) => <span className="tag" key={t}>{t}</span>)}</div> : null}
      <Link className="news-go" href={href}>{n.kind === 'policy' ? '정책 보기 ›' : n.kind === 'collection' ? '학교 모두 보기 ›' : n.kind === 'video' ? '영상 보러 가기 ›' : '학교 정보 보기 ›'}</Link>
    </article>
  );
}

// 카드뉴스: 소식 목록 한 칸에서 옆으로 밀어 넘겨 보기(2026-12-10 사용자 요청) + 쪽 번호·이전/다음 단추
function CardStory({ n }: { n: NewsItem }) {
  const cards = n.cards || [];
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const go = (k: number) => { const el = ref.current; if (!el) return; const t = Math.max(0, Math.min(cards.length - 1, k)); el.scrollTo({ left: t * el.clientWidth, behavior: 'smooth' }); };
  return (
    <article className="news-card news-cards">
      <p className="news-meta"><span className="news-kind">카드뉴스</span> · <time dateTime={n.created_at} suppressHydrationWarning>{when(n.created_at)}</time></p>
      <h3 className="news-title">{n.title}</h3>
      <div className="cards-wrap">
        <div className="cards-track" ref={ref} onScroll={(e) => { const el = e.currentTarget; setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }} aria-label={`${n.title} 카드 ${cards.length}장, 옆으로 넘겨 보기`}>
          {cards.map((c, k) => <img key={c.src} src={c.src} alt={c.alt} width={1080} height={1350} loading={k < 2 ? 'eager' : 'lazy'} decoding="async" />)}
        </div>
        <span className="cards-count" aria-hidden="true">{i + 1} / {cards.length}</span>
        {i > 0 ? <button type="button" className="cards-nav prev" onClick={() => go(i - 1)} aria-label="이전 카드">‹</button> : null}
        {i < cards.length - 1 ? <button type="button" className="cards-nav next" onClick={() => go(i + 1)} aria-label="다음 카드">›</button> : null}
      </div>
      <div className="cards-dots" aria-hidden="true">{cards.map((c, k) => <i key={c.src} className={k === i ? 'on' : ''} />)}</div>
      {n.summary ? <p className="news-sum">{n.summary}</p> : null}
      {n.href ? <Link className="news-go" href={n.href}>{n.link_label || '자세히 보기'} ›</Link> : null}
    </article>
  );
}

export default function NewsFeed({ items, ads }: { items: NewsItem[]; ads: Ad[] }) {
  const [f, setF] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [favs, setFavs] = useState<string[]>([]);
  const [area, setArea] = useState('');
  useEffect(() => {
    const sync = () => {
      setFavs(lsGet<string[]>(K.fav, []));
      const p = lsGet<{ area?: string } | null>(K.prefs, null), fl = lsGet<{ area?: string } | null>(K.filters, null);
      setArea(groupOf(p?.area || fl?.area || ''));
    };
    sync(); window.addEventListener('ieum-store', sync);
    return () => window.removeEventListener('ieum-store', sync);
  }, []);
  const list = useMemo(() => items.filter((n) => {
    if (f === 'fav') return !!n.school && favs.includes(n.school.slug);
    if (f === 'area') return !!n.school && !!area && groupOf(n.school.region_sido) === area;
    if (f === 'video') return n.kind === 'video';
    return true;
  }), [items, f, favs, area]);
  // 지역을 고르면 그 지역 학교 광고를 먼저
  const adsSorted = useMemo(() => (f === 'area' && area ? [...ads].sort((a, b) => Number(groupOf(b.school.region_sido) === area) - Number(groupOf(a.school.region_sido) === area)) : ads), [ads, f, area]);
  const mixed = interleave(list.slice(0, shown), f === 'video' || f === 'fav' ? [] : adsSorted);
  const tabs: [Filter, string][] = [['all', '전체'], ['area', area ? `우리 지역 · ${area}` : '우리 지역'], ['fav', '관심학교'], ['video', '학교영상']];
  return (
    <>
      <div className="seg news-filter" role="group" aria-label="소식 고르기">
        {tabs.map(([k, label]) => <button key={k} type="button" aria-pressed={f === k} onClick={() => { setF(k); setShown(PAGE); }}>{label}</button>)}
      </div>
      {f === 'area' && !area ? <p className="meta">학교 찾기에서 지역을 고르거나 <Link href="/prefs">나의 조건</Link>에 희망 지역을 적으면 그 지역 소식만 모아 볼 수 있어요.</p> : null}
      {f === 'fav' && !favs.length ? <p className="meta">학교 화면에서 하트를 누르면 그 학교 소식만 모아 볼 수 있어요.</p> : null}
      <div className="news-list">
        {mixed.map((x, i) => <Fragment key={isAd(x) ? 'ad-' + x.school.slug : (x as NewsItem).id + i}>{isAd(x) ? <GoodAd ad={x} /> : <NewsCard n={x as NewsItem} />}{i === 3 || i === 17 ? <GamePromo inline /> : null}</Fragment>)}
      </div>
      {!list.length && (f === 'all' || (f === 'area' && area) || (f === 'fav' && favs.length) || f === 'video') ? (
        <div className="empty"><p>{f === 'all' ? '아직 올라온 학교 소식이 없어요.' : '여기에 해당하는 소식이 아직 없어요.'}</p><p className="meta">학교 담당자가 학교 정보를 고치고 관리자 확인을 받으면 소식이 저절로 올라와요.</p></div>
      ) : null}
      {list.length > shown ? <button type="button" className="btn ghost more" onClick={() => setShown(shown + PAGE)}>이전 소식 더 보기</button> : null}
    </>
  );
}
