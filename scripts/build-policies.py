"""지원정책 조사 결과(/mnt/project-files/policy-research/<시도>.json)를 앱 자료 data/policies.json 하나로 합칩니다.
순서: 전국 공통 → 시·도(lib/kr-regions.json 순서, 광주권·전남권·전역은 '전남광주') → 시·도 단위 먼저, 그다음 시·군 가나다.
조사 메모(notes)는 앱에 넣지 않고 조사 폴더에만 둡니다."""
import json, sys, pathlib
src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/policy-research/')
regions = list(json.load(open('lib/kr-regions.json')).keys())
order = {k: i for i, k in enumerate(['전국', '전역'] + regions)}
keys = ['id','category','area','sigungu','title','agency','target','summary','details','caution','year','status','sources','checked_at']
out = []
for f in sorted(src.glob('*.json')):
    d = json.load(open(f))
    if not isinstance(d, dict) or 'policies' not in d: continue
    for p in d['policies']:
        out.append({k: p.get(k) for k in keys})
ids = [p['id'] for p in out]
assert len(ids) == len(set(ids)), 'id 중복'
for p in out:
    assert p['status'] in ('official', 'press', 'link'), p['id']
    assert p['sources'], p['id']
    p['details'] = p['details'] or []
    p['caution'] = p['caution'] or ''
rank = {'official': 0, 'press': 1, 'link': 2}
out.sort(key=lambda p: (order.get(p['area'], 99), p['sigungu'] is not None, p['sigungu'] or '', rank[p['status']]))
json.dump(out, open('data/policies.json', 'w'), ensure_ascii=False, indent=1)
print(len(out), '건')
