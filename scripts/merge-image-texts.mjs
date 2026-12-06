#!/usr/bin/env node
/*
 * 학교 홈페이지의 "이미지로 된 소개 글"을 선생님 컴퓨터에서 읽어 옮긴 결과(data/image-run/part*.json)를
 * 분야 초안(data/image-tags.json)으로 바꿉니다. enrich-schoolinfo.mjs --image 로 합칩니다.
 *
 * 규칙
 *  - 낱말 사전은 lib/curriculum/lexicon.json (홈페이지 분석과 같음).
 *  - 한 학교 글에서 분야 낱말이 2회 이상, 또는 "특색" 문장 안에서 1회 이상 나오면 분야 초안.
 *  - 맞춤교육은 2회 이상만('맞춤형'이 흔한 말이라). 비유('생각의 숲' 등)와 교육목표·비전 문장은 세지 않음.
 *  - 소인수학급은 공시로만 붙임. 돌봄은 '돌봄·늘봄' 낱말만 셈(방과후 프로그램 목록은 돌봄 근거가 아님).
 *  - 같은 홈페이지로 이어진 학교, 중학교 홈페이지로 이어진 학교(flags·note)는 근거에서 뺌.
 *  - 3곳 이상에 같은 문장이 나오면 공통 틀로 보고 뺌.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const DIR = 'data/image-run';
const LEX = JSON.parse(readFileSync('lib/curriculum/lexicon.json', 'utf8'));
delete LEX['소인수학급'];
LEX['돌봄'] = ['돌봄', '늘봄'];

const parts = readdirSync(DIR).filter((f) => /^part\d+\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')));
const excluded = new Set();
for (const p of parts) {
  for (const id of (p.flags && p.flags.same_site_check) || []) excluded.add(id);
  for (const it of p.items) if (it.note && /확인 필요/.test(it.note)) excluded.add(it.id);
}

// 비유로 쓰인 낱말·학교 목표 문장은 분야 근거로 세지 않습니다.
const STOP = ['생각의 숲', '작가의 숲', '마음 숲', '마음숲', '교육생태계', '교육환경', '교육 환경'];
const clean = (t) => STOP.reduce((x, w) => x.split(w).join(' '), t).replace(/(교육\s?목표|교육\s?비전|비전|학생상)\s*:[^.]*\.?/g, ' ');
const count = (text, words) => { const c = clean(text); return words.reduce((n, w) => n + (c.split(w).length - 1), 0); };
const seen = new Map();
for (const p of parts) for (const it of p.items) for (const [, t] of [...(it.img || []), ...(it.html || [])]) seen.set(t, (seen.get(t) || 0) + 1);

const schools = [];
for (const p of parts) for (const it of p.items) {
  if (excluded.has(it.id)) { schools.push({ id: it.id, status: 'excluded', reason: '같은 홈페이지 또는 다른 학교급 주소로 이어져 확인 필요' }); continue; }
  const texts = [...(it.img || []).map(([url, text]) => ({ url, text, kind: 'image' })), ...(it.html || []).map(([url, text]) => ({ url, text, kind: 'html' }))]
    .filter((x) => (seen.get(x.text) || 0) < 3);
  const tags = [];
  for (const [tag, words] of Object.entries(LEX)) {
    let score = 0, best = null, bestN = 0, inSpecial = false;
    for (const x of texts) {
      const k = count(x.text, words);
      if (!k) continue;
      score += k;
      if (/특색/.test(x.text)) inSpecial = true;
      const rank = k + (x.kind === 'image' ? 0.5 : 0) + (/특색/.test(x.text) ? 1 : 0);
      if (rank > bestN) { bestN = rank; best = x; }
    }
    if (best && (score >= 2 || (inSpecial && tag !== '맞춤교육'))) tags.push({ tag, score, evidence: best.text, url: best.url, kind: best.kind });
  }
  schools.push({ id: it.id, status: texts.length ? 'ok' : 'empty', checked_on: p.checked_on, tags });
}

const out = { meta: { method: '학교 홈페이지 소개 이미지 속 글을 선생님 컴퓨터에서 읽어 옮긴 뒤 낱말 분석 (scripts/merge-image-texts.mjs). 이미지 파일은 저장하지 않음', checked_on: parts[0].checked_on, excluded: [...excluded] }, schools };
writeFileSync('data/image-tags.json', JSON.stringify(out, null, 1));
const c = {}; for (const s of schools) for (const t of s.tags || []) c[t.tag] = (c[t.tag] || 0) + 1;
console.log('학교', schools.length, '· 분야 있는 학교', schools.filter((s) => s.tags && s.tags.length).length, '· 제외', excluded.size, JSON.stringify(c));
