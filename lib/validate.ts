import { z } from 'zod';
import { TAGS } from './sample-data';
import { youtubeId } from './news';

/** 학교 등록·고치기 양식 검증 (브라우저와 서버가 같은 규칙을 씀) */
export const PayloadSchema = z.object({
  name: z.string().trim().min(2, '학교명을 입력해 주세요.').max(40),
  region_sido: z.string().min(1, '시·도를 선택해 주세요.'),
  region_sigungu: z.string().min(1, '시·군·구를 선택해 주세요.'),
  type: z.string().min(1, '학교 유형을 선택해 주세요.'),
  official_phone: z.string().trim()
    .regex(/^0\d{1,2}-?\d{3,4}-?\d{4}$/, '전화번호 형식을 확인해 주세요. 예: 062-123-4567')
    .refine((v) => !/^01[016789]/.test(v.replace(/-/g, '')), '휴대전화 번호는 받지 않습니다. 학교 대표 번호를 입력해 주세요.'),
  website: z.string().trim().refine((v) => !v || /^https?:\/\/\S+\.\S+/.test(v), 'https:// 로 시작하는 주소를 입력해 주세요.'),
  total_students: z.number({ message: '전체 학생 수를 입력해 주세요.' }).int().min(0).max(3000),
  total_classes: z.number({ message: '학급 수를 입력해 주세요.' }).int().min(0).max(200),
  data_as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '기준일을 입력해 주세요.'),
  grades: z.array(z.number().int().min(0).nullable()).length(6),
  tags: z.array(z.enum(TAGS)).min(1, '교육 분야를 하나 이상 골라 주세요.'),
  intro: z.string().trim().min(10, '학교 소개를 10자 이상 입력해 주세요.').max(3000, '학교 소개는 3,000자 이내로 적어 주세요.'),
  slogan: z.string().trim().max(40),
  programs: z.array(z.object({ title: z.string().trim().min(1, '대표 프로그램 이름을 채우거나 빈 항목을 삭제해 주세요.').max(30), desc: z.string().trim().max(200) })).max(5),
  care: z.string().trim().max(500),
  transport: z.string().trim().max(500),
  catchment: z.string().trim().max(500),
  consultation: z.string().trim().min(2, '방문·상담 방법을 입력해 주세요.').max(500),
  submitter_role: z.string().trim().min(2, '작성자 직위를 입력해 주세요.').max(30),
  youtube_url: z.string().trim().max(200).optional().refine((v) => !v || !!youtubeId(v), '유튜브 영상 주소를 넣어 주세요. 예: https://youtu.be/영상번호'),
  youtube_title: z.string().trim().max(60, '영상 제목은 60자 이내로 적어 주세요.').optional(),
  curriculum_meta: z.object({ filename: z.string().max(200), analyzed_at: z.string(), method: z.enum(['ai', 'keyword']), path: z.string().max(300).nullable().optional(), pages: z.string().max(400).nullable().optional(), text: z.string().max(60_000).nullable().optional() }).nullable().optional()
}).superRefine((d, ctx) => {
  const filled = d.grades.filter((g) => g != null) as number[];
  if (filled.length) {
    const sum = filled.reduce((a, b) => a + b, 0);
    if (sum !== d.total_students) ctx.addIssue({ code: 'custom', path: ['grades'], message: `학년별 합계(${sum}명)가 전체 학생 수(${d.total_students}명)와 다릅니다.` });
  }
});
