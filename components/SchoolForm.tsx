'use client';
import Link from 'next/link';
import { partLabel } from '@/lib/regions';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { analyzeCurriculum, demoHomepageDraft, submitSchool } from '@/app/school/actions';
import { extractText } from '@/lib/curriculum/extract';
import type { AutoDraft, CurriculumAnalysis, Program, SchoolPayload } from '@/lib/types';
import { fmtDate } from '@/lib/format';
import { toast } from './Toast';

interface Props {
  initial: SchoolPayload;
  mode: 'new' | 'fix' | 'resubmit';
  targetSchoolId?: string | null;
  submissionId?: string | null;
  publicHint?: string | null;      // 고치기: 공개자료 값 안내
  regions: Record<string, string[]>;
  tags: readonly string[];
  types: string[];
  canSubmit: boolean;              // 로그인·DB 연결 여부
  cannotSubmitReason?: string;
  reviewNote?: string | null;
  autoDraft?: AutoDraft | null;     // 학교 홈페이지 자동 초안 (있으면 불러오기)
  demoHomepage?: boolean;           // 데모 모드: 가상 홈페이지 예시로 체험
}

export default function SchoolForm(props: Props) {
  const { initial, mode, regions, tags, types } = props;
  const router = useRouter();
  const [d, setD] = useState<SchoolPayload>(initial);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [fileState, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState(initial.curriculum_meta ? `이전 분석: ${initial.curriculum_meta.filename}` : '');
  const [analysis, setAnalysis] = useState<CurriculumAnalysis | null>(null);
  const [srcs, setSrcs] = useState<AutoDraft['sources'] | null>(null);
  function loadDraft(a: CurriculumAnalysis, sources: AutoDraft['sources'], label: string) {
    setAnalysis(a); setSrcs(sources);
    setPicked(a.tags.filter((t) => t.suggested).map((t) => t.tag));
    set({ curriculum_meta: { filename: label, analyzed_at: new Date().toISOString(), method: a.method } });
    setStatus(`${label}을 불러왔습니다. 아래에서 고르고 고쳐 주세요.`);
  }
  async function loadDemo() {
    const r = await demoHomepageDraft();
    if (r.ok) loadDraft(r.data.analysis, r.data.sources, '학교 홈페이지 자동 초안(데모)');
  }
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const locked = mode !== 'new' && !!props.targetSchoolId;
  const set = (x: Partial<SchoolPayload>) => setD((p) => ({ ...p, ...x }));
  const numOrNull = (v: string) => (v.trim() === '' ? null : Math.max(0, parseInt(v, 10) || 0));

  async function analyze() {
    // 화면이 다 준비되기 전에 고른 파일도 놓치지 않도록 입력칸에서 직접 다시 읽음
    const file = fileState || fileInput.current?.files?.[0] || null;
    if (!file) { setStatus('먼저 파일을 골라 주세요.'); return; }
    if (file.size > 50 * 1024 * 1024) { setStatus('50MB 이하 파일만 분석할 수 있습니다.'); return; }
    setBusy(true); setStatus('파일에서 글자를 읽는 중입니다…');
    try {
      const text = await extractText(file);
      setStatus(`글자 ${text.length.toLocaleString()}자를 읽었습니다. 분석 중입니다… (AI 요약은 1분쯤 걸릴 수 있습니다)`);
      const r = await analyzeCurriculum(text);
      if (!r.ok) { setStatus(r.error); return; }
      setAnalysis(r.data); setSrcs(null);
      setPicked(r.data.tags.filter((t) => t.suggested).map((t) => t.tag));
      set({ curriculum_meta: { filename: file.name, analyzed_at: new Date().toISOString(), method: r.data.method } });
      setStatus(`${file.name} 분석 완료 · ${r.data.method === 'ai' ? 'AI 요약' : '단어 분석'}`);
    } catch (e) {
      setStatus((e as Error).message || '분석하지 못했습니다.');
    } finally { setBusy(false); }
  }
  function addProgram(p: Program) {
    if (d.programs.length >= 5) { toast('대표 프로그램은 5개까지입니다.'); return; }
    set({ programs: [...d.programs, { title: p.title.replace(/…$/, '').slice(0, 30), desc: p.desc.slice(0, 200) }] });
    toast('대표 프로그램에 추가했습니다. 이름과 설명을 다듬어 주세요.');
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrs({}); setFormErr('');
    if (!confirm) { setErrs({ confirm: '확인란에 체크해 주세요.' }); setFormErr('확인란에 체크해 주세요.'); return; }
    if (!props.canSubmit) { setFormErr(props.cannotSubmitReason || '지금은 제출할 수 없습니다.'); return; }
    start(async () => {
      const r = await submitSchool({ ...d, programs: d.programs.filter((p) => p.title || p.desc) }, { targetSchoolId: props.targetSchoolId, submissionId: props.submissionId });
      if (!r.ok) {
        setErrs(r.fieldErrors || {}); setFormErr(r.error);
        const first = Object.keys(r.fieldErrors || {})[0];
        if (first) document.getElementById('r-' + first)?.focus();
        return;
      }
      toast('제출했습니다. 관리자 검토 후 공개됩니다.');
      router.push('/school');
      router.refresh();
    });
  }

  const err = (k: string) => (errs[k] ? <span className="err" id={`r-${k}-err`}>{errs[k]}</span> : null);
  const text = (k: keyof SchoolPayload, label: string, opts: { hint?: string; type?: string; readOnly?: boolean; maxLength?: number; placeholder?: string } = {}) => (
    <div className="field"><label htmlFor={`r-${k}`}>{label}</label>
      <input id={`r-${k}`} type={opts.type || 'text'} value={String(d[k] ?? '')} readOnly={opts.readOnly} maxLength={opts.maxLength} placeholder={opts.placeholder} onChange={(e) => set({ [k]: e.target.value } as Partial<SchoolPayload>)} />
      {opts.hint ? <span className="hint">{opts.hint}</span> : null}{err(k)}
    </div>);
  const area = (k: keyof SchoolPayload, label: string, hint?: string) => (
    <div className="field"><label htmlFor={`r-${k}`}>{label}</label>
      <textarea id={`r-${k}`} value={String(d[k] ?? '')} onChange={(e) => set({ [k]: e.target.value } as Partial<SchoolPayload>)} />
      {hint ? <span className="hint">{hint}</span> : null}{err(k)}
    </div>);

  return (
    <>
      {props.reviewNote ? <div className="notice"><p className="notice-title">관리자 수정 요청</p><p>{props.reviewNote}</p></div> : null}
      {!props.canSubmit ? <div className="notice warn"><p className="notice-title">지금은 제출할 수 없습니다</p><p>{props.cannotSubmitReason} 교육과정 분석은 미리 써 볼 수 있습니다.</p></div> : null}

      <section className="curr" aria-labelledby="curr-h">
        <h2 id="curr-h">자동으로 채우기</h2>
        {props.autoDraft ? (
          <div className="auto-src">
            <p className="meta"><span className="badge auto">자동 작성 초안</span> 학교 홈페이지 공개 페이지 {props.autoDraft.sources.length}쪽을 {fmtDate(props.autoDraft.collected_at)}에 모아 정리한 초안이 있습니다.</p>
            <div className="row"><button type="button" className="btn secondary small" id="load-auto" onClick={() => loadDraft(props.autoDraft!.analysis, props.autoDraft!.sources, '학교 홈페이지 자동 초안')}>홈페이지 초안 불러오기</button></div>
          </div>
        ) : props.demoHomepage ? (
          <div className="auto-src">
            <p className="meta"><span className="badge auto">데모</span> 정식 운영에서는 관리자가 학교 홈페이지의 공개 페이지(학교소개·특색교육 등)를 모아 초안을 만들어 둡니다. 지금은 데이터베이스가 연결되지 않아 <b>가상 예시 페이지</b>로만 체험할 수 있습니다.</p>
            <div className="row"><button type="button" className="btn secondary small" id="load-auto" onClick={loadDemo}>홈페이지 초안 체험하기 (가상 예시)</button></div>
          </div>
        ) : null}
        <h3>교육과정 파일 올리기</h3>
        <p className="meta">학교 교육과정 문서(PDF·DOCX·TXT)를 올리면 교육 분야, 근거 문장, 대표 프로그램 후보, 소개 초안을 제안합니다. 파일은 브라우저에서 글자만 뽑고 원본은 저장하지 않습니다. AI 요약을 쓰면 뽑은 글자(휴대전화·이메일이 든 줄 제외)가 Anthropic Claude API로 전송됩니다. 한글(HWP)은 PDF로 저장해 올려 주세요.</p>
        <div className="row"><input type="file" id="r-file" ref={fileInput} accept=".pdf,.docx,.txt,application/pdf,text/plain" onChange={(e) => setFile(e.target.files?.[0] || null)} /><button type="button" className="btn secondary small" id="r-analyze" onClick={analyze} disabled={busy}>{busy ? '분석 중…' : '분석하기'}</button></div>
        <p className="meta" id="r-file-status" aria-live="polite">{status}</p>
        {analysis ? (
          <div className="analysis">
            <p className="meta"><span className="ai-chip">{analysis.method === 'ai' ? 'AI 요약' : '단어 분석'}</span> {analysis.method_note}</p>
            {srcs ? <div className="sources"><p className="meta">출처: 학교 홈페이지 공개 페이지</p><ul>{srcs.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a> <span className="meta">수집 {fmtDate(x.fetched_at)}</span></li>)}</ul></div> : null}
            {analysis.cautions.length ? <div className="caution"><b>공개 전 확인할 점</b><ul>{analysis.cautions.map((c, i) => <li key={i}>{c}</li>)}</ul></div> : null}
            <h3>교육 분야 제안</h3>
            {analysis.tags.length ? <>
              <ul className="tag-evidence">{analysis.tags.map((t) => (
                <li key={t.tag}><label className="check"><input type="checkbox" className="sugg-tag" value={t.tag} checked={picked.includes(t.tag)} onChange={(e) => setPicked(e.target.checked ? [...picked, t.tag] : picked.filter((x) => x !== t.tag))} /> <b>{t.tag}</b>{t.score != null ? <span className="meta"> {t.score}회</span> : null}</label>
                  {t.evidence.length ? <ul className="evidence">{t.evidence.map((ev, i) => <li key={i}>{ev}</li>)}</ul> : null}</li>))}</ul>
              <button type="button" className="btn secondary small" id="apply-tags" onClick={() => { set({ tags: Array.from(new Set([...d.tags, ...picked])) }); toast(`분야 ${picked.length}개를 양식에 반영했습니다.`); }}>고른 분야를 양식에 반영</button>
            </> : <p className="meta">찾은 교육 분야가 없습니다.</p>}
            <h3>대표 프로그램 후보</h3>
            {analysis.programs.length ? <ul className="hl">{analysis.programs.map((p, i) => (
              <li key={i}><b>{p.title}</b><p className="meta">{p.desc}</p>{p.evidence && p.evidence !== p.desc ? <p className="meta">근거: {p.evidence}</p> : null}
                <button type="button" className="btn ghost small" data-add-hl={i} onClick={() => addProgram(p)}>프로그램에 추가</button></li>))}</ul>
              : <p className="meta">대표 프로그램 후보를 찾지 못했습니다.</p>}
            {analysis.slogan_candidates.length ? <><h3>한 줄 소개 후보</h3><div className="chips">{analysis.slogan_candidates.map((s) => <button type="button" className="chip" key={s} onClick={() => { set({ slogan: s }); toast('한 줄 소개에 넣었습니다.'); }}>{s}</button>)}</div></> : null}
            <h3>소개 초안</h3>
            {analysis.intro_draft ? <><p className="draft">{analysis.intro_draft}</p><button type="button" className="btn secondary small" id="apply-intro" onClick={() => { set({ intro: d.intro.trim() ? d.intro.trim() + '\n\n' + analysis.intro_draft : analysis.intro_draft }); toast('소개란에 초안을 넣었습니다. 학교 상황에 맞게 고쳐 주세요.'); }}>소개란에 넣기</button></> : <p className="meta">초안을 만들 만큼 내용이 많지 않았습니다.</p>}
            {(analysis.care || analysis.transport) ? <button type="button" className="btn ghost small" onClick={() => { set({ care: d.care || analysis.care || '', transport: d.transport || analysis.transport || '' }); toast('돌봄·통학 칸이 비어 있던 곳에 채웠습니다.'); }}>돌봄·통학 내용 채우기</button> : null}
          </div>) : null}
      </section>

      <form className="stack" id="reg-form" noValidate onSubmit={submit}>
        <fieldset><legend>기본 정보</legend>
          {locked ? <p className="meta">학교명·지역·유형을 바꿔야 하면 관리자에게 따로 요청해 주세요.</p> : null}
          {text('name', '학교명 (필수)', { readOnly: locked, placeholder: '예: ○○초등학교' })}
          <div className="grid-2">
            <div className="field"><label htmlFor="r-region_sido">시·도 (필수)</label><select id="r-region_sido" disabled={locked} value={d.region_sido} onChange={(e) => set({ region_sido: e.target.value, region_sigungu: '' })}><option value="">선택</option>{Object.keys(regions).map((a) => <option key={a} value={a}>{partLabel(a)}</option>)}</select>{err('region_sido')}</div>
            <div className="field"><label htmlFor="r-region_sigungu">시·군·구 (필수)</label><select id="r-region_sigungu" disabled={locked} value={d.region_sigungu} onChange={(e) => set({ region_sigungu: e.target.value })}><option value="">선택</option>{(regions[d.region_sido] || []).map((s) => <option key={s}>{s}</option>)}</select>{err('region_sigungu')}</div>
            <div className="field"><label htmlFor="r-type">학교 유형 (필수)</label><select id="r-type" disabled={locked} value={d.type} onChange={(e) => set({ type: e.target.value })}><option value="">선택</option>{types.map((t) => <option key={t}>{t}</option>)}</select>{err('type')}</div>
            {text('official_phone', '학교 공식 전화 (필수)', { type: 'tel', hint: '교무실 등 학교 대표 번호. 개인 휴대전화는 넣지 마세요.' })}
          </div>
          {text('website', '학교 홈페이지', { type: 'url', placeholder: 'https://' })}
        </fieldset>
        <fieldset><legend>학생·학급 현황</legend>
          <div className="grid-2">
            <div className="field"><label htmlFor="r-total_students">전체 학생 수 (필수)</label><input id="r-total_students" type="number" min={0} inputMode="numeric" value={d.total_students ?? ''} onChange={(e) => set({ total_students: numOrNull(e.target.value) })} />{err('total_students')}</div>
            <div className="field"><label htmlFor="r-total_classes">학급 수 (필수)</label><input id="r-total_classes" type="number" min={0} inputMode="numeric" value={d.total_classes ?? ''} onChange={(e) => set({ total_classes: numOrNull(e.target.value) })} />{err('total_classes')}</div>
          </div>
          {text('data_as_of', '기준일 (필수)', { type: 'date', hint: props.publicHint || '학생 수를 확인한 날짜. 학교알리미 공시 기준일 등.' })}
          <div className="field"><span className="hint" style={{ margin: '0 0 4px' }}>학년별 학생 수 (선택). 공개 화면에서 1~2명은 &quot;3명 미만&quot;으로 표시됩니다.</span>
            <div className="grid-3">{d.grades.map((g, i) => <div className="field" key={i}><label htmlFor={`r-g${i + 1}`}>{i + 1}학년</label><input id={`r-g${i + 1}`} type="number" min={0} inputMode="numeric" value={g ?? ''} onChange={(e) => { const n = [...d.grades]; n[i] = numOrNull(e.target.value); set({ grades: n }); }} /></div>)}</div>{err('grades')}
          </div>
        </fieldset>
        <fieldset><legend>교육 활동 꾸미기</legend>
          {text('slogan', '한 줄 소개', { maxLength: 40, hint: '학교 이름 아래에 크게 보입니다. 40자 이내.' })}
          <div className="checks" role="group" aria-label="교육 분야">{tags.map((t, i) => <label className="check" key={t}><input type="checkbox" id={`r-tag-${i}`} checked={d.tags.includes(t)} onChange={(e) => set({ tags: e.target.checked ? [...d.tags, t] : d.tags.filter((x) => x !== t) })} /> {t}</label>)}</div>{err('tags')}
          {area('intro', '학교 소개 (필수)', '특색교육, 수업 모습, 지역 연계 활동 등. 학생을 알아볼 수 있는 내용은 빼 주세요.')}
          <div className="field"><span className="label-like">대표 프로그램 (최대 5개)</span>
            <div className="stack" style={{ gap: 8 }}>
              {d.programs.length === 0 ? <p className="meta">아직 없습니다. 교육과정 분석 결과에서 추가하거나 직접 추가하세요.</p> : d.programs.map((p, i) => (
                <div className="prog-row" key={i}>
                  <div className="field"><label htmlFor={`r-pt-${i}`}>프로그램 {i + 1} 이름</label><input id={`r-pt-${i}`} maxLength={30} value={p.title} onChange={(e) => { const n = [...d.programs]; n[i] = { ...p, title: e.target.value }; set({ programs: n }); }} /></div>
                  <div className="field"><label htmlFor={`r-pd-${i}`}>설명</label><textarea id={`r-pd-${i}`} style={{ minHeight: 56 }} maxLength={200} value={p.desc} onChange={(e) => { const n = [...d.programs]; n[i] = { ...p, desc: e.target.value }; set({ programs: n }); }} /></div>
                  <button type="button" className="btn ghost small" onClick={() => set({ programs: d.programs.filter((_, j) => j !== i) })}>삭제</button>
                </div>))}
            </div>
            <button type="button" className="btn ghost small" id="r-prog-add" disabled={d.programs.length >= 5} onClick={() => set({ programs: [...d.programs, { title: '', desc: '' }] })}>프로그램 추가</button>{err('programs')}
          </div>
        </fieldset>
        <fieldset><legend>대표 홍보영상 (선택)</legend>
          <p className="meta">유튜브 주소 하나만 받아요. 영상·사진 파일은 올리지 않습니다. 학교가 공개하고 공유할 권한이 있는 영상만 넣어 주세요. 학생 얼굴이 나오면 보호자 동의를 확인해 주세요.</p>
          {text('youtube_title', '영상 제목', { maxLength: 60, placeholder: '예: 우리 학교를 소개합니다' })}
          {text('youtube_url', '유튜브 주소', { type: 'url', placeholder: 'https://youtu.be/…', hint: '지우고 제출하면 영상이 내려갑니다. 승인되면 학교 화면과 소식에 올라가요.' })}
        </fieldset>
        <fieldset><legend>생활·상담 안내</legend>
          <p className="meta">학부모가 가장 많이 묻는 칸이에요. 통학과 상담 방법은 아직 공개 자료가 없어 학교가 적어 주셔야 보여요.</p>
          {area('care', '돌봄·방과후')}
          {area('transport', '통학', '예: 통학버스 2대(○○리·△△리), 아침 8시 출발 / 군 무료 통학택시')}
          {area('catchment', '학구 제도', '공동통학구 등. 교육청 공고와 다르게 적지 않도록 주의해 주세요.')}
          {area('consultation', '방문·상담 방법 (필수)', '예: 평일 오후 교무실로 전화 후 방문 일정 협의')}
          {text('submitter_role', '작성자 직위 (필수)', { placeholder: '예: 교무부장', hint: '이름과 개인 연락처는 받지 않습니다.' })}
        </fieldset>
        <label className="check"><input type="checkbox" id="r-confirm" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /> 학교 공식 정보만 입력했고, 학생 개인정보는 포함하지 않았습니다. 학교장 확인 후 공개되는 정보임을 이해합니다.</label>{err('confirm')}
        <div className="row"><button className="btn" type="submit" disabled={pending}>{pending ? '제출 중…' : mode === 'fix' ? '고친 내용 검토 요청' : mode === 'resubmit' ? '수정해서 다시 제출' : '검토 요청 제출'}</button><Link className="btn ghost" href="/school">취소</Link></div>
        {formErr ? <p className="err" id="r-form-err" role="alert">{formErr}</p> : null}
      </form>
    </>
  );
}
