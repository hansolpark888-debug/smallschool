import Link from 'next/link';
export default function NotFound() {
  return <div className="empty"><p>찾는 페이지가 없어요. 주소가 바뀌었거나 공개가 중단된 학교일 수 있어요.</p><Link className="btn" href="/schools">학교 찾기로 이동</Link></div>;
}
