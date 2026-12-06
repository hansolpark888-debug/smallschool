#!/usr/bin/env node
/*
 * 공개자료 동기화 스크립트 (연 2회: 3월·9월 실행 권장)
 *
 *  1) 나이스 교육정보 개방포털 「학교기본정보」 API → 학교명·학교코드·주소·대표전화·홈페이지
 *  2) 학교알리미 공시자료 CSV(학년별 학생 수·학급 수, 학교알리미에서 내려받은 파일) → 학생·학급 현황
 *  3) 둘을 학교코드(없으면 학교명+시군구)로 합쳐 data/public-schools.json 에 저장
 *  4) --apply 를 붙이면 Supabase 에 반영 (SUPABASE_SERVICE_ROLE_KEY 필요)
 *     - 이미 있는 학교(나이스 학교코드로 찾음): 대표 번호·홈페이지·주소·학생·학급·학년별 학생 수를 공개자료 값으로 갱신
 *     - 처음 보는 학교: 비공개(is_published=false)로 추가 → 관리자가 확인한 뒤 공개
 *     - 학교가 고친 값(school_stat_overrides)과 학교 소개(school_profiles)는 절대 건드리지 않음
 *
 * 사용 예
 *   NEIS_API_KEY=... node scripts/sync-public-data.mjs --schoolinfo-csv ./downloads/학생수.csv            (미리 보기만)
 *   ... --apply --max-students 60      (Supabase 반영, 새로 추가하는 학교는 학생 60명 이하만)
 *   node scripts/sync-public-data.mjs --neis-fixture tests/fixtures/neis-schoolinfo.json --schoolinfo-csv tests/fixtures/schoolinfo-students.csv --out /tmp/out.json
 *
 * 확인이 필요한 점 (2026-11-30 기준, 이 환경에서는 나이스 접속이 막혀 실제 호출을 검증하지 못했습니다)
 *  - 2026.7.1 전남광주 통합 이후 나이스 시도교육청코드(통합 전 광주 F10, 전남 Q10)가 바뀌었는지 → NEIS_OFFICE_CODES 로 지정
 *  - 학교알리미 CSV 열 이름은 내려받는 메뉴·연도마다 다를 수 있어, 열 이름을 유연하게 찾습니다. 못 찾으면 오류로 알려 줍니다.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));

const OUT = args.out || 'data/public-schools.json';
const OFFICE_CODES = (process.env.NEIS_OFFICE_CODES || 'F10,Q10').split(',').map((s) => s.trim()).filter(Boolean);
const KEY = process.env.NEIS_API_KEY || '';
const SIGUNGU = {
  '광주권': ['동구', '서구', '남구', '북구', '광산구'],
  '전남권': ['목포시', '여수시', '순천시', '나주시', '광양시', '담양군', '곡성군', '구례군', '고흥군', '보성군', '화순군', '장흥군', '강진군', '해남군', '영암군', '무안군', '함평군', '영광군', '장성군', '완도군', '진도군', '신안군']
};

function regionFromAddress(addr) {
  const a = String(addr || '');
  const gwangju = /광주광역시|광주권/.test(a) || /^전남광주통합특별시\s+(동구|서구|남구|북구|광산구)/.test(a);
  for (const area of Object.keys(SIGUNGU)) {
    if (area === '광주권' && !gwangju) continue;
    if (area === '전남권' && gwangju) continue;
    const sg = SIGUNGU[area].find((x) => a.includes(' ' + x) || a.startsWith(x));
    if (sg) return { area, sigungu: sg };
  }
  return { area: null, sigungu: null };
}

async function fetchNeis() {
  if (args['neis-fixture']) return JSON.parse(readFileSync(args['neis-fixture'], 'utf8')).schoolInfo[1].row;
  if (!KEY) throw new Error('NEIS_API_KEY 환경변수가 없습니다. open.neis.go.kr 에서 인증키를 발급받으세요.');
  const rows = [];
  for (const code of OFFICE_CODES) {
    for (let p = 1; p < 50; p++) {
      const u = new URL('https://open.neis.go.kr/hub/schoolInfo');
      Object.entries({ KEY, Type: 'json', pIndex: p, pSize: 1000, ATPT_OFCDC_SC_CODE: code, SCHUL_KND_SC_NM: '초등학교' }).forEach(([k, v]) => u.searchParams.set(k, v));
      const res = await fetch(u);
      if (!res.ok) throw new Error(`나이스 응답 오류 ${res.status} (${code})`);
      const j = await res.json();
      if (!j.schoolInfo) { if (j.RESULT && j.RESULT.CODE === 'INFO-200') break; throw new Error('나이스 응답 형식이 다릅니다: ' + JSON.stringify(j).slice(0, 200)); }
      const batch = j.schoolInfo[1].row || [];
      rows.push(...batch);
      if (batch.length < 1000) break;
    }
  }
  return rows;
}

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

function readSchoolinfoCsv(file) {
  const rows = parseCsv(readFileSync(file, 'utf8'));
  const head = rows[0].map((h) => h.replace(/\s/g, ''));
  const find = (re) => head.findIndex((h) => re.test(h));
  const col = {
    code: find(/^(학교코드|표준학교코드|행정표준코드)$/), name: find(/^학교명$/), addr: find(/주소|지역|소재지/),
    classes: find(/^(학급수|학급수계|계학급수)$/), students: find(/^(학생수|학생수계|계학생수|전체학생수)$/),
    grades: [1, 2, 3, 4, 5, 6].map((g) => find(new RegExp('^' + g + '학년(학생수)?$')))
  };
  if (col.name < 0 || col.students < 0) throw new Error('학교알리미 CSV에서 "학교명", "학생수" 열을 찾지 못했습니다. 첫 줄: ' + rows[0].join(','));
  const n = (v) => { const x = parseInt(String(v || '').replace(/[^0-9]/g, ''), 10); return Number.isNaN(x) ? null : x; };
  return rows.slice(1).map((r) => ({
    code: col.code >= 0 ? r[col.code].trim() : null, name: r[col.name].trim(), addr: col.addr >= 0 ? r[col.addr] : '',
    total_students: n(r[col.students]), total_classes: col.classes >= 0 ? n(r[col.classes]) : null,
    grades: col.grades.map((ci, i) => (ci >= 0 ? { grade: i + 1, students: n(r[ci]) } : null)).filter((g) => g && g.students != null)
  }));
}


/** 합친 결과를 Supabase 에 반영. sb 는 supabase-js 클라이언트(시험에서는 같은 모양의 가짜 객체). */
export async function applyToSupabase(sb, schools, { maxStudents = null, log = console.log } = {}) {
  const codes = schools.map((s) => s.official_code);
  const { data: existing, error } = await sb.from('schools').select('id, official_code').in('official_code', codes);
  if (error) throw new Error('Supabase 조회 실패: ' + error.message);
  const idByCode = new Map((existing || []).map((r) => [r.official_code, r.id]));
  const report = { updated: 0, inserted: 0, skipped: 0 };
  for (const s of schools) {
    const st = s.stats;
    const base = {
      official_code: s.official_code, address: s.address, official_phone: s.official_phone, website: s.website, synced_at: s.synced_at,
      ...(st ? { total_students: st.total_students, total_classes: st.total_classes, data_as_of: st.as_of, stats_source: st.source } : {})
    };
    let id = idByCode.get(s.official_code);
    if (id) {
      const { error: e } = await sb.from('schools').update(base).eq('id', id);
      if (e) throw new Error(`${s.name} 갱신 실패: ${e.message}`);
      report.updated++;
    } else {
      if (maxStudents != null && (!st || st.total_students == null || st.total_students > maxStudents)) { report.skipped++; continue; }
      const { data, error: e } = await sb.from('schools').insert({
        ...base, slug: 'k-' + s.official_code, name: s.name, region_area: s.region_sido, region_sigungu: s.region_sigungu,
        type: s.region_sido === '광주권' ? '도심 소규모' : '농산어촌',   // 추정값: 공개 전 관리자가 확인(섬 학교는 '도서(섬)')
        source: s.basic_source, verification_status: 'verified_public', is_published: false
      }).select('id').single();
      if (e) throw new Error(`${s.name} 추가 실패: ${e.message}`);
      id = data.id; report.inserted++;
    }
    if (st && st.grades.length) {
      const { error: e } = await sb.from('grade_stats').upsert(st.grades.map((g) => ({ school_id: id, grade: g.grade, students: g.students })), { onConflict: 'school_id,grade' });
      if (e) throw new Error(`${s.name} 학년 현황 실패: ${e.message}`);
    }
  }
  log(`Supabase 반영: 갱신 ${report.updated}곳, 새로 추가(비공개) ${report.inserted}곳, 기준 초과로 건너뜀 ${report.skipped}곳`);
  if (report.inserted) log('새로 추가된 학교는 공개 전 관리자 확인이 필요합니다(유형 추정값, 소개 없음).');
  return report;
}

async function main() {
  const neis = await fetchNeis();
  const stats = args['schoolinfo-csv'] ? readSchoolinfoCsv(args['schoolinfo-csv']) : [];
  const asOf = args['as-of'] || new Date().toISOString().slice(0, 10);
  const syncedAt = new Date().toISOString();

  const out = []; const unmatched = [];
  for (const r of neis) {
    const reg = regionFromAddress(r.ORG_RDNMA);
    if (!reg.area) { unmatched.push(`지역 판별 실패: ${r.SCHUL_NM} (${r.ORG_RDNMA})`); continue; }
    const st = stats.find((s) => s.code && s.code === r.SD_SCHUL_CODE) || stats.find((s) => s.name === r.SCHUL_NM && (!s.addr || s.addr.includes(reg.sigungu)));
    out.push({
      official_code: r.SD_SCHUL_CODE, name: r.SCHUL_NM, region_sido: reg.area, region_sigungu: reg.sigungu,
      address: r.ORG_RDNMA, official_phone: r.ORG_TELNO || null, website: r.HMPG_ADRES && r.HMPG_ADRES.startsWith('http') ? r.HMPG_ADRES : null,
      edu_office: r.JU_ORG_NM || null, foundation: r.FOND_SC_NM || null,
      stats: st ? { total_students: st.total_students, total_classes: st.total_classes, grades: st.grades, as_of: asOf, source: '학교알리미 공시자료' } : null,
      basic_source: '나이스 교육정보 개방포털 학교기본정보', neis_loaded_at: r.LOAD_DTM || null, synced_at: syncedAt
    });
    if (!st && stats.length) unmatched.push(`학생 수 자료 없음: ${r.SCHUL_NM}`);
  }

  mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
  const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
  writeFileSync(OUT, JSON.stringify({ synced_at: syncedAt, office_codes: OFFICE_CODES, count: out.length, schools: out }, null, 2));
  console.log(`학교 ${out.length}곳 저장 → ${OUT}` + (prev ? ` (이전 ${prev.count}곳)` : ''));
  if (unmatched.length) console.log('확인 필요 ' + unmatched.length + '건:\n  ' + unmatched.join('\n  '));

  if (args.apply) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('--apply 에는 NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.');
    const { createClient } = await import('@supabase/supabase-js');
    const sb = createClient(url, key, { auth: { persistSession: false } });
    await applyToSupabase(sb, out, { maxStudents: args['max-students'] ? Number(args['max-students']) : null });
  } else {
    console.log('미리 보기만 했습니다. Supabase 에 반영하려면 --apply 를 붙이세요.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('동기화 실패:', e.message); process.exit(1); });
}
