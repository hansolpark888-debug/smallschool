import QRCode from 'qrcode';
import { getSchool } from '@/lib/data';
import { absUrl } from '@/lib/seo';

// 학교 상세 주소 QR코드(PNG). 외부 서비스 없이 서버에서 바로 만듦.
// ?utm_source=qr 를 붙여 QR로 들어온 방문을 구분할 수 있게 함(개인 정보 없음).
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await getSchool(slug);
  if (!s) return new Response('학교를 찾을 수 없습니다.', { status: 404 });
  const url = absUrl(`/schools/${s.slug}?utm_source=qr&utm_medium=print`);
  const png = await QRCode.toBuffer(url, { type: 'png', width: 720, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#1b3a8c', light: '#ffffff' } });
  const download = new URL(req.url).searchParams.has('download');
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
      ...(download ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${s.name}_QR.png`)}` } : {})
    }
  });
}
