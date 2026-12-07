'use client';
// 어디서 왔는지(출처)만 고르는 작은 함수. 이전 사이트 주소는 보내지 않고 종류만 보냄.
export function visitSource(): string {
  const q = new URLSearchParams(window.location.search);
  const utm = q.get('utm_source'), med = q.get('utm_medium');
  if (utm === 'ieum') return med === 'good_ad' ? 'ad' : med === 'feed' ? 'feed' : 'internal';
  if (utm && ['qr', 'banner', 'share', 'card'].includes(utm)) return utm;
  if (utm === 'blog') return 'sns'; // 네이버 블로그 글의 링크(utm_source=blog). DB 출처 칸은 그대로 두고 SNS 로 셈
  let host = '';
  try { host = document.referrer ? new URL(document.referrer).hostname : ''; } catch { /* */ }
  if (!host) return 'direct';
  if (host === window.location.hostname) return 'internal';
  if (/(^|\.)(blog|m\.blog|cafe|m\.cafe)\.naver\.com$/.test(host)) return 'sns'; // 블로그·카페는 검색이 아니라 SNS
  if (/(^|\.)(naver|google|daum|bing|yahoo|zum|nate|duckduckgo)\./.test(host)) return 'search';
  if (/(^|\.)(instagram|facebook|kakao|band|twitter|x|t|threads|youtube|blog\.naver)\./.test(host) || /kakao|band\.us|t\.co/.test(host)) return 'sns';
  return 'other';
}
export function sendVisit(slug: string, kind: 'view' | 'share', source: string) {
  const body = JSON.stringify({ slug, kind, source });
  try { if (navigator.sendBeacon?.(`/api/visit`, new Blob([body], { type: 'text/plain' }))) return; } catch { /* */ }
  fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => null);
}
