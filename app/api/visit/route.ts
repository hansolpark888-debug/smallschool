import { supabaseServer } from '@/lib/supabase/server';

// 사이트 전체 화면 방문, 학교 화면 방문·공유 버튼 누름을 날짜·출처별 숫자로만 셈(IP·쿠키·방문자 구분 없음)
const KINDS = ['view', 'share'];
export async function POST(req: Request) {
  let body: { slug?: unknown; kind?: unknown; source?: unknown; page?: unknown } = {};
  try { body = JSON.parse(await req.text()); } catch { return new Response(null, { status: 204 }); }
  // 사이트 전체 방문(모든 화면, 중복 포함): { page: 화면 묶음, source }
  if (typeof body.page === 'string') {
    const page = /^[a-z-]{1,20}$/.test(body.page) ? body.page : 'other';
    const src = typeof body.source === 'string' ? body.source.slice(0, 20) : 'other';
    const sb = await supabaseServer();
    if (sb) await sb.rpc('count_page', { p_section: page, p_source: src }).then(() => null, () => null);
    return new Response(null, { status: 204 });
  }
  const slug = typeof body.slug === 'string' ? body.slug.slice(0, 60) : '';
  const kind = typeof body.kind === 'string' && KINDS.includes(body.kind) ? body.kind : '';
  const source = typeof body.source === 'string' ? body.source.slice(0, 20) : 'other';
  if (!slug || !kind || !/^[a-zA-Z0-9-]+$/.test(slug)) return new Response(null, { status: 204 });
  const sb = await supabaseServer();
  if (sb) await sb.rpc('count_visit', { p_slug: slug, p_kind: kind, p_source: source }).then(() => null, () => null);
  return new Response(null, { status: 204 });
}
