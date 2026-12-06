import Link from 'next/link';
import { isDemoMode } from '@/lib/config';
import { getMySubmissions } from '@/lib/data';
import { getSessionUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학교 담당자', description: '작은학교 담당자가 학교 소개·특색교육·학생 수를 직접 등록하고 고칠 수 있어요.', alternates: { canonical: '/school' } };

const LABEL: Record<string, [string, string]> = { pending: ['승인 대기', 'pending'], needs_changes: ['수정 요청됨', 'sample'], approved: ['승인됨(공개 중)', 'verified'], rejected: ['반려', 'danger'] };

export default async function SchoolHome() {
  const { user, role } = await getSessionUser();
  const subs = user ? await getMySubmissions() : [];
  return (
    <>
      <h1>학교 담당자</h1>
      <p>학교 담당자는 학교 소개 페이지를 등록하거나, 공개자료로 채워진 학교 정보를 고치고 꾸밀 수 있습니다. 제출한 내용은 관리자 검토 후 공개됩니다.</p>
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
