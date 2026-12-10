// 다국어 사전 묶기: data/i18n/ui-keys.json(화면 한국어 문구 목록) + data/i18n/src/<언어>.txt('번호|번역' 한 줄씩)
//   + data/i18n/src/policy.<언어>.txt('@정책id' 아래 s:짧은 설명 t:제목 w:대상 m:요약) + data/i18n/policy-ko.json(번역할 때의 한국어 원문)
//   + data/i18n/src/policy-tags.tsv(정책 꼬리표·신청 시기: 한국어\ten\tzh\tru\tvi, 한국어가 바뀌면 그냥 한국어로 보임)
// → public/i18n/<언어>.json (한국어 문구 → 번역). npm run build 전에 저절로 돈다(prebuild).
// 정책 원문(data/policies.json)이 policy-ko.json 과 달라지면 그 칸 번역은 빠지고 한국어가 그대로 보인다(낡은 번역이 나오지 않게).
import fs from 'node:fs';
import path from 'node:path';
import { cyr, rr, schoolName, sigunguName } from './romanize.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const LANGS = ['zh', 'ru', 'vi', 'en'];
const FIELDS = ['short', 'title', 'who', 'summary'];
const policies = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/policies.json'), 'utf8'));
const KEYS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/i18n/ui-keys.json'), 'utf8'));
const KO = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/i18n/policy-ko.json'), 'utf8'));
const TAGS = fs.readFileSync(path.join(ROOT, 'data/i18n/src/policy-tags.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
const TAG_COL = { en: 1, zh: 2, ru: 3, vi: 4 };
// 학교 이름·시군구: 로마자/키릴 음역 + 'Elementary School' 등 (scripts/romanize.mjs). 새 학교도 저절로.
const SCHOOLS = ['data/real-schools.json', 'data/national-schools.json', 'data/special-schools.json'].flatMap((f) => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  return Array.isArray(d) ? d : d.schools || Object.values(d)[0];
});
const PLACES = new Map();
for (const s of SCHOOLS) {
  const n = schoolName(s.name); if (n) PLACES.set(s.name, n);
  const g = s.region_sigungu && sigunguName(s.region_sigungu); if (g) PLACES.set(s.region_sigungu, g);
  // 지도 이름표용 짧은 이름: '해남군' → '해남', '화원초등학교' → '화원초' (components/KrMap.tsx 의 short·schoolShort 와 같은 규칙)
  const sg = s.region_sigungu || '';
  if (sg.length > 2 && /(시|군)$/.test(sg)) { const b = sg.slice(0, -1); PLACES.set(b, { en: rr(b), vi: rr(b), zh: rr(b), ru: cyr(b) }); }
  if (n) {
    const ss = s.name.replace(/초등학교/, '초').replace(/분교장$/, '분교');
    if (ss !== s.name) PLACES.set(ss, { en: n.en.replace(/Elementary School/, 'ES'), ru: n.ru.replace(/^Начальная школа /, 'шк. '), vi: n.vi.replace(/^Trường Tiểu học /, 'TH '), zh: n.zh });
  }
}
const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
fs.mkdirSync(path.join(ROOT, 'public/i18n'), { recursive: true });
for (const lang of LANGS) {
  const ui = {};
  const src = path.join(ROOT, `data/i18n/src/${lang}.txt`);
  if (fs.existsSync(src)) for (const line of fs.readFileSync(src, 'utf8').split('\n')) {
    const m = line.match(/^(\d+)\|(.*)$/);
    if (!m) continue;
    const k = KEYS[Number(m[1])];
    if (k == null) throw new Error(`${lang}.txt: 없는 번호 ${m[1]}`);
    ui[k] = m[2]; // 빈 번역('')은 '이 조각은 지움'(예: 숫자 뒤 '명')
  }
  const pol = {};
  const psrc = path.join(ROOT, `data/i18n/src/policy.${lang}.txt`);
  const F = { s: 'short', t: 'title', w: 'who', m: 'summary' };
  if (fs.existsSync(psrc)) {
    let cur = null;
    for (const line of fs.readFileSync(psrc, 'utf8').split('\n')) {
      const id = line.match(/^@(\S+)/);
      if (id) { cur = pol[id[1]] = {}; continue; }
      const f = line.match(/^([stwm]): (.+)$/);
      if (f && cur) cur[F[f[1]]] = f[2].trim();
    }
  }
  const out = {};
  for (const [k, v] of Object.entries(ui)) out[norm(k)] = v;
  for (const [ko, t] of PLACES) out[norm(ko)] = t[lang];
  for (const row of TAGS) if (row[TAG_COL[lang]]) out[norm(row[0])] = row[TAG_COL[lang]];
  let n = 0, stale = 0;
  for (const p of policies) {
    const t = pol[p.id];
    if (!t) continue;
    // 번역할 때의 원문(policy-ko.json)과 지금 원문이 다르면 그 칸은 쓰지 않음
    for (const f of FIELDS) {
      if (!p[f] || !t[f]) continue;
      const was = KO[p.id]?.[f];
      if (was == null || norm(was) !== norm(p[f])) { stale++; continue; }
      out[norm(p[f])] = t[f]; n++;
    }
  }
  fs.writeFileSync(path.join(ROOT, `public/i18n/${lang}.json`), JSON.stringify(out));
  console.log(`i18n ${lang}: 화면 ${Object.keys(ui).length} · 정책 칸 ${n} · 꼬리표 ${TAGS.length} · 학교·지역 이름 ${PLACES.size}${stale ? ` · 원문 바뀌어 뺀 칸 ${stale}` : ''}`);
}
