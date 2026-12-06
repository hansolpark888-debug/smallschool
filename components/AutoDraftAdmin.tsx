'use client';
import { useState, useTransition } from 'react';
import { collectHomepageDraft, setAutoDraftStatus } from '@/app/admin/actions';
import type { AutoDraft } from '@/lib/types';
import { toast } from './Toast';

const LABEL = { draft: '검토 전', published: '공개 중', hidden: '숨김' } as const;

export default function AutoDraftAdmin({ school, draft }: { school: { id: string; name: string; website: string; edited: boolean }; draft: AutoDraft | null }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState('');
  const collect = () => start(async () => {
    setMsg('공개 페이지를 모으는 중입니다… (robots.txt 확인, 1초 간격으로 최대 6쪽)');
    const r = await collectHomepageDraft(school.id);
    setMsg(r.ok ? `${r.pages}쪽을 읽어 초안을 만들었습니다${r.skipped ? ` (건너뛴 주소 ${r.skipped}개)` : ''}. 내용을 확인한 뒤 공개하세요.` : r.error);
  });
  const setStatus = (s: 'published' | 'hidden') => start(async () => {
    const r = await setAutoDraftStatus(school.id, s);
    if (r.ok) toast(s === 'published' ? '공개했습니다.' : '숨겼습니다.'); else setMsg(r.error);
  });
  return (
    <div className="sub-card">
      <div className="card-head"><b>{school.name}</b>{draft ? <span className="badge auto">{LABEL[draft.status]}</span> : <span className="badge pending">초안 없음</span>}</div>
      <p className="meta"><a href={school.website} target="_blank" rel="noopener noreferrer">{school.website}</a>{school.edited ? ' · 학교가 직접 고친 소개가 있어 자동 초안은 공개 화면에 나오지 않습니다' : ''}</p>
      {draft ? <>
        <p className="meta">수집 {new Date(draft.collected_at).toLocaleString('ko-KR')} · {draft.method === 'ai' ? 'AI 요약' : '단어 분석'} · 읽은 쪽 {draft.sources.length}{draft.attachments?.length ? ` · 교육과정 첨부 ${draft.attachments.length}개(자동 분석 안 함)` : ''}</p>
        {draft.analysis.intro_draft ? <p className="draft">{draft.analysis.intro_draft}</p> : null}
        <p className="meta">분야: {draft.analysis.tags.filter((t) => t.suggested).map((t) => t.tag).join(', ') || '없음'} · 프로그램 후보: {draft.analysis.programs.map((p) => p.title).join(', ') || '없음'}</p>
        <details><summary className="meta">출처 보기</summary><ul className="meta">{draft.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ul></details>
      </> : null}
      {msg ? <p className="meta" role="status">{msg}</p> : null}
      <div className="row">
        <button className="btn secondary small" disabled={pending} onClick={collect}>{draft ? '다시 수집' : '홈페이지에서 초안 만들기'}</button>
        {draft && draft.status !== 'published' ? <button className="btn small" disabled={pending} onClick={() => setStatus('published')}>공개</button> : null}
        {draft && draft.status !== 'hidden' ? <button className="btn ghost small" disabled={pending} onClick={() => setStatus('hidden')}>숨김</button> : null}
      </div>
    </div>
  );
}
