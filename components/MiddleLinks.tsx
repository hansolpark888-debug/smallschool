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

/* 작은 중학교로 전학 오려면 (2026-12-19 사용자: 같은 지역 안·다른 지역 전학 절차가 지역마다 복잡하니 설명)
   근거: 초·중등교육법 시행령 제73조(중학교의 전학 등) — 학교군은 교육장이 추첨·배정, 중학구는 그 중학교장이 허가.
   서류·기한은 시·도와 교육지원청마다 달라, 공통으로 확인된 것만 적고 '관할 교육지원청에 확인'을 붙임.
   참고: 경기도교육청 「2025학년도 중등 학적 길라잡이」(전입학 서류·부분전입·3학년 전학 유의). */
const GOV24_MID = 'https://m.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13404000067&HighCtgCD=A04002';
const EASYLAW_MOVE = 'https://www.easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=666&ccfNo=4&cciNo=2&cnpClsNo=1';
const LAW73 = 'https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EC%B4%88%C2%B7%EC%A4%91%EB%93%B1%EA%B5%90%EC%9C%A1%EB%B2%95%EC%8B%9C%ED%96%89%EB%A0%B9/%EC%A0%9C73%EC%A1%B0';
export function MiddleTransfer({ catchment, office, name }: { catchment?: string | null; office?: string | null; name: string }) {
  const own = !!catchment && catchment.includes('추첨 없이');
  const free = !!catchment && catchment.includes('자유학구');
  const shared = !!catchment && catchment.includes('공동 구역');
  const zone = catchment?.match(/구역\(([^)]+)\)/)?.[1];
  const ofc = office || '관할 교육지원청';
  const short = name.replace(/학교$/, '');
  return (
    <section className="section" id="transfer"><H2 icon="transfer">이 학교로 전학 오려면</H2>
      <p>중학교 전학은 <b>가족이 이 학교 구역으로 이사(전입신고)</b>한 뒤, 새 주소를 맡은 교육지원청이나 학교에 신청하는 게 기본이에요. 어디에서 오느냐에 따라 순서가 조금 달라요.</p>
      <ol className="steps">
        <li><b>같은 구역 안에서 이사할 때</b><span>{zone ? `${zone} 안에서 집만 옮기면` : '같은 학교군·중학구 안에서 집만 옮기면'} 보통 다니던 학교에 그대로 다녀요. 전학할 일이 없어요.</span></li>
        <li><b>같은 시·도의 다른 구역에서 이사 올 때</b><span>{own
          ? <>이 학교는 중학구라 <b>{short} 교장의 전학 허가</b>로 받아요. 전입신고 뒤 학교에 연락해 전입학 서류를 내요.</>
          : <>이 학교는 학교군이라 새 주소를 맡은 <b>{ofc}</b>에 전입학 배정을 신청하면, 교육장이 학교군 안에서 추첨·배정해요. 원하는 학교로 꼭 배정되는 건 아니에요.</>}</span></li>
        <li><b>다른 시·도에서 이사 올 때</b><span>순서는 같지만 서류와 기한은 <b>이사 오는 지역(이 학교 쪽) 교육청 규칙</b>을 따라요. 다니던 학교에서 전학용 재학증명서를 떼고, {ofc}에 먼저 전화해 필요한 서류를 물어보세요.</span></li>
      </ol>
      <div className="transfer-svc">
        <p><b>공공 서비스로 신청하기</b></p>
        <ul>
          <li><a href={GOV24_MID} target="_blank" rel="noopener">정부24 「중학교 전입·편입학배정신청」</a>: 전국 공통 민원이에요. {own ? '학교군 학교에 배정받을 때 쓰는 민원이고, 이 학교처럼 중학구 학교는 학교에 바로 신청하는 곳이 많아요.' : <>새 주소를 맡은 <b>{ofc}</b>에 방문해 배정원서와 전학용 재학증명서를 내면, 근무시간 안에 3시간이면 배정돼요.</>}</li>
          <li><b>등본은 안 내도 될 수 있어요</b>: 신청할 때 행정정보 공동이용에 동의하면 담당자가 주민등록을 직접 확인해요. 동의하지 않으면 등본을 내야 해요.</li>
          <li>서울처럼 교육청 누리집에서 <b>온라인 전학 배정</b>을 받는 곳도 있어요. 없는 곳은 교육지원청 방문이에요.</li>
          <li>전입신고는 정부24에서 온라인으로 할 수 있지만, 전입신고만으로 전학이 되지는 않아요. 전학 신청은 따로 해야 해요.</li>
        </ul>
      </div>
      <p className="meta" style={{ marginTop: 4 }}><b>대개 필요한 서류</b> · 새 주소가 나온 주민등록등본 · 전학용 재학증명서(발급 뒤 며칠 안에 내야 해요, 기한은 지역마다 달라요) · 부모 가운데 한 분만 함께 이사하면 가족관계증명서 등 추가 서류</p>
      {free || shared ? <p className="next-mid">{free ? '이 학교에는 이웃 구역에서도 고를 수 있는 자유학구가 있어요.' : '이 학교에는 이웃 구역과 함께 쓰는 공동 구역이 있어요.'} 그 동네에 살면 이사 없이 이 학교를 고를 수 있는지 {ofc}에 물어보세요.</p> : null}
      <p className="meta">3학년은 고등학교 입학 내신 때문에 보통 10월 말까지만 전학을 받아요(예: 광주 2026학년도는 10월 31일까지), 일정을 미리 학교와 상의하세요 · 근거: <a href={LAW73} target="_blank" rel="noopener">초·중등교육법 시행령 제73조</a>(학교군은 교육장 추첨·배정, 중학구는 학교장 허가) · 서류와 방법은 시·도와 교육지원청마다 달라 꼭 {ofc}에 확인하세요 · 더 보기: <a href={EASYLAW_MOVE} target="_blank" rel="noopener">찾기쉬운 생활법령정보 「아이 전학시키기」</a></p>
    </section>
  );
}
