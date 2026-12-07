import { toLite } from '@/lib/lite';
import FavoritesView from '@/components/FavoritesView';
import { getPolicies, getSchools, policyMatches } from '@/lib/data';
import { zoneKind } from '@/components/SchoolGuide';

export const dynamic = 'force-dynamic';
export const metadata = { title: '관심학교', robots: { index: false, follow: true } };

export default async function FavoritesPage() {
  const [schools, policies] = await Promise.all([getSchools(), getPolicies()]);
  // 학교 화면 '확인할 지원'과 같은 기준(이 학교 대상 + 이 시·군 공통, 안내 제외)
  const policyCount = Object.fromEntries(schools.map((s) => [s.slug, policyMatches(policies, s).filter((m) => (m.fit === 'school' || m.fit === 'region') && m.policy.kind !== 'info').length]).filter(([, n]) => n));
  const zones = Object.fromEntries(schools.filter((s) => s.catchment).map((s) => [s.slug, zoneKind(s)]));
  return <><h1>관심학교</h1><FavoritesView schools={schools.map((s) => toLite(s, { care: true }))} policyCount={policyCount} zones={zones} /></>;
}
