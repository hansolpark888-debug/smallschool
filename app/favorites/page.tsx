import { toLite } from '@/lib/lite';
import FavoritesView from '@/components/FavoritesView';
import { getPolicies, getSchools, policiesFor } from '@/lib/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: '관심학교', robots: { index: false, follow: true } };

export default async function FavoritesPage() {
  const [schools, policies] = await Promise.all([getSchools(), getPolicies()]);
  const policyCount = Object.fromEntries(schools.map((s) => [s.slug, policiesFor(policies, s).length]).filter(([, n]) => n));
  return <><h1>관심학교</h1><FavoritesView schools={schools.map((s) => toLite(s, { care: true }))} policyCount={policyCount} /></>;
}
