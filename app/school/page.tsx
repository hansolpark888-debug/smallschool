import Link from 'next/link';
import { isDemoMode } from '@/lib/config';
import { getMySubmissions } from '@/lib/data';
import { fmtDate } from '@/lib/format';
import { getSessionUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학교 담당자', description: '작은학교 담당자가 학교 소개·특색교육·학생 수를 직접 등록하고 고칠 수 있어요.', alternates: { canonical: '/school' } };

const LABEL: Record<string, [string, string]> = { pending: ['승인 대기', 'pending'], needs_changes: ['수정 요청됨', 'sample'], approved: ['승인됨(공개 중)', 'verified'], rejected: ['반려', 'danger'] };

export default async function SchoolHome() {
  const { sb, user, role } = await getSessionUser();
  const subs = user ? await getMySubmissions() : [];
  // 승인된 학교의 선한 광고(무료 홍보) 상태
  const mineIds = [...new Set(subs.filter((s) => s.status === 'approved' && s.target_school_id).map((s) => s.target_school_id!))];
  const { data: promo } = sb && mineIds.length ? await sb.from('schools').select('id, slug, name, promotion_until, last_verified_at').in('id', mineIds) : { data: null };
  const now = Date.now();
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
      <p>학교 담당자는 학교 소개 페이지를 등록하거나, 공개자료로 채워진 학교 정보를 고치고 꾸밀 수 있습니다. 제출한 내용은 관리자 검토 후 공개됩니다.</p>
      <div className="notice"><p className="notice-title">정보를 고치면 무료로 홍보해 드려요</p><p>고친 내용이 공개되면 <Link href="/news">소식</Link>에 저절로 올라가고, 사진 없는 &lsquo;선한 광고&rsquo;로 홈과 소식에 보여요. 처음 등록하면 30일, 특색교육·소개·돌봄 등을 새로 고치면 14일, 바뀐 것 없이 다시 확인만 해도 7일(한 달에 한 번)이에요. 유튜브 대표영상도 주소만 넣으면 돼요. 학교 화면의 공유하기·QR코드로 안내장과 홈페이지에 바로 쓰세요.</p></div>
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
          <div className="row"><Link className="btn" href="/school/register">새 학교 등록</Link><Link className="btn secondary" href="/schools">고칠 학교 찾기</Link></div>
          <p className="meta">이미 공개된 학교는 학교 상세 화면의 &quot;학교 담당자: 정보 고치기&quot;에서 고칠 수 있습니다.</p>
          {promo?.length ? <section className="section"><h2>우리 학교 홍보 상태</h2>
            {promo.map((p) => { const left = p.promotion_until ? Math.ceil((Date.parse(p.promotion_until) - now) / 86400_000) : 0; return (
              <div className="sub-card" key={p.id}><div className="card-head"><Link href={`/schools/${p.slug}`}><b>{p.name}</b></Link><span className={`badge ${left > 0 ? 'verified' : 'pending'}`}>{left > 0 ? `선한 광고 홍보 중 · ${left}일 남음` : '홍보 기간 끝남'}</span></div>
                <p className="meta">마지막 정보 확인 {fmtDate(p.last_verified_at)}{left > 0 ? ` · ${fmtDate(p.promotion_until)}까지` : ' · 학교 정보를 새로 고치면 다시 홍보돼요'}</p><p className="meta">{statOf(p.id)}</p><Link className="btn ghost small" href={`/schools/${p.slug}/promo`}>홍보 카드·배너·QR</Link></div>); })}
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
