import { toLite } from '@/lib/lite';
import PrefsView from '@/components/PrefsView';
import { getPolicies, getSchools } from '@/lib/data';
import { TAGS } from '@/lib/sample-data';
import { AREAS as REGIONS } from '@/lib/regions';
import { SCHOOL_TYPES } from '@/lib/school-types';

export const dynamic = 'force-dynamic';
export const metadata = { title: '나의 조건', robots: { index: false, follow: true } };

export default async function PrefsPage() {
  const [schools, policies] = await Promise.all([getSchools(), getPolicies()]);
  return <><h1>나의 조건</h1><PrefsView schools={schools.map((s) => toLite(s))} policies={policies} regions={REGIONS} tags={TAGS} types={SCHOOL_TYPES} /></>;
}
