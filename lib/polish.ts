// 관리자용: 교육과정 발췌본 + 지금 공개 글로 '다듬기 요청문'을 만들고, 돌아온 결과를 정해진 칸으로 나눕니다.
// (2026-12-09) 단어 세기로 소개글을 만들지 않고, Claude(이 프로젝트 대화) 또는 ChatGPT가 사람처럼 다듬은 글을 붙여넣어 씁니다.
import { TAGS } from './tags.ts';
import type { Program } from './types';

export interface PolishCurrent { name: string; slogan: string; tags: string[]; intro: string; programs: Program[] }
export interface Polished { slogan?: string; tags?: string[]; intro?: string; programs?: Program[] }

export function buildPolishPrompt(cur: PolishCurrent, excerpt: string | null | undefined, submittedIntro?: string | null): string {
  const schoolEdit = submittedIntro && submittedIntro.trim() !== cur.intro.trim() ? submittedIntro.trim() : '';
  return `당신은 작은학교를 찾는 학부모에게 학교를 소개하는 글을 다듬는 편집자입니다.
아래 [지금 사이트 글]은 학교와 함께 여러 번 고쳐 쓴 글이라 이것이 기준입니다. [교육과정 발췌]${excerpt ? '' : '(첨부한 PDF)'}에서 확인되는 사실로 보강해 주세요.

규칙
- 지금 글의 좋은 문장, 구체적인 사실, 따뜻한 해요체 말투는 그대로 지킵니다.
- 교육과정에서 확인된 새 사실(올해 특색교육, 학년별 활동, 연간 행사)로 빠진 곳을 채우고, 바뀐 사실은 교육과정 기준으로 고칩니다.
- 교육과정에도 지금 글에도 없는 내용은 쓰지 않습니다. 추측하지 않습니다.
- 낱말을 나열하지 말고, 아이의 하루가 그려지는 구체적인 문장으로 씁니다. 행정 용어(목표·지표·추진 계획)는 학부모 말로 풀어 씁니다.
- 시수(수업 시간 수)는 쓰지 않습니다. 연간 일정표는 행사 이름을 참고하는 데만 씁니다.
- 다른 학교와 비교하거나 "최고", "유일" 같은 과장 표현, 전학 가능 여부 단정은 하지 않습니다.
- 학생 이름, 교직원 이름·연락처는 넣지 않습니다.
- 학교 소개는 1,200~2,400자, 문단 3~6개입니다.
- 교육 분야는 다음 중에서만 고릅니다: ${TAGS.join(', ')}

답은 아래 형식 그대로만 써 주세요. 다른 말은 붙이지 마세요.
[한 줄 소개]
(40자 이내 한 줄)
[교육 분야]
(쉼표로 구분)
[학교 소개]
(본문)
[대표 프로그램]
- 프로그램 이름: 설명(150자 이내)
(최대 5개)
[바뀐 점]
- (지금 글과 비교해 더하거나 고친 것, 원본 쪽수와 함께)

[지금 사이트 글]
학교: ${cur.name}
한 줄 소개: ${cur.slogan || '(없음)'}
교육 분야: ${cur.tags.join(', ') || '(없음)'}
대표 프로그램:
${cur.programs.length ? cur.programs.map((p) => `- ${p.title}: ${p.desc}`).join('\n') : '(없음)'}
소개글:
${cur.intro || '(없음)'}
${schoolEdit ? `\n[학교가 이번에 고쳐 보낸 소개글] (학교가 직접 고친 사실은 반영하되, 문장은 지금 사이트 글을 기준으로)\n${schoolEdit}\n` : ''}${excerpt ? `\n[교육과정 발췌]\n${excerpt}\n` : ''}`;
}

/** 붙여넣은 결과를 칸별로 나눕니다. 형식이 안 맞는 칸은 비워 둡니다(그 칸은 바꾸지 않음). */
export function parsePolished(raw: string): Polished & { notes: string[] } {
  const text = raw.replace(/\r/g, '').replace(/\*\*/g, '');
  const sec: Record<string, string> = {};
  const re = /^\s*#*\s*\[(한 줄 소개|교육 분야|학교 소개|대표 프로그램|바뀐 점)\]\s*$/gm;
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => { sec[m[1]] = text.slice((m.index ?? 0) + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined).trim(); });
  const out: Polished & { notes: string[] } = { notes: [] };
  if (sec['한 줄 소개']) out.slogan = sec['한 줄 소개'].split('\n')[0].trim().slice(0, 40);
  if (sec['교육 분야']) {
    const tags = sec['교육 분야'].split(/[,，、\n]/).map((t) => t.trim()).filter((t) => (TAGS as readonly string[]).includes(t));
    if (tags.length) out.tags = [...new Set(tags)];
  }
  if (sec['학교 소개'] && sec['학교 소개'].length >= 10) out.intro = sec['학교 소개'].replace(/\n{3,}/g, '\n\n').slice(0, 3000);
  if (sec['대표 프로그램']) {
    const progs = sec['대표 프로그램'].split('\n').map((l) => l.replace(/^\s*[-•·\d.)]+\s*/, '').trim()).filter(Boolean)
      .map((l) => { const i = l.search(/[:：]/); return i > 0 ? { title: l.slice(0, i).trim().slice(0, 30), desc: l.slice(i + 1).trim().slice(0, 200) } : null; })
      .filter((p): p is Program => !!p && !!p.title).slice(0, 5);
    if (progs.length) out.programs = progs;
  }
  if (sec['바뀐 점']) out.notes = sec['바뀐 점'].split('\n').map((l) => l.replace(/^\s*[-•·]\s*/, '').trim()).filter(Boolean);
  return out;
}
