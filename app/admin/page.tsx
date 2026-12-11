import Link from 'next/link';
import { redirect } from 'next/navigation';
import AutoDraftAdmin from '@/components/AutoDraftAdmin';
import ReviewPanel from '@/components/ReviewPanel';
import PolishHelper from '@/components/PolishHelper';
import ViewPinSetup from '@/components/ViewPinSetup';
import { getSiteVisits, getViewSnapshot } from '@/lib/admin-view';
import SiteVisits from '@/components/SiteVisits';
import { closeView } from './pin/actions';
import NewsAdmin from '@/components/NewsAdmin';
import QuestionAdmin from '@/components/QuestionAdmin';
import { getSessionUser } from '@/lib/supabase/server';
import { getSchool } from '@/lib/data';
import { PICKABLE, schoolToPayload } from '@/lib/payload';
import { findSameNameSchools } from '@/lib/school-match';
import type { AutoDraft, SchoolPayload, Submission } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = { title: '관리자 검토', robots: { index: false, follow: false } };

const STATUS: Record<string, string> = { pending: '승인 대기', needs_changes: '수정 요청됨', approved: '승인됨', rejected: '반려' };
const FIELDS: [keyof SchoolPayload, string][] = [
  ['name', '학교명'], ['region_sido', '권역'], ['region_sigungu', '시·군·구'], ['type', '유형'], ['official_phone', '대표 번호'], ['website', '홈페이지'],
  ['total_students', '전체 학생'], ['total_classes', '학급 수'], ['grades', '학년별 학생'], ['data_as_of', '기준일'], ['tags', '교육 분야'],
  ['slogan', '한 줄 소개'], ['intro', '학교 소개'], ['programs', '대표 프로그램'], ['care', '돌봄'], ['transport', '통학'], ['catchment', '학구·전입'],
  ['consultation', '상담 방법'], ['youtube_title', '영상 제목'], ['youtube_url', '유튜브 주소'], ['submitter_role', '작성자 직위']
];

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (Array.isArray(v)) {
    if (!v.length) return '—';
    if (typeof v[0] === 'object' && v[0] && 'title' in v[0]) return v.map((p: { title: string; desc: string }) => `${p.title}: ${p.desc}`).join(' / ');
    return v.map((x) => (x === null ? '—' : String(x))).join(', ');
  }
  return String(v);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function currentAsPayload(r: any): Partial<Record<keyof SchoolPayload, unknown>> {
  const p = r.school_profiles || {};
  const ov = Object.fromEntries((r.school_stat_overrides || []).map((o: any) => [o.field, o.value]));
  const pubGrades = [1, 2, 3, 4, 5, 6].map((g) => (r.grade_stats || []).find((x: any) => x.grade === g)?.students ?? null);
  const grades = ov.grades ? [1, 2, 3, 4, 5, 6].map((g) => ov.grades.find((x: any) => x.grade === g)?.students ?? null) : pubGrades;
  return {
    name: r.name, region_sido: r.region_area, region_sigungu: r.region_sigungu, type: r.type, official_phone: r.official_phone, website: r.website,
    total_students: ov.total_students ?? r.total_students, total_classes: ov.total_classes ?? r.total_classes, grades, data_as_of: r.data_as_of,
    tags: p.education_tags, slogan: p.slogan, intro: p.introduction, programs: p.programs, care: p.care, transport: p.transport,
    catchment: p.catchment_policy, consultation: p.consultation_guide, submitter_role: null,
    youtube_url: r.youtube_id ? `https://youtu.be/${r.youtube_id}` : null, youtube_title: r.youtube_title,
    _public: { total_students: r.total_students, total_classes: r.total_classes, grades: pubGrades }
  } as any;
}

const Q_LABEL: Record<string, string> = { pending: '확인 전', public: '공개 중', hidden: '숨김' };
function QuestionView({ q }: { q: any }) {
  return (
    <li className="sub-card q-admin">
      <p className="meta">{new Date(q.created_at).toLocaleString('ko-KR')} · <b>{q.nickname}</b> · <span className={`badge ${q.status === 'public' ? 'verified' : 'pending'}`}>{Q_LABEL[q.status] || q.status}</span></p>
      <p className="qna-text"><b>Q.</b> {q.body}</p>
      {q.answer ? <p className="qna-text"><b>A.</b> {q.answer}</p> : <p className="meta">아직 답변 없음</p>}
    </li>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { sb, user, role } = await getSessionUser();
  if (!sb) return (<><h1>관리자 검토</h1><div className="notice warn"><p>데모 모드에서는 관리자 화면을 쓸 수 없습니다. 데이터베이스(Supabase)를 연결해 주세요.</p></div></>);
  const status = (await searchParams).status || 'open';
  const isAdmin = !!user && role === 'admin';

  let list: Submission[]; let targets: any[]; let newsRows: any[]; let qs: any[]; let qErr: unknown = null; let visitRows: any[]; let logs: any[];
  const pdfBy = new Map<string, string>();
  let webSchools: any[] = []; let draftBy = new Map<string, AutoDraft>();
  let pinStatus: { set: boolean; locked: boolean } | null = null;
  if (!isAdmin) {
    // 메일 로그인한 관리자가 아니면: 숫자 PIN 으로 연 '보기 전용' 열쇠가 있을 때만 읽기 화면
    const snap = await getViewSnapshot(status);
    if (!snap) {
      if (user) return (<><h1>관리자 검토</h1><div className="notice warn"><p>관리자 권한이 없습니다. 안내서의 &quot;관리자 지정&quot; 단계를 따라 주세요.</p></div><p><Link className="btn secondary" href="/admin/pin">숫자 PIN 으로 보기</Link></p></>);
      redirect('/admin/pin');
    }
    ({ subs: list, targets, news: newsRows, questions: qs, visits: visitRows, logs } = snap);
  } else {
    let q = sb.from('school_submissions').select('*').order('created_at', { ascending: true });
    q = status === 'open' ? q.in('status', ['pending', 'needs_changes']) : q.eq('status', status);
    const { data: subs } = await q;
    list = (subs || []) as Submission[];
    const targetIds = [...new Set(list.map((s) => s.target_school_id).filter(Boolean))] as string[];
    targets = targetIds.length
      ? ((await sb.from('schools').select('*, school_profiles(*), grade_stats(grade,students), school_stat_overrides(field,value)').in('id', targetIds)).data || [])
      : [];
    // 교육과정 PDF 원본(비공개 보관함) 1시간짜리 열람 주소
    for (const s of list) {
      const path = s.payload.curriculum_meta?.path;
      if (!path) continue;
      const { data: signed } = await sb.storage.from('curriculum').createSignedUrl(path, 3600);
      if (signed?.signedUrl) pdfBy.set(s.id, signed.signedUrl);
    }
    webSchools = (await sb.from('schools').select('id, name, website, school_profiles(school_edited_at)').not('website', 'is', null).order('name')).data || [];
    const { data: drafts } = await sb.from('school_auto_drafts').select('*');
    draftBy = new Map(((drafts || []) as AutoDraft[]).map((d) => [d.school_id, d]));
    newsRows = (await sb.from('school_news').select('id, kind, title, is_public, created_at, school_id, schools(name, youtube_id)').order('created_at', { ascending: false }).limit(30)).data || [];
    const qr = await sb.from('site_questions').select('id, nickname, body, answer, status, created_at').order('created_at', { ascending: false }).limit(60);
    qs = qr.data || []; qErr = qr.error;
    const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    visitRows = (await sb.from('visit_daily').select('kind, source, count').gte('day', since)).data || [];
    logs = (await sb.from('audit_logs').select('id, action, target_table, target_id, at').order('at', { ascending: false }).limit(20)).data || [];
    const { data: ps } = await sb.rpc('admin_view_pin_status');
    if (ps) pinStatus = { set: !!(ps as any).set, locked: !!(ps as any).locked_until && Date.parse((ps as any).locked_until) > Date.now() || (ps as any).fails_total >= 20 };
  }
  const readOnly = !isAdmin;
  const siteVisits = await getSiteVisits();
  const byId = new Map((targets || []).map((t: any) => [t.id, t]));
  // '지금 공개' 칸은 실제 공개 화면과 같은 값(앱 안 자료 + DB 수정 합친 값)으로 보여 줌
  const shownBy = new Map<string, any>();
  for (const t of (targets || []) as any[]) { const sc = await getSchool(t.slug); if (sc) shownBy.set(t.id, sc); }
  const qOpen = qs.filter((q) => q.status === 'pending' || (q.status === 'public' && !q.answer));
  const visitBy = new Map<string, number>(); ((visitRows || []) as any[]).filter((v) => v.kind === 'view').forEach((v) => visitBy.set(v.source, (visitBy.get(v.source) || 0) + v.count));

  return (
    <>
      <h1>관리자 검토</h1>
      {readOnly ? (
        <div className="notice view-banner"><p><b>보기 전용</b>이에요. 승인·답변·숨기기는 <Link href="/login?next=/admin">메일로 로그인</Link>해야 해요.</p>
          <form action={closeView}><button className="btn ghost small" type="submit">보기 끝내기</button></form></div>
      ) : <ViewPinSetup status={pinStatus} />}
      <p>학교가 제출한 등록·고치기 내용을 확인합니다. 승인 전에 <b>학교 대표 번호로 제출 사실을 확인</b>해 주세요. 담당자 자동 인증은 없습니다.</p>
      <nav className="admin-tabs" aria-label="상태">
        {[['open', '처리할 것'], ['approved', '승인됨'], ['rejected', '반려']].map(([k, l]) => (
          <Link key={k} className={`btn small ${status === k ? '' : 'ghost'}`} href={`/admin?status=${k}`} aria-current={status === k ? 'page' : undefined}>{l}</Link>))}
      </nav>
      {list.length ? list.map((s) => {
        const cur = s.target_school_id ? byId.get(s.target_school_id) : null;
        const shown = s.target_school_id ? shownBy.get(s.target_school_id) : null;
        const before = cur ? { ...currentAsPayload(cur), ...(shown ? schoolToPayload(shown) : {}), submitter_role: null } as any : null;
        const pub = (before as any)?._public;
        return (
          <section className="sub-card" key={s.id}>
            <div className="card-head"><b>{s.payload.name}</b><span className="badge pending">{s.kind === 'edit' ? '정보 고치기' : '새 학교'} · {STATUS[s.status]}</span></div>
            <p className="meta">제출 {new Date(s.created_at).toLocaleString('ko-KR')} · 작성자 직위 {s.payload.submitter_role || '—'}
              {s.payload.curriculum_meta ? ` · 교육과정 ${s.payload.curriculum_meta.method === 'ai' ? 'AI 다듬기' : '단어 분석'} ${s.payload.curriculum_meta.filename}` : ''}
              </p>
            {s.payload.curriculum_meta?.path || s.payload.curriculum_meta?.text ? <p><span className="badge new">교육과정 발췌본 새로 올라옴</span>{!readOnly && pdfBy.get(s.id) ? <> <a href={pdfBy.get(s.id)} target="_blank" rel="noopener noreferrer">발췌본 PDF 열기</a></> : null}</p> : null}
            {!readOnly && (s.status === 'pending' || s.status === 'needs_changes') ? <PolishHelper id={s.id} pdfUrl={pdfBy.get(s.id) || null} pages={s.payload.curriculum_meta?.pages || null} excerpt={s.payload.curriculum_meta?.text || null} submittedIntro={s.payload.intro}
              current={{ name: s.payload.name, slogan: String(before?.slogan ?? s.payload.slogan ?? ''), tags: (before?.tags ?? s.payload.tags) || [], intro: String(before?.intro ?? s.payload.intro ?? ''), programs: (before?.programs ?? s.payload.programs) || [] }} /> : null}
            {s.kind === 'new' ? (() => { const dup = findSameNameSchools(s.payload.name); return dup.length ? <div className="notice warn"><p className="notice-title">이미 있는 학교와 이름이 같아요 — 승인하면 같은 학교가 두 번 생겨요</p>
              <p>{dup.map((h, i) => <span key={h.slug}>{i ? ' · ' : ''}<Link href={`/schools/${h.slug}`}>{h.name}</Link> ({h.region_sigungu})</span>)}. 승인하지 말고, 제출 내용을 기존 학교에 반영한 뒤 &lsquo;반려&rsquo;에 &ldquo;이미 등록된 학교라 기존 학교에 반영했어요. 다음부터는 &lsquo;정보 고치기&rsquo;로 내 주세요&rdquo;라고 남겨 주세요.</p></div> : null; })() : null}
            {s.review_note ? <p className="meta">이전 메모: {s.review_note}</p> : null}
            {pub ? <p className="meta">공개자료 값: 학생 {pub.total_students ?? '—'}명 · {pub.total_classes ?? '—'}학급 · 학년별 {pub.grades.map((g: any) => g ?? '—').join(', ')}. 다르게 승인하면 &quot;학교 수정값&quot;으로 저장되고 공개자료 값은 남습니다.</p> : null}
            <div className="table-scroll"><table className="compare">
              <thead><tr><th scope="col">항목</th>{before ? <th scope="col">지금 공개</th> : null}<th scope="col">제출 내용</th></tr></thead>
              <tbody>{FIELDS.map(([k, label]) => {
                const a = before ? show(before[k]) : null; const b = show(s.payload[k]);
                const changed = before ? a !== b && k !== 'submitter_role' : false;
                return (<tr key={k} className={changed ? 'changed' : undefined}><th scope="row">{label}{changed ? ' ●' : ''}</th>{before ? <td>{a}</td> : null}<td>{b}</td></tr>);
              })}</tbody>
            </table></div>
            {before ? <p className="meta">● 표시와 색칠된 칸이 바뀐 항목입니다.</p> : null}
            {!readOnly && (s.status === 'pending' || s.status === 'needs_changes') ? <ReviewPanel id={s.id} pickable={before ? PICKABLE.filter((k) => show(before[k]) !== show(s.payload[k])).map((k) => ({ key: k, label: FIELDS.find(([f]) => f === k)?.[1] || k })) : []} /> : null}
          </section>
        );
      }) : <p className="meta">해당하는 제출이 없습니다.</p>}
      <section className="section" id="qna"><h2>묻고 답하기 {qOpen.length ? <span className="badge pending">답할 것 {qOpen.length}</span> : null}</h2>
        <p className="meta">방문자가 소식 화면에서 보낸 질문이에요. 공개한 질문만 소식 목록에 섞여 보이고, 답변을 달면 &lsquo;운영자 답변&rsquo;으로 함께 보여요. 개인정보가 담긴 글은 숨기거나 지워 주세요.</p>
        {qErr ? <p className="meta">질문 표가 아직 없어요. supabase/migrations/0012_questions.sql 을 먼저 실행해 주세요.</p>
          : qs.length ? <ul className="plain-list">{[...qOpen, ...qs.filter((q) => !qOpen.includes(q))].map((q) => readOnly ? <QuestionView key={q.id} q={q} /> : <QuestionAdmin key={q.id} q={q} />)}</ul> : <p className="meta">아직 질문이 없어요.</p>}
      </section>
      <section className="section" id="news"><h2>학교 소식·영상</h2>
        <p className="meta">학교 수정을 승인하면 소식이 저절로 생깁니다. 선한 광고는 모든 학교가 차례로 한 번씩 나오는 순번제예요. 신고가 들어온 소식은 숨기고, 영상은 내릴 수 있어요.</p>
        {newsRows.length ? <ul className="plain-list">{newsRows.map((n) => readOnly ? <li key={n.id} className="row"><span><b>{n.schools?.name || ''}</b> · {n.title} <span className="meta">{new Date(n.created_at).toLocaleDateString('ko-KR')}{n.is_public ? '' : ' · 숨김'}</span></span></li> : <NewsAdmin key={n.id} n={{ id: n.id, title: n.title, kind: n.kind, is_public: n.is_public, created_at: n.created_at, school_id: n.school_id, school: n.schools?.name || '', hasVideo: !!n.schools?.youtube_id }} />)}</ul> : <p className="meta">아직 소식이 없습니다. (소식 표가 없으면 supabase/migrations/0007_news.sql 을 먼저 실행해 주세요.)</p>}
      </section>
      <section className="section" id="site-visits"><h2>사이트 전체 방문</h2>
        <SiteVisits rows={siteVisits} />
      </section>
      <section className="section" id="visits"><h2>최근 30일 학교 화면 방문 (출처별)</h2>
        {visitBy.size ? <p>{[...visitBy].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ')}</p> : <p className="meta">기록이 아직 없습니다. (supabase/migrations/0008_visits.sql 실행 필요)</p>}
        <p className="meta">search 검색 · sns SNS · qr QR코드 · banner 학교 홈페이지 배너 · share/card 공유 · ad 선한 광고 · feed 소식 · internal 사이트 안 · direct 주소 직접. IP·쿠키·개인 정보는 저장하지 않습니다.</p>
      </section>
      {readOnly ? null : <section className="section" id="auto"><h2>학교 홈페이지 자동 초안</h2>
        <p className="meta">학교 홈페이지의 공개 페이지(학교소개·특색교육·교육활동 등)만 읽어 소개 초안을 만듭니다. robots.txt 가 막은 곳은 열지 않고, 학교당 최대 6쪽을 1초 이상 간격으로 읽습니다. 원문은 저장하지 않고 출처 주소와 수집일만 남깁니다. 공개 전에 내용과 홈페이지 이용약관을 확인해 주세요. 공개하면 학교가 직접 고친 적 없는 학교에만 &quot;자동 작성 초안&quot; 표시와 함께 보입니다.</p>
        {webSchools.length ? webSchools.map((w: any) => (
          <AutoDraftAdmin key={w.id} school={{ id: w.id, name: w.name, website: w.website, edited: !!(Array.isArray(w.school_profiles) ? w.school_profiles[0]?.school_edited_at : w.school_profiles?.school_edited_at) }} draft={draftBy.get(w.id) || null} />
        )) : <p className="meta">홈페이지 주소가 등록된 학교가 없습니다. 공개자료 동기화(나이스)나 학교 등록 때 주소가 들어옵니다.</p>}
      </section>}
      <section className="section"><h2>최근 변경 기록</h2>
        {logs.length ? <ul className="plain-list">{logs.map((l: any) => <li key={l.id} className="meta">{new Date(l.at).toLocaleString('ko-KR')} · {l.action} · {l.target_table}</li>)}</ul> : <p className="meta">기록이 없습니다.</p>}
      </section>
    </>
  );
}
