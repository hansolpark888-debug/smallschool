import Link from 'next/link';
import { redirect } from 'next/navigation';
import LoginForm from '@/components/LoginForm';
import { isDemoMode, SITE_URL } from '@/lib/config';
import { getSessionUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: '로그인', robots: { index: false, follow: true } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith('/') && !sp.next.startsWith('//') ? sp.next : '/school';
  const forAdmin = next.startsWith('/admin');
  if (isDemoMode) {
    return (<><h1>로그인</h1><div className="notice warn"><p>데모 모드라 로그인할 수 없습니다. 데이터베이스(Supabase)를 연결하면 열립니다.</p></div></>);
  }
  // 이미 로그인돼 있으면 바로 가려던 곳으로
  const { user } = await getSessionUser();
  if (user && !sp.error) redirect(next);
  return (
    <>
      <h1>{forAdmin ? '관리자 로그인' : '학교 담당자 로그인'}</h1>
      {forAdmin ? <p className="meta">로그인하면 바로 관리자 화면(학교 정보 승인·소식 관리)으로 넘어가요. 확인만 하려면 <Link href="/admin/pin">숫자 PIN 으로 보기</Link>.</p> : null}
      {sp.error === 'link' ? (
        <div className="notice warn">
          <p><b>예전 방식의 링크라 로그인이 안 됐어요.</b> 아래에서 로그인 메일을 새로 받아 가장 최근 메일의 링크를 눌러 주세요. 이제는 휴대폰 메일 앱에서 눌러도 돼요.</p>
        </div>
      ) : null}
      <LoginForm next={next} siteUrl={SITE_URL} />
      {user ? <p className="meta"><Link href={next}>이미 로그인돼 있어요. 바로 가기</Link></p> : null}
    </>
  );
}
