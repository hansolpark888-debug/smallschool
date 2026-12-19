// 공공데이터로 다시 읽은 우리 학교: 아이 한 명에게 돌아가는 것, 해마다 전학 온 아이들.
// 자료와 계산은 lib/insights.ts · scripts/build-insights.py. 출처는 '자료 출처'(/about#sources)에 모아 둠.
import Link from 'next/link';
import { H2 } from './SectionNav';
import { CLASSROOM_M2, NATIONAL_STUDENTS_PER_TEACHER, type Insight } from '@/lib/insights';

const n0 = (v: number) => v.toLocaleString('ko-KR');

/** students: 화면에 보이는 전교생 수(학교가 고친 값이 있으면 그 값). 공시 전교생과 다르면 그 수로 다시 나눔 */
export function PerChild({ d, students, edited }: { d: Insight | null; students?: number | null; edited?: boolean }) {
  const p0 = d?.per_child;
  if (!p0 || !(p0.teacher || p0.books || p0.field)) return null;
  const n = students && students > 0 ? students : null;
  const p = n ? {
    teacher: p0.teacher ? { ...p0.teacher, students: Math.round((n / p0.teacher.teachers) * 10) / 10 } : undefined,
    books: p0.books ? { ...p0.books, per: Math.round(p0.books.total / n) } : undefined,
    field: p0.field ? { ...p0.field, per: Math.round(p0.field.total / n) } : undefined
  } : p0;
  const rooms = p.field ? Math.round((p.field.per / CLASSROOM_M2) * 10) / 10 : 0;
  return (
    <section className="section"><H2 icon="heart">아이 한 명에게 돌아가는 것</H2>
      <div className="per-child">
        {p.teacher ? (
          <div className="pc-tile">
            <div className="pc-k">선생님 한 분이</div>
            <div className="pc-n">아이 {p.teacher.students}명</div>
            <div className="pc-s">전국 초등학교 평균은 {NATIONAL_STUDENTS_PER_TEACHER}명이에요</div>
          </div>) : null}
        {p.books ? (
          <div className="pc-tile">
            <div className="pc-k">아이 한 명당 학교도서관 책</div>
            <div className="pc-n">{n0(p.books.per)}권</div>
            <div className="pc-s">도서관 전체 {n0(p.books.total)}권</div>
          </div>) : null}
        {p.field ? (
          <div className="pc-tile">
            <div className="pc-k">아이 한 명당 운동장</div>
            <div className="pc-n">{n0(p.field.per)}㎡</div>
            <div className="pc-s">{rooms >= 1 ? `교실 약 ${rooms}칸 넓이 · ` : ''}운동장 전체 {n0(p.field.total)}㎡</div>
          </div>) : null}
      </div>
      <p className="meta">학교알리미 2026년 공시로 계산{edited ? '(전교생은 학교가 고친 값)' : ''} · 선생님 수에는 휴직·기간제 선생님이 함께 들어 있어요 · <Link href="/about#sources">자료 출처</Link></p>
    </section>
  );
}

/** 화면에 보이는 최소 인원. 이보다 적은 해는 숫자도 문장도 보이지 않음(개인 짐작 방지) */
const MIN_SHOWN = 3;

/** '학생·학급 현황' 안에 넣는 해마다 전학 온 아이들. 3명 이상인 해만 보이고, 그런 해가 없으면 통째로 숨김 */
export function Arrivals({ d, mid }: { d: Insight | null; mid?: boolean }) {
  const ys = (d?.moved_in || []).filter(([, n]) => n >= MIN_SHOWN).sort((a, b) => b[0] - a[0]);
  if (!ys.length) return null;
  return (
    <div className="arrivals">
      <p className="arr-line"><b>해마다 전학 온 {mid ? '학생' : '아이들'}</b> 다른 학교에서 전학 와서 함께 다니게 된 {mid ? '학생들' : '아이들'}이에요.</p>
      <ul className="arr-years">{ys.map(([y, n]) => <li key={y}><span>{y}학년도</span><b>{n}명</b></li>)}</ul>
    </div>
  );
}
