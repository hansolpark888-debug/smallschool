'use client';
// 브라우저 저장소 (관심학교·나의 조건). 막혀 있으면 메모리에만 보관합니다.
const mem: Record<string, unknown> = {};
export function lsGet<T>(k: string, d: T): T {
  try { const v = localStorage.getItem(k); if (v != null) return JSON.parse(v) as T; } catch { /* blocked */ }
  return (k in mem ? mem[k] : d) as T;
}
export function lsSet(k: string, v: unknown) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } window.dispatchEvent(new CustomEvent('ieum-store', { detail: k })); }
export function lsRemove(k: string) { delete mem[k]; try { localStorage.removeItem(k); } catch { /* */ } window.dispatchEvent(new CustomEvent('ieum-store', { detail: k })); }
export const K = { fav: 'ieum.favorites', prefs: 'ieum.prefs', filters: 'ieum.filters' };
