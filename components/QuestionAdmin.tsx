'use client';
/* 관리자: 묻고 답하기 한 건 (답변 쓰고 공개 / 답변 없이 공개 / 숨기기 / 지우기) */
import { useState, useTransition } from 'react';
import { answerQuestion, deleteQuestion } from '@/app/admin/actions';
import { toast } from './Toast';

type Q = { id: string; nickname: string; body: string; answer: string | null; status: string; created_at: string };
const LABEL: Record<string, string> = { pending: '확인 전', public: '공개 중', hidden: '숨김' };

export default function QuestionAdmin({ q }: { q: Q }) {
  const [answer, setAnswer] = useState(q.answer || '');
  const [pending, start] = useTransition();
  const run = (f: () => Promise<{ ok: boolean; error?: string }>, msg: string) => start(async () => { const r = await f(); toast(r.ok ? msg : (r as { error: string }).error); });
  return (
    <li className="sub-card q-admin">
      <p className="meta">{new Date(q.created_at).toLocaleString('ko-KR')} · <b>{q.nickname}</b> · <span className={`badge ${q.status === 'public' ? 'ok' : 'pending'}`}>{LABEL[q.status] || q.status}</span></p>
      <p className="qna-text"><b>Q.</b> {q.body}</p>
      <label className="field"><span className="meta">답변</span><textarea value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} rows={3} placeholder="답변을 적고 '답변하고 공개'를 누르면 소식에 올라가요." /></label>
      <div className="row">
        <button type="button" className="btn small" disabled={pending || !answer.trim()} onClick={() => run(() => answerQuestion(q.id, answer, 'public'), '답변과 함께 공개했어요.')}>답변하고 공개</button>
        {!answer.trim() && q.status !== 'public' ? <button type="button" className="btn ghost small" disabled={pending} onClick={() => run(() => answerQuestion(q.id, '', 'public'), '답변 없이 공개했어요.')}>답변 없이 공개</button> : null}
        {q.status !== 'hidden' ? <button type="button" className="btn ghost small" disabled={pending} onClick={() => run(() => answerQuestion(q.id, answer, 'hidden'), '숨겼어요.')}>숨기기</button> : null}
        <button type="button" className="btn ghost small" disabled={pending} onClick={() => { if (window.confirm('이 질문을 완전히 지울까요?')) run(() => deleteQuestion(q.id), '지웠어요.'); }}>지우기</button>
      </div>
    </li>
  );
}
