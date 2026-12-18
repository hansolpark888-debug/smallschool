#!/usr/bin/env python3
"""작은 중학교의 학교군·중학구 문장 + 작은 초등학교 → 이어지는 중학교 연결

원자료: 한국교육시설안전원 학구도 공공데이터(공공데이터포털, 기준일 2026-09-20)
  15159264 중학교학교군(SHP, EPSG:5186, EUC-KR)  15159266 학교학구도연계정보(CSV)  15159184 초중등학교위치(CSV)
  학교알리미 2026 공시: 중학교 학생수(APITYPE 09)·기본정보(APITYPE 0)
연결 방법: 초등학교 위치(좌표)가 들어 있는 중학교 학교군·중학구를 찾고, 그 구역에 속한 중학교를 가까운 순으로 적음.
  대부분 지역은 '졸업하는 초등학교'가 속한 학교군·중학구로 배정함(교육지원청 배정 안내). 좌표 기준이라 경계에 있는 학교는 다를 수 있어
  화면에 '정확한 배정은 교육지원청에 확인' 문구를 꼭 붙임.

사용: python3 -I scripts/build-middle-zones.py <중학교학교군 shp(확장자 빼고)> <연계 CSV> <위치 CSV> <중 학생수 json> <중 기본정보 json> \
        data/real-schools.json data/national-schools.json data/special-schools.json data/middle/middle-schools.json
출력: data/middle/middle-zones.json  (중학교 id → 구역 문장·이 구역 작은 초등학교), data/hakgu/elem-to-middle.json (초등 id → 중학교 목록)
"""
import csv, json, math, sys, warnings
from collections import defaultdict
warnings.filterwarnings('ignore')
import shapefile
from pyproj import Transformer
from shapely.geometry import shape, Point
from shapely.strtree import STRtree

shp, link_csv, loc_csv, st_json, ba_json, real_json, nat_json, sp_json, mid_json = sys.argv[1:10]
to5186 = Transformer.from_crs('EPSG:4326', 'EPSG:5186', always_xy=True)
norm = lambda n: n.replace(' ', '')
short = lambda n: n.replace('초등학교', '초').replace('중학교', '중').replace('분교장', '분교')

def km(a, b):
    if None in (a[0], a[1], b[0], b[1]): return None
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return round(6371 * math.hypot(x, y), 1)

loc = {}; by_name = defaultdict(list)
for r in csv.DictReader(open(loc_csv, encoding='utf-8-sig')):
    try: r['lat'], r['lng'] = float(r['위도']), float(r['경도'])
    except ValueError: r['lat'] = r['lng'] = None
    loc[r['학교ID']] = r; by_name[(r['학교급구분'], norm(r['학교명']))].append(r['학교ID'])
members = defaultdict(list); zones_of = defaultdict(list)
for r in csv.DictReader(open(link_csv, encoding='utf-8-sig')):
    if r['학교급구분'] == '중학교': members[r['학구ID']].append(r['학교ID']); zones_of[r['학교ID']].append(r['학구ID'])

# 학교알리미 중학교(전체) 학생 수·좌표 → 학구도 B코드 짝짓기(이름 같고 가장 가까운 곳)
st = {r['SCHUL_CODE']: r for r in json.load(open(st_json))['list'] if (r.get('COL_S_SUM') or 0) > 0}
ba = {r['SCHUL_CODE']: r for r in json.load(open(ba_json))['list']}
b2s = {}
for code, r in st.items():
    cand = by_name.get(('중학교', norm(r['SCHUL_NM'])), [])
    b = ba.get(code, {})
    if len(cand) > 1 and b.get('LTTUD'):
        cand = [min(cand, key=lambda i: km((b['LTTUD'], b['LGTUD']), (loc[i]['lat'], loc[i]['lng'])) or 1e9)]
    # 이름만 같고 다른 지역 학교와 짝지어지지 않게, 학교알리미 좌표와 3km 안일 때만 짝지음
    if len(cand) == 1 and b.get('LTTUD'):
        d = km((b['LTTUD'], b['LGTUD']), (loc[cand[0]]['lat'], loc[cand[0]]['lng']))
        if d is None or d > 3: cand = []
    if len(cand) == 1: b2s[cand[0]] = code
s2b = {v: k for k, v in b2s.items()}

rd = shapefile.Reader(shp, encoding='cp949')
geoms, zid, zinfo = [], [], {}
for sr in rd.iterShapeRecords():
    d = sr.record.as_dict(); g = shape(sr.shape.__geo_interface__)
    if not g.is_valid: g = g.buffer(0)
    geoms.append(g); zid.append(d['HAKGUDO_ID']); zinfo[d['HAKGUDO_ID']] = {'name': d['HAKGUDO_NM'].strip(), 'shared': d['HAKGUDO_GB'] == '1', 'office': d['EDU_NM']}
tree = STRtree(geoms)
zgeom = {z: g for z, g in zip(zid, geoms)}
def near_zone(z, lat, lng, m=15000):
    # 연계 CSV 에 다른 지역 학교가 섞인 줄이 있어, 구역 경계에서 15km 넘게 떨어진 학교는 빼요
    g = zgeom.get(z)
    if g is None or lat is None: return True
    return g.distance(Point(*to5186.transform(lng, lat))) <= m
def zones_at(lat, lng):
    if lat is None: return []
    p = Point(*to5186.transform(lng, lat))
    return [zid[i] for i in tree.query(p) if geoms[i].contains(p)]

def mid_list(zs, here):
    out, seen = [], set()
    for z in zs:
        for bid in members[z]:
            L = loc.get(bid)
            if not L or L['운영상태'] != '운영' or bid in seen or not near_zone(z, L['lat'], L['lng']): continue
            seen.add(bid); code = b2s.get(bid); r = st.get(code)
            out.append({'name': L['학교명'], 'code': code, 'students': r['COL_S_SUM'] if r else None, 'km': km(here, (L['lat'], L['lng'])), 'zone': z})
    return sorted(out, key=lambda m: (m['km'] is None, m['km'] or 0))

small_mid = {s['schoolinfo_code']: s for s in json.load(open(mid_json))['schools']}
elem = []
for f in (real_json, nat_json, sp_json):
    elem += json.load(open(f))['schools']

# 1) 초등 → 중학교
e2m = {}
for s in elem:
    zs = zones_at(s.get('lat'), s.get('lng'))
    ms = mid_list(zs, (s.get('lat'), s.get('lng')))
    for m in ms:
        m['id'] = ('si-' + m['code']) if m['code'] in small_mid else None
        m.pop('code')
    e2m[s['id']] = {'zones': [{'name': zinfo[z]['name'], 'shared': zinfo[z]['shared']} for z in zs], 'middle': ms[:8], 'middle_count': len(ms)}

# 2) 작은 중학교 → 구역 문장 + 구역 안 작은 초등학교
feeders = defaultdict(list)
for s in elem:
    for z in zones_at(s.get('lat'), s.get('lng')): feeders[z].append(s)
mz = {}
for code, s in small_mid.items():
    bid = s2b.get(code); zs = zones_of.get(bid, []) if bid else []
    zs = [z for z in zs if near_zone(z, s.get('lat'), s.get('lng'))]
    if not zs: zs = zones_at(s.get('lat'), s.get('lng'))
    own = [z for z in zs if not zinfo.get(z, {}).get('shared')] or zs
    lines = []
    for z in own:
        zi = zinfo.get(z); n_mid = len([b for b in members[z] if loc.get(b, {}).get('운영상태') == '운영' and near_zone(z, loc[b]['lat'], loc[b]['lng'])])
        if not zi: continue
        if n_mid <= 1:
            lines.append(f"이 학교만 있는 구역({zi['name']})이에요. 이 구역 초등학교를 졸업하면 추첨 없이 이 학교로 배정돼요.")
        else:
            lines.append(f"중학교 {n_mid}곳이 함께 있는 구역({zi['name']})이에요. 이 구역 초등학교 졸업생은 이 안에서 지원·추첨으로 배정돼요.")
    shared = [z for z in zs if zinfo.get(z, {}).get('shared')]
    free = [zinfo[z]['name'] for z in shared if '자유' in zinfo[z]['name']]
    other = [zinfo[z]['name'] for z in shared if '자유' not in zinfo[z]['name']]
    if free: lines.append('이웃 구역 아이도 이 학교와 이웃 학교 가운데 고를 수 있는 자유학구(' + ', '.join(free) + ')가 있어요.')
    if other: lines.append('다른 구역과 함께 쓰는 공동 구역(' + ', '.join(other) + ')도 있어요.')
    fs = []
    for z in zs:
        for e in feeders.get(z, []):
            if e['id'] not in [x['id'] for x in fs]:
                fs.append({'id': e['id'], 'name': e['name'], 'students': e.get('total_students'), 'km': km((s.get('lat'), s.get('lng')), (e.get('lat'), e.get('lng')))})
    fs.sort(key=lambda x: (x['km'] is None, x['km'] or 0))
    mz[s['id']] = {'zones': [{'name': zinfo[z]['name'], 'shared': zinfo[z]['shared']} for z in zs if z in zinfo], 'catchment': ' '.join(lines), 'feeders': fs}

json.dump({'meta': {'source': '학구도 공공데이터 2026.9(중학교학교군·학교학구도연계정보·학교위치) + 학교알리미 2026 공시', 'method': '초등학교 좌표가 들어 있는 중학교 학교군·중학구'}, 'schools': e2m}, open('data/hakgu/elem-to-middle.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump({'meta': {'source': '학구도 공공데이터 2026.9'}, 'schools': mz}, open('data/middle/middle-zones.json', 'w'), ensure_ascii=False, separators=(',', ':'))
one = sum(1 for v in e2m.values() if v['middle_count'] == 1); smallnext = sum(1 for v in e2m.values() if any(m['id'] for m in v['middle']))
print(f'초등 {len(e2m)}곳: 중학교 하나로 이어짐 {one}, 작은 중학교로 이어짐 {smallnext}, 구역 없음 {sum(1 for v in e2m.values() if not v["zones"])}')
print(f'작은 중학교 {len(mz)}곳: 구역 문장 {sum(1 for v in mz.values() if v["catchment"])}, 작은 초등 이어짐 {sum(1 for v in mz.values() if v["feeders"])}')
