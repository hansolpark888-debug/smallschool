import Link from 'next/link';
export default function NotFound() {
  return <div className="empty"><p>찾는 페이지가 없습니다. 주소가 바뀌었거나 공개가 중단된 학교일 수 있습니다.</p><Link className="btn" href="/schools">학교 찾기로 이동</Link></div>;
}
