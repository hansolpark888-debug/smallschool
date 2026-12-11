import Link from 'next/link';
import { isDemoMode } from '@/lib/config';
import { fmtDate } from '@/lib/format';
import { getSessionUser } from '@/lib/supabase/server';
import { REAL_META } from '@/lib/real-schools';
import { sidoLabel } from '@/lib/regions';
import { searchSchoolsByName } from '@/lib/school-match';
import { getMySubmissions, getSchools } from '@/lib/data';
import { kstDay, nextTurnDay } from '@/lib/news';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학교 담당자', description: '작은학교 담당자가 학교 소개·특색교육·학생 수를 직접 등록하고 고칠 수 있어요.', alternates: { canonical: '/school' } };

const LABEL: Record<string, [string, string]> = { pending: ['승인 대기', 'pending'], needs_changes: ['수정 요청됨', 'sample'], approved: ['승인됨(공개 중)', 'verified'], rejected: ['반려', 'danger'] };

export default async function SchoolHome({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q || '').trim().slice(0, 40);
  const hits = q ? searchSchoolsByName(q) : [];
  const { sb, user, role } = await getSessionUser();
  const subs = user ? await getMySubmissions() : [];
  // 승인된 학교의 선한 광고 차례(순번제, 2026-12-11)
  const mineIds = [...new Set(subs.filter((s) => s.status === 'approved' && s.target_school_id).map((s) => s.target_school_id!))];
  const { data: promo } = sb && mineIds.length ? await sb.from('schools').select('id, slug, name, last_verified_at').in('id', mineIds) : { data: null };
  const now = Date.now();
  const all = promo?.length ? await getSchools() : [];
  const today = kstDay();
  const turnText = (slug: string) => { const d = nextTurnDay(all, slug); return !d ? '' : d === today ? '오늘 선한 광고 차례예요' : `다음 선한 광고 차례 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`; };
  // 최근 30일 방문·공유 숫자(날짜·출처별 숫자만 있음)
  const since = new Date(now - 30 * 86400_000).toISOString().slice(0, 10);
  const { data: visits } = sb && mineIds.length ? await sb.from('visit_daily').select('school_id, kind, source, count').in('school_id', mineIds).gte('day', since) : { data: null };
  const SRC: Record<string, string> = { search: '검색', sns: 'SNS', qr: 'QR', banner: '홈페이지 배너', share: '공유', card: '공유 카드', ad: '선한 광고', feed: '소식', internal: '사이트 안', direct: '직접', other: '기타' };
  const statOf = (id: string) => {
    const rows = (visits || []).filter((v) => v.school_id === id);
    const views = rows.filter((v) => v.kind === 'view');
    const by = new Map<string, number>(); views.forEach((v) => by.set(v.source, (by.get(v.source) || 0) + v.count));
    const total = views.reduce((a, v) => a + v.count, 0), shares = rows.filter((v) => v.kind === 'share').reduce((a, v) => a + v.count, 0);
    return total || shares ? `최근 30일 방문 ${total}회 (${[...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${SRC[k] || k} ${n}`).join(' · ')}) · 공유·QR 누름 ${shares}회` : '최근 30일 방문 기록이 아직 없어요.';
  };
  return (
    <>
      <h1>학교 담당자</h1>
      {/* 2026-12-11 사용자 결정: 학교에 일·경쟁 부담을 주지 않는다는 것을 맨 위에 담담하게 */}
      <div className="calm-note"><p className="calm-head">선생님들은 아이들만 가르치세요. 알리는 일은 이음이 할게요.</p>
        <p>전국 전교생 60명 이하 초등학교 {REAL_META.count.toLocaleString('ko-KR')}곳은 학교알리미 공개자료와 학교 홈페이지 글로 <b>이미 정리되어 있어요</b>. 따로 준비하실 것은 없어요.</p>
        <p>고치고 싶은 내용이 있을 때만 우리 학교를 찾아 &lsquo;정보 고치기&rsquo;를 눌러 주세요. 고친 내용은 관리자 확인 뒤 공개돼요.</p></div>
      <section className="school-find" aria-labelledby="sf-h">
        <h2 id="sf-h">1. 우리 학교 찾기</h2>
        <form method="get" action="/school#sf-h" className="row"><label className="sr-only" htmlFor="sf-q">학교 이름</label>
          <input id="sf-q" name="q" type="search" defaultValue={q} placeholder="학교 이름 (예: 금반초)" autoComplete="off" />
          <button className="btn" type="submit">찾기</button></form>
        {q ? hits.length ? <ul className="plain-list">{hits.map((h) => (
          <li key={h.slug} className="sub-card"><div className="card-head"><span><b>{h.name}</b> <span className="meta">{sidoLabel(h.region_sido)} {h.region_sigungu}{h.total_students != null ? ` · 학생 ${h.total_students}명` : ''}</span></span>
            <span className="row"><Link className="btn small" href={`/school/fix/${h.slug}`}>정보 고치기</Link><Link className="btn ghost small" href={`/schools/${h.slug}`}>지금 화면 보기</Link></span></div></li>))}</ul>
          : <p className="meta">&lsquo;{q}&rsquo;(으)로 찾은 학교가 없어요. 이름을 짧게(예: &lsquo;○○초&rsquo;에서 &lsquo;○○&rsquo;만) 다시 찾아 보세요. 그래도 없으면 아래 &lsquo;목록에 없는 학교 등록&rsquo;을 써 주세요.</p>
        : <p className="meta">학교 화면 아래의 &lsquo;학교 담당자: 정보 고치기&rsquo; 단추로도 들어갈 수 있어요.</p>}
      </section>
      <div className="notice"><p className="notice-title">선한 광고는 모든 학교가 차례로</p><p>모든 작은학교가 차례로 한 번씩 홈과 <Link href="/news">소식</Link>의 &lsquo;선한 광고&rsquo;로 소개돼요. 정보를 고치지 않아도 차례가 와요. 정보를 고치면 공개될 때 소식에 &lsquo;새로워졌어요&rsquo;로 한 번 올라가요. 학교 화면의 공유하기·QR코드는 필요할 때만 쓰시면 돼요.</p></div>
      {isDemoMode ? (
        <div className="notice warn"><p className="notice-title">데모 모드</p><p>데이터베이스(Supabase)가 아직 연결되지 않아 로그인과 제출은 꺼져 있습니다. 양식과 교육과정 분석(단어 분석)은 미리 써 볼 수 있습니다.</p>
          <div className="row"><Link className="btn secondary small" href="/school/register">등록 양식 미리 보기</Link></div></div>
      ) : !user ? (
        <div className="auth-box"><p>이메일로 로그인하면 등록·수정할 수 있습니다. 비밀번호 없이 메일로 받은 링크를 누르면 됩니다.</p><Link className="btn" href="/login?next=/school">이메일로 로그인</Link></div>
      ) : (
        <>
          <div className="row"><span className="meta">{user.email} 로그인됨{role === 'admin' ? ' · 관리자' : ''}</span>
            <form action="/auth/signout" method="post"><button className="btn ghost small" type="submit">로그아웃</button></form>
            {role === 'admin' ? <Link className="btn secondary small" href="/admin">관리자 화면</Link> : null}</div>
          <p className="meta">찾아도 없는 학교(새로 문을 연 학교, 60명이 넘는 학교 등)만 <Link href="/school/register">목록에 없는 학교 등록</Link>으로 내 주세요.</p>
          {promo?.length ? <section className="section"><h2>우리 학교 소개 상태</h2>
            {promo.map((p) => { const t = turnText(p.slug); return (
              <div className="sub-card" key={p.id}><div className="card-head"><Link href={`/schools/${p.slug}`}><b>{p.name}</b></Link>{t ? <span className={`badge ${t.startsWith('오늘') ? 'verified' : 'pending'}`}>{t}</span> : null}</div>
                <p className="meta">마지막 정보 확인 {fmtDate(p.last_verified_at)}</p><p className="meta">{statOf(p.id)}</p><Link className="btn ghost small" href={`/schools/${p.slug}/promo`}>홍보 카드·배너·QR</Link></div>); })}
          </section> : null}
          <section className="section"><h2>내가 제출한 내용</h2>
            {subs.length ? subs.map((s) => (
              <div className="sub-card" key={s.id}>
                <div className="card-head"><b>{s.payload.name}{s.kind === 'edit' ? <span className="meta"> (정보 고치기)</span> : null}</b><span className={`badge ${LABEL[s.status][1]}`}>{LABEL[s.status][0]}</span></div>
                <p className="meta">제출 {new Date(s.created_at).toLocaleString('ko-KR')} · 최근 변경 {new Date(s.updated_at).toLocaleString('ko-KR')}</p>
                {s.review_note ? <p className="meta">관리자 메모: {s.review_note}</p> : null}
                {s.status !== 'approved' ? <Link className="btn ghost small" href={`/school/edit/${s.id}`}>제출 내용 수정</Link> : null}
              </div>)) : <p className="meta">아직 제출한 내용이 없습니다.</p>}
          </section>
        </>
      )}
    </>
  );
}
