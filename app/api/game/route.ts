import { supabaseServer } from '@/lib/supabase/server';
import { SIDO_ORDER, JN } from '@/lib/regions';
import LIST from '@/data/game-schools.json';

// 통학버스 게임 순위 (2026-12-07): 이번 주 지역 대항전·학교 응원. 합계만 저장(이름·IP 저장 안 함).
type Row = { key: string; plays: number; score: number };
const SCHOOLS = new Map((LIST as [string, string, string, string][]).map(([slug, name, sido, sg]) => [slug, { name, sido, sg }]));
const SIDOS = SIDO_ORDER.map((s) => (s === '광주권' || s === '전남권' ? JN : s));
const recent = new Map<string, number>(); // 같은 접속에서 너무 자주 올리기 막기 (메모리에만, 저장 안 함)
const weekOf = () => { const k = new Date(Date.now() + 9 * 3600e3); const d = (k.getUTCDay() + 6) % 7; k.setUTCDate(k.getUTCDate() - d); return k.toISOString().slice(0, 10); };
const named = (r: Row) => { const s = SCHOOLS.get(r.key); return { ...r, name: s ? s.name : r.key, sido: s?.sido || '', sg: s?.sg || '' }; };

export async function GET(req: Request) {
  const sb = await supabaseServer();
  if (!sb) return Response.json({ ready: false });
  const u = new URL(req.url), sido = u.searchParams.get('sido') || '', school = u.searchParams.get('school') || '';
  const week = weekOf();
  const top = async (kind: string) => sb.from('game_weekly').select('key,plays,score').eq('week', week).eq('kind', kind).order('score', { ascending: false }).limit(10);
  const [a, b] = await Promise.all([top('sido'), top('school')]);
  if (a.error || b.error) return Response.json({ ready: false });
  const mine = async (kind: string, key: string) => {
    if (!key) return null;
    const { data } = await sb.from('game_weekly').select('key,plays,score').eq('week', week).eq('kind', kind).eq('key', key).maybeSingle();
    if (!data) return null;
    const { count } = await sb.from('game_weekly').select('key', { count: 'exact', head: true }).eq('week', week).eq('kind', kind).gt('score', (data as Row).score);
    return { ...(data as Row), rank: (count || 0) + 1 };
  };
  const [ms, mk] = await Promise.all([mine('sido', SIDOS.includes(sido) ? sido : ''), mine('school', SCHOOLS.has(school) ? school : '')]);
  return Response.json({ ready: true, week, sido: a.data as Row[], school: (b.data as Row[]).map(named), mySido: ms, mySchool: mk ? named(mk) : null }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  let body: { score?: unknown; sido?: unknown; school?: unknown } = {};
  try { body = JSON.parse(await req.text()); } catch { return Response.json({ ok: false, why: 'bad' }, { status: 400 }); }
  const score = typeof body.score === 'number' && Number.isInteger(body.score) ? body.score : -1;
  const sido = typeof body.sido === 'string' && SIDOS.includes(body.sido) ? body.sido : '';
  const school = typeof body.school === 'string' && SCHOOLS.has(body.school) ? body.school : null;
  if (score < 0 || score > 40000 || !sido) return Response.json({ ok: false, why: 'bad' }, { status: 400 });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  const now = Date.now(), last = recent.get(ip) || 0;
  if (now - last < 12000) return Response.json({ ok: false, why: 'fast' }, { status: 429 });
  recent.set(ip, now); if (recent.size > 5000) recent.clear();
  const sb = await supabaseServer();
  if (!sb) return Response.json({ ok: false, why: 'off' }, { status: 503 });
  const { data, error } = await sb.rpc('submit_game', { p_score: score, p_sido: sido, p_slug: school });
  if (error) return Response.json({ ok: false, why: 'off' }, { status: 503 });
  return Response.json({ ok: data === 'ok', why: data });
}
