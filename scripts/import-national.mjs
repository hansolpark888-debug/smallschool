#!/usr/bin/env node
/*
 * 전국 작은학교(학생 N명 이하 초등학교) 기본 정보 → data/national-schools.json
 *
 * 학교알리미 공개용 데이터 조회(openData.do, LCTNSCCODE=09 전국)로 받은 JSON 5개를 읽습니다.
 *   --students 학년별·학급별 학생수(APITYPE 09)   --basic 학교기본정보(APITYPE 0)
 *   --care 방과후·돌봄(APITYPE 59)  --clubs 동아리(APITYPE 56)  --special 특색사업·자율학교(APITYPE 67)
 * 전남·광주 학교는 data/real-schools.json 에 자세한 자료(소개·특색·학구)가 따로 있어 여기서 뺍니다(--skip 파일).
 *
 * 원칙: 공시에 있는 숫자·연락처만 씁니다. 소개·특색교육·통학·지원 정책은 비워 두고 화면에서 '아직 정리 전'으로 보입니다.
 * 사용: node scripts/import-national.mjs --students st.json --basic ba.json --care care.json --clubs clubs.json --special sp.json \
 *        --skip data/real-schools.json [--hakgu data/hakgu/national-zones.json] --year 2026 --downloaded 2026-12-06 --out data/national-schools.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { readTable, basicRow, studentRow, typeFromAddress } from './import-schoolinfo.mjs';
import { enrich } from './enrich-schoolinfo.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));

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

function typeOf(b) {
  if (!b) return '';
  const t = typeFromAddress(b.jibun) || typeFromAddress(b.address);
  if (t) return t;
  const a = `${b.jibun} ${b.address}`;
  if (/[가-힣]+(읍|면)[\s,)]/.test(a)) return '읍·면 지역';
  if (/[가-힣0-9]+동[\s,)]/.test(a)) return '동 지역';
  return '';
}
const year = String(args.year || '2026');
const downloaded = String(args.downloaded || new Date().toISOString().slice(0, 10));
const max = Number(args.max || 60);
const skip = new Set(args.skip ? JSON.parse(readFileSync(args.skip, 'utf8')).schools.map((s) => s.schoolinfo_code) : []);
const stRaw = readTable(args.students), baRaw = readTable(args.basic);
const basics = new Map(baRaw.map((r) => [r.SCHUL_CODE, { b: basicRow(r), r }]));
const out = []; const skipped = { over: 0, zero: 0, closed: 0, noRegion: 0, excepted: 0, jeonnamGwangju: 0 };
for (const r of stRaw) {
  if (r.PBAN_EXCP_YN === 'Y') { skipped.excepted++; continue; }
  const s = studentRow(r);
  if (s.total_students == null || s.total_students === 0) { skipped.zero++; continue; }
  if (s.total_students > max) { skipped.over++; continue; }
  if (skip.has(s.code)) { skipped.jeonnamGwangju++; continue; }
  const hit = basics.get(s.code); const b = hit ? hit.b : null;
  if (b && b.closed) { skipped.closed++; continue; }
  const addr = b ? b.address || b.jibun : '';
  const sido = sidoOf(r.ATPT_OFCDC_ORG_NM || '', addr, r.ADRCD_NM || (hit && hit.r.ADRCD_NM));
  const sigungu = sido && sigunguOf(sido, r.ADRCD_NM || (hit && hit.r.ADRCD_NM), addr);
  if (!sido || !sigungu) { skipped.noRegion++; console.warn('지역 못 찾음', s.name, r.ADRCD_NM, addr); continue; }
  const id = 'si-' + s.code;
  out.push({
    id, slug: id, name: s.name, region_sido: sido, region_sigungu: sigungu,
    type: typeOf(b), address: addr || null,
    lat: b ? b.lat : null, lng: b ? b.lng : null, website: b ? b.website : null, official_phone: b ? b.phone || null : null,
    total_students: s.total_students, total_classes: s.total_classes,
    grades: s.grades.every((g) => g.students == null) ? [] : s.grades, teachers: s.teachers,
    data_as_of: year, stats_source: `학교알리미 ${year}년 공시 (학년별·학급별 학생수)`, synced_at: downloaded,
    tags: [], intro: '', care: '', transport: '', consultation: '', housing_note: null, catchment: '', slogan: '', programs: [],
    last_checked: downloaded, verification_status: 'verified_public', source: '학교알리미 공개용 데이터',
    schoolinfo_code: s.code, office: b ? b.office || null : null, branch: b ? b.branch : false
  });
}
const load = (f) => (f ? JSON.parse(readFileSync(f, 'utf8')) : null);
const data = { meta: { generated_at: downloaded, year, downloaded, max_students: max, source: '학교알리미(schoolinfo.go.kr) 공개용 데이터 · 공공누리 제1유형(출처 표시)', scope: '전국(전남·광주 제외, 전남·광주는 real-schools.json)', count: out.length, skipped, rows_in_file: stRaw.length }, schools: out };
enrich(data, { care: load(args.care), clubs: load(args.clubs), special: load(args.special), year });
// 학구: data/hakgu/national-zones.json (scripts/build-hakgu-national.py, 학구도 공공데이터 2026.9)
const HK = new Map(((load(args.hakgu) || {}).schools || []).map((x) => [x.id, x]));
for (const s of data.schools) { const h = HK.get(s.id); if (h) { s.catchment = h.catchment; s.catchment_source = '학구도 공공데이터 2026.9 기준'; } }
for (const s of data.schools) { if (!s.tag_basis || !Object.keys(s.tag_basis).length) delete s.tag_basis; if (!s.facts.length) delete s.facts; }
data.schools.sort((a, b) => a.region_sido.localeCompare(b.region_sido) || a.region_sigungu.localeCompare(b.region_sigungu) || a.name.localeCompare(b.name));
writeFileSync(args.out || 'data/national-schools.json', JSON.stringify(data));
const by = {}; for (const s of out) by[s.region_sido] = (by[s.region_sido] || 0) + 1;
console.log(`전국(전남·광주 제외) ${out.length}곳`, JSON.stringify(by), JSON.stringify(skipped));
