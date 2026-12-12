import BusParade from '@/components/BusParade';
import BgmToggle from '@/components/BgmToggle';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';
import './tidy.css';
import './guide.css';
import './i18n.css';
// 글꼴: 윈도우에서 맑은 고딕 대신 Pretendard(OFL), 필요한 글자 조각만 받음 — SEED 권장 (2026-12-12)
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './seed.css';
import { isDemoMode, SITE_URL, useSampleSchools } from '@/lib/config';
import { REAL_META } from '@/lib/real-schools';
import TabBar from '@/components/TabBar';
import Toast from '@/components/Toast';
import SitePing from '@/components/SitePing';
import LangMenu from '@/components/LangMenu';
import I18nRuntime from '@/components/I18nRuntime';
import { HEAD_SCRIPT } from '@/lib/i18n/langs';
import { jsonLdString } from '@/lib/seo';

const SITE_LD = [
  { '@context': 'https://schema.org', '@type': 'WebSite', name: '작은학교 이음', alternateName: ['작은학교이음', '작은학교'], url: `${SITE_URL}/`, inLanguage: 'ko-KR' },
  { '@context': 'https://schema.org', '@type': 'Organization', name: '작은학교 이음', url: `${SITE_URL}/`, logo: `${SITE_URL}/icon-512.png` }
];

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: '작은학교 이음', template: '%s · 작은학교 이음' },
  // 검색 결과에 그대로 보이는 한 문장 (2026-12-07)
  description: '전국의 전교생 60명 이하 작은 초등학교를 지역·관심 분야로 찾고, 전학·정주 지원정책과 학교 연락처를 한곳에서 확인하는 안내 서비스입니다.',
  applicationName: '작은학교 이음',
  manifest: '/manifest.webmanifest',
  openGraph: { siteName: '작은학교 이음', locale: 'ko_KR', type: 'website', images: [{ url: '/og-v3.jpg', width: 1200, height: 630, alt: '작은학교 이음 · 우리 아이에게 맞는 작은학교 찾기' }] },
  twitter: { card: 'summary_large_image', images: ['/og-v3.jpg'] },
  // 네이버 서치어드바이저·구글 서치 콘솔 소유 확인 값(Vercel 환경변수에 넣으면 <meta> 로 나감)
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || 'D7jurTBnm67aLpIlDx41nwazInM7H5fuDSKussgtRFo', // 구글 서치 콘솔 www.작은학교.kr (2026-12-07)
    other: { 'naver-site-verification': process.env.NAVER_SITE_VERIFICATION || '3aab3fe7db37111958e21cff06debfc40ba24038' }
  }
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff', colorScheme: 'light' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" data-theme="light" suppressHydrationWarning>
      <head>
        {/* 고른 언어가 있으면 사전을 먼저 받기 시작 (lib/i18n/langs.ts) */}
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gothic+A1:wght@700;800&display=swap" />
      </head>
      <body>
        {/* 구글 검색 결과의 사이트 이름 '작은학교 이음' (WebSite 구조화 데이터) */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(SITE_LD) }} />
        <a className="skip" href="#view">본문 바로가기</a>
        <header className="topbar">
          <div className="wrap topbar-in">
            <Link className="brand" href="/" aria-label="작은학교 이음 홈">
              <svg viewBox="0 0 301 60" className="brand-plate" aria-hidden="true"><rect width="301" height="60" rx="30" className="bp-bg"/><g transform="translate(14 6) scale(0.75)" fill="none"><path d="M8 23 32 7l24 16" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/><circle cx="24" cy="37" r="10.5" stroke="#ffc933" strokeWidth="5"/><path d="M34.75 46.09A10.5 10.5 0 0 1 30.48 41.44" className="bp-gap" strokeWidth="9"/><circle cx="40" cy="37" r="10.5" stroke="#ffffff" strokeWidth="5"/><path d="M29.25 27.91A10.5 10.5 0 0 1 33.52 32.56" className="bp-gap" strokeWidth="9"/><path d="M28.93 27.73A10.5 10.5 0 0 1 33.99 33.76" stroke="#ffc933" strokeWidth="5"/></g><path d="M94.04 40.92L76.08 40.92L76.08 36.50L99.38 36.50L99.38 48.05L94.04 48.05L94.04 40.92M99.38 35.44L93.97 35.44L93.97 15.45L99.38 15.45L99.38 23.45L103.24 23.45L103.24 28.37L99.38 28.37L99.38 35.44M74.58 35.24L71.39 31.82Q79.20 27.93 79.53 22.89L79.56 21.56L73.39 21.56L73.39 17.04L91.52 17.04L91.52 21.56L85.44 21.56L85.44 22.85Q85.67 25.51 87.98 27.75Q90.29 29.99 92.98 31.32L90.05 34.67Q88.23 33.91 86.02 32.25Q83.81 30.59 82.55 28.93Q81.22 30.82 78.93 32.67Q76.64 34.51 74.58 35.24" fill="#ffffff"/><path d="M132.48 47.32L109.07 47.32L109.07 37.86L114.42 37.86L114.42 42.81L132.48 42.81L132.48 47.32M136 36.17L104.46 36.17L104.46 31.69L136 31.69L136 36.17M107.81 22.55Q107.81 20.33 109.60 18.74Q111.40 17.14 114.17 16.41Q116.94 15.68 120.33 15.68Q123.68 15.68 126.47 16.41Q129.26 17.14 131.05 18.74Q132.85 20.33 132.85 22.55Q132.85 24.78 131.04 26.39Q129.23 28 126.46 28.73Q123.68 29.46 120.33 29.46Q116.91 29.46 114.14 28.73Q111.36 28 109.59 26.39Q107.81 24.78 107.81 22.55M113.69 22.55Q113.69 23.98 115.58 24.68Q117.47 25.38 120.33 25.38Q123.22 25.38 125.08 24.68Q126.94 23.98 126.94 22.55Q126.94 21.16 125.06 20.45Q123.18 19.73 120.33 19.73Q117.51 19.73 115.60 20.45Q113.69 21.16 113.69 22.55" fill="#ffffff"/><path d="M160.10 42.71L142.27 42.71L142.27 38.59L165.45 38.59L165.45 48.45L160.10 48.45L160.10 42.71M165.41 37.53L159.97 37.53L159.97 15.45L165.41 15.45L165.41 25.41L169.33 25.41L169.33 30.36L165.41 30.36L165.41 37.53M154.79 20.16L142.24 20.16L142.24 16.15L154.79 16.15L154.79 20.16M158.21 25.44L137.95 25.44L137.95 21.49L158.21 21.49L158.21 25.44M139.08 31.49Q139.08 28.93 141.79 27.58Q144.49 26.24 148.48 26.24Q152.46 26.24 155.17 27.62Q157.88 29 157.88 31.52Q157.88 34.04 155.19 35.40Q152.50 36.77 148.48 36.77Q144.49 36.77 141.79 35.40Q139.08 34.04 139.08 31.49M144.63 31.49Q144.63 33.15 148.48 33.15Q150.07 33.15 151.20 32.75Q152.33 32.35 152.33 31.49Q152.33 29.86 148.48 29.86Q144.63 29.86 144.63 31.49" fill="#ffffff"/><path d="M201.93 44.73L170.39 44.73L170.39 40.02L176.46 40.02L176.46 29.03L181.81 29.03L181.81 40.02L185 40.02L185 29.03L190.34 29.03L190.34 40.02L201.93 40.02L201.93 44.73M193.96 22.75L173.74 22.75L173.74 17.87L199.34 17.87Q199.34 22.36 198.84 27.60Q198.34 32.85 197.58 36.60L192.20 36.60Q192.96 33.15 193.46 29.10Q193.96 25.04 193.96 22.75" fill="#ffffff"/><path d="M241.99 48.05L236.51 48.05L236.51 15.45L241.99 15.45L241.99 48.05M214.76 29.89Q214.76 24.12 217.05 20.56Q219.34 17.01 223.43 17.01Q227.51 17.01 229.80 20.56Q232.09 24.12 232.09 29.89Q232.09 35.77 229.80 39.29Q227.51 42.81 223.43 42.81Q219.34 42.81 217.05 39.27Q214.76 35.74 214.76 29.89M220.18 29.89Q220.18 37.99 223.43 37.99Q226.68 37.99 226.68 29.89Q226.68 21.79 223.43 21.79Q220.18 21.79 220.18 29.89" fill="#ffffff"/><path d="M273.26 47.69L250.12 47.69L250.12 36.13L273.26 36.13L273.26 47.69M255.43 40.35L255.43 43.47L267.95 43.47L267.95 40.35L255.43 40.35M277.38 34.11L245.83 34.11L245.83 29.59L277.38 29.59L277.38 34.11M249.15 21.76Q249.15 19.73 250.96 18.30Q252.77 16.88 255.53 16.25Q258.29 15.62 261.67 15.62Q265.03 15.62 267.78 16.25Q270.54 16.88 272.35 18.30Q274.16 19.73 274.16 21.76Q274.16 23.78 272.35 25.21Q270.54 26.64 267.78 27.29Q265.03 27.93 261.67 27.93Q258.29 27.93 255.51 27.30Q252.74 26.67 250.95 25.23Q249.15 23.78 249.15 21.76M255.06 21.76Q255.06 23.98 261.67 23.98Q268.25 23.98 268.25 21.76Q268.25 19.60 261.67 19.60Q258.82 19.60 256.94 20.11Q255.06 20.63 255.06 21.76" fill="#ffffff"/></svg>
            </Link>
            <BusParade />
            <BgmToggle />
            <LangMenu />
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
        <main id="view" className="wrap" tabIndex={-1}>
          <p className="i18n-only i18n-bar" role="note">이 화면은 참고용 자동 번역입니다. 학교 소개글 등 일부는 한국어 그대로 보입니다. 지원정책 신청과 전학은 한국어 원문과 공식 기관 안내가 기준입니다.</p>
          {children}
        </main>
        <footer className="site-foot wrap">
          <div className="foot-why">
            <p className="foot-why-title">작아서 더 크게 자라는 학교</p>
            <p>홍보할 틈 없는 작은학교 선생님들을 대신해, 학교를 찾는 가족과 잇고자 현직 초등교사가 만든 비영리 서비스입니다. 개인 자격으로 운영하며, 교육청 공식 서비스는 아닙니다.</p>
          </div>
          <p className="maker">광주중앙초등학교 교사 박한솔 · <a href="mailto:azage@naver.com?subject=%5B%EC%9E%91%EC%9D%80%ED%95%99%EA%B5%90%20%EC%9D%B4%EC%9D%8C%5D%20%ED%95%A8%EA%BB%98%ED%95%98%EA%B3%A0%20%EC%8B%B6%EC%96%B4%EC%9A%94">메일</a> · <a href="https://www.instagram.com/park_han.sol/" target="_blank" rel="noopener noreferrer">인스타그램</a></p>
          <p className="maker-ask">작은학교를 함께 알릴 선생님, 학부모, 개발자를 찾아요.</p>
          <p>안내 서비스이며 전학 승인기관이 아닙니다 · <Link href="/about#sources">자료 출처</Link></p>
          <p><Link href="/support">전학·정주 지원정책</Link> · <Link href="/school">우리 학교 정보 고치기</Link> · <Link href="/games">작은학교 게임</Link> · <Link href="/admin">관리자</Link> · <Link href="/about">이 서비스에 대해</Link> · <Link className="foot-privacy" href="/privacy">개인정보 처리방침</Link></p>
          <p className="foot-legal">© 작은학교 이음 · 글·사진의 무단 복제와 AI 학습 등 자동 수집을 금지합니다.</p>
        </footer>
        <TabBar />
        <Toast />
        <SitePing />
        <I18nRuntime />
      </body>
    </html>
  );
}
