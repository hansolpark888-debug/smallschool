import Link from 'next/link';
import type { Policy } from '@/lib/types';
import { getSchoolNear, getVillage, n, villagePath, type Near } from '@/lib/village';

// '구례군 구례군보건의료원'처럼 겹치면 지역 이름은 뺌
const at = (x: Near) => (x.name.startsWith(x.where.replace(/^광주 /, '')) ? x.name : `${x.where} ${x.name}`);

// 학교 화면 안 '이 마을에서 살면' 칸: 다섯 줄만. 순위·불리한 숫자 없이, 0곳이면 '가장 가까운 곳'으로.
export default function VillageCard({ schoolId, schoolName, sigungu, policies }: { schoolId: string; schoolName: string; sigungu: string; policies: Policy[] }) {
  const v = getVillage(sigungu);
  if (!v) return null;
  const near = getSchoolNear(schoolId);
  const local = policies.filter((p) => p.sigungu === sigungu && p.category === '전입·정주');
  const others = v.schools - 1;
  const short = schoolName.replace(/등학교$/, '');
  return (
    <section className="section village-card" aria-labelledby="village-h">
      <h2 id="village-h">{short}가 있는 {sigungu}에서 살면</h2>
      <ul className="village-lines">
        <li><span className="vl-k">아플 때</span><span>병원·의원 {n(v.clinics)}곳, 약국 {n(v.pharmacies)}곳{v.health ? `, 보건소·보건지소·진료소 ${n(v.health)}곳` : ''}</span></li>
        <li><span className="vl-k">소아과</span><span>{v.ped ? <>군 안에 소아청소년과 전문의가 있는 곳 {v.ped}곳</> : near ? <>가장 가까운 소아청소년과 전문의는 {at(near.ped)} <span className="meta">(학교에서 직선 약 {Math.round(near.ped.km)}km)</span></> : '확인 중'}</span></li>
        <li><span className="vl-k">출산</span><span>{v.birth ? <>군 안에 분만 가능한 병원 {v.birth}곳</> : near ? <>가장 가까운 분만 병원은 {at(near.birth)}{near.birth.night ? ' (야간 분만 가능)' : ''} <span className="meta">(직선 약 {Math.round(near.birth.km)}km)</span></> : '확인 중'}</span></li>
        {local.length ? <li><span className="vl-k">이사 오면</span><span>{local[0].short || local[0].title}{local.length > 1 ? ` 외 ${local.length - 1}건` : ''}{local[0].status === 'press' ? <span className="meta"> · 보도 기준</span> : null}</span></li> : null}
        {others > 0 ? <li><span className="vl-k">작은학교</span><span>{sigungu}에는 이 학교 말고도 작은학교가 {others}곳 더 있어요.</span></li> : null}
      </ul>
      <p className="row"><Link className="btn small secondary" href={villagePath(sigungu)}>{sigungu} 전체 보기</Link></p>
    </section>
  );
}
