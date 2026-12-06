import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';
import { isDemoMode, SITE_URL, useSampleSchools } from '@/lib/config';
import { REAL_META } from '@/lib/real-schools';
import TabBar from '@/components/TabBar';
import Toast from '@/components/Toast';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: '작은학교 이음', template: '%s · 작은학교 이음' },
  description: '전남광주 작은학교를 찾고, 전학·정주 지원정책을 확인하고, 학교 공식 연락처로 상담을 문의하는 안내 서비스',
  openGraph: { siteName: '작은학교 이음', locale: 'ko_KR', type: 'website', images: [{ url: '/og.png', width: 1200, height: 630, alt: '작은학교 이음 · 작아도 오지게 키우는 학교' }] },
  twitter: { card: 'summary_large_image', images: ['/og.png'] }
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f3f5f7' }, { media: '(prefers-color-scheme: dark)', color: '#0b1118' }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gothic+A1:wght@700;800&family=IBM+Plex+Sans+KR:wght@400;500;600;700&display=swap" />
      </head>
      <body>
        <a className="skip" href="#view">본문 바로가기</a>
        <header className="topbar">
          <div className="wrap topbar-in">
            <Link className="brand" href="/" aria-label="작은학교 이음 홈">
              <svg className="brand-mark" viewBox="6 0 68 76" aria-hidden="true"><g fill="none" strokeLinecap="round" strokeLinejoin="round"><path className="bm-n" d="M18 34V72h44V34" strokeWidth="7"/><circle className="bm-y" cx="40" cy="45" r="8"/><path className="bm-y" d="M26 72c0-11 6-17 14-17s14 6 14 17z"/><path className="bm-n" d="M10 37 40 15l30 22" strokeWidth="8"/><path className="bm-n" d="M40 15V3" strokeWidth="4"/><path className="bm-y bm-n" d="M40 3.5h11l-3 3.5 3 3.5H40z" strokeWidth="2"/></g></svg>
              <span>작은학교 이음</span>
            </Link>
            <Link className="topbar-link" href="/school">학교 담당자</Link>
          </div>
        </header>
        {isDemoMode ? (
          <div className="proto-banner" role="note">
            <div className="wrap">
              {useSampleSchools ? <>데모 모드 · 학교는 모두 <b>가상 예시</b></> : <>데모 모드 · 학교알리미 {REAL_META.year} 공시 기준</>}
            </div>
          </div>
        ) : null}
        <main id="view" className="wrap" tabIndex={-1}>{children}</main>
        <footer className="site-foot wrap">
          <div className="maker">
            <p className="maker-who">만든 사람 · 작은학교 광주중앙초 교사 박한솔</p>
            <p className="maker-ask">작은학교를 함께 알릴 선생님, 학부모, 개발자를 찾아요.</p>
            <p className="maker-links"><a className="btn small" href="mailto:azage@naver.com?subject=%5B%EC%9E%91%EC%9D%80%ED%95%99%EA%B5%90%20%EC%9D%B4%EC%9D%8C%5D%20%ED%95%A8%EA%BB%98%ED%95%98%EA%B3%A0%20%EC%8B%B6%EC%96%B4%EC%9A%94">메일 azage@naver.com</a> <a className="btn ghost small" href="https://www.instagram.com/park_han.sol/" target="_blank" rel="noopener noreferrer">인스타그램 @park_han.sol</a></p>
          </div>
          <p>학교 정보: 학교알리미 {REAL_META.year} 공시 · 안내 서비스이며 전학 승인기관이 아닙니다.</p>
          <p><Link href="/support">전학·정주 지원정책</Link> · <Link href="/school">학교 정보 등록</Link> · <Link href="/admin">관리자</Link> · <Link href="/about">이 서비스에 대해</Link></p>
        </footer>
        <TabBar />
        <Toast />
      </body>
    </html>
  );
}
