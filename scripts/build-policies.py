"""지원정책 조사 결과(/mnt/project-files/policy-research/<시도>.json)를 앱 자료 data/policies.json 하나로 합칩니다.
순서: 전국 공통 → 시·도(lib/kr-regions.json 순서, 광주권·전남권·전역은 '전남광주') → 시·도 단위 먼저, 그다음 시·군 가나다.
조사 메모(notes)는 앱에 넣지 않고 조사 폴더에만 둡니다."""
import json, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import policy_kind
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
# 학교별 해당 여부: lists/links.json 의 명단을 학교 id 로 바꿈 (앱 자료에 있는 60명 이하 학교만 맞춰짐)
links_path = src / 'lists' / 'links.json'
if links_path.exists():
    links = json.load(open(links_path))
    schools = json.load(open('data/real-schools.json'))['schools'] + json.load(open('data/national-schools.json'))['schools']
    by_id = {p['id']: p for p in out}
    def sidos(area):
        return ['전남권', '광주권'] if area in ('전역', '전남권', '광주권') else [area]
    def rows(spec):
        if 'names' in spec:
            return [r.split('|') for r in spec['names']]
        lines = [l.rstrip('\n') for l in open(src / 'lists' / spec['file']) if l.strip() and not l.startswith('#')]
        return [l.split('|') for l in lines]
    total_missing = 0
    for pid, spec in links.items():
        if pid.startswith('_'): continue
        assert pid in by_id, f'links.json: 없는 정책 {pid}'
        pol = by_id[pid]
        if 'same' in spec:
            base = dict(links[spec['same']])
            base['label'] = base.get('label', '')
            spec = base
        if 'sigungu_list' in spec:
            pol['sigungu_list'] = spec['sigungu_list']
            pol['school_list'] = {'label': spec.get('label', ''), 'complete': True, 'kind': 'sigungu'}
            continue
        cand = [x for x in schools if x['region_sido'] in sidos(pol['area'])]
        if pol['sigungu']:
            cand = [x for x in cand if x['region_sigungu'] == pol['sigungu']]
        found, missing = {}, []
        for r in rows(spec):
            if 'only_col2' in spec and r[2] not in spec['only_col2']: continue
            sg, nm = r[0], r[1]
            full = nm + '등학교' if nm.endswith('초') else nm
            m = [x for x in cand if x['name'] == full]
            m = [x for x in m if x['region_sigungu'].startswith(sg)]
            if not m:
                missing.append(f'{sg} {nm}'); continue
            x = m[0]
            note = spec.get('note', '{2}' if len(r) > 2 else '')
            try: note = note.format(*r) if note else ''
            except IndexError: note = r[2] if len(r) > 2 else ''
            found[x['id']] = note
        pol['schools'] = found
        pol['school_list'] = {'label': spec.get('label', ''), 'complete': bool(spec.get('complete'))}
        total_missing += len(missing)
        if 'same' not in links[pid]:
            print(f'  {pid}: 학교 {len(found)}곳 연결, 앱 자료(60명 이하)에 없는 학교 {len(missing)}곳 {missing[:12]}')
# 쉬운 한 줄 제목·대상·키워드 (lists/keywords.tsv: id, 한 줄, 누구, 키워드|키워드)
kw_path = src / 'lists' / 'keywords.tsv'
if kw_path.exists():
    kw = {}
    for l in open(kw_path):
        if not l.strip(): continue
        pid, short, who, tags = l.rstrip('\n').split('\t')
        kw[pid] = (short, who, [t for t in tags.split('|') if t])
    for p in out:
        assert p['id'] in kw, f'keywords.tsv 에 없음: {p["id"]}'
        p['short'], p['who'], p['tags'] = kw[p['id']]
        p['kind'] = policy_kind.kind(p)
# 신청 시기 키워드 (lists/when.tsv: id, 한 줄). 원문에서 확인된 것만
when_path = src / 'lists' / 'when.tsv'
if when_path.exists():
    ids_ok = {p['id'] for p in out}
    for l in open(when_path):
        if not l.strip(): continue
        pid, when = l.rstrip('\n').split('\t')
        assert pid in ids_ok, f'when.tsv: 없는 정책 {pid}'
        next(p for p in out if p['id'] == pid)['when'] = when
rank = {'official': 0, 'press': 1, 'link': 2}
out.sort(key=lambda p: (order.get(p['area'], 99), p['sigungu'] is not None, p['sigungu'] or '', rank[p['status']]))
json.dump(out, open('data/policies.json', 'w'), ensure_ascii=False, indent=1)
print(len(out), '건')
