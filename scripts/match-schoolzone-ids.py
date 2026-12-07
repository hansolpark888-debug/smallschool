# 학구도 안내서비스(schoolzone.emac.kr) 학교 번호 맞추기.
# 1) 학구도 사이트를 브라우저로 연 뒤 개발자 도구 콘솔에서 scripts/schoolzone-search.js 실행 → window.__res 를 JSON 으로 저장
# 2) python3 scripts/match-schoolzone-ids.py 저장한.json data/hakgu/schoolzone-ids.json
# 같은 이름 학교 중 우리 자료 좌표(위경도→EPSG:5186)와 3km 안에서 가장 가까운 초등학교 번호만 씀. pyproj 필요.
import json, re, sys, math, pyproj
res=json.load(open(sys.argv[1]))
r=json.load(open('data/real-schools.json'))['schools']
nat=json.load(open('data/national-schools.json')); nat=nat['schools']
t=pyproj.Transformer.from_crs(4326,5186,always_xy=True)
pat=re.compile(r"^\s*(-?[\d.]+),\s*(-?[\d.]+),\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'(\d+)',\s*'(\w+)'")
out={}; far=[]; none=[]
for s in r+nat:
    cands=[]
    for c in res.get(s['name'],[]):
        m=pat.match(c)
        if not m: continue
        x,y,nm,road,jibun,sid,cls=m.groups()
        if cls!='SICATC1002' or nm!=s['name']: continue
        cands.append((float(x),float(y),road,sid))
    if not cands: none.append((s['id'],s['name'],s['address'])); continue
    if s.get('lat') and s.get('lng'):
        X,Y=t.transform(float(s['lng']),float(s['lat']))
        best=min(cands,key=lambda c:(c[0]-X)**2+(c[1]-Y)**2); d=math.hypot(best[0]-X,best[1]-Y)
    else:
        best=cands[0] if len(cands)==1 else None; d=-1
    if best is None or d>3000: far.append((s['id'],s['name'],s['address'],round(d),best and best[2])); continue
    out[s['id']]=best[3]
# 우리 자료 좌표가 틀리거나 섬이라 거리로 못 맞춘 곳: 학구도 사이트 주소를 눈으로 확인해 직접 넣음 (2026-12-07)
out.update({'si-S140002178':'6706','si-S090003876':'4700','si-S150003001':'7440','si-S150003006':'7439','si-S150003007':'7441','si-S040000448':'2994','si-S040000455':'2998'})
print('matched',len(out),'none',len(none),'far',len(far))
for x in none[:40]: print('NONE',x)
for x in far[:40]: print('FAR',x)
old={s['id']:re.search(r'schoolId=(\d+)',s['schoolzone_url']).group(1) for s in r if s.get('schoolzone_url')}
diff=[(k,old[k],out.get(k)) for k in old if out.get(k)!=old[k]]
print('old',len(old),'diff',diff)
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=0,sort_keys=True)
