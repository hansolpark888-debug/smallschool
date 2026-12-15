import type { NextConfig } from 'next';
import { ALT_HOSTS, CANONICAL_HOST } from './lib/config';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 홍보 카드·공유 썸네일을 그릴 글꼴을 해당 서버 함수에 함께 싣기
  outputFileTracingIncludes: { '/schools/[slug]/card': ['./assets/fonts/**'], '/schools/[slug]/opengraph-image': ['./assets/fonts/**'] },
  // 교육과정 텍스트(최대 수십만 자)를 서버 액션으로 보낼 수 있게 여유를 둡니다.
  experimental: { serverActions: { bodySizeLimit: '4mb' } },
  // 대표 주소 하나로: 작은학교이음.kr·작은학교.kr(www 없음)·vercel.app 으로 들어오면 www.작은학교.kr 같은 화면으로 영구 이동
  async redirects() {
    return ALT_HOSTS.map((host) => ({ source: '/:path*', has: [{ type: 'host' as const, value: host }], destination: `https://${CANONICAL_HOST}/:path*`, permanent: true }));
  },
  // 통학버스 게임(정적 파일 public/game/index.html)을 /game 주소로, 폴짝 등굣길(public/games/hop)을 /games/hop 으로, 운동회 박 터뜨리기(public/games/bak)를 /games/bak 으로, 별빛 잇기(public/games/star)를 /games/star 로, 텃밭 일손(public/games/farm)을 /games/farm 으로
  async rewrites() {
    return [{ source: '/game', destination: '/game/index.html' }, { source: '/games/hop', destination: '/games/hop/index.html' }, { source: '/games/bak', destination: '/games/bak/index.html' }, { source: '/games/star', destination: '/games/star/index.html' }, { source: '/games/farm', destination: '/games/farm/index.html' }, { source: '/games/snow', destination: '/games/snow/index.html' }, { source: '/games/relay', destination: '/games/relay/index.html' }, { source: '/ox', destination: '/ox/index.html' }, { source: '/ox/host', destination: '/ox/host.html' }, { source: '/ox/screen', destination: '/ox/screen.html' }, { source: '/games/ox', destination: '/games/ox/index.html' }];
  },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' }
      ]
    }];
  }
};
export default nextConfig;
