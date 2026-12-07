import type { Policy } from '@/lib/types';

export type Kind = NonNullable<Policy['kind']>;
export const KIND_LABEL: Record<Kind, string> = { money: '돈 지원', house: '집', school: '전학·통학', care: '교육·돌봄', info: '안내' };

/** 정책 종류 아이콘 (돈·집·전학·통학·교육·돌봄·안내) */
export default function KindIcon({ kind, size = 18 }: { kind?: Policy['kind']; size?: number }) {
  const k = kind || 'info';
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  return (
    <span className={`kicon k-${k}`} title={KIND_LABEL[k]}>
      <svg {...common}>
        {k === 'money' ? <><circle cx="12" cy="12" r="8.5" /><path d="M8 9l1.6 6 2.4-5 2.4 5L16 9M7.5 12h9" /></> : null}
        {k === 'house' ? <><path d="M4 11l8-6.5 8 6.5" /><path d="M6 10v9h12v-9" /><path d="M10 19v-5h4v5" /></> : null}
        {k === 'school' ? <><rect x="4" y="5" width="16" height="11" rx="2.5" /><path d="M4 11h16M8 19v-3M16 19v-3" /><circle cx="8" cy="13.5" r=".6" /><circle cx="16" cy="13.5" r=".6" /></> : null}
        {k === 'care' ? <><path d="M4 6.5C6.5 5 9.5 5 12 6.5 14.5 5 17.5 5 20 6.5V18c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z" /><path d="M12 6.5V18" /></> : null}
        {k === 'info' ? <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></> : null}
      </svg>
    </span>
  );
}
