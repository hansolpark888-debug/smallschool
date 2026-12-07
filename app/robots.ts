import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';

// 로그인·관리·개인 화면은 모든 로봇에게 막음
const PRIVATE = ['/admin', '/school/', '/login', '/auth/', '/favorites', '/prefs', '/api/'];

// AI 학습·수집 로봇: 사이트 전체 차단 (검색 로봇 Googlebot·Yeti·Bingbot 등은 아래 '*' 규칙으로 계속 허용)
// 2026-12 기준 공개된 이름. 새 로봇이 나오면 여기에 더하면 됨.
const AI_BOTS = [
  // OpenAI
  'GPTBot', 'ChatGPT-User', 'OAI-SearchBot',
  // Anthropic
  'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'Claude-Web', 'anthropic-ai',
  // Google AI 학습 (일반 검색 Googlebot 과는 별개)
  'Google-Extended', 'Google-CloudVertexBot',
  // Apple AI 학습 (일반 Applebot 과는 별개)
  'Applebot-Extended',
  // Perplexity
  'PerplexityBot', 'Perplexity-User',
  // Meta
  'meta-externalagent', 'meta-externalfetcher', 'FacebookBot',
  // ByteDance·Amazon·기타
  'Bytespider', 'Amazonbot', 'CCBot', 'cohere-ai', 'cohere-training-data-crawler',
  'Diffbot', 'AI2Bot', 'Ai2Bot-Dolma', 'YouBot', 'MistralAI-User', 'DuckAssistBot',
  'PanguBot', 'Timpibot', 'ImagesiftBot', 'Omgilibot', 'omgili', 'img2dataset',
  'Kangaroo Bot', 'Webzio-Extended', 'iaskspider', 'TikTokSpider', 'Brightbot'
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_BOTS, disallow: '/' },
      { userAgent: '*', allow: '/', disallow: PRIVATE }
    ],
    sitemap: `${SITE_URL}/sitemap.xml`
  };
}
