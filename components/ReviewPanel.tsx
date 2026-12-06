'use client';
import { useState, useTransition } from 'react';
import { reviewSubmission } from '@/app/admin/actions';
import { toast } from './Toast';

export default function ReviewPanel({ id }: { id: string }) {
  const [note, setNote] = useState('');
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  const act = (d: 'approve' | 'needs_changes' | 'rejected') => start(async () => {
    setErr('');
    const r = await reviewSubmission(id, d, note);
    if (!r.ok) { setErr(r.error); return; }
    toast(d === 'approve' ? '승인했습니다. 공개 화면에 반영됩니다.' : d === 'needs_changes' ? '수정을 요청했습니다.' : '반려했습니다.');
  });
  return (
    <div className="review-panel">
      <div className="field"><label htmlFor={`note-${id}`}>검토 메모 (수정 요청·반려 시 필수, 학교 담당자에게 보임)</label>
        <textarea id={`note-${id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        {err ? <p className="err" role="alert">{err}</p> : null}</div>
      <div className="row">
        <button className="btn small" disabled={pending} onClick={() => act('approve')}>승인</button>
        <button className="btn secondary small" disabled={pending} onClick={() => act('needs_changes')}>수정 요청</button>
        <button className="btn ghost small" disabled={pending} onClick={() => act('rejected')}>반려</button>
      </div>
    </div>
  );
}
