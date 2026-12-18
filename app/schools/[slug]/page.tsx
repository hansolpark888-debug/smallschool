import type { Metadata } from 'next';
import Link from 'next/link';
import Dots from '@/components/Dots';
import { notFound } from 'next/navigation';
import { SchoolBadge } from '@/components/Badge';
import CopyButton from '@/components/CopyButton';
import SchoolCheer from '@/components/SchoolCheer';
import { SchoolSummary, TransferSteps, AskList, StickyActions } from '@/components/SchoolGuide';
import FavButton from '@/components/FavButton';
import AutoDraftView from '@/components/AutoDraftView';
import { getAutoDraft, getPolicies, getSchool, policyMatches } from '@/lib/data';
import SchoolPolicies from '@/components/SchoolPolicies';
import { fmtDate, maskCount, perClass } from '@/lib/format';
import TagBasis from '@/components/TagBasis';
import ZoneMap from '@/components/ZoneMap';
import { Arrivals, PerChild } from '@/components/SchoolInsights';
import { getInsight } from '@/lib/insights';
import { isDemoMode } from '@/lib/config';
import { DETAILED_SIDO, sidoLabel } from '@/lib/regions';
import ShareBox from '@/components/ShareBox';
import YouTube from '@/components/YouTube';
import VisitPing from '@/components/VisitPing';
import { NextMiddle, Feeders, RuralAdmission } from '@/components/MiddleLinks';
import { absUrl, areaPath, jsonLdString, schoolDescription, schoolJsonLd } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = await getSchool((await params).slug);
  if (!s) return { title: '학교를 찾을 수 없음', robots: { index: false } };
  const isSample = s.verification_status === 'sample';
  const title = `${s.name} (${sidoLabel(s.region_sido)} ${s.region_sigungu})`;
  const description = schoolDescription(s) + (isSample ? ' (가상 예시)' : '');
  const url = `/schools/${s.slug}`;
  return { title, description, alternates: { canonical: url }, robots: isSample ? { index: false } : undefined, openGraph: { title: s.name, description, url } };
}

export default async function SchoolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [s, all] = await Promise.all([getSchool(slug), getPolicies()]);
  if (!s) notFound();
  const matches = policyMatches(all, s);
  const pols = matches.filter((m) => m.fit !== 'not');
  // 학교가 직접 고친 적이 없을 때만 홈페이지 자동 초안을 기본값으로 보여 줌
  const auto = !s.school_edited_at ? await getAutoDraft(s.id, { publishedOnly: true }) : null;
  const ov = s.overrides || {};
  const pc = perClass(s);
  const isSample = s.verification_status === 'sample';
  const detailed = DETAILED_SIDO.includes(s.region_sido) || !!s.intro;
  // 데이터베이스 모드에서 아직 데이터베이스에 없는 학교(앱 안 기본 자료만)는 댓글·고치기를 열지 않음
  const inDb = isDemoMode || !s.id.startsWith('si-');
  const ovNote = (f: 'total_students' | 'total_classes', unit: string) => ov[f] ? <span className="ov">학교 수정 · 공개자료 값 {String(ov[f]!.public ?? '—')}{unit}</span> : null;
  const ld = schoolJsonLd(s);
  const ins = getInsight(s.public_id || s.id);
  const mid = s.level === 'middle';
  return (
    <>
      {isSample ? null : <VisitPing slug={s.slug} />}
      {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} /> : null}
      {mid
        ? <nav className="meta"><Link href="/middle">작은 중학교</Link> › {sidoLabel(s.region_sido)} › {s.region_sigungu} › {s.name}</nav>
        : <nav className="meta"><Link href="/schools">학교 찾기</Link> › <Link href={areaPath(s.region_sido)}>{sidoLabel(s.region_sido)}</Link> › <Link href={`${areaPath(s.region_sido)}#sg-${encodeURIComponent(s.region_sigungu)}`}>{s.region_sigungu}</Link> › {s.name}</nav>}
      <header className="detail-head">
        <div className="row"><SchoolBadge s={s} /><span className="meta">{s.region_sigungu} <span className="area">{sidoLabel(s.region_sido)}</span> · {s.type}</span></div>
        <div className="card-head"><h1>{s.name}</h1><FavButton slug={s.slug} name={s.name} /></div>
        <p className="i18n-only ko-name" data-no-i18n lang="ko">{s.name}</p>
        {s.slogan ? <p className="slogan">{s.slogan}</p> : null}
        {s.special_add ? <p className="special-note"><b>특별 추가</b> · {s.special_add} 학교 수·통계에는 넣지 않았어요.</p> : null}
        {isSample ? <p className="meta warn-text">가상 예시 학교 · 연락처 연결 안 됨</p> : null}
        {s.verification_status === 'school_submitted' ? <p className="meta">학교 제출 정보(관리자 승인)</p> : null}
        <SchoolSummary s={s} matches={matches} />
      </header>

      {auto ? <AutoDraftView d={auto} /> : null}
      <section className="section"><h2>교육 활동</h2>
        {s.intro_title ? <p className="intro-title">{s.intro_title}</p> : null}
        {s.intro ? s.intro.split(/\n\s*\n/).map((para, i) => <p className="intro" key={i}>{para.trim()}</p>) : null}
        {s.tags.length ? <div className="tags">{s.tags.map((t) => <span className="tag" key={t}>{t}</span>)}</div> : null}
        {s.activities?.length ? <div className="acts">{s.activities.map((a) => <Link className="act" key={a} href={`/schools?q=${encodeURIComponent(a)}`}>{a}</Link>)}</div> : null}
        <TagBasis s={s} />
        {s.intro
          ? null
          : mid ? <p className="meta">중학교 소개와 특색교육은 아직 정리 전이에요.{s.website ? <> 자세한 교육 활동은 <a href={s.website} target="_blank" rel="noopener noreferrer">학교 홈페이지</a>에서 볼 수 있어요.</> : null}</p>
          : !detailed ? <p className="meta">{sidoLabel(s.region_sido)} 지역 학교 소개와 특색교육은 차례로 정리하고 있어요.{s.website ? <> 자세한 교육 활동은 <a href={s.website} target="_blank" rel="noopener noreferrer">학교 홈페이지</a>에서 볼 수 있어요.</> : null}</p>
          : <p className="meta"><b>확인 안 됨</b>: 학교 소개 없음.{s.homepage_collected_at ? (Object.values(s.tag_basis || {}).some((b) => /자동 (분석|판독)/.test(b)) ? '' : ' 홈페이지에서 근거 글을 찾지 못했어요.') : (s.verification_status === 'verified_public' ? '' : '')}{s.website ? <> <a href={s.website} target="_blank" rel="noopener noreferrer">학교 홈페이지</a>에서 직접 볼 수 있어요.</> : null}</p>}
      </section>

      {s.programs && s.programs.length ? (
        <section className="section"><h2>대표 프로그램</h2>
          <div className="programs">{s.programs.map((p, i) => <div className="program" key={i}><b>{p.title}</b><p>{p.desc}</p></div>)}</div>
        </section>) : null}

      {s.youtube_id ? (
        <section className="section"><h2>학교 영상</h2>
          <YouTube id={s.youtube_id} title={s.youtube_title || `${s.name} 홍보영상`} />
          <p className="meta"><a href={`mailto:azage@naver.com?subject=${encodeURIComponent(`[작은학교 이음] 영상 신고: ${s.name}`)}`}>영상 신고</a></p>
        </section>) : null}

      <section className="section"><h2>학생·학급 현황</h2>
        <div className="big-stats">
          <div className="big-stat"><div className="n">{s.total_students ?? '—'}</div><div className="l">전체 학생(명)</div>{ovNote('total_students', '명')}</div>
          <div className="big-stat"><div className="n">{s.total_classes ?? '—'}</div><div className="l">학급 수{pc != null ? ` · 학급당 평균 ${pc}명` : ''}</div>{ovNote('total_classes', '학급')}</div>
        </div>
        {s.grades.length ? (
          <div className="grade-bars" role="list" aria-label="학년별 학생 수">
            {s.grades.map((g) => (
              <div className="grade-bar" role="listitem" key={g.grade}><span>{g.grade}학년</span><Dots n={g.students} label={`${g.grade}학년 ${maskCount(g.students)}`} /><span className="v">{maskCount(g.students)}</span></div>
            ))}
          </div>) : null}
        {ov.grades ? <p className="ov">학년별 학생 수는 학교가 고친 값이에요.</p> : null}
        {s.school_note ? <p className="school-note">{s.school_note}</p> : null}
        <Arrivals d={ins} />
        <p className="meta">재학생 수(모집 인원 아님){s.school_edited_at ? ` · 학교 수정 ${fmtDate(s.school_edited_at)}` : ''}</p>
      </section>

      <PerChild d={ins} students={s.total_students} edited={!!ov.total_students} />

      <section className="section"><h2>생활·통학 정보</h2>
        <dl className="kv">
          {mid ? null : <><dt>돌봄</dt><dd>{s.care || '학교에 문의해 주세요'}</dd></>}
          <dt>통학</dt><dd>{s.transport || <><b>확인 필요</b> · 통학버스·택시 운행은 학교에 물어보세요{inDb && !isSample ? <span className="meta dd-note">학교 담당자라면 <Link href={`/school/fix/${s.slug}`}>정보 고치기</Link>에서 채워 주세요</span> : null}</>}</dd>
          <dt>{mid ? '학교군·중학구' : '학구(학교 구역)'}</dt><dd>{s.catchment || (s.office ? `학구와 전입 요건은 ${s.office}에 확인해 주세요.` : '관할 교육지원청 확인 필요')}{s.catchment_basis ? <span className="meta dd-note">근거: <a href={s.catchment_basis.url} target="_blank" rel="noopener">{s.catchment_basis.office} 「{s.catchment_basis.title}」({s.catchment_basis.date})</a> · 정확한 배정은 교육지원청에 확인</span> : s.catchment_source ? <span className="meta dd-note">{s.catchment_source} · 정확한 배정은 교육지원청에 확인</span> : null}</dd>
          {s.housing_note ? <><dt>주거</dt><dd>{s.housing_note}</dd></> : null}
          {s.address ? <><dt>주소</dt><dd>{s.address}</dd></> : null}
          <dt>홈페이지</dt><dd>{s.website ? <a href={s.website} target="_blank" rel="noopener noreferrer">{s.website}</a> : '등록되지 않음'}</dd>
          {s.teachers != null ? <><dt>교사 수</dt><dd>{s.teachers}명</dd></> : null}
          <dt>마지막 확인일</dt><dd>{fmtDate(s.last_checked)}</dd>
        </dl>
        {mid ? null : <ZoneMap id={s.public_id || s.id} name={s.name} url={s.schoolzone_url} sido={s.region_sido} />}
      </section>

      {mid ? <Feeders id={s.id} office={s.office} /> : <NextMiddle id={s.public_id || s.id} office={s.office} />}
      {mid && s.type === '읍·면 지역' ? <RuralAdmission /> : null}

      {mid ? null : <section className="section"><h2>이 학교로 전학 오려면</h2>
        <TransferSteps s={s} />
      </section>}

      <section className="section"><h2 id="support-h">이 학교로 전학·이사할 때 확인할 지원</h2>
        {mid ? <p className="meta">중학교에 맞는 지원 정책은 아직 정리 전이에요. 지역 정책은 대상 학교급(초·중)을 꼭 확인해 주세요.</p> : !detailed && !pols.length ? <p className="meta">{sidoLabel(s.region_sido)} 지역 지원정책은 정리 중이에요.</p> : matches.length ? <SchoolPolicies matches={matches} schoolName={s.name} sigungu={s.region_sigungu} /> : <p className="meta">이 지역에 확인된 정책 정보가 아직 없어요.</p>}
        <p className="meta">신청 전 기관 공고 확인 · <Link href="/support">전체 보기</Link></p>
      </section>

      <section className="contact" aria-labelledby="contact-h"><h2 id="contact-h">방문·상담 문의</h2>
        <p>{s.consultation || '학교 교무실로 전화해 방문 날짜를 정해 보세요.'}</p>
        <div><p className="meta">학교 공식 전화{isSample ? ' (가상 번호)' : ''}</p><p className="phone" id="phone">{s.official_phone || '등록되지 않음'}</p></div>
        <div className="row">
          {s.official_phone ? <CopyButton text={s.official_phone} label="번호 복사" okMsg="전화번호를 복사했어요." /> : null}
          {s.official_phone && !isSample ? <a className="btn small" href={`tel:${s.official_phone.replace(/[^0-9+]/g, '')}`}>전화 걸기</a> : null}
        </div>
        <AskList />
      </section>

      {isSample ? null : (
        <section className="section school-tools"><h2>이 학교 알리기</h2>
          <ShareBox name={s.name} url={absUrl(`/schools/${s.slug}`)} />
          <div className="row">{inDb ? <Link className="btn ghost small" href={`/school/fix/${s.slug}`}>학교 담당자: 정보 고치기</Link> : null}<Link className="btn ghost small" href={`/schools/${s.slug}/promo`}>홍보 카드·배너</Link></div>
        </section>)}
      {isSample ? null : <SchoolCheer slug={s.slug} name={s.name} />}
      {isSample ? null : <StickyActions phone={s.official_phone} slug={s.slug} name={s.name} />}
    </>
  );
}
