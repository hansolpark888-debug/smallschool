import 'server-only';
import { cookies } from 'next/headers';
import { supabaseServer } from './supabase/server';

/** 관리자 '보기 전용'(숫자 PIN) 열쇠 쿠키. 열쇠 자체는 DB에 해시로만 있고 12시간 뒤 만료됩니다. */
export const VIEW_COOKIE = 'ieum_admin_view';
export const VIEW_MAX_AGE = 12 * 3600;

/* eslint-disable @typescript-eslint/no-explicit-any */
export type AdminSnapshot = { subs: any[]; targets: any[]; news: any[]; questions: any[]; visits: any[]; logs: any[] };

/** PIN 으로 연 보기 열쇠가 살아 있으면 관리자 화면 자료를, 아니면 null. */
export async function getViewSnapshot(status: string): Promise<AdminSnapshot | null> {
  const token = (await cookies()).get(VIEW_COOKIE)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const sb = await supabaseServer();
  if (!sb) return null;
  const { data, error } = await sb.rpc('admin_view_snapshot', { token, sub_status: status });
  if (error || !data) return null;
  return data as AdminSnapshot;
}
