# 작은학교 이음 v0.3 (정식 버전 뼈대: Next.js + Supabase)

전남광주통합특별시의 작은학교와 학부모를 잇는 모바일 우선 웹앱입니다. v0.2 시제품(`ieum-app/`)의 화면을 그대로 옮기고, 실제 운영에 필요한 **로그인 · 데이터베이스 저장 · 관리자 승인 · 교육과정 AI 요약 · 공개자료 연 2회 자동 반영**을 붙였습니다.

> 아무 설정 없이 열면 **데모 모드**입니다. 가상 학교 10곳과 실제 지원정책 9건을 보여 주고, 로그인과 저장은 꺼져 있습니다. 아래 안내대로 Supabase를 연결하면 실제로 저장됩니다.

---

## 1. 낯선 이름 네 가지

| 이름 | 쉬운 설명 | 비용 |
|---|---|---|
| **GitHub** | 코드를 보관하는 온라인 보관함. 공개자료 자동 반영(연 2회)도 여기서 돌아갑니다. | 무료 |
| **Supabase** | 온라인 데이터베이스와 로그인 기능. 학교 정보·제출 내용·관리자 권한이 여기 저장됩니다. | 무료 단계로 시작 가능 |
| **Vercel** | 이 코드를 인터넷 주소(예: `ieum.vercel.app`)로 띄워 주는 곳. GitHub와 연결하면 코드가 바뀔 때마다 자동으로 다시 올립니다. | 무료 단계로 시작 가능 |
| **Next.js** | 이 앱을 만든 틀(프로그램 종류). 직접 다룰 일은 없습니다. | — |

선생님이 직접 하실 일은 **계정 만들기 · 키 복사해 붙여 넣기 · SQL 붙여 넣고 실행**뿐입니다. 코드는 고치지 않으셔도 됩니다.

---

## 2. 기능과 상태

| 기능 | 상태 |
|---|---|
| 학교 찾기(권역·시군구·유형·학생 수·교육 분야), 학교 상세, 학교별 공유 주소 `/schools/<이름>` | 작동 |
| 전학·정주 지원정책 9건(출처·확인일·확인 수준), 학교 상세 ↔ 그 지역 정책 연결 | 작동 (정책은 언론 보도 확인 수준, 원문 공고 대조 필요) |
| 관심학교 · 나란히 보기 · 나의 조건 | 작동 (휴대폰 브라우저에만 저장, 서버로 안 보냄) |
| 이메일 로그인(비밀번호 없이 메일 링크) | Supabase 연결 시 작동 |
| 학교 등록 · 정보 고치기 → 관리자 승인/수정 요청/반려 → 공개 | Supabase 연결 시 작동. 권한 규칙은 로컬 PostgreSQL로 시험 통과 |
| 학교가 고친 학생 수 등은 "학교 수정"으로, 공개자료 값과 함께 표시 | 작동 |
| 교육과정 파일(PDF·DOCX·TXT) → **AI 요약**(Claude) → 분야·근거 문장·대표 프로그램·소개 초안 제안 → 학교가 고쳐서 제출 | AI 키를 넣으면 작동. **실제 AI 호출은 아직 시험 전**(키가 없어서). 키가 없으면 단어 분석으로 자동 대체 |
| **학교 홈페이지 → 소개 기본값 자동 작성**: 관리자가 버튼을 누르면 학교 홈페이지의 공개 페이지(학교소개·특색교육·교육활동)를 읽어 초안을 만들고, 확인 후 공개 → 학교가 직접 고친 적 없는 학교에만 "자동 작성 초안" 표시·출처·수집일과 함께 보임. 학교는 양식에서 초안을 불러와 고칠 수 있음 | 수집기는 가상 홈페이지로 시험 완료. **실제 학교 홈페이지 접속은 미검증**(작업 환경에서 교육청 사이트 접속이 막힘). 데모 모드에서는 가상 예시 페이지로만 체험 |
| 공개자료 연 2회 자동 반영(나이스 + 학교알리미 학생 수 CSV) → Supabase | 스크립트·시험 완료. **나이스 실제 호출은 미검증**(작업 환경에서 접속이 막힘) |
| 지도 | 데모 위치도(실제 지도 아님) |
| 학교 담당자 자동 인증, 온라인 상담 신청, 교육청 통계 | 미구현 (화면에 표시) |

---

## 3. 선생님이 하실 일 (처음 한 번, 약 40분)

### 1단계. GitHub 빈 저장소 만들기 (5분)
1. https://github.com 가입(이미 있으면 로그인).
2. 오른쪽 위 **+** → **New repository**.
3. 이름: `ieum` (아무거나 괜찮음). **Private** 선택. 아래 체크박스는 모두 비워 둡니다.
4. **Create repository** → 만들어진 주소를 알려 주세요. 코드는 제가 올려 드립니다.

### 2단계. Supabase 프로젝트 만들기 (10분)
1. https://supabase.com → **Start your project** → GitHub 계정으로 가입하면 편합니다.
2. **New project** → 이름 `ieum`, 데이터베이스 비밀번호는 자동 생성 후 따로 적어 두기, **Region: Northeast Asia (Seoul)**.
3. 만들어지면 왼쪽 메뉴 **SQL Editor** → **New query** 에서 아래 파일 내용을 차례로 붙여 넣고 **Run**:
   - `supabase/migrations/0001_init.sql` (표와 권한 — 꼭)
   - `supabase/migrations/0002_auto_drafts.sql` (홈페이지 자동 초안 — 꼭)
   - `supabase/seed-policies.sql` (지원정책 9건 — 꼭)
   - `supabase/migrations/0003_real_school_types.sql` (실제 학교 유형 "읍·면 지역 / 동 지역" 허용 — 꼭)
   - `supabase/seed-real-schools.sql` (실제 학교 272곳: 학교알리미 2026년 공시, 학생 60명 이하 초등학교 — 권장)
   - `supabase/seed-sample-schools.sql` (가상 학교 10곳 — 화면 확인용, 선택. 실제 학교를 넣었다면 넣지 않아도 됩니다)
4. 왼쪽 **Project Settings → API** 에서 세 값을 복사해 둡니다.
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` `public` 키 → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` 키 → `SUPABASE_SERVICE_ROLE_KEY` (**절대 남에게 보이지 않게**. 자동 반영에만 씁니다)

### 3단계. Claude API 키 만들기 (선택, 5분)
교육과정 AI 요약을 쓰려면 필요합니다. 없으면 단어 분석으로 동작합니다.
1. https://console.anthropic.com 가입 → **Billing**에서 결제 수단 등록(선불 충전 방식).
2. **API Keys → Create Key** → 복사 → `ANTHROPIC_API_KEY`.
3. 비용(추정): 교육과정 한 번 요약에 문서 길이에 따라 **대략 0.2~1달러**. 한 사람당 하루 10회로 막아 두었습니다(`AI_DAILY_LIMIT`). 콘솔에서 월 사용 한도도 정해 두시길 권합니다.
4. AI 요약을 쓰면 교육과정에서 뽑은 글자(휴대전화·이메일이 든 줄은 빼고)가 Anthropic으로 전송됩니다. 화면에도 그렇게 안내합니다.

### 4단계. Vercel로 인터넷에 올리기 (10분)
1. https://vercel.com → GitHub 계정으로 가입.
2. **Add New → Project** → 1단계의 `ieum` 저장소 **Import**.
3. **Environment Variables**에 2·3단계 값을 넣습니다.
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ANTHROPIC_API_KEY`(선택), `NEXT_PUBLIC_SITE_URL`(아래 주소)
   (`SUPABASE_SERVICE_ROLE_KEY`는 여기 넣지 않습니다.)
4. **Deploy** → 몇 분 뒤 `https://ieum-xxxx.vercel.app` 같은 주소가 나옵니다. 이 주소를 `NEXT_PUBLIC_SITE_URL`로 넣고 한 번 더 **Redeploy**.
5. Supabase로 돌아가 **Authentication → URL Configuration**:
   - Site URL: 위 주소
   - Redirect URLs: `위주소/auth/callback` 추가

### 5단계. 나를 관리자로 지정 (3분)
1. 올린 사이트 → **학교 담당자** → 이메일로 로그인(메일의 링크 클릭).
2. Supabase **SQL Editor**에서 이메일만 바꿔 실행:
   ```sql
   update profiles set role = 'admin' where id = (select id from auth.users where email = '내이메일@example.com');
   ```
3. 사이트를 새로 고치면 **관리자 화면** 버튼이 보입니다.

> Supabase 무료 단계의 기본 메일은 **시간당 몇 통**만 보낼 수 있습니다. 시범 운영에는 충분하지만, 여러 학교가 동시에 쓰면 Supabase **Authentication → SMTP Settings**에 학교·기관 메일 서버를 연결해야 합니다.

### 6단계. 공개자료 연 2회 자동 반영 (선택, 10분)
1. https://open.neis.go.kr → 회원가입 → **인증키 신청** → `NEIS_API_KEY`.
2. GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret** 에 세 개 등록:
   `NEIS_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
3. 매년 3월·9월, 학교알리미에서 학년별 학생 수 CSV를 내려받아 저장소 `data/schoolinfo-students.csv`로 올립니다(학교알리미 자동 내려받기는 아직 확인 전).
4. 3월 15일·9월 15일 오전 9시에 자동 실행됩니다. **Actions → sync-public-data → Run workflow**로 바로 돌려 볼 수도 있습니다.
   - 이미 있는 학교: 대표 번호·홈페이지·학생·학급 수를 공개자료로 갱신. **학교가 고친 값과 소개는 건드리지 않습니다.**
   - 처음 보는 학교: **비공개**로 추가(기본은 학생 60명 이하만) → 관리자가 확인 후 공개.
   - 통합 후 나이스 교육청 코드가 바뀌었으면 저장소 Variables에 `NEIS_OFFICE_CODES`를 새 코드로 넣습니다(현재 기본값: 광주 F10, 전남 Q10).

---

## 4. 운영 흐름

1. 학교 담당자가 이메일로 로그인 → **새 학교 등록** 또는 학교 상세의 **정보 고치기**.
2. 교육과정 파일을 올리면 AI가 분야·근거 문장·대표 프로그램·소개 초안을 제안 → 담당자가 고르고 고쳐서 **검토 요청**.
3. 관리자는 **관리자 화면**에서 바뀐 항목 비교표를 보고, **학교 대표 번호로 제출 사실을 확인한 뒤** 승인 / 수정 요청 / 반려.
4. 승인하면 바로 공개 화면에 반영되고 변경 기록이 남습니다.

시범 단계에서는 담당자 자동 인증이 없어서 **누구나 제출은 할 수 있지만, 공개는 관리자 승인 뒤에만** 됩니다.

---

## 5. 학교 홈페이지 자동 초안 규칙

- 공개 페이지만 읽습니다. 로그인·회원·글쓰기 주소와 다른 사이트로 가는 링크는 열지 않습니다.
- robots.txt 를 먼저 확인해 막힌 곳은 열지 않고, 확인할 수 없으면 수집하지 않습니다. 봇 이름(IeumBot)을 밝힙니다.
- 학교당 최대 6쪽, 1초 이상 간격(Crawl-delay 가 있으면 그만큼). 내부망 주소로 가는 요청은 막습니다.
- 원문은 저장하지 않고 출처 주소·제목·수집일과 분석 결과만 저장합니다.
- 교육과정 첨부파일(PDF·HWP)은 링크만 기록하고 아직 자동 분석하지 않습니다. 학교가 양식에서 PDF로 올려 분석하면 됩니다.
- 관리자가 내용을 확인하고 **공개**를 눌러야 보입니다. 홈페이지 이용약관에 자동 수집 금지가 있는지는 기계가 판단할 수 없어 관리자가 확인합니다.

## 5-1. 실제 학교 자료 (학교알리미 공개용 데이터)

- 출처: 학교알리미(schoolinfo.go.kr) > 공개용 데이터 > 「학교기본정보」, 「학년별·학급별 학생수」. 2026년 공시, 초등학교, 전남광주통합특별시교육청. 공공누리 제1유형(출처 표시).
- 2026-12-01에 받은 원본: `data/schoolinfo-2026-elementary-*.json` (초등 598곳). 학생 60명 이하만 고른 결과: `data/real-schools.json` (272곳, 2026-12-06 기준을 100명→60명으로 바꿈).
- 다시 만들기: `node scripts/import-schoolinfo.mjs --students <학생수 파일> --basic <기본정보 파일> --year 2026 --downloaded <받은 날> --out data/real-schools.json --proto-out ../ieum-app/data-real.js` 다음 `npm run seed:sql`. 학교알리미 화면에서 내려받은 CSV·엑셀도 읽습니다.
- 자료에 있는 것: 학교명, 주소, 대표 전화, 홈페이지, 위치, 학년별 학생 수, 학급 수, 교사 수.
- 자료에 없는 것: 학교 소개, 통학, 상담 방법 → 화면에 "확인 안 됨". 학교가 직접 고치거나 홈페이지 자동 초안(5번)을 확인해 채웁니다.
- **관심 분야(특색교육) 붙이기** — 근거가 있는 분야만 붙이고, 근거(`tag_basis`)를 학교 상세 화면에 보여 줍니다.
  - 공시로 확인: 돌봄(초등돌봄교실 1실 이상), 소인수학급(학급당 평균 10명 이하), 방과후·동아리·자율학교 숫자(`facts`). 원본 `data/schoolinfo-2026-elementary-{care,clubs,special}.json`.
  - 학교 홈페이지 자동 분석(초안): `node scripts/collect-homepages.mjs --only non-jne` → `data/homepage-tags.json`. 공개 페이지만, robots.txt 준수, 학교당 6쪽·1초 간격, 원문 미저장, 낱말 사전 `lib/curriculum/lexicon.json`(분야별 3회 이상 + 근거 문장). 메뉴처럼 여러 쪽에 되풀이되는 줄은 세지 않습니다.
  - 2026-12-02 결과: 22곳 시도, 12곳 읽음(광주 학교). **전남 학교 홈페이지(○○.es.jne.kr 270곳, 전남 쪽 jge.es.kr·es.kr 일부)는 클라우드 컴퓨터 접속을 학교 서버가 끊어** 국내 일반 컴퓨터에서 `--only jne` 로 돌려야 합니다(`--resume` 으로 이어 하기).
  - 특색교육 뽑기: 홈페이지 전체 다시 읽기 결과 `data/full-reread/part01~25.json`(사람 이름 ○○ 처리) → `node scripts/extract-special.mjs` → `data/special-tags.json`. 분야는 특색교육 문장에서만 셉니다(교육목표·중점 나열은 근거 아님).
  - 광주 학교 홈페이지 글: `python3 scripts/collect-gwangju-texts.py` → `data/full-reread/gwangju.json` (이름 가리기 규칙은 `scripts/scrub.py`).
  - 세부 분야 27개 낱말 사전: `lib/curriculum/special-lexicon.json`, 화면 묶음은 `lib/tags.ts`. 뉴스로 확인한 분야(영화·영상제작 등)는 `data/support/extra-tags.json`에 손으로 더합니다.
  - 농산어촌유학·주거 지원: `data/support/yuhak-housing.json` (전남교육청 유학 누리집 명단 + 보도).
  - 학교 소개글: `data/intros/b01~b06.txt`(한 줄에 `학교코드|소개글`) → `data/intros/intros.json`. 학교가 고쳐 쓸 수 있는 초안입니다.
  - 합치기: `node scripts/enrich-schoolinfo.mjs --care <care> --clubs <clubs> --special <special> --homepage data/homepage-tags-all.json --image data/image-tags.json --special-tags data/special-tags.json --support data/support/yuhak-housing.json --intros data/intros/intros.json --proto-out ../ieum-app/data-real.js`
  - 이미지 속 소개 글: 선생님 컴퓨터에서 읽어 옮긴 `data/image-run/part*.json` → `node scripts/merge-image-texts.mjs` → `data/image-tags.json`(같은 홈페이지로 이어진 학교 등 확인 필요 학교는 제외). 화면에는 "이미지 글 자동 판독 초안"과 이미지 주소가 나옵니다.
  - 아직 안 한 것: DB 씨앗(seed-real-schools.sql)에는 분야·근거를 넣지 않았습니다(근거를 담을 칸 연결 필요). 지금은 데모 모드 화면에서만 보입니다.
- 학교 유형은 주소로만 나눕니다(읍·면 지역 / 동 지역). 섬 학교 여부는 자료로 알 수 없어 나누지 않았습니다.
- 데모 모드(데이터베이스 연결 전)도 이 실제 학교로 보입니다. 시험용 가상 학교로 보려면 `IEUM_DEMO_DATA=sample`.
- DB 기준일(data_as_of)은 공시 연도의 4월 1일로 저장합니다. 정확한 공시 기준 시점은 학교알리미 공시항목 안내로 한 번 더 확인하세요.

## 5-2. 전국판 (2026-12-06)

전교생 60명 이하 초등학교 **전국 1,731곳**을 엽니다. 전남·광주 272곳은 소개글·특색교육·학구 해설·지원 정책까지, 그 밖의 1,459곳은 학교알리미 공시 기본 정보(학생 수·학년별·연락처·위치·돌봄·동아리·자율학교)와 학구도만 있습니다. 비어 있는 칸은 꾸며 넣지 않고 "차례로 정리하고 있어요"로 보입니다.

| 파일 | 내용 | 만드는 방법 |
|---|---|---|
| `data/national-schools.json` | 전남·광주 밖 1,459곳 | `scripts/import-national.mjs` (학교알리미 openData.do, LCTNSCCODE=09, APITYPE 09·0·59·56·67) |
| `data/hakgu/national-zones.json`, `public/zones/<시도>.json` | 학구 문장·학구도 그림 | `scripts/build-hakgu-national.py` (학구도 공공데이터 2026.9, 1,453곳 연결) |
| `public/kr-map.json` | 전국 시도·시군구 경계 | `scripts/build-kr-map.py` (통계청 행정동 경계 2025.1, vuski/admdongkor) |
| `lib/kr-regions.json`, `lib/regions.ts` | 시도→시군구 목록, 화면 이름(광주권→광주) | 지도·학교 자료에서 생성 |
| `supabase/seed-national-schools.sql` | 데이터베이스에 1,459곳 학교 줄 추가(댓글·정보 고치기용) | `scripts/make-national-seed.mjs` |

- 시도 값: 광주·전남은 원래대로 `광주권`·`전남권`, 나머지는 `서울`·`부산`…`제주` 짧은 이름. 지원 정책 '전역'은 전남·광주 학교에만 붙습니다.
- 데이터베이스를 쓰는 사이트에서는 **`supabase/seed-national-schools.sql` 을 SQL Editor 에 한 번 붙여 넣고 Run** 해야 다른 지역 학교에도 댓글·정보 고치기가 열립니다(그 전에는 이 두 기능만 숨김). 앞쪽에 0006(시도 값 허용)이 함께 들어 있고, 여러 번 실행해도 괜찮습니다.
- 다시 만들기 순서: import-national → build-hakgu-national → import-national --hakgu → make-national-seed.

## 6. 개인정보 원칙

- 로그인 이메일 외에 이름·휴대전화를 받지 않습니다. 작성자는 직위만 받습니다. 휴대전화 번호는 양식에서 거부합니다.
- 관심학교·나의 조건은 휴대폰 브라우저에만 저장합니다.
- 교육과정 파일 원본은 저장하지 않고 파일명·분석 시각·방식만 남깁니다.
- 학년별 1~2명은 "3명 미만"으로 표시합니다.
- 모든 표에 행 단위 보안(RLS)을 켰습니다. 학교 정보는 승인 함수로만 바뀝니다.

---

## 7. 파일 구조 (개발자용)

```
app/                    화면(App Router). schools/[slug], support, favorites, prefs, school/*, admin, login, auth/*
components/             화면 조각 (SchoolForm: 등록·고치기 + 교육과정 분석, ReviewPanel: 관리자 검토)
lib/data.ts             데이터 읽기 (Supabase 없으면 sample-data 로 대체)
lib/collect/homepage.ts 학교 홈페이지 수집기 (robots.txt·내부망 차단·쪽수 제한)
lib/curriculum/         extract.ts(브라우저에서 글자 뽑기) · keyword.ts(단어 분석) · ai.ts(Claude 요약, 근거 문장 대조)
lib/sample-data.ts      가상 학교 10곳 + 실제 정책 9건
supabase/migrations/    0001_init.sql (표·RLS·승인 함수)
supabase/seed-*.sql     npm run seed:sql 로 sample-data 에서 생성
scripts/sync-public-data.mjs   공개자료 동기화 (--apply 로 Supabase 반영)
.github/workflows/      연 2회 자동 실행
tests/smoke.mjs         데모 모드 화면 테스트 18항목 (Playwright)
tests/sync.test.mjs     동기화 규칙 시험
tests/sql/              로컬 PostgreSQL 로 스키마·권한 시나리오 시험
```

명령:
```
npm install
npm run dev            # http://localhost:3000 (데모 모드)
npm run build
npm run test:e2e       # 빌드 후 화면 테스트 (playwright 필요)
npm test               # 동기화 규칙 시험
npm run test:sql       # PGHOST 등 지정한 PostgreSQL 로 권한 시험
npm run seed:sql       # 정책·가상 학교 seed SQL 다시 만들기
```

AI 모델: `claude-opus-5-5` (서버에서만 호출, 키는 환경변수). 근거 문장이 문서에 실제로 없는 항목은 버리고 화면에 몇 개 뺐는지 알려 줍니다. 40만 자보다 긴 문서는 잘라 보내지 않고 나눠 올리도록 안내합니다.

---

## 8. 아직 확인하지 못한 것

- Claude API 실제 호출(키 없이 코드·타입 검사까지만). 첫 사용 때 결과를 함께 확인하면 좋겠습니다.
- 실제 학교 홈페이지 수집: 학교 사이트들이 쓰는 홈페이지 틀에서 메뉴 링크를 제대로 찾는지, 첨부 위주 사이트에서 글이 충분한지.
- 나이스 API 실제 응답과 통합 후 교육청 코드, 학교알리미 CSV 열 이름.
- Supabase 실제 프로젝트에서의 동작(권한 규칙은 같은 버전 PostgreSQL로 시험).
- 지원정책 9건의 원문 공고 대조(현재 언론 보도 확인 수준).
