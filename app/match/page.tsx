import MatchQuiz from '@/components/MatchQuiz';

// 우리 아이 맞춤 학교 찾기 (2026-12-15). 첫 화면 '우리 아이에게 맞는 학교 찾기' 입구가 여기로 옴(사용자 결정).
export const metadata = {
  title: '우리 아이 맞춤 학교 찾기',
  description: '질문 다섯 개로 아이와 잘 어울리는 작은학교 세 곳과 그 학교에서 보내는 하루를 찾아봐요.',
  alternates: { canonical: '/match' }
};

export default function MatchPage() {
  return <MatchQuiz />;
}
