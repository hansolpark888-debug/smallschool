import { Suspense } from 'react';
import SchoolFinder from '@/components/SchoolFinder';
import { getSchools } from '@/lib/data';
import { REGIONS, TAGS } from '@/lib/sample-data';
import { SCHOOL_TYPES } from '@/lib/school-types';

export const dynamic = 'force-dynamic';
export const metadata = { title: '학교 찾기' };

export default async function SchoolsPage() {
  const schools = await getSchools();
  return (
    <>
      <Suspense fallback={<p className="meta">불러오는 중…</p>}>
        <SchoolFinder schools={schools} regions={REGIONS} tags={TAGS} types={SCHOOL_TYPES} />
      </Suspense>
    </>
  );
}
