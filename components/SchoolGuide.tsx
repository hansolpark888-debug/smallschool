/* 학교 화면에서 학부모가 '고르고 → 연락하기'까지 가도록 돕는 조각들 (2026-12-07 본연의 기능 점검)
   - SchoolSummary: 맨 위 한눈 요약 (이미 있는 자료만, 없으면 '확인 필요')
   - TransferSteps: 이 학교로 전학 오는 3단계 (학구 자료 + 초·중등교육법 시행령 제21조)
   - AskList: 방문·상담 때 물어볼 질문 (복사)
   - StickyActions: 화면 아래 늘 떠 있는 전화하기·관심학교 */
import type { School } from '@/lib/types';
import type { PolicyMatch } from '@/lib/data';
import { perClass } from '@/lib/format';
import type { Insight } from '@/lib/insights';
import CopyButton from './CopyButton';
import FavButton from './FavButton';

export type ZoneKind = 'limited' | 'shared' | 'own';
/** 학구 설명 글에서 종류를 읽음: 제한적 공동통학구역(이사 없이 전학 가능) / 공동통학구역 / 일반 */
export function zoneKind(s: Pick<School, 'catchment'>): ZoneKind {
  const t = s.catchment || '';
  if (t.includes('제한적 공동통학구역')) return 'limited';
  if (t.includes('공동통학구역')) return 'shared';
  return 'own';
}
const ZONE_SHORT: Record<ZoneKind, string> = { limited: '이사 없이 전학 가능', shared: '이웃 학교와 학구를 함께 써요', own: '학구 안으로 이사해야 해요' };

export function SchoolSummary({ s, matches }: { s: School; matches: PolicyMatch[] }) {
  const pc = perClass(s);
  const pols = matches.filter((m) => (m.fit === 'school' || m.fit === 'region') && m.policy.kind !== 'info').length;
  const zone = s.catchment ? zoneKind(s) : null;
  const students: [string, React.ReactNode] = ['학생', s.total_students != null ? <><b>{s.total_students}명</b>{pc != null ? ` · 학급당 ${pc}명` : ''}</> : '확인 필요'];
  // 중학교: 돌봄·전학 대신 배정 방식(중학구=추첨 없이 / 학교군=지원·추첨). 지원 정책은 아직 중학교용으로 정리 전
  const rows: [string, React.ReactNode][] = s.level === 'middle' ? [
    students,
    ['통학', s.transport ? s.transport : '확인 필요'],
    ['배정', !s.catchment ? '교육지원청 확인' : s.catchment.includes('추첨 없이') ? '중학구 · 추첨 없이 배정' : '학교군 · 지원·추첨 배정']
  ] : [
    students,
    ['돌봄', s.care ? '돌봄교실 있음' : '확인 필요'],
    ['통학', s.transport ? s.transport : '확인 필요'],
    ['전학', zone ? ZONE_SHORT[zone] : '교육지원청 확인'],
    ['지원', pols ? <a href="#support-h">확인할 지원 <b>{pols}건</b></a> : '정리 중']
  ];
  return (
    <dl className="glance" aria-label="한눈 요약">
      {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className={v === '확인 필요' ? 'muted' : undefined}>{v}</dd></div>)}
    </dl>
  );
}

const LAW = 'https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EC%B4%88%C2%B7%EC%A4%91%EB%93%B1%EA%B5%90%EC%9C%A1%EB%B2%95%EC%8B%9C%ED%96%89%EB%A0%B9/%EC%A0%9C21%EC%A1%B0';

export function TransferSteps({ s }: { s: School }) {
  const zone = zoneKind(s);
  const office = s.catchment_basis?.office || s.office || '관할 교육지원청';
  const short = s.name.replace(/등학교$/, '');
  const step2 = zone === 'limited'
    ? <>이 학교는 <b>제한적 공동통학구역</b>이 있어요. 정해진 동네에 살면 <b>주소를 옮기지 않고</b> 전학을 신청할 수 있어요. 우리 집이 그 동네인지 {office}에 확인하세요.</>
    : zone === 'shared'
      ? <>이 학교는 이웃 학교와 학구를 함께 쓰는 동네(<b>공동통학구역</b>)가 있어요. 그 동네로 이사하면 {short}를 골라 다닐 수 있어요.</>
      : <>{short} 학구 안으로 이사한 뒤 <b>행정복지센터(주민센터)에 전입신고</b>를 하면 다닐 학교를 안내받아요.</>;
  return (
    <>
      <ol className="steps">
        <li><b>우리 집 학구 확인</b><span>아래 지도나 학구도 안내서비스에서 우리 집이 어느 학교 학구인지 봐요.</span></li>
        <li><b>{zone === 'limited' ? '주소 그대로 신청' : '이사와 전입신고'}</b><span>{step2}</span></li>
        <li><b>학교에 연락</b><span>방문 날짜를 정하고, 필요한 서류는 학교와 {office}에 물어보세요.</span></li>
      </ol>
      <p className="meta">근거: 학구 공공데이터 · <a href={LAW} target="_blank" rel="noopener noreferrer">초·중등교육법 시행령 제21조(전학)</a> · 최종 배정은 교육지원청이 정해요</p>
    </>
  );
}

const QUESTIONS = [
  '통학버스나 택시가 우리 동네까지 오나요? 몇 시에 타나요?',
  '돌봄교실은 몇 시까지 하나요? 방학에도 하나요?',
  '방과후 프로그램은 무엇이 있고, 비용이 드나요?',
  '우리 아이 학년은 몇 명이고, 두 학년이 함께 배우는 반(복식학급)이 있나요?',
  '주소를 옮겨야 전학할 수 있나요?',
  '미리 학교를 둘러보거나 수업을 볼 수 있나요?',
  '전학 온 아이가 잘 적응하도록 어떻게 도와주시나요?'
];

export function AskList() {
  return (
    <details className="ask-list">
      <summary>전화·방문 때 물어볼 질문 {QUESTIONS.length}가지</summary>
      <ol>{QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol>
      <CopyButton text={QUESTIONS.map((q, i) => `${i + 1}. ${q}`).join('\n')} label="질문 복사" okMsg="질문을 복사했어요. 메모장에 붙여 두세요." />
    </details>
  );
}

export function StickyActions({ phone, slug, name }: { phone: string | null; slug: string; name: string }) {
  return (
    <div className="sticky-actions" role="group" aria-label="이 학교에 연락하기">
      <FavButton slug={slug} name={name} />
      {phone ? <a className="btn" href={`tel:${phone.replace(/[^0-9+]/g, '')}`}>학교에 전화하기</a> : <a className="btn" href="#contact-h">연락 방법 보기</a>}
    </div>
  );
}

/** 작은 중학교 '한눈에' 카드 4칸: 전교생 · 선생님 한 분이 맡는 학생 · 한 명당 도서관 책 · 배정 (2026-12-19) */
export function MiddleGlance({ s, ins }: { s: School; ins: Insight | null }) {
  const t = ins?.per_child?.teacher;
  const b = ins?.per_child?.books;
  const n = s.total_students;
  const zone = s.catchment?.match(/구역\(([^)]+)\)/)?.[1];
  const lottery = !!s.catchment && !s.catchment.includes('추첨 없이');
  return (
    <div className="mid-glance" aria-label="한눈 요약">
      <div><span className="k">전교생</span><b className="n">{n != null ? `${n}명` : '—'}</b><span className="s">{s.grades.map((g) => `${g.grade}학년 ${g.students}`).join(' · ')}</span></div>
      {t && n ? <div><span className="k">선생님 한 분이 맡는 학생</span><b className="n">{Math.round((n / t.teachers) * 10) / 10}명</b><span className="s">선생님 {t.teachers}명</span></div> : null}
      {b && n ? <div><span className="k">한 명당 학교도서관 책</span><b className="n">{Math.round(b.total / n).toLocaleString('ko-KR')}권</b><span className="s">도서관 전체 {b.total.toLocaleString('ko-KR')}권</span></div> : null}
      <div><span className="k">배정</span><b className="n sm">{!s.catchment ? '교육지원청 확인' : lottery ? '지원·추첨' : '추첨 없이'}</b><span className="s">{zone ? `${zone}${lottery ? '' : ' 졸업생'}` : '정확한 배정은 교육지원청'}</span></div>
    </div>
  );
}
