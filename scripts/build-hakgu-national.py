#!/usr/bin/env python3
"""전국(전남·광주 밖) 작은학교 학구 연결 → data/hakgu/national-zones.json + public/zones/<시도>.json

원자료: 한국교육시설안전원 학구도 공공데이터 (공공데이터포털, 기준일 2026-09-20, 3월·9월 갱신)
  15159265 초등학교통학구역(SHP, EPSG:5186)  15159266 학교학구도연계정보(CSV)  15159184 초중등학교위치(CSV)
학교 짝짓기: 학교알리미 학교명 = 학구도 학교명(+같은 교육지원청), 여럿이면 가장 가까운 곳. 못 찾으면 비워 둠.
구역 종류는 학구도 이름 그대로: '…제한적공동통학구역' = 이사 없이 올 수 있는 곳, 그 밖의 공동통학구역(HAKGUDO_GB=1) = 함께 쓰는 학구.
문장은 학부모가 이해할 쉬운 말을 먼저, 공식 명칭은 괄호로(사용자 원칙). 고시 확인은 아직 안 했으므로 근거는 '학구도 공공데이터'만 적음.

사용: python3 -I scripts/build-hakgu-national.py <zone.shp 경로(확장자 빼고)> <연계 CSV> <위치 CSV> data/national-schools.json
"""
import csv, json, math, os, re, sys, warnings
from collections import defaultdict
warnings.filterwarnings('ignore')
import shapefile
from pyproj import Transformer
from shapely.geometry import shape, Polygon, MultiPolygon

shp, link_csv, loc_csv, nat_json = sys.argv[1:5]
CODE = {'서울': 'seoul', '부산': 'busan', '대구': 'daegu', '인천': 'incheon', '대전': 'daejeon', '울산': 'ulsan', '세종': 'sejong', '경기': 'gyeonggi',
        '강원': 'gangwon', '충북': 'chungbuk', '충남': 'chungnam', '전북': 'jeonbuk', '경북': 'gyeongbuk', '경남': 'gyeongnam', '제주': 'jeju'}
to5186 = Transformer.from_crs('EPSG:4326', 'EPSG:5186', always_xy=True)
short = lambda n: n.replace('초등학교', '초').replace('분교장', '분교')

nat = json.load(open(nat_json, encoding='utf-8'))
link = defaultdict(list); zone_members = defaultdict(list)
for r in csv.DictReader(open(link_csv, encoding='utf-8-sig')):
    link[r['학교ID']].append(r['학구ID']); zone_members[r['학구ID']].append(r['학교ID'])
loc = {}; by_name = defaultdict(list)
for r in csv.DictReader(open(loc_csv, encoding='utf-8-sig')):
    if r['학교급구분'] != '초등학교': continue
    try: lat, lng = float(r['위도']), float(r['경도'])
    except ValueError: lat = lng = None
    loc[r['학교ID']] = {'name': r['학교명'], 'office': r['교육지원청명'], 'lat': lat, 'lng': lng, 'state': r['운영상태']}
    by_name[r['학교명'].replace(' ', '')].append(r['학교ID'])

def km(a, b):
    if None in (a.get('lat'), a.get('lng'), b.get('lat'), b.get('lng')): return None
    p = math.pi / 180; x = (b['lng'] - a['lng']) * p * math.cos((a['lat'] + b['lat']) / 2 * p); y = (b['lat'] - a['lat']) * p
    return 6371 * math.hypot(x, y)

zones = {}
rd = shapefile.Reader(shp, encoding='euc-kr')
for sr in rd.iterShapeRecords():
    rec = sr.record
    zones[rec['HAKGUDO_ID']] = {'name': rec['HAKGUDO_NM'], 'gb': rec['HAKGUDO_GB'], 'shape': sr.shape}

out, per_sido, unmatched = [], defaultdict(lambda: {'zones': {}, 'schools': {}}), []
for s in nat['schools']:
    cands = [b for b in by_name.get(s['name'].replace(' ', ''), []) if b in link]
    if len(cands) > 1:
        same = [b for b in cands if loc[b]['office'] == (s.get('office') or '')]
        cands = same or cands
        cands.sort(key=lambda b: km(s, loc[b]) or 9e9)
    if not cands or (km(s, loc[cands[0]]) or 0) > 5:
        unmatched.append(s['name'] + ' ' + s['region_sigungu']); continue
    b = cands[0]; me = short(loc[b]['name'])
    own, jn, lim = [], [], []
    for zid in link[b]:
        z = zones.get(zid)
        if not z: continue
        others = [short(loc[m]['name']) if m in loc else None for m in zone_members[zid] if m != b]
        others = [o for o in others if o]
        if '제한적' in z['name']:
            frm = z['name'].split('제한적')[0]
            fb = next((m for m in zone_members[zid] if m in loc and short(loc[m]['name']) == frm), None)
            lim.append({'id': zid, 'from': frm if fb else None, 'one_way': '일방' in z['name'], 'km': round(km(loc[b], loc[fb]), 1) if fb and km(loc[b], loc[fb]) is not None else None, 'members': others})
        elif z['gb'] == '1' or others:
            jn.append({'id': zid, 'members': others})
        else:
            own.append({'id': zid})
    # 문장
    parts = []
    lim_out = [l for l in lim if l['from'] != me]
    if lim_out and not any(l['from'] for l in lim_out):
        parts.append('근처 다른 학교에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).')
    lim_out = [l for l in lim_out if l['from']]
    if lim_out:
        froms = list(dict.fromkeys(l['from'] for l in lim_out))
        if len(froms) <= 3:
            near = [f"{l['from']}(여기서 약 {l['km']:g}km)" if l['km'] is not None else l['from'] for l in lim_out if l['from'] in froms]
            near = list(dict.fromkeys(near))
            who = '·'.join(near)
        else:
            who = '·'.join(froms[:3]) + f' 등 {len(froms)}개 학교'
        parts.append(f'{who}에 다니게 되는 동네에 살아도, 이사하지 않고 이 학교로 전학 올 수 있어요(공식 명칭: 제한적 공동통학구역).')
    if any(l['from'] == me for l in lim):
        parts.append('이 학교 학구에 사는 아이가 주소를 옮기지 않고 가까운 작은 학교로 갈 수도 있는 구역이에요(공식 명칭: 제한적 공동통학구역).')
    partners = list(dict.fromkeys(m for j in jn for m in j['members']))
    if partners:
        names = '·'.join(partners[:3]) + (f' 등 {len(partners)}개 학교' if len(partners) > 3 else '')
        if len([j for j in jn if j['members']]) == 1:
            parts.append(f'{names}와 학교 구역을 함께 써서, 그 동네에 살면 {"두" if len(partners) == 1 else "여러"} 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).')
        else:
            parts.append(f'{names}와 학교 구역을 함께 쓰는 동네가 있어서, 그곳에 살면 이 학교와 그 학교 중 골라 다닐 수 있어요(공식 명칭: 공동통학구역).')
    if not parts:
        parts.append('이 학교 구역(통학구역)에 사는 아이가 다니는 학교예요. 학구도 공공데이터에는 다른 학교와 함께 쓰는 구역이나 이사 없이 올 수 있는 구역이 없어요.')
    rec = {'id': s['id'], 'name': s['name'], 'b_code': b, 'own': [o['id'] for o in own], 'joint': jn, 'limited': lim, 'catchment': ' '.join(dict.fromkeys(parts))}
    out.append(rec)
    # 그림 자료
    if s.get('lat') is None: continue
    x, y = to5186.transform(s['lng'], s['lat'])
    P = per_sido[s['region_sido']]
    P['schools'][s['id']] = {'own': rec['own'], 'jn': [j['id'] for j in jn], 'lim': [l['id'] for l in lim], 'pt': [round(x / 5), round(-y / 5)]}
    for zid in rec['own'] + P['schools'][s['id']]['jn'] + P['schools'][s['id']]['lim']:
        if zid in P['zones']: continue
        g = shape(zones[zid]['shape'].__geo_interface__).buffer(0)
        a, b2, c, d = g.bounds; size = max(c - a, d - b2)
        g = g.simplify(max(size * 0.004, 15), preserve_topology=True)
        polys = [g] if isinstance(g, Polygon) else list(getattr(g, 'geoms', []))
        dd = ''
        for p in polys:
            if p.area < (size * 0.01) ** 2: continue
            for ring in [p.exterior] + list(p.interiors):
                pts = [(round(px / 5), round(-py / 5)) for px, py in ring.coords]
                seq = [pts[0]] + [q for i, q in enumerate(pts[1:]) if q != pts[i]]
                if len(seq) < 4: continue
                dd += 'M' + 'L'.join(f'{q[0]},{q[1]}' for q in seq[:-1]) + 'Z'
        P['zones'][zid] = {'d': dd, 'b': [round(a / 5), round(-d / 5), round(c / 5), round(-b2 / 5)]}

meta = {'source': '한국교육시설안전원 학구도 공공데이터(공공데이터포털 15159265·15159266·15159184), 기준일 2026-09-20, 3월·9월 갱신',
        'matching': '학교알리미 학교명 = 학구도 학교명(같은 교육지원청 우선, 5km 이내)', 'notice': '교육지원청 통학구역 고시 원문은 아직 확인하지 않음(전남만 확인)',
        'matched': len(out), 'unmatched': unmatched}
json.dump({'meta': meta, 'schools': out}, open('data/hakgu/national-zones.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
os.makedirs('public/zones', exist_ok=True)
for sido, P in per_sido.items():
    json.dump(P, open(f'public/zones/{CODE[sido]}.json', 'w', encoding='utf-8'), separators=(',', ':'))
print('matched', len(out), 'unmatched', len(unmatched), unmatched[:15])
