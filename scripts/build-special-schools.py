#!/usr/bin/env python3
"""'특별 추가' 학교(전교생 60명 기준 밖이지만 사용자가 특별히 소개하기로 한 학교) → data/special-schools.json
기본 정보는 전국판과 같은 학교알리미 공시 자료·같은 변환(import-national.mjs, 기준만 풀어서)으로 만들고,
소개글·분야·특색은 data/special/sources.json(공시 '교육운영 특색사업 계획' 근거로 쓴 글)에서 넣습니다.
사용: python3 -I scripts/build-special-schools.py <학교알리미 원자료 폴더(students·basic·care·clubs·special .json)>
통계·지역 학교 수(60명 이하 기준)에는 넣지 않습니다(화면에서 special_add 로 구분).
"""
import json, os, re, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
raw = sys.argv[1]
tags_ts = open(os.path.join(ROOT, 'lib/tags.ts'), encoding='utf-8').read()
ALLOWED = set(json.loads(re.search(r'export const TAGS = (\[.*?\])', tags_ts).group(1)))
SRC = {'gongsi': '학교알리미 2026 공시 「교육운영 특색사업 계획」', 'text': '학교 홈페이지 글', 'image': '학교 홈페이지 안내 그림'}
srcs = json.load(open(os.path.join(ROOT, 'data/special/sources.json'), encoding='utf-8'))
with tempfile.TemporaryDirectory() as tmp:
    out = os.path.join(tmp, 'all.json')
    a = lambda n: os.path.join(raw, n + '.json')
    subprocess.run(['node', 'scripts/import-national.mjs', '--students', a('students'), '--basic', a('basic'), '--care', a('care'), '--clubs', a('clubs'),
                    '--special', a('special'), '--skip', 'data/real-schools.json', '--hakgu', 'data/hakgu/national-zones.json', '--year', '2026', '--downloaded', '2026-12-06', '--max', '100000', '--out', out],
                   cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    allx = {s['schoolinfo_code']: s for s in json.load(open(out, encoding='utf-8'))['schools']}
schools = []
for x in srcs:
    s = allx[x['code']]
    s['special_add'] = x['special_add']
    if x.get('address'): s['address'] = x['address']
    s['intro'] = x['body'].strip()
    s['intro_title'] = x['headline'].strip()
    tags = [t for t in s.get('tags', []) if t in ALLOWED]
    basis = dict(s.get('tag_basis') or {})
    for t in x.get('tags', []):
        if t['tag'] not in ALLOWED or t['tag'] == '돌봄': continue
        if t['tag'] not in tags: tags.append(t['tag'])
        basis[t['tag']] = f"{SRC[t['source']]}: \"{t['evidence']}\"" + (f" {t['url']}" if t.get('url') else ' https://www.schoolinfo.go.kr')
    s['tags'], s['tag_basis'] = tags, basis
    s['activities'] = x.get('activities') or []
    s['special_programs'] = [{'title': p['title'], 'url': p.get('url') or 'https://www.schoolinfo.go.kr', 'kind': 'html'} for p in x.get('special') or []]
    s['intro_source'] = '학교알리미 2026 공시 「교육운영 특색사업 계획」(자율학교 운영계획서·학생자치활동 운영계획서)을 바탕으로 쓰고, 문장마다 원문과 대조했어요.'
    s['last_checked'] = x['added']
    schools.append(s)
data = {'meta': {'generated_at': max(x['added'] for x in srcs), 'year': '2026', 'source': '학교알리미(schoolinfo.go.kr) 공개용 데이터 · 공공누리 제1유형(출처 표시)',
                 'scope': '특별 추가: 전교생 60명 기준 밖이지만 함께 소개하는 학교(통계·학교 수에서는 뺌)', 'count': len(schools)}, 'schools': schools}
json.dump(data, open(os.path.join(ROOT, 'data/special-schools.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('특별 추가', len(schools), [s['name'] for s in schools])
