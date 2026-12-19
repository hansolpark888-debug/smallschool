/* 학교 화면 바로가기 메뉴와 칸 제목 아이콘 (2026-12-19 사용자 결정: 이모티콘 대신 하단 메뉴와 같은 선 아이콘)
   스크롤하면 위에 붙어 있는 가로 메뉴. 자바스크립트 없이 같은 화면 안 링크(#id)만 씀. */
import type { ReactNode } from 'react';

const P: Record<string, ReactNode> = {
  learn: <><path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4z" /><path d="M20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z" /></>,
  career: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  students: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M15 14.5c3 0 6 1.8 6 5.5" /></>,
  zone: <><path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  next: <><path d="M2 9 12 4l10 5-10 5z" /><path d="M6 11v5c3 2 9 2 12 0v-5" /></>,
  contact: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1" />,
  support: <><path d="M20 12v8H4v-8" /><path d="M2 7h20v5H2z" /><path d="M12 22V7" /><path d="M12 7H8a2.5 2.5 0 0 1 0-5c3 0 4 5 4 5zM12 7h4a2.5 2.5 0 0 0 0-5c-3 0-4 5-4 5z" /></>,
  transfer: <><path d="M4 10h14l-4-4" /><path d="M20 14H6l4 4" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></>,
  heart: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />,
  video: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3z" /></>
};

export type IconName = keyof typeof P;

export function Ico({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className="sec-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{P[name]}</svg>
  );
}

/** 칸 제목: 선 아이콘 + 글자 */
export function H2({ icon, id, children }: { icon: IconName; id?: string; children: ReactNode }) {
  return <h2 id={id}><span className="h2-ic"><Ico name={icon} /></span>{children}</h2>;
}

export function SectionNav({ items }: { items: { id: string; label: string; icon: IconName }[] }) {
  return (
    <nav className="sec-nav" aria-label="이 화면 바로가기">
      {items.map((x) => <a key={x.id} href={`#${x.id}`}><Ico name={x.icon} size={15} />{x.label}</a>)}
    </nav>
  );
}
