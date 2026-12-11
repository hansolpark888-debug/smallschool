// 학교 이름 비교용 (브라우저·서버 공용, 학교 목록을 불러오지 않음)
/** '○○초등학교' '○○초' '○○ 초등학교 △△분교장' → 비교용 짧은 이름 */
export function normSchoolName(name: string): string {
  return (name || '')
    .replace(/\s+/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/초등학교/g, '초')
    .replace(/분교장$|분교$/, '분')
    .replace(/초$/, '')
    .toLowerCase();
}

