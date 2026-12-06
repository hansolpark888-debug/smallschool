#!/usr/bin/env node
/*
 * 학교알리미 공개용 데이터 → 실제 학교 목록 (학생 N명 이하만)
 *
 * 학교알리미(schoolinfo.go.kr) > 공개용 데이터 에서 사람이 내려받은 파일 두 개를 읽습니다.
 *   --students  「학년별·학급별 학생수」 파일 (CSV 또는 XLSX)
 *   --basic     「학교기본정보」 파일 (CSV 또는 XLSX)  — 주소·전화·홈페이지·위치
 * 두 파일을 정보공시 학교코드(없으면 학교명)로 합치고, 학생 수가 --max(기본 60) 이하인 학교만 남깁니다.
 *
 * 결과
 *   --out        정식 버전용 JSON (기본 data/real-schools.json)
 *   --proto-out  시제품용 JS (window.IEUM_REAL = {...}) — 지정한 경우에만
 *
 * 원칙
 *   - 파일에 없는 항목(특색교육·돌봄·통학·상담 방법·소개 글)은 비워 두고 화면에서 "확인 안 됨"으로 보입니다.
 *   - 학교 유형은 주소로만 나눕니다(읍·면 지역 / 동 지역). 섬 학교 여부는 파일로 알 수 없어 나누지 않습니다.
 *   - 출처: 학교알리미 공개용 데이터(공공누리 제1유형, 출처 표시).
 *
 * 사용 예
 *   node scripts/import-schoolinfo.mjs --students 학생수.csv --basic 기본정보.csv --year 2026 --downloaded 2026-12-01 \
 *        --out data/real-schools.json --proto-out ../ieum-app/data-real.js
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));

export const SIGUNGU = {
  '광주권': ['동구', '서구', '남구', '북구', '광산구'],
  '전남권': ['목포시', '여수시', '순천시', '나주시', '광양시', '담양군', '곡성군', '구례군', '고흥군', '보성군', '화순군', '장흥군', '강진군', '해남군', '영암군', '무안군', '함평군', '영광군', '장성군', '완도군', '진도군', '신안군']
};

/* ---------- 파일 읽기 ---------- */
function decode(buf) {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  // 깨진 글자(�)가 많으면 EUC-KR 로 다시 읽음
  const bad = (utf8.match(/�/g) || []).length;
  if (bad > 5) return new TextDecoder('euc-kr').decode(buf);
  return utf8.replace(/^﻿/, '');
}

export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = [];
    } else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

function xmlText(s) { return s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }
function readXlsx(file) {
  const unzip = (p) => { try { return execFileSync('unzip', ['-p', file, p], { maxBuffer: 1 << 28 }).toString('utf8'); } catch { return ''; } };
  const shared = [...unzip('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1]));
  const sheet = unzip('xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error(`${file}: 엑셀 시트를 읽지 못했습니다. CSV 로 내려받아 주세요.`);
  const col = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const rows = [];
  for (const m of sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const r = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const t = (c[2].match(/t="(\w+)"/) || [])[1];
      const v = (c[3] || '').match(/<v>([\s\S]*?)<\/v>/);
      const is = (c[3] || '').match(/<is>([\s\S]*?)<\/is>/);
      r[col(c[1])] = t === 's' ? shared[Number(v && v[1])] : is ? xmlText(is[1]) : v ? xmlText(v[1]) : '';
    }
    rows.push(Array.from(r, (x) => (x == null ? '' : String(x))));
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

export function readTable(file) {
  const buf = readFileSync(file);
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  const head = buf.subarray(0, 512).toString('latin1').toLowerCase();
  let rows;
  if (buf[0] === 0x7b || buf[0] === 0x5b) {
    // 학교알리미 공개용 데이터 화면이 받는 JSON ({ list: [...] })
    const j = JSON.parse(buf.toString('utf8'));
    return (Array.isArray(j) ? j : j.list || []).map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v == null ? '' : String(v).trim()])));
  }
  if (isZip) rows = readXlsx(file);
  else if (head.includes('<table') || head.includes('<html')) {
    // 엑셀 이름이지만 실제로는 HTML 표인 파일
    const t = decode(buf);
    rows = [...t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => xmlText(c[1]).trim()));
  } else rows = parseCsv(decode(buf));
  return toObjects(rows, file);
}

// 머리글 줄 찾기: '학교명'이 들어 있는 첫 줄. 두 줄 머리글(예: 1학년 / 학생수)은 위아래를 이어 붙임.
function toObjects(rows, file) {
  const hi = rows.findIndex((r) => r.some((c) => c.replace(/\s/g, '') === '학교명'));
  if (hi < 0) throw new Error(`${file}: '학교명' 열을 찾지 못했습니다.`);
  let header = rows[hi].map((h) => h.trim());
  let start = hi + 1;
  const next = rows[hi + 1] || [];
  const looksSub = next.some((c) => /학생수|학급수/.test(c)) && !next.some((c) => /초등학교|중학교|분교/.test(c));
  if (looksSub) {
    let carry = '';
    header = header.map((h, i) => { if (h) carry = h; const sub = (next[i] || '').trim(); return sub ? `${carry} ${sub}`.trim() : h; });
    start = hi + 2;
  }
  return rows.slice(start).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/* ---------- 열 찾기 ---------- */
const norm = (s) => String(s).replace(/[\s·()（）_-]/g, '');
function pick(obj, ...names) {
  const keys = Object.keys(obj);
  for (const n of names) {
    const k = keys.find((x) => norm(x) === norm(n));
    if (k && obj[k] !== '') return obj[k];
  }
  return '';
}
function pickRe(obj, re) { const k = Object.keys(obj).find((x) => re.test(norm(x))); return k ? obj[k] : ''; }
const num = (v) => { const n = Number(String(v).replace(/[^0-9.-]/g, '')); return String(v).trim() === '' || Number.isNaN(n) ? null : n; };

export function regionFromAddress(addr) {
  const a = String(addr || '');
  const gwangju = /광주광역시/.test(a) || /전남광주통합특별시\s+(동구|서구|남구|북구|광산구)/.test(a);
  for (const area of Object.keys(SIGUNGU)) {
    if (area === '광주권' && !gwangju) continue;
    if (area === '전남권' && gwangju) continue;
    const sg = SIGUNGU[area].find((x) => new RegExp(`(^|\\s)${x}(\\s|$)`).test(a));
    if (sg) return { area, sigungu: sg };
  }
  return { area: null, sigungu: null };
}
export function typeFromAddress(addr) {
  const a = String(addr || '');
  if (/\S+(읍|면)(\s|$)/.test(a)) return '읍·면 지역';
  if (/\S+(동|가)(\s|$)|\S+(로|길)\s*\d/.test(a)) return '동 지역';
  return '';
}

export function studentRow(r) {
  const grades = [];
  for (let g = 1; g <= 6; g++) {
    const s = num(pick(r, `${g}학년 학생수`, `${g}학년학생수`, `COL_S${g}`) || pickRe(r, new RegExp(`^${g}학년.*학생수$`)));
    grades.push({ grade: g, students: s });
  }
  const total = num(pick(r, '학생수(계)', '학생수계', '학생수 계', '전체 학생수', 'COL_S_SUM') || pickRe(r, /^(학생수\(?계|계학생수|전체학생수)/));
  const classes = num(pick(r, '학급수(계)', '학급수계', '학급수 계', 'COL_C_SUM') || pickRe(r, /^(학급수\(?계|계학급수)/));
  const sumGrades = grades.reduce((a, g) => a + (g.students || 0), 0);
  return {
    code: pick(r, '정보공시 학교코드', '정보공시학교코드', '학교코드', 'SCHUL_CODE'),
    name: pick(r, '학교명', 'SCHUL_NM'),
    region: pick(r, '지역', 'ADRCD_NM'),
    total_students: total ?? (sumGrades || null),
    total_classes: classes,
    grades,
    teachers: num(pick(r, '교사수', 'TEACH_CNT'))
  };
}
export function basicRow(r) {
  const lat = num(pick(r, '위도', 'LTTUD')); const lng = num(pick(r, '경도', 'LGTUD'));
  let web = pick(r, '홈페이지 주소', '홈페이지주소', '홈페이지', 'HMPG_ADRES');
  if (web && !/^https?:\/\//i.test(web)) web = 'https://' + web.replace(/^\/\//, '');
  return {
    code: pick(r, '정보공시 학교코드', '정보공시학교코드', '학교코드', 'SCHUL_CODE'),
    name: pick(r, '학교명', 'SCHUL_NM'),
    address: [pick(r, '학교도로명 주소', '도로명주소', 'SCHUL_RDNMA'), pick(r, '학교도로명 상세주소', 'SCHUL_RDNDA')].filter(Boolean).join(' ') || [pick(r, '주소내역', 'ADRES_BRKDN'), pick(r, '상세주소내역')].filter(Boolean).join(' '),
    jibun: pick(r, '주소내역', 'ADRES_BRKDN'),
    office: pick(r, '교육지원청', 'JU_ORG_NM'),
    phone: pick(r, '전화번호', 'USER_TELNO'),
    website: web || null,
    lat: lat && lat > 30 && lat < 40 ? lat : null,
    lng: lng && lng > 120 && lng < 135 ? lng : null,
    branch: /^(Y|예|1)$/i.test(pick(r, '분교여부', 'BNHH_YN')),
    closed: /^(Y|예|1)$/i.test(pick(r, '폐교여부', 'ABSCH_YN')) || /^(Y|예|1)$/i.test(pick(r, '휴교여부', 'CLOSE_YN')),
    kind: pick(r, '학교급코드', 'SCHUL_KND_SC_CODE'),
    found: pick(r, '설립구분', 'FOND_SC_CODE')
  };
}

export function buildSchools(studentRows, basicRows, { max = 60, year, downloaded }) {
  const basics = basicRows.map(basicRow).filter((b) => b.name);
  const byCode = new Map(basics.filter((b) => b.code).map((b) => [b.code, b]));
  const byName = new Map(basics.map((b) => [b.name, b]));
  const out = []; const skipped = { over: 0, noCount: 0, closed: 0, noRegion: 0, zero: 0 };
  for (const s of studentRows.map(studentRow)) {
    if (!s.name) continue;
    if (s.total_students == null) { skipped.noCount++; continue; }
    if (s.total_students === 0) { skipped.zero++; continue; }
    if (s.total_students > max) { skipped.over++; continue; }
    const b = (s.code && byCode.get(s.code)) || byName.get(s.name) || null;
    if (b && b.closed) { skipped.closed++; continue; }
    const addr = b ? b.address || b.jibun : '';
    let { area, sigungu } = regionFromAddress(addr);
    if (!sigungu) ({ area, sigungu } = regionFromAddress(`${s.region} `));
    if (!sigungu && b) ({ area, sigungu } = regionFromAddress(b.office.replace(/교육지원청$/, '')));
    if (!sigungu) { skipped.noRegion++; continue; }
    const id = 'si-' + (s.code || s.name);
    out.push({
      id, slug: id, name: s.name, region_sido: area, region_sigungu: sigungu,
      type: typeFromAddress(b ? b.jibun || b.address : '') || '',
      address: addr || null,
      lat: b ? b.lat : null, lng: b ? b.lng : null,
      website: b ? b.website : null, official_phone: b ? b.phone || null : null,
      total_students: s.total_students, total_classes: s.total_classes,
      grades: s.grades.every((g) => g.students == null) ? [] : s.grades,
      teachers: s.teachers,
      data_as_of: `${year}`, stats_source: `학교알리미 ${year}년 공시 (학년별·학급별 학생수)`, synced_at: downloaded,
      tags: [], intro: '', care: '', transport: '', consultation: '', housing_note: null,
      catchment: '학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.', slogan: '', programs: [],
      last_checked: downloaded, verification_status: 'verified_public',
      source: '학교알리미 공개용 데이터', schoolinfo_code: s.code || null, has_basic: !!b
    });
  }
  out.sort((a, b) => a.region_sido.localeCompare(b.region_sido) || a.region_sigungu.localeCompare(b.region_sigungu) || a.name.localeCompare(b.name));
  return { schools: out, skipped };
}

/* ---------- 실행 ---------- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  if (!args.students) { console.error('사용법: --students <학년별·학급별 학생수 파일> [--basic <학교기본정보 파일>] [--max 60] [--year 2026] [--downloaded YYYY-MM-DD]'); process.exit(1); }
  const year = String(args.year || new Date().getFullYear());
  const downloaded = String(args.downloaded || new Date().toISOString().slice(0, 10));
  const max = Number(args.max || 60);
  const st = readTable(args.students);
  const ba = args.basic ? readTable(args.basic) : [];
  const { schools, skipped } = buildSchools(st, ba, { max, year, downloaded });
  const meta = { generated_at: new Date().toISOString().slice(0, 10), year, downloaded, max_students: max, source: '학교알리미(schoolinfo.go.kr) 공개용 데이터 · 공공누리 제1유형(출처 표시)', count: schools.length, skipped, rows_in_file: st.length };
  const outFile = args.out || 'data/real-schools.json';
  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify({ meta, schools }, null, 1));
  if (args['proto-out']) writeFileSync(args['proto-out'], '/* 자동 생성: scripts/import-schoolinfo.mjs — 학교알리미 공개용 데이터에서 학생 ' + max + '명 이하 학교만 */\nwindow.IEUM_REAL = ' + JSON.stringify({ meta, schools }) + ';\n');
  console.log(`파일 ${st.length}줄 → 학생 ${max}명 이하 ${schools.length}곳 (제외: ${JSON.stringify(skipped)})`);
  const noBasic = schools.filter((s) => !s.has_basic).length;
  if (noBasic) console.log(`학교기본정보와 이어지지 않은 학교 ${noBasic}곳 (주소·전화·위치 없음)`);
}
