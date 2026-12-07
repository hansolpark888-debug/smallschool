'use client';
import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';

// 로그인 메일 보내기.
// 메일 링크가 '요청한 브라우저'에서만 되던 방식(pkce)을 쓰지 않고, 어느 기기·앱에서 열어도 되는 방식(implicit)으로 보냅니다.
// 예: 컴퓨터에서 요청하고 휴대폰 네이버 메일 앱에서 링크를 눌러도 로그인됩니다(링크를 연 기기에서 로그인).
function friendly(message: string): string {
  if (/rate limit|security purposes|too many/i.test(message))
    return '메일을 짧은 시간에 여러 번 요청해서 잠시 막혔어요. 이미 받은 메일이 있으면 가장 최근 메일의 링크를 눌러 주세요. 없으면 1시간쯤 뒤에 다시 받아 주세요.';
  return `메일을 보내지 못했어요: ${message}`;
}

export default function LoginForm({ next, siteUrl }: { next: string; siteUrl: string }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
    if (!url || !key) { setMsg('데이터베이스가 연결되지 않아 로그인할 수 없습니다.'); return; }
    const sb = createClient(url, key, { auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    setBusy(true); setMsg('');
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${siteUrl}/auth/confirm?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    if (error) { setMsg(friendly(error.message)); return; }
    setSent(true);
  }
  if (sent) {
    return (
      <div className="auth-box" role="status">
        <p><b>{email}</b> 로 로그인 메일을 보냈어요.</p>
        <ol className="login-steps">
          <li>메일함(안 보이면 스팸함)에서 제목이 <b>Your sign-in link</b>인 메일을 열어요.</li>
          <li>메일 속 <b>Sign in</b>을 눌러요. 휴대폰 메일 앱에서 눌러도 돼요.</li>
          <li>잠시 뒤 가려던 화면이 열려요. (링크를 누른 그 기기에서 로그인돼요)</li>
        </ol>
        <p className="meta">링크는 한 번만, 1시간 안에 쓸 수 있어요. 메일을 여러 번 받았다면 <b>가장 최근 메일</b>의 링크를 눌러 주세요.</p>
        <p className="meta"><button type="button" className="linklike" onClick={() => setSent(false)}>이메일 다시 입력</button></p>
      </div>
    );
  }
  return (
    <form className="auth-box" onSubmit={send}>
      <div className="field"><label htmlFor="login-email">이메일</label><input id="login-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="학교 업무용 이메일 권장" /></div>
      <button className="btn" type="submit" disabled={busy}>{busy ? '보내는 중…' : '로그인 메일 받기'}</button>
      {msg ? <p className="meta" role="status">{msg}</p> : null}
      <p className="meta">비밀번호 없이 메일 속 링크로 로그인해요. 처음 로그인하면 계정이 만들어집니다. 이메일은 로그인에만 씁니다. <a href="/privacy">개인정보 처리방침</a></p>
    </form>
  );
}
