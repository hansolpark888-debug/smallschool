"""정책 종류(학교 화면 아이콘·요약용): money 돈 / house 집 / school 전학·통학 / care 교육·돌봄 / info 안내(혜택 아님). 쉬운 제목·키워드(lists/keywords.tsv)로 판단하고, 예외는 아래 목록으로."""
import re
INFO = {'kr-education-innovation-zone','kr-transfer-law','integration','rural-ordinance','bs-smallschool-ordinance','return-farm','muan','gb-dream-small-school','gurye','seoul-rural','se-rural-study','gn-rural-study','jj-small-school-village-housing','jb-sunchang-rural-study','cn-small-school-ordinance',}
FORCE = {'jn-jangheung-repair':'house','jb-imsil-academy-fee':'care','gn-changnyeong-movein':'money','cn-small-school-ordinance':'school','jb-wanju-rural-center':'care','cb-goesan-iyuhak':'house','jb-iksan-rural-study':'house','jj-small-school-village-housing':'house','jn-jindo-2026':'house','jn-shinan-birth':'money'}
def kind(p):
    if p['id'] in FORCE: return FORCE[p['id']]
    if p['id'] in INFO: return 'info'
    t = p['short'] + ' ' + ' '.join(p['tags'])
    if re.search(r'주소 이전 없이|통학|셔틀|공동학구|전학 제한', t): return 'school'
    if re.search(r'주택|임대|빈집|집 대출|전세|살아보|숙소', p['short']): return 'house'
    if re.search(r'\d.*원', p['short']): return 'money'
    if re.search(r'학원|교육', t): return 'care'
    return 'money'
