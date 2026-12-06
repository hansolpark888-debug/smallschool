// 환경변수 확인. Supabase 값이 없으면 데모 모드(가상 학교·실제 정책, 로그인·저장 꺼짐)로 동작합니다.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes('YOUR-PROJECT'));
export const isDemoMode = !isSupabaseConfigured;
// 데모 모드의 학교: 기본은 실제 학교(학교알리미 공개용 데이터), IEUM_DEMO_DATA=sample 이면 가상 예시 학교(시험용)
export const useSampleSchools = process.env.IEUM_DEMO_DATA === 'sample';
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
