#!/usr/bin/env python3
"""학교 화면 '아이 한 명에게 돌아가는 것'·'해마다 전학 온 아이들' 자료 → data/school-insights.json

학교끼리 순위·비교는 만들지 않고 그 학교 화면에서만 보여 줍니다.
 1) 아이 한 명에게 돌아가는 것: 선생님 1명당 학생, 학생 1명당 학교도서관 책, 학생 1명당 운동장(체육장) 넓이
 2) 해마다 전학 온 아이들: 2022~2025학년도 전입 학생 수(화면에서는 3명 이상인 해만 보임)

원자료: 학교알리미 공개용 데이터(openData.do, 초등 SCHULKNDCODE=02, 전국 LCTNSCCODE=09)
 - 학년별·학급별 학생수(APITYPE 09, 2026 공시: 학생 수·교원 수), 학교도서관 현황(58, DEPTHNO 10 자료 보유), 학교용지 현황(16, COL_2=체육장)
 - 전·출입 학생 수(10, PBANYR 2023~2026 공시 = 2022~2025학년도, MVIN_SUM=전입)
 받는 법: POST https://www.schoolinfo.go.kr/openData.do  APIKEY=schoolinfo2020&APITYPE=<번호>&DEPTHNO=0&SCHULKNDCODE=02&PBANYR=<공시연도>&LCTNSCCODE=09

사용: python3 -I scripts/build-insights.py <원자료 폴더>
  폴더 안 파일 이름: t09-2026-0.json, t10-<공시연도>-0.json(2023~2026), t58-2026.json, t16-2026-0.json
"""
import json, os, sys
from collections import defaultdict

raw = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MV_YEARS = [2023, 2024, 2025, 2026]  # 공시연도. 학년도는 한 해 앞

def table(name):
    return {r['SCHUL_CODE']: r for r in json.load(open(os.path.join(raw, name), encoding='utf-8'))['list']}

schools = []
for f in ['real-schools.json', 'national-schools.json', 'special-schools.json']:
    schools += json.load(open(os.path.join(ROOT, 'data', f), encoding='utf-8'))['schools']

st = table('t09-2026-0.json')
mv = {y: table(f't10-{y}-0.json') for y in MV_YEARS}
lib = table('t58-2026.json')
land = table('t16-2026-0.json')
num = lambda v: None if v in (None, '') else float(v)

out = {}; stats = defaultdict(int)
for s in schools:
    code = s.get('schoolinfo_code')
    if not code: continue
    cur = st.get(code) or {}
    n = num(cur.get('COL_S_SUM'))
    rec = {}
    per = {}
    t = num(cur.get('TEACH_CNT'))
    if n and t: per['teacher'] = {'students': round(n / t, 1), 'teachers': int(t)}
    b = lib.get(code)
    if b and num(b.get('RATIO')) and num(b.get('SUMCNT')): per['books'] = {'per': round(num(b['RATIO'])), 'total': int(num(b['SUMCNT']))}
    l = land.get(code)
    if n and l and num(l.get('COL_2')): per['field'] = {'per': round(num(l['COL_2']) / n), 'total': int(num(l['COL_2']))}
    if per: rec['per_child'] = per; stats['per_child'] += 1
    ys = [[y - 1, int(num(mv[y][code]['MVIN_SUM']))] for y in MV_YEARS if code in mv[y] and num(mv[y][code].get('MVIN_SUM')) is not None]
    if ys: rec['moved_in'] = ys
    if any(v >= 3 for _, v in ys): stats['moved_in_shown'] += 1
    if rec: out[s['id']] = rec

meta = {
    'made': '2026-12-12',
    'source': '학교알리미 공개용 데이터 · 학년별·학급별 학생수·학교도서관 현황·학교용지 현황(2026년 공시), 전·출입 학생 수(2023~2026년 공시 = 2022~2025학년도)',
    'count': len(out), 'stats': dict(stats)
}
json.dump({'meta': meta, 'schools': out}, open(os.path.join(ROOT, 'data', 'school-insights.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps(meta, ensure_ascii=False, indent=1))
