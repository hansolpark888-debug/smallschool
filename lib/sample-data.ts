// 자동 생성: 시제품 data.js 에서 옮김. 학교는 모두 가상 예시, 정책은 실제(확인일 2026-11-30).
// Supabase 연결 전 데모 모드와 seed SQL 생성에 씁니다.
import type { School } from "./types";

export const REGION_NAME = "전남광주통합특별시";
export { TAG_GROUPS, TAGS } from './tags.ts';
// 지역 목록은 전국판(lib/regions.ts)으로 옮김 (2026-12-06)
export { REGIONS } from './regions';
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

// 지원 정책은 data/policies.json 으로 옮김 (전국 조사, scripts/build-policies.py)
