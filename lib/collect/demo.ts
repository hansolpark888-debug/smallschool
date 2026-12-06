// 데모 모드용 가상 홈페이지 예시. 실제 홈페이지를 읽은 것이 아닙니다.
import type { AutoDraft } from '../types';

export const DEMO_SOURCES: AutoDraft['sources'] = [
  { url: 'https://example.org/demo-school/special', title: '특색교육 (가상 예시 페이지)', fetched_at: '2026-11-30T00:00:00.000Z' },
  { url: 'https://example.org/demo-school/intro', title: '학교소개 (가상 예시 페이지)', fetched_at: '2026-11-30T00:00:00.000Z' }
];
export const DEMO_TEXT = [
  '생태환경 교육을 중점으로 학교 숲과 텃밭에서 생태 관찰 활동을 합니다.',
  '갯벌 생태 탐사와 기후 행동 프로젝트를 학년별로 운영합니다.',
  '환경 동아리는 습지 탐조 활동을 합니다.',
  '문화예술 교육으로 1인 1악기 국악 오케스트라를 운영하고 학년말 공연을 엽니다.',
  '예술 강사와 함께 연극 수업을 합니다.',
  '전교생 34명의 작은 학교로 모든 학년이 소인수 학급입니다. 통학버스 2대를 운영합니다.',
  '방과후 돌봄교실은 저녁 7시까지 운영하며 늘봄 프로그램과 연계합니다.'
].join('\n');
