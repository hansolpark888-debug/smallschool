/** 사전으로 화면 글자를 바꿔 끼우는 순수 함수들 (브라우저·시험 공용).
 *  - 앞뒤 공백은 그대로 두고, 가운데 글자만 사전에서 찾는다.
 *  - 숫자(1,234 · 2026 · 3.5)는 {n} 으로 바꿔 찾고, 번역문의 {n} 에 차례대로 다시 넣는다. */
export type Dict = Record<string, string>;
const NUM = /\d[\d,.]*/g;
const HANGUL = /[가-힣]/;

export function lookup(dict: Dict, raw: string): string | null {
  if (!HANGUL.test(raw)) return null;
  const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  const core = m[2].replace(/\s+/g, ' ');
  let out = dict[core];
  if (out == null) {
    const nums = core.match(NUM);
    if (!nums) return null;
    const pat = dict[core.replace(NUM, '{n}')];
    if (pat == null) return null;
    let i = 0;
    out = pat.replace(/\{n\}/g, () => nums[i++] ?? '');
  }
  return m[1] + out + m[3];
}
