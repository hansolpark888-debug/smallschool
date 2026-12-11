import { supabaseServer } from '@/lib/supabase/server';
import { SIDO_ORDER, JN } from '@/lib/regions';
import LIST from '@/data/game-schools.json';

// 작은학교 게임 공용 응원 (2026-12-07): 이번 주 지역·학교 응원. 모든 게임 점수를 그대로 합산, 합계만 저장(이름·IP 저장 안 함).
// 새 게임을 붙일 때: 아래 GAMES 에 '게임 이름: { max: 한 판 최고 점수(이보다 크면 안 받음), rate: 응원 점수 배율 }'을 넣고,
// public/games/board.js 의 RATE 에도 같은 배율을 적은 뒤, 게임 끝 화면에서 board.js 를 씁니다.
// 응원 점수 = 게임 점수 × rate (한 판에 CHEER_MAX 까지). 게임마다 점수 크기가 달라서, 잘한 한 판이 어느 게임이든 비슷하게(약 2,000~3,000) 쌓이도록 맞춤.
const GAMES: Record<string, { max: number; rate: number }> = {
  bus: { max: 40000, rate: 1 }, // 통학버스 /game (60초, 잘한 판 2,000~3,000점)
  hop: { max: 60000, rate: 2 }, // 폴짝 등굣길 /games/hop (끝없는 판, 잘한 판 1,000~1,500점)
  bak: { max: 40000, rate: 1 }, // 운동회 박 터뜨리기 /games/bak (잘한 판 2,000~3,000점)
  star: { max: 20000, rate: 1 }, // 별빛 잇기 /games/star (보통 판 2,000~3,000점, 아주 잘하면 5,000~7,000)
  farm: { max: 40000, rate: 0.3 }, // 텃밭 일손 /games/farm (60초, 잘한 판 7,000~10,000점)
};
const CHEER_MAX = 10000; // 한 판으로 너무 많이 쌓이지 않게 (DB 한도 40000 보다 작게)
const SCHOOLS = new Map((LIST as [string, string, string, string][]).map(([slug, name, sido, sg]) => [slug, { name, sido, sg }]));
const SIDOS = SIDO_ORDER.map((s) => (s === '광주권' || s === '전남권' ? JN : s));
const recent = new Map<string, number>(); // 같은 접속에서 너무 자주 올리기 막기 (메모리에만, 저장 안 함)
const weekOf = () => { const k = new Date(Date.now() + 9 * 3600e3); const d = (k.getUTCDay() + 6) % 7; k.setUTCDate(k.getUTCDate() - d); return k.toISOString().slice(0, 10); };

// 2026-12-11 사용자 결정(학교끼리 비교·경쟁 느낌 줄이기): 순위·지역 합계는 화면에 내보내지 않음.
// 이번 주 응원이 모인 학교 이름만(순서 의미 없음, 화면에서 가나다순·무작위로 보여 줌) + 이번 주 전체 응원 횟수 + 고른 학교의 응원 횟수.
export async function GET(req: Request) {
  const sb = await supabaseServer();
  if (!sb) return Response.json({ ready: false });
  const school = new URL(req.url).searchParams.get('school') || '';
  const week = weekOf();
  const [a, b] = await Promise.all([
    sb.from('game_weekly').select('plays').eq('week', week).eq('kind', 'sido').limit(100),
    sb.from('game_weekly').select('key').eq('week', week).eq('kind', 'school').gt('score', 0).order('key').limit(2000)
  ]);
  if (a.error || b.error) return Response.json({ ready: false });
  const plays = ((a.data as { plays: number }[]) || []).reduce((t, r) => t + (r.plays || 0), 0);
  const schools = ((b.data as { key: string }[]) || []).filter((r) => SCHOOLS.has(r.key)).map((r) => { const s = SCHOOLS.get(r.key)!; return { key: r.key, name: s.name, sido: s.sido, sg: s.sg }; });
  let mySchool: { key: string; plays: number } | null = null;
  if (SCHOOLS.has(school)) {
    const { data } = await sb.from('game_weekly').select('key,plays').eq('week', week).eq('kind', 'school').eq('key', school).maybeSingle();
    if (data) mySchool = data as { key: string; plays: number };
  }
  return Response.json({ ready: true, week, plays, schools, mySchool }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  let body: { game?: unknown; score?: unknown; sido?: unknown; school?: unknown } = {};
  try { body = JSON.parse(await req.text()); } catch { return Response.json({ ok: false, why: 'bad' }, { status: 400 }); }
  const game = typeof body.game === 'string' ? body.game : 'bus';
  const g = GAMES[game];
  const score = typeof body.score === 'number' && Number.isInteger(body.score) ? body.score : -1;
  const sido = typeof body.sido === 'string' && SIDOS.includes(body.sido) ? body.sido : '';
  const school = typeof body.school === 'string' && SCHOOLS.has(body.school) ? body.school : null;
  if (!g || score < 0 || score > g.max || !sido) return Response.json({ ok: false, why: 'bad' }, { status: 400 });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  const now = Date.now(), last = recent.get(ip) || 0;
  if (now - last < 12000) return Response.json({ ok: false, why: 'fast' }, { status: 429 });
  recent.set(ip, now); if (recent.size > 5000) recent.clear();
  const sb = await supabaseServer();
  if (!sb) return Response.json({ ok: false, why: 'off' }, { status: 503 });
  const cheer = Math.min(CHEER_MAX, Math.round(score * g.rate));
  const { data, error } = await sb.rpc('submit_game', { p_score: cheer, p_sido: sido, p_slug: school });
  if (error) return Response.json({ ok: false, why: 'off' }, { status: 503 });
  return Response.json({ ok: data === 'ok', why: data, added: cheer });
}
