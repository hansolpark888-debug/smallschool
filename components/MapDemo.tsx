import Link from 'next/link';
import type { School } from '@/lib/types';
import M from '@/lib/jn-map.json';

// 전남·광주 실제 시군구 경계(통계청 2013, 단순화) 위에 학교 위치(공시 주소 기준 좌표)를 점으로 찍습니다.
export default function MapDemo({ schools, favs = [], sel = '' }: { schools: School[]; favs?: string[]; sel?: string }) {
  const x = (lng: number) => (lng - M.lng0) * M.kx * M.sc;
  const y = (lat: number) => (M.lat1 - lat) * M.sc;
  const gj = M.regions.filter((r) => r.area === '광주권');
  const gx = gj.reduce((a, r) => a + r.cx, 0) / gj.length, gy = gj.reduce((a, r) => a + r.cy, 0) / gj.length;
  const placed = schools.filter((s) => s.lat != null && s.lng != null);
  return (
    <figure className="map-box" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${M.w} ${M.h}`} role="img" aria-label="전남광주 학교 위치 지도">
        {M.regions.map((r) => <path key={r.name + r.area} className={'map-rg' + (r.area === '광주권' ? ' gj' : '') + (r.name === sel ? ' on' : '')} d={r.d}><title>{r.name}</title></path>)}
        {placed.map((s) => (
          <Link key={s.slug} href={`/schools/${s.slug}`} className={'pin' + (favs.includes(s.slug) ? ' fav' : '')} aria-label={s.name}>
            <circle cx={x(s.lng!).toFixed(1)} cy={y(s.lat!).toFixed(1)} r={2.4}><title>{s.name}</title></circle>
          </Link>
        ))}
        {M.regions.filter((r) => r.area !== '광주권').map((r) => <text key={r.name} className="map-name" x={r.cx} y={r.cy}>{r.name.replace(/(시|군)$/, '')}</text>)}
        <text className="map-name gj" x={gx.toFixed(1)} y={(gy - 9).toFixed(1)}>광주</text>
      </svg>
      <figcaption className="map-src">경계: 통계청(2013) · 위치는 대략값</figcaption>
    </figure>
  );
}
