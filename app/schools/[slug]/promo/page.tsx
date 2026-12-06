import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CopyButton from '@/components/CopyButton';
import ShareBox from '@/components/ShareBox';
import { getSchool } from '@/lib/data';
import { SITE_LABEL } from '@/lib/config';
import { absUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = await getSchool((await params).slug);
  return { title: s ? `${s.name} 홍보 자료` : '홍보 자료', robots: { index: false, follow: true } };
}

// 학교 홍보 자료: 정사각 공유 카드 1종, 홈페이지 가로 배너 1종, 주소·QR. 모두 학교 자료로 자동으로 만들어짐(사진 없음).
export default async function PromoPage({ params }: { params: Promise<{ slug: string }> }) {
  const s = await getSchool((await params).slug);
  if (!s || s.verification_status === 'sample') notFound();
  const page = absUrl(`/schools/${s.slug}`);
  const card = `/schools/${s.slug}/card`;
  const bannerCode = `<a href="${page}?utm_source=banner&utm_medium=school_homepage" target="_blank" rel="noopener"><img src="${absUrl(`${card}?type=banner`)}" width="728" height="180" alt="${s.name} - 작은학교 이음에서 우리 학교를 만나보세요" style="max-width:100%;height:auto"></a>`;
  return (
    <>
      <nav className="meta"><Link href={`/schools/${s.slug}`}>{s.name}</Link> › 홍보 자료</nav>
      <h1>{s.name} 홍보 자료</h1>
      <p className="meta">학교 정보로 저절로 만들어져요. 학교 정보를 고치면 그림도 함께 바뀌어요(하루쯤 걸릴 수 있어요). 사진은 쓰지 않아요.</p>

      <section className="section"><h2>공유 카드 (정사각형)</h2>
        <p className="meta">인스타그램·밴드·카카오톡에 올리기 좋아요. 카드 속 QR을 찍으면 학교 화면이 열려요.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="promo-img" src={card} width={1080} height={1080} alt={`${s.name} 공유 카드`} loading="lazy" />
        <div className="row"><a className="btn small" href={`${card}?download`} download>카드 저장</a></div>
      </section>

      <section className="section"><h2>홈페이지 배너 (가로형)</h2>
        <p className="meta">학교 홈페이지 첫 화면이나 알림판에 붙이면, 누른 사람이 작은학교 이음의 학교 화면으로 와요.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="promo-img" src={`${card}?type=banner`} width={728} height={180} alt={`${s.name} 배너`} loading="lazy" />
        <div className="row"><a className="btn small" href={`${card}?type=banner&download`} download>배너 저장</a><CopyButton text={bannerCode} label="홈페이지에 붙일 코드 복사" okMsg="배너 코드를 복사했습니다. 홈페이지 편집기의 HTML 칸에 붙여 넣으세요." /></div>
        <details className="area"><summary><b>코드 보기</b><span className="meta">홈페이지 담당 선생님께 전해 주세요</span></summary><pre className="code">{bannerCode}</pre></details>
      </section>

      <section className="section"><h2>학교 주소·QR코드</h2>
        <p className="meta">입학 안내장·가정통신문·현수막에는 QR코드를, 문자에는 주소를 쓰세요. 대표 주소 {SITE_LABEL}</p>
        <ShareBox name={s.name} url={page} />
      </section>
    </>
  );
}
