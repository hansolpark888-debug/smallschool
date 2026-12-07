import LIST from '@/data/game-schools.json';

// 통학버스 게임에서 응원할 학교 고르기용 목록: [slug, 이름, 시·도, 시·군·구]
export const dynamic = 'force-static';
export function GET() {
  return Response.json(LIST, { headers: { 'Cache-Control': 'public, max-age=86400' } });
}
