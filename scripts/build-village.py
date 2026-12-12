#!/usr/bin/env python3
"""전남광주 시·군·구 '이 마을에서 살면' 자료 만들기 → data/village.json

원자료(공공데이터포털, 키 없이 파일 받기):
  인구   15097972 행정안전부_지역별(행정동) 성별 연령별 주민등록 인구수 (CSV, cp949)
  병의원 15051059 건강보험심사평가원_전국 병의원 및 약국 현황 (zip)
  분만   15160285 건강보험심사평가원_분만가능 의료기관 목록 (zip)
사용: python3 scripts/build-village.py <인구.csv> <병의원.zip> <분만.zip>
"""
import csv, io, json, math, sys, zipfile, collections, os, re

POP, MED, BIRTH = sys.argv[1:4]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def dec(b):
    for enc in ('utf-8-sig', 'cp949'):
        try: return b.decode(enc)
        except UnicodeDecodeError: pass
    return b.decode('cp949', 'replace')

def km(a, b):
    (x1, y1), (x2, y2) = a, b
    p1, p2 = math.radians(y1), math.radians(y2)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(x2 - x1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))

schools = json.load(open(os.path.join(ROOT, 'data/real-schools.json'), encoding='utf-8'))
schools = schools if isinstance(schools, list) else schools.get('schools', schools)
mine = [s for s in schools if s.get('region_sido') in ('전남권', '광주권')]
GWANGJU = {'동구', '서구', '남구', '북구', '광산구'}
def hira_sg(name):  # 심평원 시군구코드명: 광주 자치구는 '광주동구'처럼 붙음
    return name[2:] if name.startswith('광주') and name[2:] in GWANGJU else name

# 인구
rows = list(csv.reader(io.StringIO(dec(open(POP, 'rb').read()))))
H = rows[0]
asof_pop = rows[1][1]
age_cols = {}
for i, c in enumerate(H):
    m = re.match(r'^(\d+)세(남자|여자)$', c)
    if m: age_cols.setdefault(int(m.group(1)), []).append(i)
pop = collections.defaultdict(lambda: {'total': 0, 'kids0_6': 0, 'kids7_12': 0, 'eupmyeon': 0})
for r in rows[1:]:
    if r[2] != '전남광주통합특별시' or not r[4]: continue
    p = pop[r[3]]
    p['total'] += int(r[5] or 0); p['eupmyeon'] += 1
    for a in range(0, 7): p['kids0_6'] += sum(int(r[i] or 0) for i in age_cols[a])
    for a in range(7, 13): p['kids7_12'] += sum(int(r[i] or 0) for i in age_cols[a])

# 병의원·약국
z = zipfile.ZipFile(MED)
names = z.namelist()
def rd(key):
    n = [x for x in names if key in x][0]
    return n, list(csv.reader(io.StringIO(dec(z.read(n)))))
hn, hosp = rd('병원정보서비스')
asof_med = re.search(r'\((\d{4}\.\d+)\.?\)', hn).group(1)
_, pharm = rd('약국정보서비스')
_, subj = rd('진료과목정보')
inst = {}
for r in hosp[1:]:
    try: xy = (float(r[28]), float(r[29]))
    except ValueError: xy = None
    inst[r[0]] = {'name': r[1], 'kind': r[3], 'sido': r[5], 'sg': hira_sg(r[7]), 'xy': xy}
ped = set(r[0] for r in subj[1:] if r[3] == '소아청소년과' and r[4] not in ('', '0') and r[0] in inst)
# 전문의 있는 소아과라도 요양병원은 아이 진료처로 보기 어려워 뺌
ped = {i for i in ped if inst[i]['kind'] not in ('요양병원',)}
HEALTH = {'보건소', '보건지소', '보건진료소', '보건의료원'}
med = collections.defaultdict(collections.Counter)
for v in inst.values():
    if v['sido'] == '전남광주': med[v['sg']][v['kind']] += 1
ph = collections.Counter(hira_sg(r[7]) for r in pharm[1:] if r[5] == '전남광주')

# 분만 가능 기관 → 좌표는 병원정보에서 이름으로
bz = zipfile.ZipFile(BIRTH)
bn = [x for x in bz.namelist() if x.endswith('.csv')][0]
asof_birth = re.search(r'_(\d{8})', bn).group(1)
brows = list(csv.reader(io.StringIO(dec(bz.read(bn)))))[1:]
byname = {}
for k, v in inst.items(): byname.setdefault(v['name'], v)
births = []
for r in brows:
    v = byname.get(r[3])
    if v and v['xy']: births.append({'name': r[3], 'sg': v['sg'], 'sido': v['sido'], 'xy': v['xy'], 'night': r[6] == '야간'})
peds = [inst[i] for i in ped if inst[i]['xy']]

def place_label(v):
    if v['sido'] == '전남광주' and v['sg'] in GWANGJU: return '광주 ' + v['sg']
    return v['sg']

def nearest(xy, items, n=1):
    out = sorted(((km(xy, v['xy']), v) for v in items), key=lambda t: t[0])[:n]
    return [{'name': v['name'], 'where': place_label(v), 'km': round(d, 1), **({'night': v['night']} if 'night' in v else {})} for d, v in out]

out = {'as_of': {'population': asof_pop, 'medical': asof_med, 'birth': f"{asof_birth[:4]}-{asof_birth[4:6]}-{asof_birth[6:]}"},
       'sources': {
           'population': {'title': '행정안전부_지역별(행정동) 성별 연령별 주민등록 인구수', 'url': 'https://www.data.go.kr/data/15097972/fileData.do'},
           'medical': {'title': '건강보험심사평가원_전국 병의원 및 약국 현황', 'url': 'https://www.data.go.kr/data/15051059/fileData.do'},
           'birth': {'title': '건강보험심사평가원_분만가능 의료기관 목록', 'url': 'https://www.data.go.kr/data/15160285/fileData.do'}},
       'sigungu': {}, 'schools': {}}
for sg in sorted({s['region_sigungu'] for s in mine}):
    c = med[sg]
    clinics = sum(v for k, v in c.items() if k not in HEALTH)
    out['sigungu'][sg] = {
        'population': pop[sg]['total'], 'kids0_6': pop[sg]['kids0_6'], 'kids7_12': pop[sg]['kids7_12'], 'eupmyeon': pop[sg]['eupmyeon'],
        'clinics': clinics, 'clinic_kinds': {k: v for k, v in c.most_common() if k not in HEALTH},
        'health': sum(v for k, v in c.items() if k in HEALTH), 'health_kinds': {k: v for k, v in c.most_common() if k in HEALTH},
        'pharmacies': ph[sg],
        'ped': sum(1 for v in peds if v['sido'] == '전남광주' and v['sg'] == sg),
        'birth': sum(1 for v in births if v['sido'] == '전남광주' and v['sg'] == sg),
        'schools': sum(1 for s in mine if s['region_sigungu'] == sg),
    }
for s in mine:
    if s.get('lat') is None: continue
    xy = (float(s['lng']), float(s['lat']))
    out['schools'][s['id']] = {'ped': nearest(xy, peds, 1)[0], 'birth': nearest(xy, births, 1)[0]}
json.dump(out, open(os.path.join(ROOT, 'data/village.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
g = out['sigungu']['곡성군']; print('곡성군', g); print('석곡초', out['schools'].get('si-S140000514'))
print('시군구', len(out['sigungu']), '학교', len(out['schools']), '소아과 없는 곳', [k for k, v in out['sigungu'].items() if not v['ped']])
