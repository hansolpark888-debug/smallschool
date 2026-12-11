"""전국판 소개글(공시 '교육운영 특색사업 계획'·홈페이지 근거, 작가→확인 2단계)을 data/national-schools.json 에 넣습니다.
입력: data/national-intros/<지역>.json  [{id,name,headline,body,tags[{tag,evidence,source,url}],special[{title,url}],activities[]}]
사용: python3 scripts/merge-national-intros.py
"""
import json, glob, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tags_ts = open(os.path.join(ROOT, 'lib/tags.ts'), encoding='utf-8').read()
ALLOWED = set(json.loads(re.search(r'export const TAGS = (\[.*?\])', tags_ts).group(1)))
ALIAS = {'농어촌유학': '농산어촌유학'}
SKIP = {'돌봄', '소인수학급'}  # 돌봄은 공시 숫자로만 붙임
SRC = {'gongsi': '학교알리미 2026 공시 「교육운영 특색사업 계획」', 'text': '학교 홈페이지 글', 'image': '학교 홈페이지 안내 그림', 'school': '학교 제공(학교 담당자 제출)'}

intros = {}
for f in sorted(glob.glob(os.path.join(ROOT, 'data/national-intros/*.json'))):
    for x in json.load(open(f, encoding='utf-8')):
        intros[x['id']] = x

path = os.path.join(ROOT, 'data/national-schools.json')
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
    s['intro_source'] = '학교알리미 2026 공시 「교육운영 특색사업 계획」과 학교 홈페이지를 바탕으로 쓰고, 문장마다 원문과 대조했어요.'

# 학교가 직접 알려 준 값(data/support/school-overrides.json) — 전남광주판 enrich-schoolinfo.mjs 와 같은 방식.
# 학생 수는 학교 값을 보여 주고 공개자료 값은 overrides.*.public 으로 함께 남김.
ov_path = os.path.join(ROOT, 'data/support/school-overrides.json')
OV = {o['id']: o for o in json.load(open(ov_path, encoding='utf-8'))['schools']} if os.path.exists(ov_path) else {}
n_ov = 0
for s in d['schools']:
    o = OV.get(s['id'])
    if not o:
        continue
    n_ov += 1
    pub = s.get('overrides') or {}
    if o.get('grades'):
        total = sum(g['students'] for g in o['grades'])
        pub_total = pub['total_students']['public'] if 'total_students' in pub else s.get('total_students')
        pub_grades = pub['grades']['public'] if 'grades' in pub else s.get('grades')
        if total != pub_total:
            pub['total_students'] = {'public': pub_total, 'school': total}
        pub['grades'] = {'public': pub_grades, 'school': o['grades']}
        s['total_students'] = total
        s['grades'] = o['grades']
    s['overrides'] = pub
    s['school_edited_at'] = o['edited_at']
    for k in ('care', 'official_phone', 'website', 'slogan', 'programs', 'transport', 'catchment', 'consultation', 'activities', 'special_programs'):
        if o.get(k):
            s[k] = o[k]
    for f in o.get('facts') or []:
        facts = s.setdefault('facts', [])
        i = next((j for j, x in enumerate(facts) if x['label'] == f['label']), -1)
        if i >= 0: facts[i] = f
        else: facts.append(f)
print('학교 제공 값 덮음', n_ov)

d['meta']['intros'] = {'count': n, 'made': '2026-12-07', 'basis': '공시 특색사업 계획서(주) + 홈페이지 글·그림(보조), 작성→원문 대조 확인'}
d['meta']['tag_counts'] = {}
for s in d['schools']:
    for t in s.get('tags', []):
        d['meta']['tag_counts'][t] = d['meta']['tag_counts'].get(t, 0) + 1
json.dump(d, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('소개글 넣음', n, '/', len(d['schools']))
