// 단어 사전 기반 교육과정 분석 (AI 키가 없을 때 쓰는 기본 방식). 서버·브라우저 어디서나 실행 가능.
import type { CurriculumAnalysis } from '../types';

import LEXICON_JSON from './lexicon.json';

/** 분야별 낱말 사전 — scripts/collect-homepages.mjs 도 같은 파일을 씁니다. */
export const LEXICON: Record<string, string[]> = LEXICON_JSON;
const HIGHLIGHT_CUES = ['특색', '중점', '역점', '프로젝트', '브랜드', '대표 활동', '특화'];
const MIN_HITS = 3;

export const PERSONAL_RE = /01[016789][-\s]?\d{3,4}[-\s]?\d{4}|[\w.+-]+@[\w-]+\.[\w.]+/;

export function normalize(text: string) {
  return String(text || '').replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\r/g, '');
}
/** 휴대전화·이메일이 들어간 줄을 지웁니다 (AI 로 보내기 전, 근거 문장에서도 제외). */
export function stripPersonalLines(text: string) {
  return normalize(text).split('\n').filter((l) => !PERSONAL_RE.test(l)).join('\n');
}
export function splitSentences(text: string) {
  return normalize(text).split(/(?<=[.!?。])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length >= 8 && s.length <= 220);
}
function countOcc(hay: string, word: string) {
  if (/^[A-Za-z]+$/.test(word)) return (hay.match(new RegExp(`(^|[^A-Za-z])${word}(?![A-Za-z])`, 'g')) || []).length;
  let n = 0, i = 0;
  while ((i = hay.indexOf(word, i)) >= 0) { n++; i += word.length; }
  return n;
}

export function analyzeByKeywords(raw: string): CurriculumAnalysis {
  const clean = stripPersonalLines(raw);
  const sentences = splitSentences(clean);
  const tags = Object.keys(LEXICON).map((tag) => {
    const words = LEXICON[tag];
    const score = words.reduce((a, w) => a + countOcc(clean, w), 0);
    const evidence = sentences.filter((s) => words.some((w) => countOcc(s, w) > 0)).sort((a, b) => b.length - a.length).slice(0, 2);
    return { tag, score, evidence, suggested: score >= MIN_HITS };
  }).filter((t) => t.score > 0).sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const programs = sentences.filter((s) => HIGHLIGHT_CUES.some((c) => s.includes(c)))
    .filter((s) => { const k = s.slice(0, 30); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 6)
    .map((s) => {
      const m = s.match(/[「『"'“‘<]([^」』"'”’>]{2,30})[」』"'”’>]/);
      return { title: m ? m[1] : s.slice(0, 24).replace(/\s+\S*$/, '') + '…', desc: s, evidence: s };
    });
  const top = tags.filter((t) => t.suggested).slice(0, 3).map((t) => t.tag);
  return {
    method: 'keyword',
    method_note: `단어 사전 분석입니다(분야별 ${MIN_HITS}회 이상 나오면 제안). AI 요약이 아니라 빠지거나 잘못 잡힌 내용이 있을 수 있습니다.`,
    tags, programs,
    intro_draft: top.length ? `우리 학교 교육과정에서는 ${top.join(', ')} 분야 활동을 중심으로 운영합니다.` + (programs[0] ? ' ' + programs[0].desc : '') : '',
    slogan_candidates: [], care: null, transport: null, cautions: []
  };
}
