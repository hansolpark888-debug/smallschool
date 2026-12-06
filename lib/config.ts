// 환경변수 확인. Supabase 값이 없으면 데모 모드(가상 학교·실제 정책, 로그인·저장 꺼짐)로 동작합니다.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes('YOUR-PROJECT'));
export const isDemoMode = !isSupabaseConfigured;
// 데모 모드의 학교: 기본은 실제 학교(학교알리미 공개용 데이터), IEUM_DEMO_DATA=sample 이면 가상 예시 학교(시험용)
export const useSampleSchools = process.env.IEUM_DEMO_DATA === 'sample';
// 대표 주소(검색엔진·공유·QR에 쓰는 하나의 주소). 한글 도메인 www.작은학교.kr 의 퓨니코드 표기 (2026-12-06 확정)
export const CANONICAL_HOST = 'www.xn--9d0bw50c6gat00c.kr';
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_ENV === 'production' ? `https://${CANONICAL_HOST}` : 'http://localhost:3000')).replace(/\/$/, '');
/** 사람이 읽는 대표 주소(안내문·배너 글자용) */
export const SITE_LABEL = 'www.작은학교.kr';
/** 다른 주소로 들어오면 대표 주소로 넘김(같은 내용이 두 주소로 색인되지 않게) */
export const ALT_HOSTS = ['xn--9d0bw50c6gat00c.kr', 'www.xn--9d0bw50ccb3krfz59f.kr', 'xn--9d0bw50ccb3krfz59f.kr', 'smallschool-pi.vercel.app'];
