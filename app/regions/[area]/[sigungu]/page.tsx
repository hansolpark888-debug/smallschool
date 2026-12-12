import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPolicies, getSchools, policyMatches } from '@/lib/data';
import { groupOf, JN } from '@/lib/regions';
import { areaPath } from '@/lib/seo';
import { getVillage, n, villageAsOf, villageSources } from '@/lib/village';

export const dynamic = 'force-dynamic';

// 시·군·구 화면 (작은마을): 가족이 묻는 순서대로. 순위·비교표 없음, 0곳이면 '가장 가까운 곳', 불리한 숫자(고령화율·빈집 등)는 싣지 않음.
async function load(rawArea: string, rawSg: string) {
  const area = groupOf(decodeURIComponent(rawArea));
  const sg = decodeURIComponent(rawSg);
  if (area !== JN) return null;
  const v = getVillage(sg);
  if (!v) return null;
  const [schools, all] = await Promise.all([getSchools(), getPolicies()]);
  const list = schools.filter((s) => groupOf(s.region_sido) === area && s.region_sigungu === sg && s.verification_status !== 'sample').sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const sido = list[0]?.region_sido || '전남권';
  const pols = policyMatches(all, { id: '', region_sido: sido, region_sigungu: sg }).filter((m) => m.fit !== 'not').map((m) => m.policy);
  const local = pols.filter((p) => p.sigungu === sg);
  return { area, sg, v, list, local, wide: pols.filter((p) => p.sigungu !== sg) };
}

export async function generateMetadata({ params }: { params: Promise<{ area: string; sigungu: string }> }): Promise<Metadata> {
  const p = await params;
  const d = await load(p.area, p.sigungu);
  if (!d) return { title: '지역을 찾을 수 없음', robots: { index: false } };
  return { title: `${d.sg}에서 살면 · 작은학교 ${d.list.length}곳`, description: `${d.sg}의 전입 혜택, 병원·약국, 작은학교를 공식 자료로 모았어요.` };
}

const KIND: Record<string, string> = { money: '돈', house: '집', school: '전학·통학', care: '교육·돌봄', info: '안내' };

export default async function SigunguPage({ params }: { params: Promise<{ area: string; sigungu: string }> }) {
  const p = await params;
  const d = await load(p.area, p.sigungu);
  if (!d) notFound();
  const { v, sg } = d;
  const kids = v.kids0_6 + v.kids7_12;
  const kinds = Object.entries(v.clinic_kinds).map(([k, c]) => `${k} ${c}`).join(' · ');
  return (
    <>
      <nav className="meta"><Link href="/schools">학교 찾기</Link> › <Link href={areaPath(d.area)}>{d.area}</Link> › {sg}</nav>
      <header className="detail-head">
        <p className="meta">작은마을 · {d.area}</p>
        <h1>{sg}에서 살면</h1>
        <div className="village-stats">
          <div><b>{n(v.population)}</b><span>사는 사람</span></div>
          <div><b>{n(kids)}</b><span>0~12세 아이</span></div>
          <div><b>{v.eupmyeon}</b><span>읍·면·동</span></div>
          <div><b>{d.list.length}</b><span>작은학교</span></div>
        </div>
        <p className="meta">주민등록 인구 {villageAsOf.population} 기준</p>
      </header>

      <section className="section"><h2>이 마을의 좋은 점</h2>
        <p className="meta"><b>준비 중</b> · {sg} 공식 자료를 바탕으로 소개글을 쓰고 있어요.</p>
      </section>

      <section className="section"><h2>이사 오면 받는 혜택</h2>
        {d.local.length ? (
          <ul className="village-pols">
            {d.local.map((p) => (
              <li key={p.id}>
                <b>{p.short || p.title}</b>{p.kind ? <span className="tag">{KIND[p.kind] || p.kind}</span> : null}
                {p.who ? <p className="meta">대상: {p.who}</p> : null}
                <p className="meta">{p.status === 'official' ? '공식 공고 확인' : p.status === 'press' ? '보도 기준' : '문의처'}{p.sources[0] ? <> · <a href={p.sources[0].url} target="_blank" rel="noopener noreferrer">출처</a></> : null}</p>
              </li>
            ))}
          </ul>
        ) : <p className="meta">{sg}만의 혜택은 아직 정리하지 못했어요. 군청 인구정책 담당에 물어보세요.</p>}
        {d.wide.length ? <p className="meta">전남광주 전체에 해당하는 혜택 {d.wide.length}건도 있어요 · <Link href="/support">지원정책 보기</Link></p> : null}
      </section>

      <section className="section"><h2>아플 때</h2>
        <dl className="kv">
          <dt>병원·의원</dt><dd>{n(v.clinics)}곳<span className="meta dd-note">{kinds}</span></dd>
          <dt>약국</dt><dd>{n(v.pharmacies)}곳</dd>
          {v.health ? <><dt>보건기관</dt><dd>{n(v.health)}곳<span className="meta dd-note">{Object.entries(v.health_kinds).map(([k, c]) => `${k} ${c}`).join(' · ')}</span></dd></> : null}
          <dt>소아청소년과</dt><dd>{v.ped ? `전문의가 있는 곳 ${v.ped}곳` : <>{sg} 안에는 아직 없어요. 학교마다 가장 가까운 곳을 학교 화면에 적어 뒀어요.</>}</dd>
          <dt>분만</dt><dd>{v.birth ? `분만 가능한 병원 ${v.birth}곳` : <>{sg} 안에는 없어요. 가까운 곳은 학교 화면에서 볼 수 있어요.</>}</dd>
          <dt>응급실</dt><dd className="meta">정리 중</dd>
        </dl>
        <p className="meta">병의원 {villageAsOf.medical} · 분만 {villageAsOf.birth} 기준 · 문 여는 시간은 기관에 확인</p>
      </section>

      <section className="section"><h2>{sg}의 작은학교 {d.list.length}곳</h2>
        <ul className="region-list">
          {d.list.map((s) => <li key={s.slug}><Link href={`/schools/${s.slug}`}>{s.name}</Link> <span className="meta">학생 {s.total_students ?? '—'}명{s.tags.length ? ` · ${s.tags.slice(0, 3).join(', ')}` : ''}</span></li>)}
        </ul>
      </section>

      <section className="section"><h2>돌봄·집·교통</h2>
        <p className="meta"><b>준비 중</b> · 어린이집·도서관·공공임대주택·버스 자료를 차례로 넣을 거예요.</p>
      </section>

      <section className="section"><h2>자료 출처</h2>
        <ul className="meta">
          {Object.values(villageSources).map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> (공공데이터포털)</li>)}
        </ul>
        <p className="meta">직선 거리는 실제 길보다 짧아요. 순위나 점수는 매기지 않아요.</p>
      </section>
    </>
  );
}
