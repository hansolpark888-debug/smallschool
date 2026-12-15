# 맞춤 학교 찾기(/match) 자료: 학교마다 분야별 근거 문장(소개글 문장·특색사업 제목·돌봄 공시)만 추려 public/match/schools.json 으로. 꾸며 쓰지 않음.
# 다시 만들기: python3 scripts/build-match-schools.py
import json,re,sys
import os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'
lex=json.load(open(R+'lib/curriculum/special-lexicon.json'))
lex.setdefault('돌봄',['돌봄','늘봄']); lex.setdefault('통학지원',['통학','스쿨버스','통학버스','통학차']); lex.setdefault('농산어촌유학',['유학']); lex.setdefault('주거지원',['주거','임대','집'])
rs=json.load(open(R+'data/real-schools.json'))['schools']+json.load(open(R+'data/national-schools.json'))['schools']
def sents(t):
    t=(t or '').replace('\n',' ')
    return [x.strip() for x in re.split(r'(?<=[요다])\.\s+|(?<=[요다]\.)$',t) if x.strip()]
out=[];miss=0
for s in rs:
    if s.get('special_add'): continue
    ss=sents(s.get('intro'))
    ev={}
    for t in s.get('tags',[]):
        kws=lex.get(t,[])
        cand=None
        for p in s.get('special_programs') or []:
            if any(k in p['title'] for k in kws): cand={'k':'p','t':p['title']};break
        sent=None;BAD=('하나는','다른 하나','또 하나','첫째','둘째','셋째','마지막으로','이 밖에')
        pool=[x for x in (ss[1:] if len(ss)>1 else ss) if any(k in x for k in kws) and 20<=len(x)<=170 and not x.startswith(BAD)]
        if cand:
            key=cand['t'][:6]
            pool.sort(key=lambda x:(0 if key in x else 1))
        if pool: sent=pool[0]
        if t=='돌봄' and s.get('care'): sent=sent or None; care=re.sub(r'\s*\(학교알리미[^)]*\)','',s['care'])
        e={}
        if cand: e['p']=cand['t']
        if sent: e['s']=(sent if sent.endswith('.') else sent+'.')
        if t=='돌봄' and s.get('care'): e['c']=care
        if e: ev[t]=e
        else: miss+=1
    sido=s['region_sido']; sido='전남광주' if sido in('광주권','전남권') else sido
    out.append({'n':s['name'],'g':s['slug'],'d':sido,'u':s['region_sigungu'],'y':s.get('type',''),
      'st':s.get('total_students'),'la':round(s['lat'],4) if s.get('lat') else None,'lo':round(s['lng'],4) if s.get('lng') else None,
      'tg':s.get('tags',[]),'ti':s.get('intro_title') or '','ev':ev,
      'pr':[p['title'] for p in (s.get('special_programs') or [])][:4],'tr':bool(s.get('transport'))})
os.makedirs(R+'public/match',exist_ok=True)
json.dump(out,open(R+'public/match/schools.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(out),miss,sum(1 for o in out if o['ti']))
