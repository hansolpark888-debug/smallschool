#!/usr/bin/env python3
"""카드뉴스를 사이트 소식에 추가합니다 (2026-12-10~).

사용법(저장소 맨 위에서):
  python3 scripts/cardnews/add.py <id> <카드 PNG 폴더> --title "제목" --summary "한두 문장" \
      [--spec <cardnews.json>] [--href /support --label "지원정책 모아 보기"] [--tags 작은학교,카드뉴스] [--date 2026-12-12T08:00:00+09:00]

- <카드 PNG 폴더> 안의 *-card-01.png, -02.png … 를 순서대로 public/news/cards/<id>/01.jpg … 로 바꿔 저장(JPG 82%).
- 그림 설명(alt)은 --spec 의 카드 제목·꼬리표로 자동으로 만듦(없으면 '카드 N').
- data/cardnews.json 에 한 줄 추가(같은 id 가 있으면 바꿈). 날짜를 안 주면 지금(한국 시간).
- 소식 화면에서는 학교 소식과 함께 날짜순으로 나오고, 시간이 지나면 새 소식에 밀려 뒤로 갑니다.
"""
import argparse, glob, json, os, re, sys
from datetime import datetime, timedelta, timezone
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

def alt_of(s, i):
    t = (s.get('title') or s.get('name') or '').replace('\n', ' ').strip()
    if s.get('type') == 'cover': return '표지'
    head = s.get('tag') or s.get('kicker') or (f"{s.get('no')}. {s.get('region','')}" if s.get('no') else '')
    pts = s.get('points') or []
    extra = (' — ' + ' / '.join(pts[:3])) if pts else ''
    return (f'{head}: ' if head else '') + (t or f'카드 {i}') + (f" {s['big']}" if s.get('big') else '') + extra

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('id'); ap.add_argument('folder')
    ap.add_argument('--title', required=True); ap.add_argument('--summary', required=True)
    ap.add_argument('--spec'); ap.add_argument('--href'); ap.add_argument('--label')
    ap.add_argument('--tags', default='카드뉴스'); ap.add_argument('--date')
    a = ap.parse_args()
    if not re.fullmatch(r'[a-z0-9-]+', a.id): sys.exit('id 는 영문 소문자·숫자·- 만 (예: 2026-12-12-ski)')
    pngs = sorted(glob.glob(os.path.join(a.folder, '*-card-[0-9][0-9].png')))
    if not pngs: sys.exit('카드 PNG(*-card-01.png …)를 찾지 못했어요: ' + a.folder)
    out = os.path.join(ROOT, 'public', 'news', 'cards', a.id); os.makedirs(out, exist_ok=True)
    for i, f in enumerate(pngs, 1):
        Image.open(f).convert('RGB').save(os.path.join(out, f'{i:02d}.jpg'), quality=82, optimize=True, progressive=True)
    slides = json.load(open(a.spec))['slides'] if a.spec else []
    alts = [alt_of(slides[i - 1], i) if i - 1 < len(slides) else f'카드 {i}' for i in range(1, len(pngs) + 1)]
    alts[0] = '표지: ' + a.title
    date = a.date or (datetime.now(timezone.utc) + timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:00+09:00')
    item = {'id': a.id, 'date': date, 'title': a.title, 'summary': a.summary, 'tags': [t for t in a.tags.split(',') if t], 'alts': alts}
    if a.href: item['href'] = a.href
    if a.label: item['link_label'] = a.label
    p = os.path.join(ROOT, 'data', 'cardnews.json')
    data = [x for x in json.load(open(p)) if x['id'] != a.id] if os.path.exists(p) else []
    data.append(item); data.sort(key=lambda x: x['date'], reverse=True)
    json.dump(data, open(p, 'w'), ensure_ascii=False, indent=2); open(p, 'a').write('\n')
    print(f'추가: {a.id} ({len(pngs)}장) → data/cardnews.json, public/news/cards/{a.id}/')

if __name__ == '__main__': main()
