// 공공데이터로 다시 읽은 우리 학교: 아이 한 명에게 돌아가는 것, 전학 온 아이들·학생 수 흐름, 졸업하면 가는 중학교.
// 자료와 계산은 lib/insights.ts · scripts/build-insights.py. 출처는 '자료 출처'(/about#sources)에 모아 둠.
import Link from 'next/link';
import { CLASSROOM_M2, NATIONAL_STUDENTS_PER_TEACHER, type Insight, type MiddleSchool } from '@/lib/insights';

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
    <section className="section"><h2>아이 한 명에게 돌아가는 것</h2>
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

function Trend({ t }: { t: [number, number][] }) {
  const W = 300, H = 74, P = 16;
  const vals = t.map((x) => x[1]);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const span = Math.max(hi - lo, 4);
  const base = lo - (span - (hi - lo)) / 2;
  const X = (i: number) => P + (i * (W - 2 * P)) / (t.length - 1);
  const Y = (v: number) => H - 20 - ((v - base) / span) * (H - 36);
  const pts = t.map((x, i) => `${X(i).toFixed(1)},${Y(x[1]).toFixed(1)}`).join(' ');
  return (
    <svg className="trend" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`해마다 4월 1일 전교생 수: ${t.map((x) => `${x[0]}년 ${x[1]}명`).join(', ')}`}>
      <polyline points={pts} fill="none" className="trend-line" />
      {t.map((x, i) => (
        <g key={x[0]}>
          <circle cx={X(i)} cy={Y(x[1])} r={i === t.length - 1 ? 4 : 2.6} className={i === t.length - 1 ? 'trend-dot last' : 'trend-dot'} />
          <text x={X(i)} y={Y(x[1]) - 7} textAnchor="middle" className="trend-v">{x[1]}</text>
          <text x={X(i)} y={H - 4} textAnchor="middle" className="trend-y">{String(x[0]).slice(2)}년</text>
        </g>
      ))}
    </svg>
  );
}

/** '학생·학급 현황' 안에 넣는 전학 온 아이들·학생 수 흐름 */
export function ArrivalsTrend({ d, edited }: { d: Insight | null; edited?: boolean }) {
  const m = d?.moved_in, t = d?.trend;
  if (!(m && m.n > 0) && !(t && t.length >= 3)) return null;
  const last = t?.[t.length - 1], prev = t?.[t.length - 2];
  const up = last && prev && last[1] > prev[1] ? last[1] - prev[1] : 0;
  return (
    <div className="arrivals">
      {m && m.n > 0 ? (
        <p className="arr-line"><b>전학 온 아이들</b> {m.year}에 다른 학교에서 {m.n >= 3 ? `${m.n}명이` : '아이들이(3명 미만)'} 전학 와서 함께 다니고 있어요.</p>) : null}
      {t && t.length >= 3 ? (
        <>
          <p className="arr-line"><b>해마다 전교생</b> {up ? `지난해보다 ${up}명 늘었어요.` : `${t[0][0]}년부터 ${last![0]}년까지 4월 1일 학생 수예요.`}{edited ? ' (학교알리미 공시 기준)' : ''}</p>
          <Trend t={t} />
        </>) : null}
    </div>
  );
}

function MsList({ list }: { list: MiddleSchool[] }) {
  return (
    <ul className="ms-list">
      {list.map((m) => (
        <li key={m.name}>
          <b>{m.name}</b>
          <span className="meta"> 이 학교에서 {m.km}km{m.students != null ? ` · 전교생 ${n0(m.students)}명` : ''}</span>
          {m.students != null && m.students <= 60 ? <span className="tag ms-small">작은 중학교</span> : null}
        </li>
      ))}
    </ul>
  );
}

export function MiddleSchools({ d }: { d: Insight | null }) {
  const m = d?.middle;
  if (!m || !(m.own.length || m.shared.length)) return null;
  const more = m.own_count - m.own.length;
  return (
    <section className="section"><h2>졸업하면 가는 중학교</h2>
      {m.group ? <p>이 학교가 있는 곳은 <b>{m.group.name}</b>이에요. 학교군 안 중학교 {m.group.count}곳 가운데에서 배정해요. 가까운 곳부터 보여 드려요.</p>
        : m.own.length ? <p>이 학교가 있는 중학교 학구에서는 이 중학교로 가요.</p> : null}
      {m.own.length ? <MsList list={m.own} /> : null}
      {more > 0 ? <p className="meta">그 밖에 {more}곳이 더 있어요.</p> : null}
      {m.shared.length ? <><p>{m.own.length ? '함께 쓰는 학구(공동학구)라 이 중학교도 갈 수 있어요.' : '이 학교가 있는 곳은 중학교 여러 곳이 함께 쓰는 학구(공동학구)예요. 이 가운데에서 가요.'}</p><MsList list={m.shared} /></> : null}
      <p className="meta">학구도 공공데이터(2026.9)에서 학교 위치로 찾은 결과예요 · 거리는 직선거리 · 실제 배정은 교육지원청에 확인해 주세요</p>
    </section>
  );
}
