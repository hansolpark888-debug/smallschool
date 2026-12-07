import Link from 'next/link';
import { fmtDate, perClass } from '@/lib/format';
import type { School } from '@/lib/types';
import { SchoolBadge } from './Badge';
import FavButton from './FavButton';
import { sidoLabel } from '@/lib/regions';
import { fmtKm } from '@/lib/geo';
import SchoolArt from './SchoolArt';

export default function SchoolCard({ s, hits, km }: { s: School; hits?: string[] | null; km?: number }) {
  const pc = perClass(s);
  return (
    <article className="card">
      <div className="card-head">
        <SchoolArt s={s} variant="thumb" />
        <div className="stack" style={{ gap: 4, flex: 1, minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}><SchoolBadge s={s} /><span className="meta">{s.region_sigungu} <span className="area">{sidoLabel(s.region_sido)}</span> · {s.type}</span></div>
          <Link className="card-title" href={`/schools/${s.slug}`}>{s.name}</Link>
          {km != null ? <span className="km">내 위치에서 약 {fmtKm(km)} <span className="meta">(직선거리)</span></span> : null}
          {s.slogan ? <span className="meta">{s.slogan}</span> : null}
        </div>
        <FavButton slug={s.slug} name={s.name} />
      </div>
      <div className="stats">
        <span>학생 <b>{s.total_students ?? '—'}</b>명</span><span>학급 <b>{s.total_classes ?? '—'}</b></span>
        {pc != null ? <span>학급당 평균 <b>{pc}</b>명</span> : null}
      </div>
      <div className="tags">{s.tags.map((t) => <span className="tag" key={t}>{t}</span>)}</div>
      {s.special_programs?.length ? <p className="special-line"><b>특색</b>{s.special_programs[0].title}</p> : null}
      {hits ? <p className="match">{hits.length ? '나의 조건과 맞는 항목: ' + hits.join(', ') : '나의 조건과 맞는 항목 없음'}</p> : null}
      <p className="meta">기준일 {fmtDate(s.data_as_of)} · {s.source}{s.school_edited_at ? ' · 학교 수정 반영' : ''}</p>
    </article>
  );
}
