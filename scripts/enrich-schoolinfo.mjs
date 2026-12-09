#!/usr/bin/env node
/*
 * 실제 학교 목록(data/real-schools.json)에 학교알리미 공시로 확인되는 교육 분야·사실을 붙입니다.
 *
 *   --care     「방과후학교 운영 계획 및 운영·지원 현황」 (초등돌봄교실 운영 교실 수 등)
 *   --clubs    「동아리 활동 현황」
 *   --special  「교육운영 특색사업 계획」 (자율학교 지정 등)
 *   --homepage 학교 홈페이지 분석 결과(JSON, scripts/collect-homepages.mjs 가 만듦) — 있으면 분야 초안을 더함
 *   --special-tags 홈페이지 다시 읽기에서 뽑은 '특색교육'과 분야(JSON, scripts/extract-special.mjs) — 있으면 그 학교는 이 결과로 분야 초안을 붙임
 *   --image    홈페이지 소개 이미지 속 글 판독 결과(JSON, scripts/merge-image-texts.mjs 가 만듦) — 있으면 분야 초안을 더함
 *
 * 분야(tags)를 붙이는 규칙 — 근거가 있는 것만 붙이고, 근거를 tag_basis 에 남깁니다.
 *   돌봄       : 초등돌봄교실(오후·저녁·연계형) 운영 교실이 1실 이상
 *   소인수학급 : 학급당 평균 학생 10명 이하 (학생 수 ÷ 학급 수)
 *   홈페이지   : 학교 홈페이지 공개 글에서 분야 낱말이 기준 이상 나온 경우(자동 작성 초안, 출처 주소 표시)
 * 숫자 사실(facts)은 공시 값을 그대로 보여 줍니다.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));

const load = (f) => (f && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const byCode = (j) => new Map(((j && (j.list || j)) || []).filter((x) => x.PBAN_EXCP_YN !== 'Y').map((x) => [x.SCHUL_CODE, x]));
const n = (v) => (v == null || v === '' ? 0 : Number(v) || 0);

export function enrich(data, { care, clubs, special, homepage, image, specialTags, support, intros, hakgu, overrides, year }) {
  const OV = new Map(((overrides && overrides.schools) || []).map((x) => [x.id, x]));
  const HK = new Map(((hakgu && hakgu.schools) || []).map((x) => [x.id, x]));
  const IN = new Map(((intros && intros.schools) || []).map((x) => [x.id, x]));
  const SU = new Map(((support && support.schools) || []).map((x) => [x.id, x]));
  const C = byCode(care), K = byCode(clubs), P = byCode(special);
  const H = new Map(((homepage && homepage.schools) || []).map((h) => [h.id, h]));
  const SP = new Map(((specialTags && specialTags.schools) || []).map((x) => [x.id, x]));
  const I = new Map(((image && image.schools) || []).filter((x) => x.status === 'ok').map((x) => [x.id, x]));
  // 여러 학교 홈페이지에 똑같이 나오는 문장(교육청 공통 틀·배너 문구)은 그 학교 고유 특색의 근거로 쓰지 않습니다.
  const evSites = new Map();
  for (const h of H.values()) for (const t of h.tags || []) {
    const k = t.evidence; if (!evSites.has(k)) evSites.set(k, new Set()); evSites.get(k).add(h.site || h.homepage);
  }
  for (const h of H.values()) for (const x of h.highlights || []) {
    const k = x.text; if (!evSites.has(k)) evSites.set(k, new Set()); evSites.get(k).add(h.site || h.homepage);
  }
  const isTemplate = (t) => (evSites.get(t.evidence ?? t.text)?.size || 0) >= 3;
  let templateDropped = 0;
  const counts = {};
  for (const s of data.schools) {
    const tags = new Set(); const basis = {}; const facts = [];
    const src = `학교알리미 ${year}년 공시`;
    const c = C.get(s.schoolinfo_code);
    if (c) {
      const pm = n(c.ECC_PM_OPER_CCCLA_FGR), dn = n(c.ECC_DINNR_OPER_CCCLA_FGR), lk = n(c.ASL_LINK_ECC_OPER_CCCLA_FGR);
      const pmS = n(c.ECC_PM_PTPT_STDNT_FGR), dnS = n(c.ECC_DINNR_PTPT_STDNT_FGR), lkS = n(c.ASL_LINK_ECC_PTPT_STDNT_FGR);
      const parts = [];
      if (pm) parts.push(`오후돌봄 ${pm}실(${pmS}명)`);
      if (dn) parts.push(`저녁돌봄 ${dn}실(${dnS}명)`);
      if (lk) parts.push(`방과후 연계형 ${lk}실(${lkS}명)`);
      if (parts.length) {
        tags.add('돌봄'); basis['돌봄'] = `${src} 초등돌봄교실: ${parts.join(', ')}`;
        s.care = `초등돌봄교실 ${parts.join(', ')} (${src})`;
      } else {
        s.care = `초등돌봄교실 운영 없음으로 공시 (${src}). 늘봄 등 다른 돌봄은 학교에 확인하세요.`;
      }
      const sp = n(c.ASL_SPABL_APTD_PGM_FGR), cu = n(c.ASL_CURR_PGM_FGR);
      if (sp || cu) facts.push({ label: '방과후학교', value: `특기적성 ${sp}개 · 교과 ${cu}개 프로그램`, source: src });
    }
    const k = K.get(s.schoolinfo_code);
    if (k) {
      const cc = n(k.CREAT_EXPER_ACT_CCCLU_FGR) + n(k.STDNT_SLCTL_CCCLU_FGR);
      if (cc) facts.push({ label: '동아리', value: `${cc}개`, source: src });
    }
    const p = P.get(s.schoolinfo_code);
    if (p && p.SLCTL_SCHUL_YN === '○') facts.push({ label: '자율학교', value: '지정·운영', source: src });
    if (s.total_students && s.total_classes) {
      const avg = s.total_students / s.total_classes;
      if (false && avg <= 10) { /* 2026-12-06 사용자: 작은학교는 모두 소인수학급이라 분야에서 뺌 */ tags.add('소인수학급'); basis['소인수학급'] = `${src}: 학생 ${s.total_students}명 ÷ ${s.total_classes}학급 = 학급당 평균 ${Math.round(avg * 10) / 10}명`; }
    }
    const sp = SP.get(s.id);
    if (sp) {
      // 다시 읽기 결과가 있는 학교는 특색교육 문장만 분야 근거로 씁니다(교육목표·중점 나열은 쓰지 않음).
      for (const t of sp.tags || []) {
        if (tags.has(t.tag)) continue;
        tags.add(t.tag);
        basis[t.tag] = `학교 홈페이지 특색교육 ${t.kind === 'image' ? '이미지 글 자동 판독' : '자동 분석'}(초안): "${t.evidence}" ${t.url} (${sp.checked_on} 확인)`;
      }
      s.special_programs = sp.special;
      if (sp.activities && sp.activities.length) s.activities = sp.activities;
      s.homepage_collected_at = sp.checked_on;
    }
    const h = sp ? null : H.get(s.id);
    if (h && h.status === 'ok') {
      for (const t of h.tags || []) {
        if (isTemplate(t)) { templateDropped++; continue; }
        // 공지 목록(첫 화면 main.do) 근거는 채용 공고·수요조사 같은 일상 공지가 많아 낱말 9회 이상만 씁니다.
        if (/main\.do/.test(t.url) && t.score < 9) continue;
        if (/교단환경/.test(t.evidence) && t.tag === '생태환경') continue;
        if (!tags.has(t.tag)) { tags.add(t.tag); basis[t.tag] = `학교 홈페이지 자동 분석(초안): 관련 낱말 ${t.score}회, "${t.evidence}" ${t.url} (${String(h.collected_at).slice(0, 10)} 수집)`; }
      }
      const hl = (h.highlights || []).filter((x) => !isTemplate(x)); if (hl.length) s.auto_highlights = hl.slice(0, 3);
      s.homepage_collected_at = h.collected_at;
    }
    const im = sp ? null : I.get(s.id);
    if (im) {
      for (const t of im.tags || []) {
        if (tags.has(t.tag)) continue;
        tags.add(t.tag);
        basis[t.tag] = `${t.kind === 'image' ? '학교 홈페이지 이미지 글 자동 판독(초안)' : '학교 홈페이지 자동 분석(초안)'}: 관련 낱말 ${t.score}회, "${t.evidence}" ${t.url} (${im.checked_on} 확인)`;
      }
      s.image_checked_on = im.checked_on;
    }
    // 전남교육청 농산어촌유학 운영학교 명단·생활공간, 주거지원 보도 (--support)
    const su = SU.get(s.id);
    if (su) {
      if (su.yuhak) { tags.add('농산어촌유학'); basis['농산어촌유학'] = `전남교육청 전남농산어촌유학 운영학교 명단 (${support.meta.checked_on} 확인)`; }
      if (su.housing) { tags.add('주거지원'); basis['주거지원'] = `${su.info} (${support.meta.checked_on} 확인)`; }
      s.support_note = su.info;
    }
    // 학교 소개글: 특색교육·활동·유학/주거·보도 자료를 엮어 쓴 글 (--intros). 학교가 고쳐 쓸 수 있음.
    if (IN.has(s.id)) { const x = IN.get(s.id); s.intro = x.intro; if (x.title) s.intro_title = x.title; else delete s.intro_title; }
    // 학구: 한국교육시설안전원 학구도 공공데이터(--hakgu, data/hakgu/school-zones.json)
    if (HK.has(s.id)) { const h = HK.get(s.id); s.catchment = h.catchment; s.catchment_source = "학구도 공공데이터 2026.9 기준"; if (h.schoolzone_url) s.schoolzone_url = h.schoolzone_url; else delete s.schoolzone_url; if (h.notice) s.catchment_basis = h.notice; else delete s.catchment_basis; }
    // 학교가 직접 알려 준 학생 수(--overrides). 공개자료 값은 s.overrides.*.public 으로 남김
    if (OV.has(s.id)) {
      const o = OV.get(s.id), pub = s.overrides || {};
      if (o.grades) {
        const total = o.grades.reduce((a, g) => a + g.students, 0);
        const pubTotal = pub.total_students ? pub.total_students.public : s.total_students;
        const pubGrades = pub.grades ? pub.grades.public : s.grades;
        if (total !== pubTotal) pub.total_students = { public: pubTotal, school: total };
        pub.grades = { public: pubGrades, school: o.grades };
        s.total_students = total; s.grades = o.grades;
      }
      s.overrides = pub; s.school_edited_at = o.edited_at;
      if (o.note) s.school_note = o.note; else delete s.school_note;
      // 학교가 알려 준 특색교육: 자동 분석 분야·특색 대신 씀(공시 돌봄은 유지)
      if (o.tags) {
        const keep = tags.has('돌봄') ? { '돌봄': basis['돌봄'] } : {};
        tags.clear(); for (const k of Object.keys(basis)) delete basis[k];
        for (const t of o.tags) { tags.add(t.tag); basis[t.tag] = `${o.source}: "${t.evidence}" (${o.edited_at} 확인)`; }
        for (const [k, v] of Object.entries(keep)) { tags.add(k); basis[k] = v; }
      }
      if (o.special_programs) { s.special_programs = o.special_programs; delete s.auto_highlights; }
      if (o.activities) s.activities = o.activities;
      if (o.care) s.care = o.care; // 학교가 알려 준 돌봄·늘봄 안내(비용 등)
      if (o.official_phone) s.official_phone = o.official_phone; // 학교가 알려 준 대표(입학·전입 상담) 전화
      if (o.website) s.website = o.website;
      // 학교가 양식으로 보낸 한 줄 소개·대표 프로그램·통학·학구·상담 안내(2026-12-09~)
      for (const k of ['slogan', 'programs', 'transport', 'catchment', 'consultation']) if (o[k]) s[k] = o[k];
      if (o.facts) for (const f of o.facts) { const i = facts.findIndex((x) => x.label === f.label); if (i >= 0) facts[i] = f; else facts.push(f); } // 학교가 알려 준 최신 값(공시 대신)
    }
    s.tags = [...tags];
    s.tag_basis = basis;
    s.facts = facts;
    for (const t of s.tags) counts[t] = (counts[t] || 0) + 1;
  }
  data.meta.tag_counts = counts;
  data.meta.enriched = { year, care: !!care, clubs: !!clubs, special: !!special, homepage: homepage ? { ...homepage.meta, read: homepage.schools.filter((h) => h.status === 'ok').length, tried: homepage.schools.length, template_dropped: templateDropped } : null, image: image ? { ...image.meta, read: I.size } : null, special_tags: specialTags ? { ...specialTags.meta, with_special: specialTags.schools.filter((x) => x.special.length).length } : null };
  return data;
}

const isMain = process.argv[1] && process.argv[1].endsWith('enrich-schoolinfo.mjs');
if (isMain) {
  const file = args.in || 'data/real-schools.json';
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const year = String(args.year || data.meta.year);
  enrich(data, { care: load(args.care), clubs: load(args.clubs), special: load(args.special), homepage: load(args.homepage), image: load(args.image), specialTags: load(args['special-tags']), support: load(args.support), intros: load(args.intros), hakgu: load(args.hakgu), overrides: load(args.overrides), year });
  writeFileSync(args.out || file, JSON.stringify(data, null, 1));
  if (args['proto-out']) writeFileSync(args['proto-out'], '/* 자동 생성: scripts/import-schoolinfo.mjs + enrich-schoolinfo.mjs — 학교알리미 공개용 데이터에서 학생 ' + data.meta.max_students + '명 이하 학교만 */\nwindow.IEUM_REAL = ' + JSON.stringify(data) + ';\n');
  console.log('분야별 학교 수:', JSON.stringify(data.meta.tag_counts));
}
