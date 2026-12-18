"""작은 중학교 소개글(공시 '교육운영 특색사업 계획'·홈페이지 근거, 작가→확인 2단계)을 data/national-schools.json 에 넣습니다.
입력: data/middle/intros/<지역>.json  [{id,name,headline,body,tags[{tag,evidence,source,url}],special[{title,url}],activities[]}]
사용: python3 scripts/merge-middle-intros.py (scripts/import-middle.mjs 를 다시 돌린 뒤 꼭 다시 실행)
"""
import json, glob, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tags_ts = open(os.path.join(ROOT, 'lib/tags.ts'), encoding='utf-8').read()
ALLOWED = set(json.loads(re.search(r'export const TAGS = (\[.*?\])', tags_ts).group(1)))
ALIAS = {'농어촌유학': '농산어촌유학'}
SKIP = {'돌봄', '소인수학급'}  # 돌봄은 공시 숫자로만 붙임
SRC = {'gongsi': '학교알리미 2026 공시 「교육운영 특색사업 계획」', 'text': '학교 홈페이지 글', 'image': '학교 홈페이지 안내 그림', 'school': '학교 제공(학교 담당자 제출)'}

intros = {}
for f in sorted(glob.glob(os.path.join(ROOT, 'data/middle/intros/*.json'))):
    for x in json.load(open(f, encoding='utf-8')):
        intros[x['id']] = x

path = os.path.join(ROOT, 'data/middle/middle-schools.json')
d = json.load(open(path, encoding='utf-8'))
n = 0
for s in d['schools']:
    x = intros.get(s['id'])
    if not x or not x.get('body'):
        continue
    n += 1
    s['intro'] = x['body'].strip()
    if x.get('headline'):
        s['intro_title'] = x['headline'].strip()
    tags = [t for t in s.get('tags', []) if t in ALLOWED]
    basis = dict(s.get('tag_basis') or {})
    for t in x.get('tags', []):
        name = ALIAS.get(t.get('tag'), t.get('tag'))
        if name not in ALLOWED or name in SKIP:
            continue
        if name not in tags:
            tags.append(name)
        ev = (t.get('evidence') or '').strip()
        basis[name] = f"{SRC.get(t.get('source'), '학교 자료')}: \"{ev}\"" + (f" {t['url']}" if t.get('url') else '')
    s['tags'] = tags
    s['tag_basis'] = basis
    if x.get('activities'):
        s['activities'] = list(dict.fromkeys(a.strip() for a in x['activities'] if a and a.strip()))
    sp = []
    for p in x.get('special') or []:
        url = p.get('url') or 'https://www.schoolinfo.go.kr'
        kind = 'image' if re.search(r'\.(jpe?g|png|gif|webp)(\?|$)', url, re.I) else 'html'
        sp.append({'title': p['title'], 'url': url, 'kind': kind})
    if sp:
        s['special_programs'] = sp
    s['intro_source'] = '학교알리미 2026 공시 「교육운영 특색사업 계획」을 바탕으로 쓰고, 문장마다 원문과 대조했어요.'


json.dump(d, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('소개글 넣음', n, '/', len(d['schools']))
