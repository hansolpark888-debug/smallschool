import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';

// 로그인·관리·개인 화면은 모든 로봇에게 막음
const PRIVATE = ['/admin', '/school/', '/login', '/auth/', '/favorites', '/prefs', '/api/'];

// AI 학습·수집 로봇: 사이트 전체 차단 (글을 모델 학습에 가져가는 로봇)
// 검색 로봇(Googlebot·Yeti·Bingbot)과 AI 검색 로봇(ChatGPT 검색·Perplexity 등, 답변에 출처 링크를 다는 로봇)은
// 아래 '*' 규칙으로 허용 — 2026-12-07 사용자 결정 "학습만 막고 AI 검색은 허용".
// 2026-12 기준 공개된 이름. 새 학습 로봇이 나오면 여기에 더하면 됨.
const AI_TRAINING_BOTS = [
  'GPTBot',                                   // OpenAI 학습 (검색용 OAI-SearchBot·ChatGPT-User 는 허용)
  'ClaudeBot', 'Claude-Web', 'anthropic-ai',  // Anthropic 학습 (Claude-SearchBot·Claude-User 는 허용)
  'Google-Extended', 'Google-CloudVertexBot', // Google AI 학습 (일반 Googlebot 과 별개)
  'Applebot-Extended',                        // Apple AI 학습 (일반 Applebot 과 별개)
  'meta-externalagent', 'FacebookBot',        // Meta 학습
  'Bytespider', 'Amazonbot', 'CCBot', 'cohere-ai', 'cohere-training-data-crawler',
  'Diffbot', 'AI2Bot', 'Ai2Bot-Dolma', 'PanguBot', 'Timpibot', 'ImagesiftBot', 'Omgilibot', 'omgili',
  'img2dataset', 'Kangaroo Bot', 'Webzio-Extended', 'iaskspider', 'TikTokSpider', 'Brightbot'
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_TRAINING_BOTS, disallow: '/' },
      { userAgent: '*', allow: '/', disallow: PRIVATE }
    ],
    sitemap: `${SITE_URL}/sitemap.xml`
  };
}
