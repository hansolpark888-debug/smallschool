import Link from 'next/link';
import PinPad from '@/components/PinPad';
import { isDemoMode } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const metadata = { title: '관리자 보기', robots: { index: false, follow: false } };

export default function AdminPinPage() {
  if (isDemoMode) return (<><h1>관리자 보기</h1><div className="notice warn"><p>데모 모드에서는 쓸 수 없습니다.</p></div></>);
  return (
    <>
      <h1>관리자 화면 보기</h1>
      <p className="meta">PIN 으로는 <b>보기만</b> 할 수 있어요. 12시간 동안 다시 묻지 않아요.</p>
      <PinPad />
      <div className="notice"><p>승인·반려, 질문 답변·공개, 소식 숨기기처럼 실제로 바꾸는 일은 <Link href="/login?next=/admin">메일로 로그인</Link>해야 해요.</p></div>
    </>
  );
}
