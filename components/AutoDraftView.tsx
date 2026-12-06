import { fmtDate } from '@/lib/format';
import type { AutoDraft } from '@/lib/types';

/** 공개 화면의 "자동 작성 초안" 묶음. 학교가 직접 쓴 내용이 아니라는 점과 출처·수집일을 늘 함께 보여 줍니다. */
export default function AutoDraftView({ d }: { d: Pick<AutoDraft, 'analysis' | 'sources' | 'collected_at' | 'method'> & { demo?: boolean } }) {
  const a = d.analysis;
  return (
    <section className="section auto-draft" aria-labelledby="auto-h">
      <h2 id="auto-h">학교 홈페이지에서 정리한 소개</h2>
      <p className="row" style={{ gap: 6 }}><span className="badge auto">자동 작성 초안</span><span className="meta">{a.method === 'ai' ? 'AI 요약' : '단어 분석'} · 수집 {fmtDate(d.collected_at)}{d.demo ? ' · 데모 예시' : ''}</span></p>
      {a.intro_draft ? <p>{a.intro_draft}</p> : null}
      {a.tags.length ? <div className="tags">{a.tags.filter((t) => t.suggested).map((t) => <span className="tag" key={t.tag}>{t.tag}</span>)}</div> : null}
      {a.programs.length ? <ul className="pol-mini">{a.programs.map((p, i) => <li key={i}><b>{p.title}</b> <span className="meta">{p.desc}</span></li>)}</ul> : null}
      <div className="sources"><p className="meta">출처 (공개 페이지, 원문은 저장하지 않음)</p>
        <ul>{d.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> <span className="meta">수집 {fmtDate(s.fetched_at)}</span></li>)}</ul></div>
      <p className="meta">학교 확인 전 자동 초안입니다.</p>
    </section>
  );
}
