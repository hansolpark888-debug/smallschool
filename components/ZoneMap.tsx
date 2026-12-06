'use client';
// 학구도: 우리 학교 통학구역(남색), 함께 쓰는 공동통학구역(하늘), 이사 없이 올 수 있는 큰 학교 학구(노랑)
// 자료: 한국교육시설안전원 학구도 공공데이터(2026.9), public/zone-shapes.json (좌표=EPSG:5186 /5, y 뒤집음)
import { useEffect, useState } from 'react';

type Zone = { d: string; b: [number, number, number, number] };
type Info = { own: string[]; lim: string[]; jn: string[]; pt: [number, number] };
type Data = { zones: Record<string, Zone>; schools: Record<string, Info> };
// 전남·광주는 /zone-shapes.json, 그 밖의 시도는 /zones/<시도>.json (scripts/build-hakgu-national.py)
const FILE: Record<string, string> = { 서울: 'seoul', 부산: 'busan', 대구: 'daegu', 인천: 'incheon', 대전: 'daejeon', 울산: 'ulsan', 세종: 'sejong', 경기: 'gyeonggi', 강원: 'gangwon', 충북: 'chungbuk', 충남: 'chungnam', 전북: 'jeonbuk', 경북: 'gyeongbuk', 경남: 'gyeongnam', 제주: 'jeju' };
const cache: Record<string, Promise<Data>> = {};

export default function ZoneMap({ id, name, url, sido = '' }: { id: string; name: string; url?: string; sido?: string }) {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    const f = FILE[sido] ? `/zones/${FILE[sido]}.json` : '/zone-shapes.json';
    cache[f] = cache[f] || fetch(f).then((r) => r.json());
    cache[f].then(setData).catch(() => { delete cache[f]; setData(null); });
  }, [sido]);
  const info = data?.schools[id];
  if (!data || !info) return null;
  const b = [info.pt[0], info.pt[1], info.pt[0], info.pt[1]];
  for (const zid of [...info.lim, ...info.jn, ...info.own]) {
    const z = data.zones[zid]; if (!z) continue;
    b[0] = Math.min(b[0], z.b[0]); b[1] = Math.min(b[1], z.b[1]); b[2] = Math.max(b[2], z.b[2]); b[3] = Math.max(b[3], z.b[3]);
  }
  const w = b[2] - b[0], h = b[3] - b[1], pad = Math.max(w, h) * 0.06 + 20;
  const r = Math.max(w, h) * 0.014 + 4;
  const paths = (list: string[], cls: string) => list.map((zid) => data.zones[zid]?.d ? <path key={cls + zid} className={'zn ' + cls} d={data.zones[zid].d} /> : null);
  return (
    <figure className="zone-box">
      <svg viewBox={`${b[0] - pad} ${b[1] - pad} ${w + pad * 2} ${h + pad * 2}`} role="img" aria-label={`${name} 학구도`}>
        {paths(info.lim, 'lim')}{paths(info.jn, 'jn')}{paths(info.own, 'own')}
        <circle className="zn-pt" cx={info.pt[0]} cy={info.pt[1]} r={r.toFixed(0)} />
      </svg>
      <figcaption>
        <span className="zl-row">
          {info.own.length ? <span className="zl own">우리 학교 학구</span> : null}
          {info.jn.length ? <span className="zl jn">{info.own.length ? '함께 쓰는 학구' : '우리 학교 학구(공동)'}</span> : null}
          {info.lim.length ? <span className="zl lim">이사 없이 올 수 있는 곳</span> : null}
        </span>
        <a className="zone-link" href={url || 'https://schoolzone.emac.kr/'} target="_blank" rel="noopener noreferrer">{url ? '학구도 안내서비스에서 자세히 보기 ↗' : '학구도 안내서비스 열기 ↗'}</a>
      </figcaption>
    </figure>
  );
}
