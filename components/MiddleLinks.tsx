/* 초등 ↔ 중학교 잇기 (2026-12-18)
   - NextMiddle: 작은 초등학교 화면에 '졸업하면 이어지는 중학교'
   - Feeders: 작은 중학교 화면에 '이 구역의 작은 초등학교'
   근거: 학구도 공공데이터 2026.9 중학교 학교군·중학구(초등학교 위치가 들어 있는 구역). 대부분 지역은 졸업하는 초등학교가 속한
   학교군·중학구로 배정하지만 시·도마다 세부 방식이 달라 '정확한 배정은 교육지원청 확인'을 꼭 붙입니다. */
import Link from 'next/link';
import { feedersOf, nextMiddleOf } from '@/lib/middle-schools';
import { fmtKm } from '@/lib/geo';

const NOTE = '학구도 공공데이터 2026.9 기준 · 대부분 졸업하는 초등학교가 속한 구역으로 배정하지만, 정확한 배정은 교육지원청에 확인';

export function NextMiddle({ id, office }: { id: string; office?: string | null }) {
  const d = nextMiddleOf(id);
  if (!d || !d.middle.length) return null;
  const zone = d.zones.filter((z) => !z.shared).map((z) => z.name).join(', ') || d.zones.map((z) => z.name).join(', ');
  const one = d.middle_count === 1;
  const small = d.middle.find((m) => m.id);
  return (
    <section className="section"><h2>졸업하면 이어지는 중학교</h2>
      {small ? <p className="next-mid">초·중 9년 작은학교: 작은 중학교 {small.name}(학생 {small.students}명)로 이어질 수 있어요.</p> : null}
      <p>{one
        ? <>이 학교는 <b>{zone}</b>에 있어요. 이 구역 중학교는 한 곳이라 졸업하면 보통 이 학교로 배정돼요.</>
        : <>이 학교는 <b>{zone}</b>에 있어요. 이 구역 중학교 {d.middle_count}곳 가운데 지원·추첨으로 배정돼요. 가까운 순이에요.</>}</p>
      <ul className="link-list">
        {d.middle.map((m) => (
          <li key={m.name}>
            {m.id ? <Link href={`/schools/${m.id}`}>{m.name}</Link> : <span>{m.name}</span>}
            <span className="meta"> · {m.students != null ? `학생 ${m.students}명` : '학생 수 공시 없음'}{m.km != null ? ` · 약 ${fmtKm(m.km)}` : ''}{m.id ? ' · 작은 중학교' : ''}</span>
          </li>))}
      </ul>
      {d.middle_count > d.middle.length ? <p className="meta">그 밖에 {d.middle_count - d.middle.length}곳 더 있어요.</p> : null}
      <p className="meta">{NOTE}{office ? ` (${office})` : ''} · 거리는 직선거리</p>
    </section>
  );
}

export function Feeders({ id, office }: { id: string; office?: string | null }) {
  const fs = feedersOf(id);
  if (!fs.length) return null;
  return (
    <section className="section"><h2>이 구역의 작은 초등학교</h2>
      <p>이 학교의 학교군·중학구 안에 있는 작은 초등학교예요. 이 학교들을 졸업하면 이 중학교로 이어질 수 있어요.</p>
      <ul className="link-list">
        {fs.slice(0, 12).map((f) => (
          <li key={f.id}><Link href={`/schools/${f.id}`}>{f.name}</Link><span className="meta"> · 학생 {f.students ?? '—'}명{f.km != null ? ` · 약 ${fmtKm(f.km)}` : ''}</span></li>))}
      </ul>
      {fs.length > 12 ? <p className="meta">그 밖에 {fs.length - 12}곳 더 있어요.</p> : null}
      <p className="meta">{NOTE}{office ? ` (${office})` : ''} · 거리는 직선거리</p>
    </section>
  );
}
