import MatchQuiz from '@/components/MatchQuiz';

// 우리 아이 맞춤 학교 찾기 (2026-12-15 시안). 첫 화면 입구 연결 전까지 검색엔진에는 안 보이게 둠.
export const metadata = {
  title: '우리 아이 맞춤 학교 찾기',
  description: '질문 다섯 개로 아이와 잘 어울리는 작은학교 세 곳과 그 학교에서 보내는 하루를 찾아봐요.',
  robots: { index: false, follow: true }
};

export default function MatchPage() {
  return <MatchQuiz />;
}
