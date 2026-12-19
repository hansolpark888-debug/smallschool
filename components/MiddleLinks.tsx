/* 초등 ↔ 중학교 잇기 (2026-12-18)
   - NextMiddle: 작은 초등학교 화면에 '졸업하면 이어지는 중학교'
   - Feeders: 작은 중학교 화면에 '이 구역의 작은 초등학교'
   근거: 학구도 공공데이터 2026.9 중학교 학교군·중학구(초등학교 위치가 들어 있는 구역). 대부분 지역은 졸업하는 초등학교가 속한
   학교군·중학구로 배정하지만 시·도마다 세부 방식이 달라 '정확한 배정은 교육지원청 확인'을 꼭 붙입니다. */
import Link from 'next/link';
import { feedersOf, nextMiddleOf } from '@/lib/middle-schools';
import { fmtKm } from '@/lib/geo';
import { H2 } from './SectionNav';

const NOTE = '학구도 공공데이터 2026.9 기준 · 대부분 졸업하는 초등학교가 속한 구역으로 배정하지만, 정확한 배정은 교육지원청에 확인';

export function NextMiddle({ id, office }: { id: string; office?: string | null }) {
  const d = nextMiddleOf(id);
  if (!d || !d.middle.length) return null;
  const zone = d.zones.filter((z) => !z.shared).map((z) => z.name).join(', ') || d.zones.map((z) => z.name).join(', ');
  const one = d.middle_count === 1;
  const small = d.middle.find((m) => m.id);
  return (
    <section className="section"><H2 icon="next">졸업하면 이어지는 중학교</H2>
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
    <section className="section"><H2 icon="students">이 구역의 작은 초등학교</H2>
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

/* 읍·면 작은 중학교: 대입 농어촌학생 특별전형 자격 안내 (2026-12-18 사용자: 중학교는 학업·진로·대입에 초점)
   유불리·합격을 말하지 않고 공식 자격 기준만. 근거: 고등교육법 시행령 제29조, 대교협 「대학입학전형기본사항」 */
const LAW29 = 'https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EA%B3%A0%EB%93%B1%EA%B5%90%EC%9C%A1%EB%B2%95%EC%8B%9C%ED%96%89%EB%A0%B9/%EC%A0%9C29%EC%A1%B0';
export function RuralAdmission() {
  return (
    <section className="section" id="next"><H2 icon="next">대입 &lsquo;농어촌학생 특별전형&rsquo; 알아 두기</H2>
      <p>이 학교는 읍·면에 있어요. 대학 입시에는 읍·면 학교 학생을 따로 뽑는 정원 외 &lsquo;농어촌학생 특별전형&rsquo;이 있어요. 자격은 두 가지 가운데 하나예요.</p>
      <ul className="link-list">
        <li><b>6년 유형</b><span className="meta"> · 중학교 입학부터 고등학교 졸업까지 읍·면(또는 도서·벽지) 학교에 다니고, 그동안 학생과 부모가 모두 읍·면에 살아요.</span></li>
        <li><b>12년 유형</b><span className="meta"> · 초등학교 입학부터 고등학교 졸업까지 읍·면 학교에 다니고, 학생 본인이 읍·면에 살아요.</span></li>
      </ul>
      <p className="meta">자격과 뽑는 인원은 대학마다, 해마다 달라요. 고등학교 종류(특목고 등)나 행정구역이 바뀐 경우 인정하지 않는 대학도 있으니 꼭 대학별 모집요강을 확인하세요. 근거: <a href={LAW29} target="_blank" rel="noopener noreferrer">고등교육법 시행령 제29조</a> · 한국대학교육협의회 「대학입학전형기본사항」</p>
    </section>
  );
}
