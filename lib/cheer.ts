import 'server-only';
import { supabaseServer } from '@/lib/supabase/server';
import { SIDO_ORDER, JN } from '@/lib/regions';
import LIST from '@/data/game-schools.json';

// 응원 점수판 (2026-12-09 사용자 요청: "지역·학교별 응원점수를 게임을 안 해도 대시보드처럼 볼 수 있게").
// 자료는 게임 순위와 같은 game_weekly 표(주·지역/학교별 합계만, 이름·IP 없음). 읽기만 함.
export type Period = 'week' | 'last' | 'all';
export type Row = { key: string; plays: number; score: number };
export type SchoolRow = Row & { name: string; sido: string; sg: string };
export const SCHOOLS = new Map((LIST as [string, string, string, string][]).map(([slug, name, sido, sg]) => [slug, { name, sido, sg }]));
export const SIDOS = SIDO_ORDER.map((s) => (s === '광주권' || s === '전남권' ? JN : s)).filter((s, i, a) => a.indexOf(s) === i);

/** 그 주 월요일(한국 시각) yyyy-mm-dd. back=1 이면 지난주 */
export const weekOf = (back = 0) => { const k = new Date(Date.now() + 9 * 3600e3 - back * 7 * 86400e3); const d = (k.getUTCDay() + 6) % 7; k.setUTCDate(k.getUTCDate() - d); return k.toISOString().slice(0, 10); };

export async function loadBoard(period: Period) {
  const sb = await supabaseServer();
  if (!sb) return null;
  const read = async (kind: string) => {
    const out: Row[] = [];
    for (let from = 0; from < 50000; from += 1000) {
      let q = sb.from('game_weekly').select('key,plays,score').eq('kind', kind);
      if (period !== 'all') q = q.eq('week', weekOf(period === 'last' ? 1 : 0));
      const { data, error } = await q.order('key').range(from, from + 999);
      if (error) throw error;
      out.push(...((data as Row[]) || []));
      if (!data || data.length < 1000) break;
    }
    // 누적이면 같은 key 를 여러 주에 걸쳐 더함
    const m = new Map<string, Row>();
    for (const r of out) { const p = m.get(r.key); if (p) { p.plays += r.plays; p.score += Number(r.score); } else m.set(r.key, { key: r.key, plays: r.plays, score: Number(r.score) }); }
    return [...m.values()].sort((a, b) => b.score - a.score);
  };
  try {
    const [sido, school] = await Promise.all([read('sido'), read('school')]);
    const sidoMap = new Map(sido.map((r) => [r.key, r]));
    const regions = SIDOS.map((s) => sidoMap.get(s) || { key: s, plays: 0, score: 0 }).sort((a, b) => b.score - a.score || SIDOS.indexOf(a.key) - SIDOS.indexOf(b.key));
    const schools: SchoolRow[] = school.filter((r) => SCHOOLS.has(r.key) && r.score > 0).map((r) => ({ ...r, ...SCHOOLS.get(r.key)! }));
    return { regions, schools, total: regions.reduce((a, r) => a + r.score, 0), plays: regions.reduce((a, r) => a + r.plays, 0) };
  } catch { return null; }
}
