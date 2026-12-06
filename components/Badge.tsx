import type { School } from '@/lib/types';

export function SchoolBadge({ s }: { s: Pick<School, 'verification_status'> }) {
  switch (s.verification_status) {
    case 'sample': return <span className="badge sample" title="화면 시연용으로 만든 가상의 학교입니다">가상 예시</span>;
    case 'school_submitted': return <span className="badge submitted" title="학교 담당자가 제출하고 관리자가 승인한 정보입니다">학교 제출 · 관리자 승인</span>;
    case 'verified_public': return <span className="badge verified" title="학교알리미 공시 자료로 확인한 실제 학교입니다">실제 학교 · 공시 자료</span>;
    default: return null;
  }
}
export function PolicyBadge({ status }: { status: string }) {
  if (status === 'official') return <span className="badge verified">공식 공고 확인</span>;
  if (status === 'link') return <span className="badge sample">안내처 연결 · 내용 미확인</span>;
  return <span className="badge pending" title="언론 보도로 확인했습니다. 신청 전 기관 원문 공고와 대조하세요">언론 보도 확인 · 원문 대조 필요</span>;
}
