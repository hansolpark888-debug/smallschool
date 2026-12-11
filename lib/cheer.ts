import 'server-only';
import { supabaseServer } from '@/lib/supabase/server';
import { SIDO_ORDER, JN } from '@/lib/regions';
import LIST from '@/data/game-schools.json';

// 응원 모아보기 (2026-12-09 점수판으로 시작).
// 2026-12-11 사용자 결정(학교끼리 비교·경쟁 느낌 줄이기): 순위·점수·지역 합계를 없애고 '이번 주 응원이 모인 학교'를
// 지역(늘 같은 순서) 안에서 가나다순으로만 보여 줌. 자료는 game_weekly 표(주·지역/학교별 합계만, 이름·IP 없음). 읽기만 함.
export type CheerSchool = { key: string; name: string; sido: string; sg: string };
export const SCHOOLS = new Map((LIST as [string, string, string, string][]).map(([slug, name, sido, sg]) => [slug, { name, sido, sg }]));
export const SIDOS = SIDO_ORDER.map((s) => (s === '광주권' || s === '전남권' ? JN : s)).filter((s, i, a) => a.indexOf(s) === i);

/** 그 주 월요일(한국 시각) yyyy-mm-dd */
export const weekOf = (back = 0) => { const k = new Date(Date.now() + 9 * 3600e3 - back * 7 * 86400e3); const d = (k.getUTCDay() + 6) % 7; k.setUTCDate(k.getUTCDate() - d); return k.toISOString().slice(0, 10); };

/** 이번 주 응원이 모인 학교(지역별 가나다순)와 전체 응원 횟수. 서버가 없으면 null */
export async function loadCheered() {
  const sb = await supabaseServer();
  if (!sb) return null;
  try {
    const week = weekOf();
    const keys: string[] = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error } = await sb.from('game_weekly').select('key').eq('week', week).eq('kind', 'school').gt('score', 0).order('key').range(from, from + 999);
      if (error) throw error;
      keys.push(...((data as { key: string }[]) || []).map((r) => r.key));
      if (!data || data.length < 1000) break;
    }
    const { data: sido, error } = await sb.from('game_weekly').select('plays').eq('week', week).eq('kind', 'sido').limit(100);
    if (error) throw error;
    const plays = ((sido as { plays: number }[]) || []).reduce((t, r) => t + (r.plays || 0), 0);
    const schools: CheerSchool[] = keys.filter((k) => SCHOOLS.has(k)).map((k) => ({ key: k, ...SCHOOLS.get(k)! }));
    const groups = SIDOS.map((s) => [s, schools.filter((x) => x.sido === s).sort((a, b) => a.name.localeCompare(b.name, 'ko'))] as const).filter(([, v]) => v.length);
    return { groups, count: schools.length, plays };
  } catch { return null; }
}
