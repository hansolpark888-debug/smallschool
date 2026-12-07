import ConfirmLogin from '@/components/ConfirmLogin';

export const metadata = { title: '로그인 확인', robots: { index: false, follow: false } };

// 메일 링크를 누르면 여기로 옵니다. 링크에 담긴 로그인 정보를 이 브라우저에 저장하고 가려던 화면으로 넘깁니다.
export default function ConfirmPage() {
  return <ConfirmLogin />;
}
