/** 학생 1명 = 점 1개. 1~2명은 개인을 알아볼 수 있어 숫자 대신 빈 점 3개("3명 미만")로 표시합니다. */
export default function Dots({ n, max = 120, label, tone }: { n: number | null | undefined; max?: number; label?: string; tone?: 'y' }) {
  if (n == null) return null;
  const few = n > 0 && n < 3;
  const shown = few ? 3 : Math.min(n, max);
  return (
    <span className="dots" role="img" aria-label={label ?? (few ? '3명 미만' : `학생 ${n}명`)}>
      {Array.from({ length: shown }, (_, i) => (
        <i key={i} className={few ? 'few' : tone} style={{ ['--i' as string]: i }} />
      ))}
      {!few && n > max ? <i className="more">+{n - max}</i> : null}
    </span>
  );
}
