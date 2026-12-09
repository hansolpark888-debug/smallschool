'use client';
import { useState, useTransition } from 'react';
import { applyPolished } from '@/app/admin/actions';
import { buildPolishPrompt, parsePolished, type PolishCurrent } from '@/lib/polish';
import { toast } from './Toast';

/** 관리자: 교육과정 발췌본으로 소개글 다듬기. Claude(프로젝트 대화)나 ChatGPT가 쓴 결과를 붙여넣어 제출 내용에 넣음. */
export default function PolishHelper({ id, current, excerpt, pdfUrl, pages, submittedIntro }: { id: string; current: PolishCurrent; excerpt: string | null; pdfUrl: string | null; pages: string | null; submittedIntro?: string | null }) {
  const [raw, setRaw] = useState('');
  const [pending, start] = useTransition();
  const parsed = raw.trim() ? parsePolished(raw) : null;
  const got = parsed ? [parsed.slogan && '한 줄 소개', parsed.tags && '교육 분야', parsed.intro && '학교 소개', parsed.programs && '대표 프로그램'].filter(Boolean) : [];

  async function copy() {
    const text = buildPolishPrompt(current, excerpt, submittedIntro);
    try { await navigator.clipboard.writeText(text); toast('요청문을 복사했습니다. ChatGPT에 붙여넣고, 발췌본 PDF도 함께 첨부해 주세요.'); }
    catch { setRaw(text); toast('복사가 막혀 아래 칸에 요청문을 넣었습니다. 직접 복사해 주세요.'); }
  }
  return (
    <details className="polish-helper">
      <summary><b>교육과정으로 소개글 다듬기</b>{pages ? <span className="meta"> · 발췌 {pages}쪽</span> : null}</summary>
      <ol className="meta">
        <li>기본: {pdfUrl ? <a href={pdfUrl} target="_blank" rel="noopener noreferrer" download>발췌본 PDF 받기</a> : '발췌본 PDF'}를 Claude 프로젝트 대화에 올리고 &quot;이 학교 소개글 다듬어 줘&quot;라고 하면, 지금 글을 바탕으로 다듬은 결과를 아래 형식으로 드려요.</li>
        <li>예비(ChatGPT): <button type="button" className="btn ghost small" onClick={copy}>다듬기 요청문 복사</button> → ChatGPT에 붙여넣고 발췌본 PDF를 첨부 → 답을 아래 칸에 붙여넣기.</li>
      </ol>
      <div className="field"><label htmlFor={`polish-${id}`}>다듬은 결과 붙여넣기</label>
        <textarea id={`polish-${id}`} rows={8} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={'[한 줄 소개]\n…\n[교육 분야]\n…\n[학교 소개]\n…\n[대표 프로그램]\n- 이름: 설명'} /></div>
      {parsed ? <p className="meta">{got.length ? `알아본 칸: ${got.join(', ')}` : '형식을 알아보지 못했습니다. [학교 소개] 같은 제목 줄이 있는지 확인해 주세요.'}
        {parsed.notes.length ? <><br />바뀐 점: {parsed.notes.join(' / ')}</> : null}</p> : null}
      <button type="button" className="btn secondary small" disabled={pending || !got.length} onClick={() => start(async () => {
        const r = await applyPolished(id, { slogan: parsed?.slogan, tags: parsed?.tags, intro: parsed?.intro, programs: parsed?.programs });
        if (!r.ok) { toast(r.error); return; }
        setRaw(''); toast('제출 내용에 넣었습니다. 아래 비교표에서 확인하고 항목별로 골라 승인하세요.');
      })}>제출 내용에 넣기 (아직 공개 안 됨)</button>
    </details>
  );
}
