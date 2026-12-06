import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from '../config';

/** 서버 컴포넌트·서버 액션용 Supabase 클라이언트 (로그인 사용자 권한 + RLS 적용). 데모 모드면 null. */
export async function supabaseServer() {
  if (!isSupabaseConfigured) return null;
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* 서버 컴포넌트에서는 쿠키를 쓸 수 없음 - 미들웨어가 갱신 */ }
      }
    }
  });
}

export async function getSessionUser() {
  const sb = await supabaseServer();
  if (!sb) return { sb: null, user: null, role: null as string | null };
  const { data } = await sb.auth.getUser();
  if (!data.user) return { sb, user: null, role: null };
  const { data: prof } = await sb.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  return { sb, user: data.user, role: (prof?.role as string) || 'parent' };
}
