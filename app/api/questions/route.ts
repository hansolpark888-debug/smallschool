import { supabaseServer } from '@/lib/supabase/server';

// 묻고 답하기 질문 받기 (2026-12-09). 확인 전 상태로만 저장(supabase/migrations/0012_questions.sql submit_question).
// 별명·질문만 받고 IP 는 저장하지 않음(같은 접속 도배 막기용으로 메모리에만 잠깐).
const recent = new Map<string, number>();
const PHONE = /01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;

export async function POST(req: Request) {
  let b: { nickname?: unknown; body?: unknown; website?: unknown } = {};
  try { b = JSON.parse(await req.text()); } catch { return Response.json({ ok: false, why: 'bad' }, { status: 400 }); }
  if (typeof b.website === 'string' && b.website) return Response.json({ ok: true }); // 로봇용 빈칸을 채우면 조용히 버림
  const nickname = typeof b.nickname === 'string' ? b.nickname.trim() : '';
  const body = typeof b.body === 'string' ? b.body.trim() : '';
  if (nickname.length < 1 || nickname.length > 20) return Response.json({ ok: false, why: 'bad_name' }, { status: 400 });
  if (body.length < 5 || body.length > 800) return Response.json({ ok: false, why: 'bad_body' }, { status: 400 });
  if (PHONE.test(body) || EMAIL.test(body)) return Response.json({ ok: false, why: 'contact' }, { status: 400 });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  const now = Date.now();
  if (now - (recent.get(ip) || 0) < 60000) return Response.json({ ok: false, why: 'fast' }, { status: 429 });
  recent.set(ip, now); if (recent.size > 5000) recent.clear();
  const sb = await supabaseServer();
  if (!sb) return Response.json({ ok: false, why: 'off' }, { status: 503 });
  const { data, error } = await sb.rpc('submit_question', { p_nickname: nickname, p_body: body });
  if (error) return Response.json({ ok: false, why: 'off' }, { status: 503 });
  return Response.json({ ok: data === 'ok', why: data });
}
