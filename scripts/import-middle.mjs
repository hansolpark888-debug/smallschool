#!/usr/bin/env node
/*
 * 전국 작은 중학교(전교생 60명 이하, 0명 제외) 기본 정보 → data/middle/middle-schools.json
 *
 * 학교알리미 공개용 데이터 조회(openData.do, SCHULKNDCODE=03 중학교, LCTNSCCODE=09 전국, PBANYR=2026)로 받은 JSON:
 *   --students 학년별·학급별 학생수(APITYPE 09)   --basic 학교기본정보(APITYPE 0)
 *   --care 방과후(APITYPE 59)  --clubs 동아리(APITYPE 56)  --special 특색사업·자율학교(APITYPE 67)
 *   --zones data/middle/middle-zones.json (scripts/build-middle-zones.py, 학구도 공공데이터 2026.9)
 * 2026-12-18 사용자 결정: 중학교도 초등과 같은 기준(전교생 60명 이하)으로 먼저 넣고, 고등학교는 나중에.
 * 원칙: 공시에 있는 숫자·연락처만 씁니다. 소개·특색교육·통학은 지역별로 따로 정리할 때까지 비워 둡니다.
 * 사용: node scripts/import-middle.mjs --students st.json --basic ba.json --care care.json --clubs clubs.json --special sp.json \
 *        [--zones data/middle/middle-zones.json] --year 2026 --downloaded 2026-12-18 --out data/middle/middle-schools.json
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { readTable, basicRow, typeFromAddress } from './import-schoolinfo.mjs';
import { enrich } from './enrich-schoolinfo.mjs';
import { sidoOf, sigunguOf } from './region-of.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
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
const stRaw = readTable(args.students), baRaw = readTable(args.basic);
const basics = new Map(baRaw.map((r) => [r.SCHUL_CODE, { b: basicRow(r), r }]));
const out = []; const skipped = { over: 0, zero: 0, closed: 0, noRegion: 0, excepted: 0, night: 0 };
for (const r of stRaw) {
  if (r.PBAN_EXCP_YN === 'Y') { skipped.excepted++; continue; }
  if (r.DGHT_CRSE_SC_CODE && r.DGHT_CRSE_SC_CODE !== '주간') { skipped.night++; continue; }
  const total = num(r.COL_S_SUM);
  if (!total) { skipped.zero++; continue; }
  if (total > max) { skipped.over++; continue; }
  const hit = basics.get(r.SCHUL_CODE); const b = hit ? hit.b : null;
  if (b && b.closed) { skipped.closed++; continue; }
  const addr = b ? b.address || b.jibun : '';
  const adrcd = r.ADRCD_NM || (hit && hit.r.ADRCD_NM);
  const sido = sidoOf(r.ATPT_OFCDC_ORG_NM || '', addr, adrcd);
  const sigungu = sido && sigunguOf(sido, adrcd, addr);
  if (!sido || !sigungu) { skipped.noRegion++; console.warn('지역 못 찾음', r.SCHUL_NM, adrcd, addr); continue; }
  const grades = [1, 2, 3].map((g) => ({ grade: g, students: num(r[`COL_S${g}`]) }));
  const id = 'si-' + r.SCHUL_CODE;
  out.push({
    id, slug: id, level: 'middle', name: r.SCHUL_NM, region_sido: sido, region_sigungu: sigungu,
    type: typeOf(b), address: addr || null,
    lat: b ? b.lat : null, lng: b ? b.lng : null, website: b ? b.website : null, official_phone: b ? b.phone || null : null,
    total_students: total, total_classes: num(r.COL_C_SUM),
    grades: grades.every((g) => g.students == null) ? [] : grades, teachers: num(r.TEACH_CNT),
    founding: r.FOND_SC_CODE || null,
    data_as_of: year, stats_source: `학교알리미 ${year}년 공시 (학년별·학급별 학생수)`, synced_at: downloaded,
    tags: [], intro: '', care: '', transport: '', consultation: '', housing_note: null, catchment: '', slogan: '', programs: [],
    last_checked: downloaded, verification_status: 'verified_public', source: '학교알리미 공개용 데이터',
    schoolinfo_code: r.SCHUL_CODE, office: b ? b.office || null : null, branch: b ? b.branch : false
  });
}
const load = (f) => (f && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const data = { meta: { generated_at: downloaded, year, downloaded, level: 'middle', max_students: max, source: '학교알리미(schoolinfo.go.kr) 공개용 데이터 · 공공누리 제1유형(출처 표시)', scope: '전국 중학교(주간), 전교생 60명 이하', count: out.length, skipped, rows_in_file: stRaw.length }, schools: out };
enrich(data, { care: load(args.care), clubs: load(args.clubs), special: load(args.special), year });
// 초등돌봄교실은 중학교에 없으므로 돌봄 문장·분야는 뺍니다(방과후 숫자는 facts 에 남김).
for (const s of data.schools) {
  s.care = ''; s.tags = s.tags.filter((t) => t !== '돌봄');
  if (s.tag_basis) delete s.tag_basis['돌봄'];
  if (!s.tag_basis || !Object.keys(s.tag_basis).length) delete s.tag_basis;
  if (!s.facts || !s.facts.length) delete s.facts;
}
// 학교군·중학구: data/middle/middle-zones.json
const MZ = (load(args.zones) || {}).schools || {};
for (const s of data.schools) { const z = MZ[s.id]; if (z && z.catchment) { s.catchment = z.catchment; s.catchment_source = '학구도 공공데이터 2026.9 기준'; } }
data.schools.sort((a, b) => a.region_sido.localeCompare(b.region_sido) || a.region_sigungu.localeCompare(b.region_sigungu) || a.name.localeCompare(b.name));
writeFileSync(args.out || 'data/middle/middle-schools.json', JSON.stringify(data));
const by = {}; for (const s of out) by[s.region_sido] = (by[s.region_sido] || 0) + 1;
console.log(`작은 중학교 ${out.length}곳`, JSON.stringify(by), JSON.stringify(skipped));
