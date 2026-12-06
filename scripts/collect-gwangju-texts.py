#!/usr/bin/env python3
"""광주권 학교 홈페이지에서 특색·교육과정 쪽 글을 모아 data/full-reread/gwangju.json 으로 저장합니다.
(전남 학교는 선생님 컴퓨터에서 읽은 part01~25 를 씁니다. 광주 학교는 클라우드에서 접속됩니다.)
사람 이름은 save 단계와 같은 규칙으로 ○○ 처리하고, 교직원 표는 뺍니다. 이미지는 저장하지 않습니다."""
import json, re, sys, html, subprocess, urllib.parse, datetime
sys.path.insert(0, sys.argv[1] if len(sys.argv) > 1 else '.')
from scrub import scrub  # 같은 폴더의 scrub.py
KEY = re.compile(r'특색|교육과정|교육목표|교육 목표|교육중점|교육활동|학교소개|학교 소개|비전|방과후|브랜드|영화|역점|자랑')
def get(url):
    r = subprocess.run(['curl', '-sL', '-m', '20', '-A', 'Mozilla/5.0', url], capture_output=True)
    b = r.stdout
    m = re.search(rb'charset=["\']?([\w-]+)', b[:3000])
    enc = (m.group(1).decode().lower() if m else 'utf-8')
    if enc in ('euc-kr', 'ks_c_5601-1987'): enc = 'cp949'
    try: return b.decode(enc, errors='ignore')
    except LookupError: return b.decode('utf-8', errors='ignore')
def text(h):
    h = re.sub(r'<(script|style|nav|header|footer)[\s\S]*?</\1>', ' ', h, flags=re.I)
    t = html.unescape(re.sub(r'<[^>]+>', ' / ', h)); t = re.sub(r'(\s*/\s*)+', ' / ', t); return re.sub(r'\s+', ' ', t).strip(' /')
schools = json.load(open('data/real-schools.json'))['schools']
out = []
for s in [x for x in schools if x['region_sido'] == '광주권' and x.get('website')]:
    base = s['website'].rstrip('/') + '/'
    home = get(base)
    links = []
    for href, label in re.findall(r'<a[^>]+href=["\']([^"\'#]+)["\'][^>]*>([\s\S]{0,80}?)</a>', home, flags=re.I):
        lab = re.sub(r'<[^>]+>|\s+', ' ', label).strip()
        if KEY.search(lab) and not href.startswith('javascript'):
            u = urllib.parse.urljoin(base, html.unescape(href))
            if u not in [l[0] for l in links]: links.append((u, lab))
    texts, pages = [], []
    for u, lab in links[:10]:
        raw = get(u)
        raw = re.sub(r'<title>[\s\S]*?</title>', ' ', raw, flags=re.I)
        t = text(raw)
        # 메뉴 글자 줄이기: 본문 제목(메뉴 이름)이 마지막으로 나온 뒤부터
        k = t.rfind(lab)
        if k > 0 and len(t) - k > 300: t = t[k:]
        # 메뉴 글자를 줄이기 위해 본문으로 보이는 뒤쪽만(길이 제한)
        if len(t) < 200: continue
        t = scrub(t)
        if re.search(r'직위[\s/]*성명|성명[\s/]*(담당|직위)', t): continue
        pages.append({'url': u, 'title': lab}); texts.append({'page_url': u, 'text': t[-3500:]})
    out.append({'id': s['id'], 'homepage': s['website'], 'site': base, 'collected_at': datetime.date.today().isoformat(), 'status': 'ok' if texts else 'empty', 'pages': pages, 'html_texts': texts, 'image_texts': []})
    print(s['name'], len(links), len(texts), file=sys.stderr)
json.dump({'part': 'gwangju', 'checked_on': datetime.date.today().isoformat(), 'note': '광주권 학교 홈페이지(클라우드에서 수집). 사람 이름 ○○, 교직원 표 제외, 이미지 저장 안 함.', 'schools': out}, open('data/full-reread/gwangju.json', 'w'), ensure_ascii=False, indent=0)
