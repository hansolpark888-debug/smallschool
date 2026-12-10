import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSchools } from '@/lib/data';
import { LISTS, listBySlug } from '@/lib/lists';
import { groupOf, SIDO_ORDER } from '@/lib/regions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const l = listBySlug((await params).kind);
  if (!l) return { title: '목록을 찾을 수 없음', robots: { index: false } };
  const n0 = (await getSchools()).filter((s) => s.verification_status !== 'sample' && !s.special_add && l.pick(s)).length;
  const n = l.ranked ? Math.min(n0, l.ranked.limit) : n0;
  return { title: `${l.title} ${n}곳`, description: l.lead, alternates: { canonical: `/lists/${l.slug}` } };
}

export default async function ListPage({ params }: { params: Promise<{ kind: string }> }) {
  const l = listBySlug((await params).kind);
  if (!l) notFound();
  const list = (await getSchools()).filter((s) => s.verification_status !== 'sample' && !s.special_add && l.pick(s));
  const ranked = l.ranked ? [...list].sort((a, b) => l.ranked!.by(a) - l.ranked!.by(b) || a.name.localeCompare(b.name, 'ko')).slice(0, l.ranked.limit) : null;
  const groups = SIDO_ORDER.map((a) => [a, list.filter((s) => groupOf(s.region_sido) === a).sort((x, y) => x.region_sigungu.localeCompare(y.region_sigungu, 'ko') || x.name.localeCompare(y.name, 'ko'))] as const).filter(([, v]) => v.length);
  return (
    <>
      <nav className="meta"><Link href="/stats">작은학교 통계</Link> › {l.title}</nav>
      <h1>{l.title} {ranked ? ranked.length : list.length}곳</h1>
      <p>{l.lead}</p>
      <p className="meta">출처: {l.source}</p>
      {l.note ? <p className="meta">{l.note}</p> : null}
      {ranked ? <ol className="region-list">{ranked.map((s) => <li key={s.slug}><Link href={`/schools/${s.slug}`}>{s.name}</Link> <span className="meta">{groupOf(s.region_sido)} {s.region_sigungu} · {l.ranked!.show(s)}</span></li>)}</ol> : null}
      {ranked ? null : groups.map(([a, v]) => (
        <section className="section" key={a}><h2>{a} <span className="meta">{v.length}곳</span></h2>
          <ul className="region-list">{v.map((s) => <li key={s.slug}><Link href={`/schools/${s.slug}`}>{s.name}</Link> <span className="meta">{s.region_sigungu} · 학생 {s.total_students ?? '—'}명{l.slug === 'rural-study' && s.support_note ? ` · ${s.support_note}` : ''}</span></li>)}</ul>
        </section>))}
      <p className="meta">다른 목록: {LISTS.filter((x) => x.slug !== l.slug).map((x) => <Link key={x.slug} href={`/lists/${x.slug}`}>{x.title}</Link>)} · <Link href="/stats">전국 작은학교 통계</Link> · <Link href="/schools">학교 찾기</Link></p>
    </>
  );
}
