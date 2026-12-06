'use client';
/* 학교 댓글 (2026-12-06). 누구나 별명으로 짧은 글을 남김.
   거친 말·부정적인 말·연락처·링크는 화면에서 먼저 막고, 서버(0005_comments.sql 트리거)에서 한 번 더 막아 저장되지 않음.
   관리자는 어떤 댓글이든 지울 수 있음. 데이터베이스가 없으면(데모 모드) 칸을 보여 주지 않음. */
import { useEffect, useMemo, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import WORDS from '@/lib/comment-words.json';

type C = { id: string; nickname: string; body: string; created_at: string };

const norm = (t: string) => t.toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
export function commentProblem(nick: string, body: string): string | null {
  const b = body.trim();
  if (b.length < 2) return '두 글자 이상 써 주세요.';
  if (b.length > 300) return '300자까지 쓸 수 있어요.';
  const n = norm(nick + ' ' + b);
  if ((WORDS as string[]).some((w) => n.includes(w))) return '거친 말이나 부정적인 표현이 있어 올릴 수 없어요.';
  if (/0\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}/.test(b) || /[\w.%+-]+@[\w.-]+\.[a-z]{2,}/i.test(b) || /(https?:\/\/|www\.)/i.test(b)) return '전화번호·이메일·링크는 쓸 수 없어요.';
  return null;
}
const SERVER_MSG: Record<string, string> = {
  blocked_word: '거친 말이나 부정적인 표현이 있어 올릴 수 없어요.',
  blocked_contact: '전화번호·이메일·링크는 쓸 수 없어요.',
  too_many: '잠시 뒤에 다시 올려 주세요.',
};
const day = (s: string) => { const d = new Date(s); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };

export default function SchoolComments({ schoolId }: { schoolId: string }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [list, setList] = useState<C[]>([]);
  const [admin, setAdmin] = useState(false);
  const [nick, setNick] = useState('');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!sb) return;
    sb.from('school_comments').select('id,nickname,body,created_at').eq('school_id', schoolId).order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setList((data as C[]) || []));
    sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: p } = await sb.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
      setAdmin(p?.role === 'admin');
    });
  }, [sb, schoolId]);

  if (!sb) return null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const bad = commentProblem(nick, body);
    if (bad) { setMsg(bad); return; }
    setBusy(true); setMsg('');
    const { data, error } = await sb!.from('school_comments').insert({ school_id: schoolId, nickname: nick.trim() || '익명', body: body.trim() }).select('id,nickname,body,created_at').single();
    setBusy(false);
    if (error) { setMsg(SERVER_MSG[error.message] || '올리지 못했어요. 잠시 뒤 다시 해 주세요.'); return; }
    setList((l) => [data as C, ...l]); setBody(''); setMsg('올렸어요. 고마워요!');
  }
  async function remove(id: string) {
    const { error } = await sb!.from('school_comments').delete().eq('id', id);
    if (!error) setList((l) => l.filter((c) => c.id !== id));
  }

  return (
    <section className="section comments" aria-labelledby="cm-h"><h2 id="cm-h">응원 한마디{list.length ? ` ${list.length}` : ''}</h2>
      {list.length ? (
        <ul className="pol-mini">{list.map((c) => (
          <li key={c.id}><b>{c.nickname}</b> <span className="meta">{day(c.created_at)}</span>
            {admin ? <> <button type="button" className="btn ghost small" onClick={() => remove(c.id)}>삭제</button></> : null}
            <br />{c.body}</li>
        ))}</ul>
      ) : <p className="meta">아직 댓글이 없어요. 첫 응원을 남겨 주세요.</p>}
      <form onSubmit={send}>
        <div className="field"><label htmlFor="cm-nick">별명</label><input id="cm-nick" type="text" maxLength={12} value={nick} onChange={(e) => setNick(e.target.value)} placeholder="예: 졸업생 학부모" /></div>
        <div className="field"><label htmlFor="cm-body">내용</label><textarea id="cm-body" maxLength={300} value={body} onChange={(e) => setBody(e.target.value)} placeholder="이 학교의 좋은 점을 알려 주세요" /></div>
        <div className="row"><button className="btn small" type="submit" disabled={busy}>{busy ? '올리는 중…' : '올리기'}</button></div>
        {msg ? <p className="meta" role="status">{msg}</p> : null}
        <p className="meta">아이 이름·연락처는 쓰지 마세요. 거친 말이나 부정적인 글은 올라가지 않고, 관리자가 지울 수 있어요. 삭제 요청은 <a href="mailto:azage@naver.com?subject=%5B%EC%9E%91%EC%9D%80%ED%95%99%EA%B5%90%20%EC%9D%B4%EC%9D%8C%5D%20%EC%9D%91%EC%9B%90%20%ED%95%9C%EB%A7%88%EB%94%94%20%EC%82%AD%EC%A0%9C%20%EC%9A%94%EC%B2%AD">메일</a>로 알려 주세요. <a href="/privacy">개인정보 처리방침</a></p>
      </form>
    </section>
  );
}
