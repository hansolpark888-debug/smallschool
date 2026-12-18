// 학교알리미 교육청 이름·주소 → 앱의 시도·시군구 이름 (import-national.mjs, import-middle.mjs 공용)
// 교육청 이름 → 앱의 시도 이름 (광주·전남은 기존 권역 이름 유지)
export function sidoOf(office, addr, adrcd = '') {
  // 주소 첫 낱말(시도)을 먼저 보고, 없으면 교육청 이름으로. (예: 대구 군위군 학교는 경북교육청 소속이지만 주소는 대구)
  const first = (String(adrcd || addr || '').trim().split(/\s+/)[0] || '');
  const M = [['서울', '서울'], ['부산', '부산'], ['대구', '대구'], ['인천', '인천'], ['대전', '대전'], ['울산', '울산'], ['세종', '세종'], ['경기', '경기'], ['강원', '강원'],
    ['충청북', '충북'], ['충청남', '충남'], ['전북', '전북'], ['전라북', '전북'], ['경상북', '경북'], ['경상남', '경남'], ['제주', '제주']];
  const pick = (t) => {
    if (/\(광주\)|^광주광역시/.test(t)) return '광주권';
    if (/\(전남\)|^전라남도/.test(t)) return '전남권';
    for (const [k, v] of M) if (t.startsWith(k)) return v;
    return null;
  };
  return (/(특별시|광역시|도)$/.test(first) && !/전남광주/.test(first) ? pick(first) : null) || pick(office);
}
// 주소 행정구역 이름(ADRCD_NM, "경기도 수원시 장안구") → 시군구(일반구는 시로 묶음)
export function sigunguOf(sido, adrcd, addr) {
  if (sido === '세종') return '세종시';
  const parts = String(adrcd || addr || '').trim().split(/\s+/);
  const sg = parts[1] || '';
  return /(시|군|구)$/.test(sg) ? sg : null;
}
