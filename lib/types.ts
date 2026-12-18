export type VerificationStatus = 'sample' | 'school_submitted' | 'admin_approved' | 'verified_public';

export interface GradeStat { grade: number; students: number | null }
export interface Program { title: string; desc: string }
export interface StatOverride<T = unknown> { public: T; school: T }

export interface School {
  id: string;            // DB uuid 또는 데모 id
  public_id?: string;    // 앱 안 기본 자료의 학교 번호(학구 그림 등에 씀). 데이터베이스 연결 시 id 는 DB uuid
  slug: string;          // 공유 주소 /schools/<slug>
  name: string;
  region_sido: string;   // 시도: 광주권 | 전남권 | 서울 | 부산 … | 제주 (lib/regions.ts)
  region_sigungu: string;
  type: string;
  lat: number | null;
  lng: number | null;
  website: string | null;
  official_phone: string | null;
  total_students: number | null;
  total_classes: number | null;
  grades: GradeStat[];
  data_as_of: string | null;
  stats_source?: string | null;
  synced_at?: string | null;
  tags: string[];
  intro: string | null;
  care: string | null;
  transport: string | null;
  consultation: string | null;
  housing_note?: string | null;
  catchment: string | null;
  catchment_source?: string; // 학구 정보 출처(공공데이터 기준일)
  school_note?: string; // 학교가 알려 준 짧은 안내(예: 학급 개설 예정)
  catchment_basis?: { office: string; title: string; date: string; url: string }; // 근거 통학구역 고시
  schoolzone_url?: string; // 학구도 안내서비스의 이 학교 화면 주소
  slogan?: string | null;
  programs?: Program[];
  last_checked: string | null;
  verification_status: VerificationStatus;
  source: string;
  overrides?: Partial<Record<'total_students' | 'total_classes' | 'grades', StatOverride>>;
  school_edited_at?: string | null;
  address?: string | null;   // 학교알리미 학교기본정보 도로명 주소
  office?: string | null;    // 관할 교육지원청 (전국판 기본 자료)
  teachers?: number | null;  // 학교알리미 공시 교사 수
  tag_basis?: Record<string, string>;   // 분야별 근거 (공시 값 또는 홈페이지 자동 분석 초안)
  facts?: { label: string; value: string; source: string }[];  // 공시 숫자 사실
  support_note?: string; // 농산어촌유학 생활공간·주거지원 요약(교육청 명단·보도)
  activities?: string[]; // 홈페이지에서 찾은 활동 낱말(승마·요트·오케스트라 등)
  intro_title?: string; // 소개글 한 줄 제목
  intro_source?: string; // 소개글 근거 설명
  special_programs?: { title: string; detail?: string; url: string; kind: 'image' | 'html' | 'school' }[]; // 홈페이지 특색교육(자동 추출) · 'school'=학교 제공
  auto_highlights?: { text: string; url: string }[];           // 홈페이지에서 자동 추출한 특색 문장
  homepage_collected_at?: string | null;
  image_checked_on?: string | null;
  youtube_id?: string | null;      // 대표 홍보영상(유튜브 영상 ID)
  youtube_title?: string | null;
  promotion_until?: string | null; // 선한 광고 종료 시각
  last_verified_at?: string | null;
  next_middle?: string; // 목록용: 졸업하면 이어지는 작은 중학교 이름(lib/lite.ts)
  level?: 'middle'; // 학교급: 없으면 초등학교, 'middle' = 중학교(2026-12-18 추가, data/middle/middle-schools.json)
  special_add?: string; // '특별 추가' 학교: 전교생 60명 기준 밖이지만 특별히 소개(이유 한 줄). 통계·학교 수에서는 뺌
}

export interface PolicySource { title: string; publisher: string; date: string; url: string }
export interface Policy {
  id: string;
  category: '농산어촌유학' | '전입·정주' | '교육비' | '학구·전학' | string;
  area: '전역' | '광주권' | '전남권' | string;
  sigungu: string | null;
  title: string;
  agency: string;
  target: string;
  summary: string;
  details: string[];
  caution: string;
  year: string;
  status: 'press' | 'official' | 'link';
  sources: PolicySource[];
  checked_at?: string;
  /** 쉬운 한 줄 제목 */
  short?: string;
  /** 쉬운 대상 설명 */
  who?: string;
  /** 키워드 (금액·혜택·조건) */
  tags?: string[];
  /** 신청 시기 한 줄 */
  when?: string;
  /** 종류: money 돈 / house 집 / school 전학·통학 / care 교육·돌봄 / info 안내 */
  kind?: 'money' | 'house' | 'school' | 'care' | 'info';
  /** 해당 학교 id → 메모 (공식 명단 등에서 맞춘 학교. 앱 자료의 60명 이하 학교만) */
  schools?: Record<string, string>;
  /** 학교 명단·대상 시군 설명. complete=true 면 같은 지역의 명단 밖 학교는 '대상 아님' */
  school_list?: { label: string; complete: boolean; kind?: 'sigungu' };
  /** 시·군 단위 대상 지역 ('시도키|시군구') */
  sigungu_list?: string[];
}

/** 학교 등록·고치기 양식 값 (school_submissions.payload) */
export interface SchoolPayload {
  name: string;
  region_sido: string;
  region_sigungu: string;
  type: string;
  official_phone: string;
  website: string;
  total_students: number | null;
  total_classes: number | null;
  data_as_of: string;
  grades: (number | null)[];
  tags: string[];
  intro: string;
  slogan: string;
  programs: Program[];
  care: string;
  transport: string;
  catchment: string;
  consultation: string;
  submitter_role: string;
  youtube_url?: string;   // 학교 대표 홍보영상(유튜브 주소만, 파일 업로드 없음)
  youtube_title?: string;
  curriculum_meta?: { filename: string; analyzed_at: string; method: 'ai' | 'keyword'; path?: string | null; pages?: string | null; text?: string | null } | null; // path: 비공개 보관함(curriculum)의 발췌본 PDF, pages: '고른 쪽 / 전체 쪽', text: 고른 쪽 글자(개인 연락처 줄 뺌)
}

export interface Submission {
  id: string;
  kind: 'new' | 'edit';
  target_school_id: string | null;
  status: 'pending' | 'needs_changes' | 'approved' | 'rejected';
  review_note: string | null;
  payload: SchoolPayload;
  created_at: string;
  updated_at: string;
}

/** 교육과정 분석 결과 (AI·단어 분석 공통 형식) */
export interface CurriculumAnalysis {
  method: 'ai' | 'keyword';
  method_note: string;
  tags: { tag: string; evidence: string[]; score?: number; suggested: boolean }[];
  programs: { title: string; desc: string; evidence?: string }[];
  intro_draft: string;
  intro_changes?: string[]; // AI 다듬기: 기존 글에서 무엇을 바꿨는지(근거 쪽수)
  slogan_candidates: string[];
  care: string | null;
  transport: string | null;
  cautions: string[];
}

/** 학교 홈페이지 공개 페이지에서 자동으로 만든 소개 초안 (school_auto_drafts) */
export interface AutoDraft {
  school_id: string;
  status: 'draft' | 'published' | 'hidden';
  method: 'ai' | 'keyword';
  analysis: CurriculumAnalysis;
  sources: { url: string; title: string; fetched_at: string }[];
  attachments: { url: string; label: string }[];
  collected_at: string;
  demo?: boolean;
}
