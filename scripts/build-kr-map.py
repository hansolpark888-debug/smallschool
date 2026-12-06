#!/usr/bin/env python3
"""전국 시도·시군구 경계 지도(public/kr-map.json) 만들기.

원자료: vuski/admdongkor 행정동 경계 ver20250101 (통계청 행정구역 경계 기반, 출처 표시)
  https://github.com/vuski/admdongkor
행정동을 시군구로 합치고(일반구는 시로 묶음: 수원시장안구 → 수원시), 시군구를 시도로 합칩니다.
광주·전남은 하나의 지역 '전남광주'로 합칩니다(사용자 요청 2026-12-06).

사용: python3 -I scripts/build-kr-map.py <HangJeongDong.geojson> public/kr-map.json
"""
import json, math, re, sys
from shapely.geometry import shape, MultiPolygon, Polygon
from shapely.ops import unary_union

SIDO = {'서울특별시': '서울', '부산광역시': '부산', '대구광역시': '대구', '인천광역시': '인천', '광주광역시': '전남광주',
        '대전광역시': '대전', '울산광역시': '울산', '세종특별자치시': '세종', '경기도': '경기', '강원특별자치도': '강원',
        '충청북도': '충북', '충청남도': '충남', '전북특별자치도': '전북', '전라남도': '전남광주', '경상북도': '경북',
        '경상남도': '경남', '제주특별자치도': '제주'}
LNG0, LAT1, KX, S = 124.55, 38.65, math.cos(math.radians(36)), 100.0

def sgg_name(sido, sgg):
    if sido == '세종': return '세종시'
    m = re.match(r'^(.+시)(.+구)$', sgg)
    return m.group(1) if m else sgg

def proj(x, y): return ((x - LNG0) * KX * S, (LAT1 - y) * S)

def path(geom, tol, min_area):
    geom = geom.simplify(tol, preserve_topology=True)
    polys = [geom] if isinstance(geom, Polygon) else list(getattr(geom, 'geoms', []))
    out = []
    for p in polys:
        if p.area < min_area: continue
        pts = [proj(x, y) for x, y in p.exterior.coords]
        s, last = [], None
        for x, y in pts:
            t = (round(x, 1), round(y, 1))
            if t != last: s.append(t); last = t
        if len(s) < 4: continue
        out.append('M' + 'L'.join(f'{x:g},{y:g}' for x, y in s[:-1]) + 'Z')
    return ''.join(out)

def label(geom):
    big = max(geom.geoms, key=lambda g: g.area) if isinstance(geom, MultiPolygon) else geom
    p = big.representative_point(); x, y = proj(p.x, p.y)
    return round(x, 1), round(y, 1)

def bbox(geom):
    a, b, c, d = geom.bounds; x0, y1 = proj(a, b); x1, y0 = proj(c, d)
    return [round(x0, 1), round(y0, 1), round(x1, 1), round(y1, 1)]

src = json.load(open(sys.argv[1], encoding='utf-8'))
groups = {}
for f in src['features']:
    p = f['properties']; sido = SIDO[p['sidonm']]
    key = (sido, sgg_name(sido, p['sggnm']))
    groups.setdefault(key, []).append(shape(f['geometry']).buffer(0))
sgg, by_sido = [], {}
for (sido, name), geoms in sorted(groups.items()):
    g = unary_union(geoms); by_sido.setdefault(sido, []).append(g)
    lx, ly = label(g)
    sgg.append({'sido': sido, 'name': name, 'd': path(g, 0.0025, 0.000004), 'cx': lx, 'cy': ly, 'bbox': bbox(g)})
sidos = []
# 울릉군은 경북 본토에서 130km 떨어져 있어, 경북을 확대할 때 본토 옆으로 옮겨 그립니다(inset). bbox 는 본토 기준.
INSET = {'울릉군'}
for sido, geoms in by_sido.items():
    g = unary_union(geoms); lx, ly = label(g)
    main = unary_union([x for x, r in zip(geoms, [r for r in sgg if r['sido'] == sido]) if r['name'] not in INSET])
    sidos.append({'sido': sido, 'd': path(g, 0.008, 0.00008), 'cx': lx, 'cy': ly, 'bbox': bbox(main)})
for r in sgg:
    if r['name'] in INSET:
        sb = next(x for x in sidos if x['sido'] == r['sido'])['bbox']
        r['dx'] = round(sb[2] + 4 - r['bbox'][0], 1)
w, h = proj(131.95, 33.05)
out = {'w': round(w, 1), 'h': round(h, 1), 'lng0': LNG0, 'lat1': LAT1, 'kx': round(KX, 6), 's': S,
       'source': '통계청 행정구역 경계(행정동, 2025.1) · vuski/admdongkor 가공본을 시군구·시도로 합쳐 단순화',
       'sido': sidos, 'sigungu': sgg}
json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(sidos), 'sido', len(sgg), 'sigungu')
