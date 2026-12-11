import Link from 'next/link';
import type { Ad } from '@/lib/news';
import { sidoLabel } from '@/lib/regions';

// 선한 광고: 모든 작은학교를 차례로 한 번씩 소개하는 무료 홍보(2026-12-11 순번제). 사진 없이 글자·자체 아이콘·CSS 만 씀.
const ICON = {
  program: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z',
  invite: 'M4 20c0-4 3.6-7 8-7s8 3 8 7M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 4v6M16 7h6',
  general: 'M3 11l9-7 9 7M6 9.5V20h12V9.5M10 20v-5h4v5'
} as const;
const LABEL = { program: '특색교육', invite: '입학·전학 안내', general: '작은학교' } as const;

export default function GoodAd({ ad }: { ad: Ad }) {
  const s = ad.school;
  return (
    <article className={`good-ad ad-${ad.template}`} aria-label={`선한 광고: ${s.name}`}>
      <p className="ad-label"><span aria-hidden="true">♡</span> 선한 광고 · {LABEL[ad.template]}</p>
      <div className="ad-body">
        <svg className="ad-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[ad.template]} /></svg>
        <div>
          <h3 className="ad-head">{ad.headline}</h3>
          {ad.sub ? <p className="ad-sub">{ad.sub}</p> : null}
        </div>
      </div>
      <div className="ad-foot">
        <span><b>{s.name}</b> <span className="ad-where">{sidoLabel(s.region_sido)} {s.region_sigungu}</span></span>
        <Link className="ad-go" href={`/schools/${s.slug}?utm_source=ieum&utm_medium=good_ad`}>학교 만나러 가기 ›</Link>
      </div>
      <p className="ad-note">모든 작은학교를 차례로 한 번씩 소개하는 무료 홍보예요.</p>
    </article>
  );
}
