import type { MetadataRoute } from 'next';

// 휴대폰 '홈 화면에 추가'·검색 아이콘·안드로이드 앱(구글 플레이, 이 사이트를 감싸는 TWA)용
// display 'standalone': 앱으로 열면 주소창 없이 한 화면으로 보입니다.
// id 는 앱이 같은 앱인지 알아보는 값이라 한 번 정하면 바꾸지 않습니다.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: '작은학교 이음',
    short_name: '작은학교 이음',
    description: '전국 작은학교 찾기와 전학·정주 지원정책 안내',
    lang: 'ko',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#1b3a8c',
    categories: ['education'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      // 안드로이드가 동그라미·물방울 모양으로 잘라도 로고가 안 잘리게 바탕을 꽉 채운 아이콘
      { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
}
