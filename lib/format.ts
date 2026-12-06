import type { School } from './types';

export function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  const d = String(iso).slice(0, 10).split('-');
  return d.length === 3 ? `${d[0]}. ${Number(d[1])}. ${Number(d[2])}.` : String(iso);
}
export function perClass(s: Pick<School, 'total_students' | 'total_classes'>) {
  return s.total_students && s.total_classes ? Math.round((s.total_students / s.total_classes) * 10) / 10 : null;
}
/** 1~2명은 학생이 특정될 수 있어 범위로 표시 */
export function maskCount(n: number | null | undefined) {
  if (n == null) return '—';
  if (n > 0 && n < 3) return '3명 미만';
  return `${n}명`;
}
export function areaOfSigungu(regions: Record<string, string[]>, sg: string) {
  return Object.keys(regions).find((a) => regions[a].includes(sg)) || '';
}
