import { getSchool } from '@/lib/data';
import { promoImage, type PromoKind } from '@/lib/promo-image';

// 학교 홍보 그림: ?type=square(정사각 공유 카드, 기본) | banner(홈페이지 가로 배너). &download 면 저장 창.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const s = await getSchool((await params).slug);
  if (!s || s.verification_status === 'sample') return new Response('학교를 찾을 수 없습니다.', { status: 404 });
  const q = new URL(req.url).searchParams;
  const kind: PromoKind = q.get('type') === 'banner' ? 'banner' : 'square';
  const img = await promoImage(s, kind, 'utm_source=card&utm_medium=social');
  const headers = new Headers(img.headers);
  headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');
  if (q.has('download')) headers.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`${s.name}_${kind === 'banner' ? '배너' : '공유카드'}.png`)}`);
  return new Response(img.body, { status: 200, headers });
}
