'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { VIEW_COOKIE, VIEW_MAX_AGE } from '@/lib/admin-view';

type Open = { ok: true } | { ok: false; error: string };

function untilText(iso: string | undefined) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' });
}

/** 숫자 PIN 확인 → 맞으면 12시간짜리 보기 열쇠를 쿠키에 넣음. 틀린 횟수·잠금은 DB 함수가 셉니다. */
export async function openWithPin(pin: string): Promise<Open> {
  if (!/^[0-9]{6}$/.test(pin)) return { ok: false, error: '숫자 6자리를 눌러 주세요.' };
  const sb = await supabaseServer();
  if (!sb) return { ok: false, error: '데이터베이스가 연결되지 않았어요.' };
  const { data, error } = await sb.rpc('admin_pin_open', { pin });
  if (error) return { ok: false, error: '지금은 확인할 수 없어요. 잠시 뒤 다시 해 주세요.' };
  const r = data as { ok: boolean; token?: string; reason?: string; left?: number; until?: string };
  if (!r.ok || !r.token) {
    if (r.reason === 'no_pin') return { ok: false, error: '아직 PIN 이 없어요. 메일로 로그인한 뒤 관리자 화면 위쪽에서 PIN 을 먼저 정해 주세요.' };
    if (r.reason === 'blocked') return { ok: false, error: '너무 많이 틀려서 PIN 이 잠겼어요. 메일로 로그인한 뒤 PIN 을 새로 정하면 풀려요.' };
    if (r.reason === 'locked') return { ok: false, error: `5번 틀려서 잠시 잠겼어요. ${untilText(r.until)} 이후에 다시 해 주세요.` };
    return { ok: false, error: `PIN 이 맞지 않아요. (${r.left ?? 0}번 더 틀리면 15분 잠겨요)` };
  }
  (await cookies()).set(VIEW_COOKIE, r.token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/admin', maxAge: VIEW_MAX_AGE });
  return { ok: true };
}

/** 보기 끝내기: DB 열쇠를 지우고 쿠키도 지움. */
export async function closeView(): Promise<void> {
  const store = await cookies();
  const token = store.get(VIEW_COOKIE)?.value;
  if (token) {
    const sb = await supabaseServer();
    if (sb) await sb.rpc('admin_view_close', { token });
  }
  store.set(VIEW_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/admin', maxAge: 0 });
  redirect('/admin/pin');
}
