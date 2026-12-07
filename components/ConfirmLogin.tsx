'use client';
import { useEffect, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';

// 메일 링크(주소 뒤 # 부분에 로그인 정보)를 받아 이 브라우저에 로그인 상태를 저장합니다.
// 로그인을 요청한 브라우저가 아니어도(예: 휴대폰 네이버 메일 앱) 됩니다.
function safeNext(v: string | null) {
  return v && v.startsWith('/') && !v.startsWith('//') ? v : '/school';
}

export default function ConfirmLogin() {
  const [msg, setMsg] = useState('로그인하는 중이에요…');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
    const next = safeNext(new URLSearchParams(window.location.search).get('next'));
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const access_token = hash.get('access_token');
    const refresh_token = hash.get('refresh_token');
    if (!url || !key || !access_token || !refresh_token) {
      const desc = hash.get('error_description') || '';
      setFailed(true);
      setMsg(/expired|invalid/i.test(desc) ? '링크 시간이 지났거나 이미 쓴 링크예요. 로그인 메일을 다시 받아 주세요. (가장 최근 메일의 링크만 쓸 수 있어요)' : '로그인 정보를 찾지 못했어요. 로그인 메일을 다시 받아 주세요.');
      return;
    }
    const sb = createBrowserClient(url, key, { isSingleton: false, auth: { detectSessionInUrl: false } });
    sb.auth.setSession({ access_token, refresh_token }).then(({ error }) => {
      if (error) { setFailed(true); setMsg('로그인하지 못했어요. 로그인 메일을 다시 받아 주세요.'); return; }
      // 주소창에 로그인 정보가 남지 않게 바꾼 뒤 이동
      window.history.replaceState(null, '', window.location.pathname);
      window.location.replace(next);
    });
  }, []);
  return (
    <>
      <h1>로그인</h1>
      <div className={failed ? 'notice warn' : 'notice'}><p role="status">{msg}</p></div>
      {failed ? <p><a className="btn" href="/login?next=/admin">로그인 다시 하기</a></p> : null}
    </>
  );
}
