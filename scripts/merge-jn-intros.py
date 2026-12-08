"""전남광주 소개글 보강(2026-12-08): 공시 '교육운영 특색사업 계획'·홈페이지 글·그림 속 글을 근거로 작가→확인 2단계를 거친 글을
data/intros/intros.json 에 넣습니다. 입력: data/jn-intros/<묶음>.json [{id,name,headline,body,tags,special,activities,status}]
사용: python3 scripts/merge-jn-intros.py && node scripts/enrich-schoolinfo.mjs ... (package.json 의 sync 와 같은 방식)
광주중앙초(si-S050000233)는 교사가 직접 고친 글이라 건드리지 않습니다.
"""
import json, glob, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = {'si-S050000233'}
new = {}
for f in sorted(glob.glob(os.path.join(ROOT, 'data/jn-intros/*.json'))):
    for x in json.load(open(f, encoding='utf-8')):
        if x['id'] in KEEP or not x.get('body') or x.get('status') != 'checked':
            continue
        new[x['id']] = x
p = os.path.join(ROOT, 'data/intros/intros.json')
d = json.load(open(p, encoding='utf-8'))
n = 0
for s in d['schools']:
    x = new.get(s['id'])
    if not x: continue
    s['intro'] = x['body'].strip()
    if x.get('headline'): s['title'] = x['headline'].strip()
    n += 1
d['meta']['jn_rewrite'] = '2026-12-08 공시 특색사업 계획서·홈페이지 글·그림 속 글 근거로 다시 쓴 긴 글(작가→확인), data/jn-intros/'
json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('바꾼 학교', n)
