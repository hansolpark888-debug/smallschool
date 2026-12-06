'use client';
// 전국 지도: 시도 경계(전체 보기) → 시도를 고르면 그 시도의 시군구 경계로 확대. 학교는 공시 좌표에 점으로 찍습니다.
// 경계 자료: public/kr-map.json (통계청 행정구역 경계 2025.1, vuski/admdongkor 가공본을 합쳐 단순화, scripts/build-kr-map.py)
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { sidoLabel } from '@/lib/regions';
import type { School } from '@/lib/types';

type Shape = { d: string; cx: number; cy: number; bbox: [number, number, number, number] };
type MapData = { w: number; h: number; lng0: number; lat1: number; kx: number; s: number; sido: (Shape & { sido: string })[]; sigungu: (Shape & { sido: string; name: string; dx?: number })[] };
let cache: Promise<MapData> | null = null;

export default function KrMap({ schools, favs = [], area = '', sel = '', onPick }: {
  schools: Pick<School, 'slug' | 'name' | 'lat' | 'lng' | 'region_sido' | 'region_sigungu'>[]; favs?: string[]; area?: string; sel?: string;
  onPick?: (p: { area: string; sigungu?: string }) => void;
}) {
  const [M, setM] = useState<MapData | null>(null);
  useEffect(() => { cache = cache || fetch('/kr-map.json').then((r) => r.json()); cache.then(setM).catch(() => { cache = null; }); }, []);
  if (!M) return <figure className="map-box kmap" style={{ margin: 0, aspectRatio: '1 / 1' }} aria-busy="true" />;
  const x = (lng: number) => (lng - M.lng0) * M.kx * M.s;
  const y = (lat: number) => (M.lat1 - lat) * M.s;
  const sd = area ? M.sido.find((r) => r.sido === area) : null;
  // 보기 범위: 시도를 고르면 그 시도 + 여백, 아니면 전국(울릉·독도는 오른쪽 위 작은 상자 없이 그대로)
  const sgg = sd ? M.sigungu.filter((r) => r.sido === area) : [];
  // 멀리 떨어진 섬 군(울릉군)은 시도를 확대할 때 본토 옆으로 옮겨 그림
  const shift: Record<string, number> = {}; for (const r of sgg) if (r.dx) shift[r.name] = r.dx;
  const dxOf = (sg: string) => (sd && shift[sg]) || 0;
  let vb: [number, number, number, number];
  if (sd) {
    let [x0, y0, x1, y1] = sd.bbox;
    for (const r of sgg) if (r.dx) { x1 = Math.max(x1, r.bbox[0] + r.dx + Math.min(r.bbox[2] - r.bbox[0], 16) + 2); y0 = Math.min(y0, r.bbox[1] - 2); y1 = Math.max(y1, r.bbox[3] + 2); }
    let w = x1 - x0, h = y1 - y0;
    const pad = Math.max(w, h) * 0.06 + 1; x0 -= pad; y0 -= pad; w += pad * 2; h += pad * 2;
    // 화면 비율을 가로:세로 1:0.75 ~ 1:1.1 사이로 맞춤(가운데 정렬)
    if (h / w < 0.75) { y0 -= (w * 0.75 - h) / 2; h = w * 0.75; } else if (h / w > 1.1) { x0 -= (h / 1.1 - w) / 2; w = h / 1.1; }
    vb = [x0, y0, w, h];
  } else vb = [8, 0, M.w - 8, M.h];
  const k = vb[2] / 560; // 화면 크기 기준 비율(전국 보기 = 약 1)
  const placed = schools.filter((s) => s.lat != null && s.lng != null);

  return (
    <figure className="map-box kmap" style={{ margin: 0 }}>
      <svg viewBox={vb.map((v) => v.toFixed(1)).join(' ')} role="img" aria-label={(area ? sidoLabel(area) : '전국') + ' 작은학교 위치 지도'}>
        {M.sido.map((r) => (
          <path key={r.sido} className={'map-rg' + (area && r.sido !== area ? ' dim' : '') + (!area ? ' pick' : '')} d={r.d} vectorEffect="non-scaling-stroke"
            onClick={!area && onPick ? () => onPick({ area: r.sido }) : undefined}><title>{sidoLabel(r.sido)}</title></path>
        ))}
        {sgg.map((r) => (
          <path key={r.name} className={'map-rg sg pick' + (r.name === sel ? ' on' : '')} d={r.d} vectorEffect="non-scaling-stroke" transform={r.dx ? `translate(${r.dx} 0)` : undefined}
            onClick={onPick ? () => onPick({ area, sigungu: r.name === sel ? '' : r.name }) : undefined}><title>{r.name}</title></path>
        ))}
        {sgg.filter((r) => r.dx).map((r) => <rect key={'inset' + r.name} className="map-inset" x={r.bbox[0] + r.dx! - 2} y={r.bbox[1] - 2} width={Math.min(r.bbox[2] - r.bbox[0], 16) + 4} height={r.bbox[3] - r.bbox[1] + 4} rx={2} vectorEffect="non-scaling-stroke" />)}
        {placed.map((s) => (
          <Link key={s.slug} href={`/schools/${s.slug}`} className={'pin' + (favs.includes(s.slug) ? ' fav' : '')} aria-label={s.name}>
            <circle cx={(x(s.lng!) + dxOf(s.region_sigungu)).toFixed(2)} cy={y(s.lat!).toFixed(2)} style={{ r: `${((area ? 3 : 2.7) * k).toFixed(2)}px` } as React.CSSProperties} vectorEffect="non-scaling-stroke"><title>{s.name}</title></circle>
          </Link>
        ))}
        {(sd ? sgg.map((r) => ({ key: r.name, t: r.name.length > 2 ? r.name.replace(/(시|군)$/, '') : r.name, cx: r.cx + (r.dx || 0), cy: r.cy }))
          : M.sido.map((r) => ({ key: r.sido, t: sidoLabel(r.sido), cx: r.cx, cy: r.cy })))
          .map((l) => <text key={l.key} className="map-name" x={l.cx} y={l.cy} style={{ fontSize: `${(sd ? 12 : 13) * k}px`, strokeWidth: `${3 * k}px` }}>{l.t}</text>)}
      </svg>
      <figcaption className="map-src">경계: 통계청(2025) · 위치는 대략값</figcaption>
    </figure>
  );
}
