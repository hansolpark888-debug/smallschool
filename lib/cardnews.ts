// 카드뉴스 소식 (2026-12-10 사용자 요청: 인스타용 카드뉴스를 사이트 소식에도 넣기)
// 그림은 public/news/cards/<id>/01.jpg … 에 두고, 여기에 한 줄씩 더하면 소식 맨 앞쪽(14일 안)에 나옵니다.
import type { NewsItem } from './news';

interface CardStory { id: string; title: string; summary: string; date: string; tags: string[]; href: string; alts: string[] }

const STORIES: CardStory[] = [
  {
    id: '2026-12-11-why',
    title: '작은학교, 합치면 끝일까? 숫자·연구·사례로 따져 본 6가지 근거',
    summary: '"학생이 적으면 합치는 게 효율 아닌가요?"라는 질문에 공식 통계·연구·실제 사례로 답해 봤어요. 학생 수 추계, 폐교와 마을 인구, 통학 거리, 농촌유학 수요까지 11장으로 정리했어요.',
    date: '2026-12-10T18:00:00+09:00',
    tags: ['작은학교 정책', '카드뉴스'],
    href: '/support',
    alts: [
      '표지: 작은학교, 합치면 끝일까? 숫자·연구·사례로 따져 본 6가지 근거',
      '반론: 학생이 적으면 합치는 게 효율 아닌가요? 그 계산에서 빠지는 것들',
      '근거 1: 초등 1학년 학생 수는 2023년 40.2만 명에서 2031년 22.0만 명으로 줄어들 것으로 예상(교육부 추계)',
      '근거 2: 전국 초등학교 6,281곳 중 전교생 60명 이하 작은학교 1,731곳, 그중 384곳은 올해 1학년 0명(학교알리미 2026 공시)',
      '근거 3: 초등학교가 문을 닫은 면은 주민·학부모·초등학생 수가 의미 있게 줄었다는 연구(남상국, 2024)',
      '근거 4: 전남광주 작은학교 272곳에서 60명 넘는 가장 가까운 학교까지 직선 가운데값 7.5km, 10km 넘는 곳 92곳',
      '근거 5: 농촌유학 참여 학생 전국 408명→1,128명, 서울 228명→819명, 제주 49명→172명',
      '근거 6: 제주 농어촌유학 운영학교 학생 수가 계획보다 191명 많고 일반 전입생 61명',
      '다른 나라: 일본 문부과학성은 2015년 지침에서 통합과 함께 작은학교 존속도 선택지로 제시',
      '정책 방향: 살 집 42건, 통학·학구 17건, 정착 지원 101건 — 올 수 있는 길 세 가지',
      '마무리: 전국 작은학교 1,731곳과 지원정책 175건, 작은학교.kr',
    ],
  },
];

export function cardNews(): NewsItem[] {
  return STORIES.map((s) => ({
    id: 'cards-' + s.id, school_id: '', kind: 'cards', title: s.title, summary: s.summary, tags: s.tags, created_at: s.date, school: null, href: s.href,
    cards: s.alts.map((alt, i) => ({ src: `/news/cards/${s.id}/${String(i + 1).padStart(2, '0')}.jpg`, alt })),
  }));
}
