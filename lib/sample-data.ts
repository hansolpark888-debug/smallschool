// 자동 생성: 시제품 data.js 에서 옮김. 학교는 모두 가상 예시, 정책은 실제(확인일 2026-11-30).
// Supabase 연결 전 데모 모드와 seed SQL 생성에 씁니다.
import type { School, Policy } from "./types";

export const REGION_NAME = "전남광주통합특별시";
export { TAG_GROUPS, TAGS } from './tags.ts';
export const REGIONS: Record<string, string[]> = {
  "광주권": [
    "동구",
    "서구",
    "남구",
    "북구",
    "광산구"
  ],
  "전남권": [
    "목포시",
    "여수시",
    "순천시",
    "나주시",
    "광양시",
    "담양군",
    "곡성군",
    "구례군",
    "고흥군",
    "보성군",
    "화순군",
    "장흥군",
    "강진군",
    "해남군",
    "영암군",
    "무안군",
    "함평군",
    "영광군",
    "장성군",
    "완도군",
    "진도군",
    "신안군"
  ]
};
export const SCHOOL_TYPES = ["도심 소규모","농산어촌","도서(섬)"];
export const SYNC_INFO = {
  "schedule": "매년 3월·9월 (학교알리미 공시 반영 후)",
  "last_demo_run": "2026-09-15",
  "next": "2027-03-15"
};

export const SAMPLE_SCHOOLS: School[] = [
  {
    "id": "garam",
    "name": "가람초등학교",
    "region_sido": "광주권",
    "region_sigungu": "동구",
    "type": "도심 소규모",
    "lat": 35.146,
    "lng": 126.923,
    "website": null,
    "official_phone": "000-0000-0101",
    "total_students": 58,
    "total_classes": 6,
    "grades": [
      {
        "grade": 1,
        "students": 9
      },
      {
        "grade": 2,
        "students": 8
      },
      {
        "grade": 3,
        "students": 11
      },
      {
        "grade": 4,
        "students": 10
      },
      {
        "grade": 5,
        "students": 9
      },
      {
        "grade": 6,
        "students": 11
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "미술·공예",
      "숲·생태",
      "소인수학급",
      "돌봄"
    ],
    "intro": "도심 한가운데 있는 작은 학교라는 설정의 가상 예시입니다. 인근 문화시설과 연계한 예술 수업, 학교 숲 가꾸기 활동을 운영한다고 가정했습니다.",
    "care": "초등돌봄교실 1실(가정)",
    "transport": "시내버스 정류장 도보 5분(가정). 통학버스 없음.",
    "consultation": "교무실로 전화해 방문 일정을 잡는 방식(가정).",
    "housing_note": null,
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "도심 속 숲과 예술이 있는 학교",
    "programs": [
      {
        "title": "동네 미술관 수업",
        "desc": "인근 문화시설과 함께하는 학년별 감상·창작 수업(가정)"
      },
      {
        "title": "학교 숲 가꾸기",
        "desc": "학급별 텃밭과 숲 관찰 일지(가정)"
      }
    ],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "garam"
  },
  {
    "id": "haeoreum",
    "name": "해오름초등학교",
    "region_sido": "광주권",
    "region_sigungu": "남구",
    "type": "도심 소규모",
    "lat": 35.12,
    "lng": 126.895,
    "website": null,
    "official_phone": "000-0000-0102",
    "total_students": 96,
    "total_classes": 6,
    "grades": [
      {
        "grade": 1,
        "students": 14
      },
      {
        "grade": 2,
        "students": 15
      },
      {
        "grade": 3,
        "students": 17
      },
      {
        "grade": 4,
        "students": 16
      },
      {
        "grade": 5,
        "students": 18
      },
      {
        "grade": 6,
        "students": 16
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "미술·공예",
      "코딩·로봇",
      "돌봄"
    ],
    "intro": "마을 역사 탐방과 디지털 기록 수업을 한다는 설정의 가상 예시입니다.",
    "care": "돌봄교실 2실(가정)",
    "transport": "도시철도역 도보 10분(가정).",
    "consultation": "학교 홈페이지 공지 후 전화 상담(가정).",
    "housing_note": null,
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "",
    "programs": [],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "haeoreum"
  },
  {
    "id": "dalmaru",
    "name": "달마루초등학교",
    "region_sido": "광주권",
    "region_sigungu": "광산구",
    "type": "농산어촌",
    "lat": 35.18,
    "lng": 126.76,
    "website": null,
    "official_phone": "000-0000-0103",
    "total_students": 41,
    "total_classes": 6,
    "grades": [
      {
        "grade": 1,
        "students": 6
      },
      {
        "grade": 2,
        "students": 7
      },
      {
        "grade": 3,
        "students": 8
      },
      {
        "grade": 4,
        "students": 6
      },
      {
        "grade": 5,
        "students": 7
      },
      {
        "grade": 6,
        "students": 7
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "코딩·로봇",
      "숲·생태",
      "소인수학급",
      "통학지원"
    ],
    "intro": "광주 외곽 농촌 지역의 작은 학교라는 설정의 가상 예시입니다. 코딩 동아리와 논 생태 수업을 가정했습니다.",
    "care": "늘봄 프로그램(가정)",
    "transport": "시내 통학버스(가정).",
    "consultation": "교무실 전화 상담(가정).",
    "housing_note": null,
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "",
    "programs": [],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "dalmaru"
  },
  {
    "id": "solbaram",
    "name": "솔바람초등학교",
    "region_sido": "전남권",
    "region_sigungu": "담양군",
    "type": "농산어촌",
    "lat": 35.321,
    "lng": 126.988,
    "website": null,
    "official_phone": "000-0000-0104",
    "total_students": 34,
    "total_classes": 6,
    "grades": [
      {
        "grade": 1,
        "students": 5
      },
      {
        "grade": 2,
        "students": 6
      },
      {
        "grade": 3,
        "students": 4
      },
      {
        "grade": 4,
        "students": 7
      },
      {
        "grade": 5,
        "students": 6
      },
      {
        "grade": 6,
        "students": 6
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "숲·생태",
      "소인수학급",
      "기초학력·맞춤",
      "통학지원",
      "농산어촌유학"
    ],
    "intro": "대나무숲과 논을 학습 공간으로 쓰는 농촌 학교라는 설정의 가상 예시입니다. 계절별 텃밭 수업과 학년 통합 프로젝트를 가정했습니다.",
    "care": "저녁돌봄(가정)",
    "transport": "면 지역 순회 통학버스(가정).",
    "consultation": "평일 오후 전화 상담 후 방문(가정).",
    "housing_note": null,
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "대숲에서 배우는 아이들",
    "programs": [
      {
        "title": "사계절 텃밭",
        "desc": "학년 통합 텃밭 프로젝트(가정)"
      }
    ],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "solbaram"
  },
  {
    "id": "byeolteo",
    "name": "별터초등학교",
    "region_sido": "전남권",
    "region_sigungu": "곡성군",
    "type": "농산어촌",
    "lat": 35.282,
    "lng": 127.292,
    "website": null,
    "official_phone": "000-0000-0105",
    "total_students": 29,
    "total_classes": 6,
    "grades": [
      {
        "grade": 1,
        "students": 4
      },
      {
        "grade": 2,
        "students": 5
      },
      {
        "grade": 3,
        "students": 5
      },
      {
        "grade": 4,
        "students": 5
      },
      {
        "grade": 5,
        "students": 4
      },
      {
        "grade": 6,
        "students": 6
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "숲·생태",
      "미술·공예",
      "소인수학급",
      "농산어촌유학"
    ],
    "intro": "천문 관측 동아리와 마을 음악회를 운영한다는 설정의 가상 예시입니다.",
    "care": "방과후 프로그램(가정)",
    "transport": "읍내 통학버스(가정).",
    "consultation": "교무실 전화 상담(가정).",
    "housing_note": null,
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "",
    "programs": [],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "byeolteo"
  },
  {
    "id": "sanuldeul",
    "name": "산울들초등학교",
    "region_sido": "전남권",
    "region_sigungu": "구례군",
    "type": "농산어촌",
    "lat": 35.202,
    "lng": 127.462,
    "website": null,
    "official_phone": "000-0000-0106",
    "total_students": 22,
    "total_classes": 6,
    "grades": [
      {
        "grade": 1,
        "students": 3
      },
      {
        "grade": 2,
        "students": 4
      },
      {
        "grade": 3,
        "students": 4
      },
      {
        "grade": 4,
        "students": 3
      },
      {
        "grade": 5,
        "students": 4
      },
      {
        "grade": 6,
        "students": 4
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "숲·생태",
      "소인수학급",
      "주거지원",
      "기초학력·맞춤",
      "농산어촌유학"
    ],
    "intro": "지리산 자락의 숲 체험 수업을 운영한다는 설정의 가상 예시입니다.",
    "care": "돌봄교실 1실(가정)",
    "transport": "통학버스(가정).",
    "consultation": "전화 상담 후 방문(가정).",
    "housing_note": "가족체류형 유학 주거는 군·마을 제공 여부를 군청과 교육지원청에 확인해야 합니다.",
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "",
    "programs": [],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "sanuldeul"
  },
  {
    "id": "neulpureun",
    "name": "늘푸른초등학교",
    "region_sido": "전남권",
    "region_sigungu": "함평군",
    "type": "농산어촌",
    "lat": 35.1,
    "lng": 126.56,
    "website": null,
    "official_phone": "000-0000-0107",
    "total_students": 18,
    "total_classes": 4,
    "grades": [
      {
        "grade": 1,
        "students": 2
      },
      {
        "grade": 2,
        "students": 4
      },
      {
        "grade": 3,
        "students": 3
      },
      {
        "grade": 4,
        "students": 3
      },
      {
        "grade": 5,
        "students": 3
      },
      {
        "grade": 6,
        "students": 3
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "코딩·로봇",
      "소인수학급",
      "기초학력·맞춤",
      "통학지원",
      "농산어촌유학"
    ],
    "intro": "원격 협력수업으로 다른 지역 학교와 함께 배우는 학교라는 설정의 가상 예시입니다.",
    "care": "돌봄교실 1실(가정)",
    "transport": "마을 순회 통학차량(가정).",
    "consultation": "전화 상담(가정).",
    "housing_note": null,
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "",
    "programs": [],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "neulpureun"
  },
  {
    "id": "baramgyeol",
    "name": "바람결초등학교",
    "region_sido": "전남권",
    "region_sigungu": "무안군",
    "type": "농산어촌",
    "lat": 34.96,
    "lng": 126.44,
    "website": null,
    "official_phone": "000-0000-0108",
    "total_students": 37,
    "total_classes": 6,
    "grades": [
      {
        "grade": 1,
        "students": 5
      },
      {
        "grade": 2,
        "students": 7
      },
      {
        "grade": 3,
        "students": 6
      },
      {
        "grade": 4,
        "students": 6
      },
      {
        "grade": 5,
        "students": 7
      },
      {
        "grade": 6,
        "students": 6
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "숲·생태",
      "기초학력·맞춤",
      "돌봄"
    ],
    "intro": "갯벌과 황토밭을 오가는 생태 수업을 한다는 설정의 가상 예시입니다.",
    "care": "늘봄 프로그램(가정)",
    "transport": "읍내 통학버스(가정).",
    "consultation": "교무실 전화 상담(가정).",
    "housing_note": null,
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "",
    "programs": [],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "baramgyeol"
  },
  {
    "id": "mulbit",
    "name": "물빛초등학교",
    "region_sido": "전남권",
    "region_sigungu": "신안군",
    "type": "도서(섬)",
    "lat": 34.85,
    "lng": 126.15,
    "website": null,
    "official_phone": "000-0000-0109",
    "total_students": 12,
    "total_classes": 3,
    "grades": [
      {
        "grade": 1,
        "students": 2
      },
      {
        "grade": 2,
        "students": 1
      },
      {
        "grade": 3,
        "students": 3
      },
      {
        "grade": 4,
        "students": 2
      },
      {
        "grade": 5,
        "students": 2
      },
      {
        "grade": 6,
        "students": 2
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "숲·생태",
      "소인수학급",
      "기초학력·맞춤",
      "주거지원"
    ],
    "intro": "갯벌과 바다를 배움터로 삼는 섬 학교라는 설정의 가상 예시입니다. 복식학급 운영을 가정했습니다.",
    "care": "방과후 개별 학습 지원(가정)",
    "transport": "섬 내 도보·마을버스 통학(가정). 배편 일정 확인 필요.",
    "consultation": "전화 상담(가정). 방문은 배편 일정에 맞춰 협의.",
    "housing_note": "주거 지원 여부는 군청 공식 안내를 확인해야 합니다.",
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "",
    "programs": [],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "mulbit"
  },
  {
    "id": "neoul",
    "name": "너울초등학교",
    "region_sido": "전남권",
    "region_sigungu": "완도군",
    "type": "도서(섬)",
    "lat": 34.33,
    "lng": 126.74,
    "website": null,
    "official_phone": "000-0000-0110",
    "total_students": 15,
    "total_classes": 4,
    "grades": [
      {
        "grade": 1,
        "students": 3
      },
      {
        "grade": 2,
        "students": 2
      },
      {
        "grade": 3,
        "students": 2
      },
      {
        "grade": 4,
        "students": 3
      },
      {
        "grade": 5,
        "students": 3
      },
      {
        "grade": 6,
        "students": 2
      }
    ],
    "data_as_of": "2026-04-01",
    "stats_source": "학교알리미 공시 자동 반영(데모 값)",
    "synced_at": "2026-09-15",
    "tags": [
      "숲·생태",
      "소인수학급",
      "미술·공예"
    ],
    "intro": "바다 생물 탐구와 섬 마을 기록 영상 수업을 한다는 설정의 가상 예시입니다.",
    "care": "방과후 프로그램(가정)",
    "transport": "섬 내 통학차량(가정).",
    "consultation": "전화 상담(가정).",
    "housing_note": null,
    "catchment": "학구와 전입 요건은 관할 교육지원청 확인이 필요합니다.",
    "slogan": "",
    "programs": [],
    "last_checked": "2026-11-30",
    "verification_status": "sample",
    "source": "가상 예시 데이터",
    "slug": "neoul"
  }
];

export const POLICIES: Policy[] = [
  {
    "id": "integration",
    "category": "학구·전학",
    "area": "전역",
    "sigungu": null,
    "title": "전남광주통합특별시·통합교육청 출범과 학구",
    "agency": "전남광주통합특별시교육청",
    "target": "전남광주 지역으로 전학·이사를 생각하는 모든 가정",
    "summary": "2026년 7월 1일 광주시교육청과 전남교육청이 전남광주통합특별시교육청으로 합쳐졌습니다. 출범 전 보도에 따르면 기존 학구·학군 체계를 유지하는 것을 원칙으로 삼았고, 학교 선택권 확대는 장기 검토 과제로만 언급됐습니다.",
    "details": [
      "초등학교 전학은 일반적으로 실제 거주지(주소)를 기준으로 학교가 정해집니다(초·중등교육법 시행령 제21조).",
      "공동통학구·작은학교 전입 특례 등 학교별 예외는 관할 교육지원청에 확인해야 합니다.",
      "통합 직후 나이스 등 행정 시스템은 당분간 따로 운영되고 2028년까지 통합 예정이라고 보도됐습니다."
    ],
    "caution": "통합 이후 학구 조정은 확정 발표가 아니라 검토 단계로 보도됐습니다. 이사 전 반드시 교육지원청에 배정 학교를 확인하세요.",
    "year": "2026",
    "status": "press",
    "sources": [
      {
        "title": "행정통합에 전남광주통합특별시교육청 출범",
        "publisher": "머니투데이",
        "date": "2026-06-30",
        "url": "https://www.mt.co.kr/policy/2026/06/30/2026063009443162227"
      },
      {
        "title": "'40년 만의 전남광주통합교육청 출범' 어떻게 달라지나",
        "publisher": "아시아경제",
        "date": "2026-06-10",
        "url": "https://view.asiae.co.kr/article/2026061015281737320"
      }
    ]
  },
  {
    "id": "rural-study",
    "category": "농산어촌유학",
    "area": "전남권",
    "sigungu": null,
    "title": "전남 농산어촌유학 (가족체류형·농가홈스테이형)",
    "agency": "전남교육청(현 전남광주통합특별시교육청)·시군",
    "target": "전남광주통합특별시 밖에 사는 초·중학생과 가족",
    "summary": "도시 학생이 전남권 작은학교로 6개월 이상 옮겨 다니는 제도입니다. 2026학년도 지침 기준으로 교육청이 매달 체류비를 지원하고, 시·군이 따로 더 지원하는 곳이 있습니다.",
    "details": [
      "가족체류형: 초1~중3. 학생과 부모 중 최소 1명이 함께 전남으로 주소를 옮깁니다. 월 30만원(학생 1명), 40만원(2명), 50만원(3명 이상).",
      "농가홈스테이형: 초4~중3. 학생이 학교 근처 농가에서 생활하며 농가 부모의 동거인으로 전입합니다. 학생 1명당 월 30만원.",
      "공통 조건: 최소 6개월 참여, 학생 상해보험 또는 실손보험 가입, 참여 기간 동안 전남 주소 유지, 학기 중 유형·숙소 변경 불가.",
      "가족체류형 주거는 마을·지자체가 제공하는 경우가 있으며 전기·수도·가스·난방비는 가족이 냅니다.",
      "시·군 추가 지원은 지역마다 다릅니다(아래 시·군 항목 참고)."
    ],
    "caution": "금액과 조건은 2026학년도 기준 보도입니다. 2027학년도 지침은 교육청 공고로 다시 확인하세요.",
    "year": "2026학년도",
    "status": "press",
    "sources": [
      {
        "title": "전남 농산어촌유학, 가족 이주형과 농가 홈스테이 차이",
        "publisher": "비건뉴스",
        "date": "2026-11-20",
        "url": "https://www.vegannews.co.kr/news/article.html?no=408191"
      }
    ]
  },
  {
    "id": "rural-ordinance",
    "category": "농산어촌유학",
    "area": "전역",
    "sigungu": null,
    "title": "농산어촌유학 활성화 조례 (대상: 통합특별시 밖 학생)",
    "agency": "전남광주통합특별시의회",
    "target": "광주권 가정, 그리고 유학을 생각하는 외지 가정",
    "summary": "2026년 10월 23일 「전남광주통합특별시교육청 농산어촌유학 활성화 조례안」이 본회의를 통과했습니다. 유학 대상을 통합특별시 밖의 학생으로 정했고, 이미 참여 중인 광주 학생 73명은 경과조치로 계속 지원받습니다.",
    "details": [
      "조례 내용(보도): 활성화 계획 수립, 유학생 교육 지원과 재정 지원 근거, 연구학교 지정, 시설비 지원.",
      "2026학년도 2학기 유학생은 426명이며 서울 124명, 경기 121명으로 수도권이 57.5%라고 보도됐습니다."
    ],
    "caution": "보도 내용으로 보면 광주권 학생은 앞으로 새로 유학 대상이 되기 어렵습니다. 광주 가정은 교육청에 신규 참여 가능 여부를 확인하세요.",
    "year": "2026",
    "status": "press",
    "sources": [
      {
        "title": "농산어촌유학 대상 변경…광주 73명 지원은 유지",
        "publisher": "전남일보",
        "date": "2026-10-28",
        "url": "https://www.jnilbo.com/news/articleView.html?idxno=90000077486"
      },
      {
        "title": "박준엽 의원 \"농산어촌유학, 전남광주 공교육과 지역 살리는 핵심 동력\"",
        "publisher": "한국탑뉴스",
        "date": "2026-10-26",
        "url": "https://www.koreatopnews.net/news/article.html?no=429212"
      }
    ]
  },
  {
    "id": "seoul-rural",
    "category": "농산어촌유학",
    "area": "전남권",
    "sigungu": null,
    "title": "서울 학생 농촌유학 2027학년도 1학기 모집",
    "agency": "서울시교육청·지역 교육청·지자체 공동",
    "target": "서울 소재 공립초 1~6학년, 공·사립중 1~2학년",
    "summary": "서울시교육청이 2027학년도 1학기 농촌유학 참가자를 2026년 11월 26일부터 12월 2일까지 모집합니다. 유학 지역에 전남광주통합특별시가 포함됩니다.",
    "details": [
      "가족체류형(전 학년): 월 30만원(1명), 40만원(2명), 50만원(3명), 60만원(4명 이상).",
      "유학센터형·홈스테이형(초4~중2): 1인당 월 30만원, 농촌 지역 교육청 지원금은 별도.",
      "일정: 12월 2일까지 재학 학교에 신청, 12월 8일 임시 배정, 12월 9~15일 현지 방문, 12월 22일 최종 확정, 2027년 3월 시작."
    ],
    "caution": "지원 금액은 예산 심의 결과에 따라 달라질 수 있다고 안내됐습니다.",
    "year": "2027학년도 1학기",
    "status": "press",
    "sources": [
      {
        "title": "내년 농촌유학 참가자 모집 시작",
        "publisher": "파이낸셜뉴스",
        "date": "2026-11-24",
        "url": "https://www.fnnews.com/news/202611241029091249"
      }
    ]
  },
  {
    "id": "gurye",
    "category": "농산어촌유학",
    "area": "전남권",
    "sigungu": "구례군",
    "title": "구례 농산어촌유학 (2027 예비 가정 모집캠프)",
    "agency": "구례교육지원청",
    "target": "2027년 구례 유학을 준비하는 가정",
    "summary": "구례는 전남광주 유학생 426명 가운데 약 110명이 있는 지역으로 보도됐습니다. 2026년 10월 23~24일 2027년 예비 참여 가정 캠프를 열었고 115가구가 신청해 24가구 87명이 선발됐습니다.",
    "details": [
      "유학 운영 학교(보도): 문척초, 간문초, 토지초, 청천초, 광의초, 원촌초, 중동초.",
      "캠프 이후 추가 모집 여부와 지원 금액은 보도에 없습니다."
    ],
    "caution": "세부 지원 내용은 구례교육지원청에 문의하세요.",
    "year": "2026~2027",
    "status": "press",
    "sources": [
      {
        "title": "'자연으로 가는 길 구례' 농산어촌유학생 모집캠프 운영",
        "publisher": "중부뉴스통신",
        "date": "2026-10-26",
        "url": "https://www.jungbunews.com/news/articleView.html?idxno=2775245"
      }
    ]
  },
  {
    "id": "hampyeong",
    "category": "농산어촌유학",
    "area": "전남권",
    "sigungu": "함평군",
    "title": "함평군 농산어촌유학 가구 추가 지원",
    "agency": "함평군",
    "target": "전남 농산어촌유학으로 함평 학교에 선발된 가구",
    "summary": "함평군은 2025학년도 2학기 유학 선발 가구에 교육청 지원과 별도로 월 20만원의 유학경비를 지원한다고 밝혔습니다. 가족체류형 임대주택 10동(엄다면 4동, 해보면 6동)도 짓고 있다고 보도됐습니다.",
    "details": [
      "근거: 함평군 농촌유학 지원에 관한 조례(2023년 11월 제정)."
    ],
    "caution": "2025학년도 기준입니다. 2026·2027학년도 지속 여부와 금액은 함평군에 확인하세요.",
    "year": "2025학년도 2학기",
    "status": "press",
    "sources": [
      {
        "title": "\"농촌유학 오세요!\" 함평군, 농산어촌 유학 가구 월 20만원 지원",
        "publisher": "뉴스로",
        "date": "2025-05-15",
        "url": "https://www.newsro.kr/articles/956400"
      }
    ]
  },
  {
    "id": "muan",
    "category": "전입·정주",
    "area": "전남권",
    "sigungu": "무안군",
    "title": "무안군 2026 전입지원 안내서",
    "agency": "무안군",
    "target": "무안군으로 전입하는 주민",
    "summary": "무안군은 11개 분야 63개 지원사업을 모은 「2026 전입지원 안내서」를 냈습니다.",
    "details": [
      "일반 전입자: 세대원 1명당 3만원 상당 상품권.",
      "대학생 전입자: 학기당 10만원, 최대 80만원.",
      "그 밖에 초·중·고 입학축하금, 졸업앨범비, 청년 주거비, 귀농인 정착 지원, 농가주택 수리비 등이 안내서에 실렸습니다(금액은 보도에 없음)."
    ],
    "caution": "세부 대상과 신청 방법은 무안군 홈페이지와 담당 부서에서 확인하세요.",
    "year": "2026",
    "status": "press",
    "sources": [
      {
        "title": "무안군, '2026 전입지원 안내서' 발간",
        "publisher": "아주경제",
        "date": "2026-05-11",
        "url": "https://www.ajunews.com/view/20260511153316347"
      }
    ]
  },
  {
    "id": "gwangju-entry",
    "category": "교육비",
    "area": "광주권",
    "sigungu": null,
    "title": "광주 초·중·고 신입생 입학준비금",
    "agency": "광주시교육청(현 전남광주통합특별시교육청)",
    "target": "광주 초·중·고 신입생 (전학생 대상 아님)",
    "summary": "2026학년도에 광주 초등학교 신입생 10만원, 중·고등학교 신입생 30만원을 3월에 지급했습니다. 2022년부터 이어진 사업입니다.",
    "details": [
      "교복·체육복·도서 등 입학 준비 비용 용도. 가정통신문 안내 후 계좌로 지급."
    ],
    "caution": "통합 전 광주시교육청 기준입니다. 2027학년도 지속 여부와 전남권 적용 여부는 확인이 필요합니다.",
    "year": "2026학년도",
    "status": "press",
    "sources": [
      {
        "title": "광주시교육청, 초·중·고 신입생 입학준비금 지원",
        "publisher": "뉴스핌",
        "date": "2026-02-19",
        "url": "https://www.newspim.com/news/view/20260219000539"
      }
    ]
  },
  {
    "id": "return-farm",
    "category": "전입·정주",
    "area": "전남권",
    "sigungu": null,
    "title": "귀농·귀촌 주거·정착 지원 문의처",
    "agency": "귀농산어촌종합지원센터",
    "target": "농산어촌으로 이사를 생각하는 가정",
    "summary": "귀농·귀촌 주거와 정착 지원 사업은 시·군마다 다릅니다. 통합 지원센터 누리집에서 시·군별 사업을 찾을 수 있습니다.",
    "details": [],
    "caution": "이 서비스는 센터의 세부 사업 내용을 아직 확인하지 못했습니다. 링크로만 안내합니다.",
    "year": "-",
    "status": "link",
    "sources": [
      {
        "title": "귀농산어촌종합지원센터",
        "publisher": "전남광주통합특별시",
        "date": "",
        "url": "https://jnfarm.jeonnam.go.kr/"
      }
    ]
  }
];
