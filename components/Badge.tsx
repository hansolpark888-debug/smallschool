import type { School } from '@/lib/types';

export function SchoolBadge({ s }: { s: Pick<School, 'verification_status' | 'special_add'> }) {
  if (s.special_add) return <span className="badge special" title={s.special_add}>특별 추가</span>;
  switch (s.verification_status) {
    case 'sample': return <span className="badge sample" title="화면 시연용으로 만든 가상의 학교입니다">가상 예시</span>;
    case 'school_submitted': return <span className="badge submitted" title="학교 담당자가 제출하고 관리자가 승인한 정보입니다">학교 제출 · 관리자 승인</span>;
    case 'verified_public': return null; // 실제 학교가 기본이라 따로 표시하지 않음(자료 출처는 소개 페이지에 한 번만)
    default: return null;
  }
}
export function PolicyBadge({ status }: { status: string }) {
  if (status === 'official') return <span className="badge verified">공식 공고 확인</span>;
  if (status === 'link') return <span className="badge sample">안내처 연결 · 내용 미확인</span>;
  return <span className="badge pending" title="언론 보도로 확인했습니다. 신청 전 기관 원문 공고와 대조하세요">언론 보도 확인 · 원문 대조 필요</span>;
}
