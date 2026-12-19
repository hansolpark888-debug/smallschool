#!/usr/bin/env python3
"""작은 중학교 화면 '학생 한 명에게 돌아가는 것'·'해마다 전학 온 학생'·'진로와 방과후'(수업일수·장학금) 자료
→ data/middle/middle-insights.json  (초등은 scripts/build-insights.py)

학교끼리 순위·비교는 만들지 않고 그 학교 화면에서만 보여 줍니다.
원자료: 학교알리미 공개용 데이터(openData.do, 중학교 SCHULKNDCODE=03, 전국 LCTNSCCODE=09)
 - 09 학년별·학급별 학생수(TEACH_CNT 교원 수), 58 학교도서관 현황(DEPTHNO=10, SUMCNT·RATIO), 16 학교용지 현황(COL_2 체육장)
 - 10 전·출입 학생 수(PBANYR 2023~2026 = 2022~2025학년도, MVIN_SUM 전입)
 - 08 수업일수(COL_1~3 학년별 수업일수), 30 장학금 수혜 현황(CNT_SMTOT 건수)
 받는 법: POST https://www.schoolinfo.go.kr/openData.do  APIKEY=schoolinfo2020&APITYPE=<번호>&DEPTHNO=0&SCHULKNDCODE=03&PBANYR=<공시연도>&LCTNSCCODE=09
사용: python3 -I scripts/build-middle-insights.py <원자료 폴더>
  폴더 안 파일: t09-2026-0.json t58-2026.json t16-2026-0.json t10-<2023~2026>-0.json t08-2026-0.json t30-2026-0.json
"""
import json, os, sys
raw = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MV_YEARS = [2023, 2024, 2025, 2026]
def table(name):
    p = os.path.join(raw, name)
    return {r['SCHUL_CODE']: r for r in json.load(open(p, encoding='utf-8'))['list']} if os.path.exists(p) else {}
def num(v):
    try: return None if v in (None, '') else float(str(v).strip())
    except ValueError: return None
st, lib, land, days, sch = table('t09-2026-0.json'), table('t58-2026.json'), table('t16-2026-0.json'), table('t08-2026-0.json'), table('t30-2026-0.json')
mv = {y: table(f't10-{y}-0.json') for y in MV_YEARS}
schools = json.load(open(os.path.join(ROOT, 'data/middle/middle-schools.json'), encoding='utf-8'))['schools']
out = {}
for s in schools:
    code = s.get('schoolinfo_code'); cur = st.get(code) or {}
    n = num(cur.get('COL_S_SUM')); rec = {}; per = {}
    t = num(cur.get('TEACH_CNT'))
    if n and t: per['teacher'] = {'students': round(n / t, 1), 'teachers': int(t)}
    b = lib.get(code)
    if b and num(b.get('RATIO')) and num(b.get('SUMCNT')): per['books'] = {'per': round(num(b['RATIO'])), 'total': int(num(b['SUMCNT']))}
    l = land.get(code)
    if n and l and num(l.get('COL_2')): per['field'] = {'per': round(num(l['COL_2']) / n), 'total': int(num(l['COL_2']))}
    if per: rec['per_child'] = per
    ys = [[y - 1, int(num(mv[y][code]['MVIN_SUM']))] for y in MV_YEARS if code in mv[y] and num(mv[y][code].get('MVIN_SUM')) is not None]
    if ys: rec['moved_in'] = ys
    d = days.get(code)
    if d:
        ds = [num(d.get(k)) for k in ('COL_1', 'COL_2', 'COL_3')]
        ds = [x for x in ds if x]
        if ds: rec['school_days'] = int(max(ds))
    c = sch.get(code)
    if c and num(c.get('CNT_SMTOT')): rec['scholarships'] = int(num(c['CNT_SMTOT']))
    if rec: out[s['id']] = rec
meta = {'made': '2026-12-19', 'source': '학교알리미 공개용 데이터(중학교) · 학년별·학급별 학생수·학교도서관 현황·학교용지 현황·수업일수·장학금 수혜 현황(2026년 공시), 전·출입 학생 수(2023~2026년 공시)', 'count': len(out)}
json.dump({'meta': meta, 'schools': out}, open(os.path.join(ROOT, 'data/middle/middle-insights.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(meta['count'], sum('school_days' in v for v in out.values()), sum('scholarships' in v for v in out.values()), sum('books' in v.get('per_child', {}) for v in out.values()))
