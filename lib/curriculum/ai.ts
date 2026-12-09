import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { TAGS } from '../sample-data';
import type { CurriculumAnalysis } from '../types';
import { normalize, stripPersonalLines } from './keyword';

export const AI_MAX_CHARS = 400_000; // 이보다 길면 잘라서 보내지 않고 사용자에게 알립니다.

const AnalysisSchema = z.object({
  tags: z.array(z.object({
    tag: z.enum(TAGS),
    evidence: z.array(z.string()).describe('문서에서 그대로 옮긴 근거 문장 1~2개'),
    confidence: z.enum(['high', 'medium'])
  })),
  programs: z.array(z.object({
    title: z.string().describe('프로그램 이름, 30자 이내'),
    desc: z.string().describe('학부모가 이해할 수 있는 설명, 120자 이내'),
    evidence: z.string().describe('문서에서 그대로 옮긴 근거 문장')
  })).describe('학교 특색이 드러나는 대표 프로그램 최대 5개'),
  intro_draft: z.string().describe('학부모에게 보여 줄 학교 소개 3~4문장. 문서에 있는 내용만, 과장·비교·순위 표현 금지'),
  slogan_candidates: z.array(z.string()).describe('40자 이내 한 줄 소개 후보 최대 3개'),
  care: z.string().nullable().describe('돌봄·방과후 운영 내용. 문서에 없으면 null'),
  transport: z.string().nullable().describe('통학 지원 내용. 문서에 없으면 null'),
  cautions: z.array(z.string()).describe('공개 전 학교가 확인할 점: 학생·교직원 개인정보로 보이는 내용, 학년도가 지난 정보 등')
});

const SYSTEM = `당신은 초등학교 교육과정 문서를 읽고, 작은학교를 찾는 학부모용 학교 소개 초안을 만드는 도우미입니다.
규칙:
- 문서에 실제로 적힌 내용만 씁니다. 추측하거나 지어내지 않습니다.
- 근거(evidence)는 문서 문장을 고치지 않고 그대로 옮깁니다.
- 다른 학교와 비교하거나 "최고", "유일" 같은 과장 표현을 쓰지 않습니다.
- 모집 인원, 전학 가능 여부, 학구 예외처럼 학교·교육청이 정할 일은 단정하지 않습니다.
- 학생 이름, 사진 설명, 교직원 개인 연락처 등은 결과에 넣지 말고 cautions 에 "개인정보로 보이는 내용이 있음"이라고만 적습니다.
- 한국어로, 학부모가 읽기 쉬운 평이한 문장으로 씁니다.
- 교육 분야(tags)는 문서에서 비중 있게 다뤄지는 것만 고릅니다.`;

/** Claude API 로 교육과정을 요약합니다. ANTHROPIC_API_KEY 가 없으면 null. */
export async function analyzeWithClaude(rawText: string): Promise<CurriculumAnalysis | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const text = stripPersonalLines(rawText);
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: zodOutputFormat(AnalysisSchema) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `다음은 한 초등학교의 교육과정 문서에서 뽑은 글자입니다.\n\n<document>\n${text}\n</document>\n\n학부모용 학교 소개에 쓸 정보를 정리해 주세요.` }]
  });
  if (response.stop_reason === 'refusal') throw new Error('AI가 이 문서를 처리하지 않았습니다. 단어 분석 결과를 사용해 주세요.');
  if (response.stop_reason === 'max_tokens') throw new Error('AI 응답이 너무 길어 끊겼습니다. 다시 시도해 주세요.');
  const out = response.parsed_output;
  if (!out) throw new Error('AI 응답을 해석하지 못했습니다.');

  // 근거 문장이 실제 문서에 있는지 확인하고, 없는 근거는 버립니다 (지어낸 인용 방지).
  const hay = normalize(text).replace(/\s+/g, '');
  const real = (q: string) => q.trim().length > 0 && hay.includes(q.replace(/\s+/g, ''));
  const tags = out.tags.map((t) => ({ tag: t.tag, evidence: t.evidence.filter(real).slice(0, 2), suggested: true, confidence: t.confidence }))
    .filter((t) => t.evidence.length > 0);
  const programs = out.programs.filter((p) => real(p.evidence)).slice(0, 5);
  const dropped = out.tags.length - tags.length + (out.programs.length - programs.length);
  return {
    method: 'ai',
    method_note: 'Claude AI 요약입니다. 근거 문장이 문서에 실제로 있는 항목만 남겼습니다' + (dropped ? ` (근거를 확인할 수 없어 뺀 항목 ${dropped}개)` : '') + '. 공개 전 반드시 검토해 주세요.',
    tags, programs,
    intro_draft: out.intro_draft,
    slogan_candidates: out.slogan_candidates.filter((s) => s.length <= 40).slice(0, 3),
    care: out.care, transport: out.transport, cautions: out.cautions
  };
}

// ───────────────────────── 교육과정 PDF로 소개글 다듬기 (한 번 호출로 끝) ─────────────────────────
// 2026-12-09: 단어 세기로 만든 소개 초안이 사람이 다듬은 글보다 나빠지는 문제 → 지금 공개된 글을 바탕으로
// PDF(글·표·그림)에서 확인된 사실만 보태 '다듬은 글'을 만듭니다. 학교당 하루 1번(actions.ts 에서 확인).

export const POLISH_MODEL = 'claude-opus-5-5';
export const PDF_MAX_BYTES = 20 * 1024 * 1024; // base64 로 늘어나도 요청 한도(32MB) 안에 들도록
export const PDF_MAX_PAGES = 120;              // 이보다 길면 글자만 보내 비용을 줄입니다.

export interface PolishBase {
  schoolName: string;
  intro: string;
  slogan: string;
  tags: string[];
  programs: { title: string; desc: string }[];
  care: string;
  transport: string;
}

const PolishSchema = z.object({
  intro: z.string().describe('다듬은 학교 소개 전문. 1,200~2,400자, 문단 3~6개, 빈 줄로 문단 구분'),
  intro_changes: z.array(z.string()).describe('기존 소개글과 비교해 무엇을 더하거나 바꿨는지, 근거 쪽수와 함께 한 줄씩. 예: "4쪽: 학년별 텃밭 작물 추가"'),
  programs: z.array(z.object({
    title: z.string().describe('프로그램 이름, 30자 이내'),
    desc: z.string().describe('학부모가 이해할 수 있는 설명, 문장으로, 150자 이내'),
    page: z.string().describe('근거가 있는 문서 쪽수. 예: "12쪽"')
  })).describe('학교 특색이 드러나는 대표 프로그램 최대 5개'),
  tags: z.array(z.object({
    tag: z.enum(TAGS),
    evidence: z.string().describe('문서에서 그대로 옮긴 근거 문장 하나'),
    page: z.string()
  })).describe('문서에서 비중 있게 다루는 교육 분야만'),
  slogan_candidates: z.array(z.string()).describe('40자 이내 한 줄 소개 후보 최대 3개'),
  care: z.string().nullable().describe('돌봄·방과후 운영 내용, 2~3문장. 문서에 없으면 null'),
  transport: z.string().nullable().describe('통학 지원 내용, 1~2문장. 문서에 없으면 null'),
  cautions: z.array(z.string()).describe('공개 전 학교가 확인할 점: 학년도가 지난 정보, 개인정보로 보이는 내용, 기존 글과 문서가 어긋나는 부분')
});

const POLISH_SYSTEM = `당신은 작은학교를 찾는 학부모에게 학교를 소개하는 글을 다듬는 편집자입니다. 학교 교육과정 문서와 지금 사이트에 공개된 소개글을 함께 받습니다.

가장 중요한 원칙:
- 지금 공개된 소개글은 학교와 함께 여러 번 고쳐 쓴 글입니다. 이 글이 기준입니다. 좋은 문장, 구체적인 사실, 말투(따뜻한 해요체)는 그대로 지키세요.
- 교육과정 문서에서 확인된 새 사실(올해 특색교육, 학년별 활동, 행사, 시설, 운영 방식)로 빠진 곳을 채우고, 바뀐 사실은 문서 기준으로 고치세요.
- 문서에 없고 기존 글에도 없는 내용은 쓰지 않습니다. 추측하거나 지어내지 않습니다.
- 낱말을 나열하지 말고, 학부모가 아이의 하루를 떠올릴 수 있게 구체적인 장면이 있는 문장으로 씁니다. "~을 운영합니다"만 반복하지 마세요.
- 교육과정 문서의 행정 용어(목표·지표·추진 계획 등)는 학부모 말로 풀어 씁니다.
- 표와 그림 속 글도 읽으세요. 특색교육은 그림으로만 정리된 경우가 많습니다.

지켜야 할 것:
- 다른 학교와 비교하거나 "최고", "유일" 같은 과장 표현을 쓰지 않습니다.
- 전학 가능 여부, 학구 예외, 모집 인원처럼 교육청이 정할 일은 단정하지 않습니다.
- 학생 이름, 교직원 이름·연락처는 넣지 않습니다. 그런 내용이 문서에 있으면 cautions 에 "개인정보로 보이는 내용이 있음"이라고만 적습니다.
- 기존 글과 문서가 어긋나면 문서를 따르되 cautions 에 적습니다.
- 기존 소개글이 비어 있으면 문서만으로 새로 씁니다.`;

/** 학교 PDF(또는 뽑은 글자)와 지금 공개된 글을 함께 보내 다듬은 글을 받습니다. 키가 없으면 null. */
export async function polishWithClaude(input: { base: PolishBase; pdfBase64?: string; text?: string }): Promise<CurriculumAnalysis | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const { base } = input;
  const current = [
    `학교: ${base.schoolName}`,
    `한 줄 소개: ${base.slogan || '(없음)'}`,
    `교육 분야: ${base.tags.join(', ') || '(없음)'}`,
    `대표 프로그램:\n${base.programs.length ? base.programs.map((p) => `- ${p.title}: ${p.desc}`).join('\n') : '(없음)'}`,
    `돌봄: ${base.care || '(없음)'}`,
    `통학: ${base.transport || '(없음)'}`,
    `소개글:\n${base.intro || '(없음)'}`
  ].join('\n\n');
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.pdfBase64) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: input.pdfBase64 }, title: '학교 교육과정' });
  else if (input.text) content.push({ type: 'text', text: `<document title="학교 교육과정(글자만)">\n${stripPersonalLines(input.text)}\n</document>` });
  else return null;
  content.push({ type: 'text', text: `<current_site_text>\n${current}\n</current_site_text>\n\n위 교육과정 문서를 꼼꼼히 읽고, 지금 공개된 글을 바탕으로 학부모용 소개를 다듬어 주세요. 대표 프로그램은 기존 것 중 좋은 것은 살리고 문서로 보강하세요.` });

  const client = new Anthropic({ timeout: 280_000, maxRetries: 0 });
  const response = await client.beta.messages.parse({
    model: POLISH_MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: zodOutputFormat(PolishSchema) },
    system: POLISH_SYSTEM,
    messages: [{ role: 'user', content }]
  });
  if (response.stop_reason === 'refusal') throw new Error('AI가 이 문서를 처리하지 않았습니다.');
  if (response.stop_reason === 'max_tokens') throw new Error('AI 응답이 너무 길어 끊겼습니다.');
  const out = response.parsed_output;
  if (!out) throw new Error('AI 응답을 해석하지 못했습니다.');
  const u = response.usage;
  console.log('[ieum] polish usage', { input: u.input_tokens, output: u.output_tokens });

  // 글자만 보낸 경우엔 근거 문장이 실제로 있는지 확인(지어낸 인용 방지). PDF는 쪽수로 확인.
  const hay = input.text ? normalize(input.text).replace(/\s+/g, '') : '';
  const real = (q: string) => !input.text || (q.trim().length > 0 && hay.includes(q.replace(/\s+/g, '')));
  const tags = out.tags.filter((t) => real(t.evidence)).map((t) => ({ tag: t.tag, evidence: [`${t.evidence} (${t.page})`], suggested: true }));
  return {
    method: 'ai',
    method_note: `AI(${input.pdfBase64 ? 'PDF 전체: 글·표·그림' : '문서 글자'})가 지금 공개된 글을 바탕으로 다듬었습니다. 공개 전 반드시 읽어 보고 고쳐 주세요.`,
    tags,
    programs: out.programs.slice(0, 5).map((p) => ({ title: p.title.slice(0, 30), desc: p.desc.slice(0, 200), evidence: p.page })),
    intro_draft: out.intro.trim(),
    intro_changes: out.intro_changes,
    slogan_candidates: out.slogan_candidates.filter((s) => s.length <= 40).slice(0, 3),
    care: out.care, transport: out.transport, cautions: out.cautions
  };
}
