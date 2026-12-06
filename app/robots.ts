import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';

// 검색로봇 안내: 공개 화면은 모두 허용, 로그인·관리·개인 화면은 제외
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/school/', '/login', '/auth/', '/favorites', '/prefs', '/api/'] }],
    sitemap: `${SITE_URL}/sitemap.xml`
  };
}
