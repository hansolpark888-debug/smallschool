import type { MetadataRoute } from 'next';

// 휴대폰 '홈 화면에 추가'·검색 아이콘용 (남색 이름표 + 두 고리 로고)
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '작은학교 이음',
    short_name: '작은학교 이음',
    description: '전국 작은학교 찾기와 전학·정주 지원정책 안내',
    start_url: '/',
    display: 'browser',
    background_color: '#ffffff',
    theme_color: '#1b3a8c',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }
    ]
  };
}
