'use client';
/* 묻고 답하기 글쓰기 (2026-12-09). 소식 화면 위. 별명+질문만 받고, 운영자가 확인·답변하면 소식 목록에 섞여 보임.
   저장: /api/questions → site_questions(0012). 연락처·학생 정보는 적지 않게 안내하고, 전화번호·이메일이 보이면 막음. */
import { useState } from 'react';

const WHY: Record<string, string> = {
  bad_name: '별명을 1~20자로 적어 주세요.', bad_body: '질문을 5~800자로 적어 주세요.',
  contact: '전화번호나 이메일은 지우고 보내 주세요. 질문은 모두에게 공개돼요.',
  fast: '조금 전에 질문을 보냈어요. 1분 뒤에 다시 보내 주세요.', busy: '지금 질문이 많이 몰렸어요. 잠시 뒤에 다시 보내 주세요.',
  off: '지금은 질문을 받을 수 없어요. 잠시 뒤에 다시 시도해 주세요.'
};

export default function AskBox() {
  const [open, setOpen] = useState(false);
  const [nick, setNick] = useState('');
  const [body, setBody] = useState('');
  const [hp, setHp] = useState('');
  const [state, setState] = useState<'idle' | 'send' | 'done'>('idle');
  const [err, setErr] = useState('');

  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setState('send');
    try {
      const r = await fetch('/api/questions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: nick, body, website: hp }) });
      const d = await r.json().catch(() => ({}));
      if (d.ok) { setState('done'); setBody(''); return; }
      setErr(WHY[d.why] || WHY.off);
    } catch { setErr(WHY.off); }
    setState('idle');
  };

  if (state === 'done') return (
    <div className="ask-box ask-done"><p><b>질문을 보냈어요. 고맙습니다!</b><br />운영자가 확인하고 답변을 달면 이 소식 목록에 함께 올라와요.</p>
      <button type="button" className="btn ghost small" onClick={() => { setState('idle'); setOpen(false); }}>닫기</button></div>
  );
  if (!open) return (
    <button type="button" className="ask-open" onClick={() => setOpen(true)}>
      <span className="ask-ic" aria-hidden="true">?</span>
      <span><b>운영자에게 물어보기</b><small>궁금한 점을 남기면 답변과 함께 소식에 올라와요</small></span>
      <span aria-hidden="true">›</span>
    </button>
  );
  return (
    <form className="ask-box" onSubmit={send}>
      <p className="ask-h"><b>운영자에게 물어보기</b></p>
      <label className="field"><span>별명</span><input type="text" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={20} placeholder="예: 전학 고민 중인 엄마" required /></label>
      <label className="field"><span>질문</span><textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={800} rows={4} placeholder="작은학교, 전학, 사이트 이용 등 궁금한 점을 적어 주세요." required /></label>
      <input type="text" className="ask-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} name="website" />
      <p className="meta">질문과 답변은 <b>모두에게 공개</b>돼요. 이름·전화번호·학생 정보는 적지 말아 주세요. 운영자가 확인한 글만 올라가요.</p>
      {err ? <p className="ask-err" role="alert">{err}</p> : null}
      <div className="row"><button className="btn" type="submit" disabled={state === 'send'}>{state === 'send' ? '보내는 중…' : '질문 보내기'}</button><button type="button" className="btn ghost" onClick={() => setOpen(false)}>닫기</button></div>
    </form>
  );
}
