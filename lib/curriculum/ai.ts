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
