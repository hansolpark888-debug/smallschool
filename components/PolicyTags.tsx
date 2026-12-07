import type { Policy } from '@/lib/types';

/** 정책 키워드 칩: 금액(돈)·주의(아님·확인 필요 등)·그 밖의 혜택을 색으로 나눔 */
export function tagKind(t: string) {
  if (/아님|확인 필요|마감|추진 중|모집 때만|따로 없음|경쟁/.test(t)) return 'warn';
  if (/\d.*원|%/.test(t)) return 'money';
  return 'perk';
}

export default function PolicyTags({ p }: { p: Policy }) {
  if (!p.tags?.length && !p.when) return null;
  return (
    <span className="ptags">
      {(p.tags || []).map((t) => <span key={t} className={`ptag ${tagKind(t)}`}>{t}</span>)}
      {p.when ? <span className="ptag when" title="신청 시기">⏱ {p.when}</span> : null}
    </span>
  );
}
