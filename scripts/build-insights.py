#!/usr/bin/env python3
"""학교 화면 '숫자로 보는 우리 학교' 자료 → data/school-insights.json

세 가지를 학교마다 계산합니다(학교끼리 순위·비교는 만들지 않음, 그 학교 화면에서만 보여 줌).
 1) 아이 한 명에게 돌아가는 것: 선생님 1명당 학생, 학생 1명당 학교도서관 책, 학생 1명당 운동장(체육장) 넓이
 2) 우리 학교로 온 아이들: 2025학년도 전입 학생 수, 2021~2026년 해마다 4월 1일 전교생 수
 3) 졸업하면 가는 중학교: 학교 위치가 들어 있는 중학구·중학교군(학구도) 안의 중학교, 거리, 전교생 수

원자료(모두 공식 공개 자료)
 - 학교알리미 공개용 데이터(openData.do, 초등 SCHULKNDCODE=02, 전국): 학년별·학급별 학생수(APITYPE 09, 2021~2026),
   전·출입 학생 수(10, 2026 공시 = 2025학년도), 학교도서관 현황(58, 자료 보유), 학교용지 현황(16). 중학교 학생수(09, 중 03).
 - 한국교육시설안전원 학구도 공공데이터(2026-09-20): 중학교학교군 SHP(15159264), 학교학구도연계정보 CSV(15159266), 초중등학교위치 CSV(15159184)

사용: python3 -I scripts/build-insights.py <원자료 폴더> <중학교학교군 shp(확장자 빼고)> <연계 CSV> <위치 CSV>
  원자료 폴더 안 파일 이름: t09-<연도>-0.json(2021~2026), t10-2026-0.json, t58-2026.json, t16-2026-0.json, ms09-2026.json
"""
import csv, json, math, os, re, sys, warnings
from collections import defaultdict
warnings.filterwarnings('ignore')
import shapefile
from pyproj import Transformer
from shapely.geometry import shape, Point
from shapely.strtree import STRtree

raw, ms_shp, link_csv, loc_csv = sys.argv[1:5]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
YEARS = list(range(2021, 2027))

def table(name):
    return {r['SCHUL_CODE']: r for r in json.load(open(os.path.join(raw, name), encoding='utf-8'))['list']}

schools = []
for f in ['real-schools.json', 'national-schools.json', 'special-schools.json']:
    schools += json.load(open(os.path.join(ROOT, 'data', f), encoding='utf-8'))['schools']

st = {y: table(f't09-{y}-0.json') for y in YEARS}
mv = table('t10-2026-0.json')
lib = table('t58-2026.json')
land = table('t16-2026-0.json')
ms_st = table('ms09-2026.json')

num = lambda v: None if v in (None, '') else float(v)

# 중학교: 학구도 학교ID(B…) → 이름·위치, 학구ID → 학교ID 목록
loc = {}
for r in csv.DictReader(open(loc_csv, encoding='utf-8-sig')):
    if r['학교급구분'] != '중학교' or r['운영상태'] != '운영': continue
    try: lat, lng = float(r['위도']), float(r['경도'])
    except ValueError: continue
    loc[r['학교ID']] = {'name': r['학교명'], 'office': r['교육지원청명'], 'lat': lat, 'lng': lng}
zone_ms = defaultdict(list)
for r in csv.DictReader(open(link_csv, encoding='utf-8-sig')):
    if r['학교급구분'] == '중학교' and r['학교ID'] in loc: zone_ms[r['학구ID']].append(r['학교ID'])

# 학교알리미 중학교(이름+교육지원청) → 전교생 수
norm = lambda n: re.sub(r'\s+', '', n or '')
ms_by_name = defaultdict(list)
for r in ms_st.values():
    ms_by_name[norm(r['SCHUL_NM'])].append(r)
def ms_students(b):
    c = ms_by_name.get(norm(b['name']), [])
    if len(c) > 1: c = [r for r in c if norm(r.get('JU_ORG_NM')) == norm(b['office'])] or c
    if len(c) != 1: return None
    v = c[0].get('COL_S_SUM')
    return int(v) if v not in (None, '') else None

# 중학교학교군·중학구 도형(EPSG:5186)
to5186 = Transformer.from_crs('EPSG:4326', 'EPSG:5186', always_xy=True)
rd = shapefile.Reader(ms_shp, encoding='euc-kr')
zones = []
for sr in rd.iterShapeRecords():
    rec = sr.record.as_dict()
    try: g = shape(sr.shape.__geo_interface__)
    except Exception: continue
    if g.is_empty: continue
    zones.append((g, rec['HAKGUDO_ID'], rec['HAKGUDO_NM'], rec['HAKGUDO_GB']))
tree = STRtree([z[0] for z in zones])

def km(a, b):
    p = math.pi / 180; x = (b['lng'] - a['lng']) * p * math.cos((a['lat'] + b['lat']) / 2 * p); y = (b['lat'] - a['lat']) * p
    return 6371 * math.hypot(x, y)
short = lambda n: n.replace('중학교', '중')

def middle(s):
    if not s.get('lat') or not s.get('lng'): return None
    x, y = to5186.transform(s['lng'], s['lat'])
    pt = Point(x, y)
    hits = [zones[i] for i in tree.query(pt) if zones[i][0].contains(pt)]
    if not hits: return None
    own, shared, groups = {}, {}, []
    for g, zid, zname, gb in hits:
        ids = zone_ms.get(zid, [])
        if not ids: continue
        if '학교군' in zname and len(ids) > 3 and gb == '0':
            groups.append({'name': zname, 'count': len(ids)})
        bucket = own if gb == '0' else shared
        for b in ids: bucket[b] = loc[b]
    for b in own: shared.pop(b, None)
    def items(d):
        out = []
        for b, v in d.items():
            out.append({'name': short(v['name']), 'km': round(km(s, v), 1), 'students': ms_students(v)})
        return sorted(out, key=lambda o: o['km'])
    own_l, shared_l = items(own), items(shared)
    if not own_l and not shared_l: return None
    res = {'own': own_l[:4], 'own_count': len(own_l), 'shared': shared_l[:3]}
    if groups: res['group'] = max(groups, key=lambda g: g['count'])
    return res

out = {}; stats = defaultdict(int)
for s in schools:
    code = s.get('schoolinfo_code')
    if not code: continue
    key = s['id']
    cur = st[2026].get(code) or {}
    n = num(cur.get('COL_S_SUM'))
    rec = {}
    # 1) 아이 한 명에게
    per = {}
    t = num(cur.get('TEACH_CNT'))
    if n and t: per['teacher'] = {'students': round(n / t, 1), 'teachers': int(t)}
    b = lib.get(code)
    if b and num(b.get('RATIO')) and num(b.get('SUMCNT')): per['books'] = {'per': round(num(b['RATIO'])), 'total': int(num(b['SUMCNT']))}
    l = land.get(code)
    if n and l and num(l.get('COL_2')):
        per['field'] = {'per': round(num(l['COL_2']) / n), 'total': int(num(l['COL_2']))}
    if per: rec['per_child'] = per; stats['per_child'] += 1
    # 2) 전입·학생 수 흐름
    m = mv.get(code)
    if m and num(m.get('MVIN_SUM')) is not None: rec['moved_in'] = {'n': int(num(m['MVIN_SUM'])), 'year': '2025학년도'}; stats['moved_in'] += 1
    trend = [[y, int(num(st[y][code]['COL_S_SUM']))] for y in YEARS if code in st[y] and num(st[y][code].get('COL_S_SUM')) is not None]
    if len(trend) >= 3: rec['trend'] = trend; stats['trend'] += 1
    # 3) 중학교
    mid = middle(s)
    if mid: rec['middle'] = mid; stats['middle'] += 1
    if rec: out[key] = rec

meta = {
    'made': '2026-12-12',
    'sources': {
        'schoolinfo': '학교알리미 공개용 데이터(2026년 공시, 학생 수는 2021~2026년 공시) · 학년별·학급별 학생수, 전·출입 학생 수(2025학년도), 학교도서관 현황, 학교용지 현황',
        'hakgu': '한국교육시설안전원 학구도 공공데이터(2026-09-20) · 중학교학교군, 학교학구도연계정보, 초중등학교위치'
    },
    'count': len(out), 'stats': dict(stats)
}
json.dump({'meta': meta, 'schools': out}, open(os.path.join(ROOT, 'data', 'school-insights.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps(meta, ensure_ascii=False, indent=1))
