import type { MetadataRoute } from 'next';
import { getMiddleSchools, getSchools } from '@/lib/data';
import { absUrl, areaPath } from '@/lib/seo';
import { groupOf } from '@/lib/regions';
import { LISTS } from '@/lib/lists';

// 검색엔진용 사이트맵: 공개 화면 + 시·도별 목록 + 학교 상세


export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const schools = (await getSchools()).filter((s) => s.verification_status !== 'sample');
  const middle = await getMiddleSchools();
  const areas = [...new Set(schools.map((s) => groupOf(s.region_sido)))];
  const day = (d?: string | null) => (d && !Number.isNaN(Date.parse(d)) ? new Date(d) : undefined);
  return [
    { url: absUrl('/'), changeFrequency: 'daily', priority: 1 },
    { url: absUrl('/schools'), changeFrequency: 'weekly', priority: 0.9 },
    { url: absUrl('/middle'), changeFrequency: 'weekly', priority: 0.8 },
    { url: absUrl('/match'), changeFrequency: 'monthly', priority: 0.8 },
    { url: absUrl('/news'), changeFrequency: 'daily', priority: 0.8 },
    { url: absUrl('/stats'), changeFrequency: 'monthly', priority: 0.7 },
    ...LISTS.map((l) => ({ url: absUrl(`/lists/${l.slug}`), changeFrequency: 'monthly' as const, priority: 0.7 })),
    { url: absUrl('/support'), changeFrequency: 'monthly', priority: 0.7 },
    { url: absUrl('/games'), changeFrequency: 'weekly', priority: 0.5 },
    { url: absUrl('/cheer'), changeFrequency: 'daily', priority: 0.4 },
    { url: absUrl('/game'), changeFrequency: 'daily', priority: 0.5 },
    { url: absUrl('/games/hop'), changeFrequency: 'daily', priority: 0.5 },
    { url: absUrl('/games/bak'), changeFrequency: 'daily', priority: 0.5 },
    { url: absUrl('/games/star'), changeFrequency: 'daily', priority: 0.5 },
    { url: absUrl('/games/farm'), changeFrequency: 'daily', priority: 0.5 },
    { url: absUrl('/games/snow'), changeFrequency: 'daily', priority: 0.5 },
    { url: absUrl('/games/relay'), changeFrequency: 'daily', priority: 0.5 },
    { url: absUrl('/about'), changeFrequency: 'yearly', priority: 0.3 },
    { url: absUrl('/privacy'), changeFrequency: 'yearly', priority: 0.1 },
    ...areas.map((a) => ({ url: absUrl(areaPath(a)), changeFrequency: 'weekly' as const, priority: 0.8 })),
    ...[...schools, ...middle].map((s) => ({ url: absUrl(`/schools/${s.slug}`), lastModified: day(s.school_edited_at) || day(s.last_checked) || day(s.synced_at), changeFrequency: 'monthly' as const, priority: 0.6 }))
  ];
}
