'use client';
import { useState, useTransition } from 'react';
import { reviewSubmission } from '@/app/admin/actions';
import { toast } from './Toast';

export default function ReviewPanel({ id, pickable = [] }: { id: string; pickable?: { key: string; label: string }[] }) {
  // 항목별 승인: 체크를 끈 항목은 지금 공개된 값을 그대로 둠
  const [apply, setApply] = useState<Record<string, boolean>>(() => Object.fromEntries(pickable.map((p) => [p.key, true])));
  const [note, setNote] = useState('');
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  const act = (d: 'approve' | 'needs_changes' | 'rejected') => start(async () => {
    setErr('');
    const r = await reviewSubmission(id, d, note, pickable.filter((p) => !apply[p.key]).map((p) => p.key));
    if (!r.ok) { setErr(r.error); return; }
    toast(d === 'approve' ? '승인했습니다. 공개 화면에 반영됩니다.' : d === 'needs_changes' ? '수정을 요청했습니다.' : '반려했습니다.');
  });
  return (
    <div className="review-panel">
      {pickable.length ? <fieldset className="pick-fields"><legend>승인할 때 반영할 항목 (체크 끄면 지금 공개된 글 그대로)</legend>
        <div className="checks">{pickable.map((p) => <label className="check" key={p.key}><input type="checkbox" checked={!!apply[p.key]} onChange={(e) => setApply({ ...apply, [p.key]: e.target.checked })} /> {p.label}</label>)}</div>
        <p className="meta">학교 소개·대표 프로그램은 위 표에서 두 글을 비교해 보고 고르세요. 기본 정보(전화·학생 수 등)는 학교가 올린 대로 반영됩니다.</p>
      </fieldset> : null}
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
