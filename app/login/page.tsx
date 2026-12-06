import LoginForm from '@/components/LoginForm';
import { isDemoMode, SITE_URL } from '@/lib/config';

export const metadata = { title: '로그인', robots: { index: false, follow: true } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith('/') && !sp.next.startsWith('//') ? sp.next : '/school';
  return (
    <>
      <h1>학교 담당자 로그인</h1>
      {isDemoMode ? <div className="notice warn"><p>데모 모드라 로그인할 수 없습니다. 데이터베이스(Supabase)를 연결하면 열립니다.</p></div> : <LoginForm next={next} siteUrl={SITE_URL} />}
    </>
  );
}
