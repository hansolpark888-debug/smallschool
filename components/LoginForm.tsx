'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function LoginForm({ next, siteUrl }: { next: string; siteUrl: string }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const sb = supabaseBrowser();
    if (!sb) { setMsg('데이터베이스가 연결되지 않아 로그인할 수 없습니다.'); return; }
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    setMsg(error ? `메일을 보내지 못했습니다: ${error.message}` : `${email} 로 로그인 링크를 보냈습니다. 메일함(스팸함 포함)을 확인하고 링크를 눌러 주세요.`);
  }
  return (
    <form className="auth-box" onSubmit={send}>
      <div className="field"><label htmlFor="login-email">이메일</label><input id="login-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="학교 업무용 이메일 권장" /></div>
      <button className="btn" type="submit" disabled={busy}>{busy ? '보내는 중…' : '로그인 링크 받기'}</button>
      {msg ? <p className="meta" role="status">{msg}</p> : null}
      <p className="meta">이메일은 로그인에만 씁니다. 처음 로그인하면 계정이 만들어집니다. <a href="/privacy">개인정보 처리방침</a></p>
    </form>
  );
}
