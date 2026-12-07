import { getSchool } from '@/lib/data';
import { PROMO_SIZE, promoImage } from '@/lib/promo-image';

// 카카오톡·SNS 공유 썸네일: 학교마다 학교 이름이 들어간 그림 (사진 없음)
export const size = PROMO_SIZE.og;
export const contentType = 'image/png';
export const alt = '작은학교 이음 학교 소개';

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const s = await getSchool((await params).slug);
  if (!s) return new Response('not found', { status: 404 });
  return promoImage(s, 'og', '');
}
