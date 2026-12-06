#!/usr/bin/env node
/*
 * 학교 홈페이지 다시 읽기 결과(data/full-reread/part*.json)에서 학교마다 '특색교육'만 뽑습니다.
 *  - 특색교육 이름: "특색교육: …", "학교 특색 1: …", "특색교육 '…'" 같은 문장, 또는 제목이 '특색'인 쪽의 첫 줄.
 *  - 분야: 특색교육 이름과 그 설명(특색 문장, 특색교육 쪽 본문)에서만 낱말을 셉니다(lib/curriculum/lexicon.json).
 *    이름에 1회 이상, 또는 설명까지 합쳐 3회 이상이면 분야 초안.
 *  - 교육목표·교육중점 나열 문장은 분야 근거로 쓰지 않습니다.
 * 결과: data/special-tags.json  → enrich-schoolinfo.mjs --special-tags 로 합칩니다.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const DIR = 'data/full-reread';
// 특색교육 분야(잘게 나눈 것). 첫 화면 필터와 같은 이름. 공시·지원 분야(돌봄 등)는 다른 자료에서 붙입니다.
const LEX = JSON.parse(readFileSync('lib/curriculum/special-lexicon.json', 'utf8'));
const STRICT = new Set(Object.keys(LEX));
let EXTRA = []; try { EXTRA = JSON.parse(readFileSync('data/support/extra-tags.json', 'utf8')).tags; } catch { /* 없으면 생략 */ }
// 학교마다 눈에 띄는 활동 낱말(홈페이지 전체 글에서). 화면에 '활동' 꼬리표로 보여 주고 검색에 씁니다.
const ACTS = ['승마','골프','요트','카약','스키','썰매','생존수영','수영','클라이밍','볼링','탁구','태권도','풋살','축구','배드민턴','인라인','외발자전거','자전거','등산','컵스택','오케스트라','윈드오케스트라','1인 1악기','합창','밴드','우쿨렐레','바이올린','플룻','오카리나','가야금','거문고','대금','해금','아쟁','사물놀이','농악','풍물','판소리','강강술래','군악','난타','뮤지컬','연극','버스킹','도자','목공','퀼트','클레이','웹툰','만화','애니메이션','영상 제작','드론','로봇','코딩','3D 펜','메이커','천문','별자리','바둑','주산','다도','차밭','쿠킹','요리','텃밭','농장','수목원','갯벌','플로깅','캠핑','야영','역사탐방','유적','출판','시집','그림책 작가','펭톡','중국어','일본어','베트남어','이중언어','국외 체험','해외','농산어촌유학','에듀택시','마을학교'];
const ACT2TAG = { '오케스트라': '음악·오케스트라', '1인 1악기': '음악·오케스트라', '합창': '음악·오케스트라', '밴드': '음악·오케스트라', '가야금': '국악·전통', '거문고': '국악·전통', '대금': '국악·전통', '해금': '국악·전통', '아쟁': '국악·전통', '사물놀이': '국악·전통', '농악': '국악·전통', '풍물': '국악·전통', '판소리': '국악·전통', '강강술래': '국악·전통', '군악': '국악·전통', '다도': '국악·전통', '뮤지컬': '연극·뮤지컬', '연극': '연극·뮤지컬', '난타': '무용·댄스', '도자': '미술·공예', '목공': '미술·공예', '퀼트': '미술·공예', '클레이': '미술·공예', '웹툰': '미술·공예', '만화': '미술·공예', '애니메이션': '영화·영상제작', '영상 제작': '영화·영상제작', '승마': '골프·승마·스키', '골프': '골프·승마·스키', '스키': '골프·승마·스키', '썰매': '골프·승마·스키', '클라이밍': '골프·승마·스키', '볼링': '골프·승마·스키', '요트': '바다·해양', '카약': '바다·해양', '갯벌': '바다·해양', '생존수영': '수영', '수영': '수영', '외발자전거': '자전거·도전활동', '자전거': '자전거·도전활동', '인라인': '자전거·도전활동', '등산': '자전거·도전활동', '드론': '코딩·로봇', '로봇': '코딩·로봇', '코딩': '코딩·로봇', '3D 펜': '코딩·로봇', '메이커': '코딩·로봇', '텃밭': '텃밭·농사', '농장': '텃밭·농사', '수목원': '숲·생태', '플로깅': '기후·환경', '펭톡': '영어·외국어', '중국어': '영어·외국어', '일본어': '영어·외국어', '베트남어': '영어·외국어', '이중언어': '다문화·세계시민', '해외': '다문화·세계시민', '마을학교': '마을연계', '역사탐방': '역사·문화유산', '유적': '역사·문화유산', '출판': '글쓰기·책 만들기', '시집': '글쓰기·책 만들기', '그림책 작가': '그림책' };
const ACT_ALIAS = { '윈드오케스트라': '오케스트라', '국외 체험': '해외' };
const STOP = ['숲섐', '생각의 숲', '작가의 숲', '마음 숲', '마음숲', '교육생태계', '교육환경', '교육 환경'];
const clean = (t) => STOP.reduce((x, w) => x.split(w).join(' '), t);
const count = (t, words) => { const c = clean(t); return words.reduce((n, w) => n + (c.split(w).length - 1), 0); };
const NOT_TITLE = /특색\s?있는|특색있게|특색을 살|특색 교육 활동 전개로|특색교육 시수|특색에 맞|지역 특색|학년 특색|학급 특색|특색 있게|특색교육 계획에서/;

const GENERIC = /^(특색\s?교육\s?활동|학교\s?특색\s?교육(활동)?|특색\s?교육|특색교육활동|교육목표 및 특색교육|추진 목표|목\s?적|가\.\s?목적|Ⅴ\. 특색 교육활동|전남 혁신학교 운영)$/;
function tidy(t) {
  t = t.replace(/[.]$/, '').replace(/^.*?특색\s?(교육\s?활동|교육|활동)?\s*[:：]\s*/, '').replace(/^특색\s?교육\s?\d?\.?\s*/, '').replace(/^과제\s?\d\.?\s*/, '').replace(/[:：]\s*\d*\s*$/, '').trim();
  const q = (t.match(/['‘’"「」『』]/g) || []).length;
  if (q % 2 === 1 || /^['‘"「『].*['’"」』]$/.test(t)) t = t.replace(/['‘’"「」『』]/g, '');
  t = t.replace(/^\(?[IVX]+\)?\s*[:：]\s*/, '').replace(/^(특색\s?\d+|주제|\(브랜드\)\s?교육)\s*[:：]\s*/, '');
  if (t.length > 40 && t.indexOf('(') > 8) t = t.slice(0, t.indexOf('(')).trim();
  return t.replace(/[.]$/, '').replace(/\s*\($/, '').trim();
}
const okTitle = (t) => t.length >= 4 && /^[가-힣A-Za-z0-9「『'‘"(]/.test(t) && !/^(의|인|에|을|를|은|는|과|와|로)\s/.test(t) && !/^(운영 방법|역량 강화|프로젝트\s?수업|프로그램|운영 내용|추진 내용|공지사항|글자크기|교직원 소개|학사일정|학교앨범|자율학교|교육과정|첨부파일.*|운영 계획|문화예술교육|학교특색사업|.{0,6}특색활동)$/.test(t) && !/홈페이지|^.{0,12}초등학교\s?-\s/.test(t) && !/목적|목표|정보안내|운영한다|운영교|교육목표|자율사업선택제|정보를 (나타|소개)|표입니다|나타낸 표|세부사항|^및 |^으로 |^이 이루어|운영 방향|^사업 \[|나타내는 표|표 입니다/.test(t) && !GENERIC.test(t) && !(/\)$/.test(t) && !/\(/.test(t));
function titlesFrom(text) {
  const out = [];
  // 목록형: "… / 특색교육활동 / 1. 생태환경 실천운동 / 2. 문화예술 체험활동"
  const segs = text.split(/\s\/\s/).map((x) => x.trim());
  segs.forEach((seg, i) => {
    if (!/^(학교\s?)?특색\s?교육(\s?활동)?$/.test(seg)) return;
    const numbered = /^\d+[.)]\s/.test(segs[i + 1] || '');
    for (let j = i + 1; j < Math.min(segs.length, i + 4); j++) {
      if (numbered && !/^\d+[.)]\s/.test(segs[j])) break;
      const t = tidy(segs[j].replace(/^\d+[.)]\s*/, ''));
      if (okTitle(t) && t.length <= 60) out.push({ title: t, detail: '', sentence: segs.slice(i, j + 1).join(' / ') });
      if (!numbered) break;
    }
  });
  for (const sent of text.split(/(?<=[.])\s+|\s\/\s|\n/)) {
    if (!/특색/.test(sent) || NOT_TITLE.test(sent)) continue;
    let t = sent.replace(/^.*?특색\s?(교육\s?활동|교육|활동|과제|교육과정)?\s*\d?\s*(\[[^\]]*\])?\s*[:：\-—]?\s*/, '').replace(/^\(?[①-⑩\d]+[.)]\s*/, '').trim();
    t = tidy(t);
    if (!okTitle(t)) continue;
    const [title, ...rest] = t.split(/\s[—–-]\s/);
    out.push({ title: title.slice(0, 70), detail: rest.join(' — ').slice(0, 160), sentence: sent });
  }
  return out;
}

const schools = [];
for (const f of readdirSync(DIR).filter((x) => /^(part\d+|gwangju)\.json$/.test(x)).sort()) {
  const part = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
  for (const s of part.schools) {
    const specialPages = new Set((s.pages || []).filter((p) => /특색/.test(p.title) && !/목표/.test(p.title)).map((p) => p.url));
    const found = []; const pool = [];
    for (const x of [...(s.image_texts || []).map((i) => ({ ...i, kind: 'image', url: i.img_url })), ...(s.html_texts || []).map((h) => ({ ...h, kind: 'html', url: h.page_url }))]) {
      for (const t of titlesFrom(x.text)) { found.push({ ...t, url: x.url, kind: x.kind }); pool.push({ text: t.sentence, url: x.url, kind: x.kind }); }
      if (x.kind === 'html' && specialPages.has(x.page_url)) {
        const first = x.text.split(' / ').map((y) => tidy(y.replace(/^\d+\.\s*/, ''))).find((y) => !GENERIC.test(y) && y.length >= 4);
        if (first && first.length <= 60 && okTitle(first) && !/비전|교육목표/.test(first)) found.push({ title: first, detail: '', url: x.page_url, kind: 'html' });
        pool.push({ text: x.text, url: x.page_url, kind: 'html' });
      }
    }
    const seen = new Set(); const special = [];
    const norm = (x) => x.replace(/[\s'‘’"「」『』!-]/g, ''); for (const t of found) { const k = norm(t.title); if ([...seen].some((o) => o.startsWith(k) || k.startsWith(o) || o.slice(0, 20) === k.slice(0, 20))) continue; seen.add(k); special.push({ title: t.title, detail: t.detail, url: t.url, kind: t.kind }); }
    const tags = [];
    const titleText = special.map((x) => x.title + ' ' + x.detail).join(' / ');
    for (const [tag, words] of Object.entries(LEX)) {
      const inTitle = count(titleText, words);
      const total = pool.reduce((n, p) => n + count(p.text, words), 0) + inTitle;
      // 새 분야(음악·국악·해양·마을 등)는 특색교육 이름·설명에 낱말이 있을 때만
      if (STRICT.has(tag) ? !(inTitle >= 1 || total - inTitle >= 3) : !(inTitle >= 1 || total >= 3)) continue;
      const ev = special.find((x) => count(x.title + ' ' + x.detail, words)) || special[0];
      const evPool = pool.slice().sort((a, b) => count(b.text, words) - count(a.text, words))[0];
      tags.push({ tag, score: total, evidence: ev ? (ev.title + (ev.detail ? ' — ' + ev.detail : '')) : evPool.text.slice(0, 160), url: ev ? ev.url : evPool.url, kind: ev ? ev.kind : evPool.kind });
    }
    const all = [...(s.image_texts || []), ...(s.html_texts || [])].map((x) => x.text).join(' / ');
    const acts = [...new Set(ACTS.filter((w) => all.includes(w) && !(w === '수영' && all.includes('생존수영') && all.split('수영').length === all.split('생존수영').length) && !(w === '자전거' && all.split('자전거').length === all.split('외발자전거').length) && !(w === '요리' && all.includes('쿠킹'))).map((w) => ACT_ALIAS[w] || w))];
    // 홈페이지에서 운영이 확인된 활동도 해당 분야로 (특색교육 문장이 아니어도)
    for (const a of acts) { const tg = ACT2TAG[a]; if (tg && !tags.some((t) => t.tag === tg)) tags.push({ tag: tg, score: 1, evidence: '홈페이지 활동: ' + a, url: '', kind: 'activity' }); }
    for (const x of EXTRA.filter((e) => e.id === s.id)) if (!tags.some((t) => t.tag === x.tag)) tags.push({ tag: x.tag, score: 9, evidence: x.evidence, url: '', kind: 'news' });
    schools.push({ id: s.id, activities: acts, checked_on: String(s.collected_at || '').slice(0, 10) || part.checked_on, site: s.site, special: special.slice(0, 3), tags });
  }
}
writeFileSync('data/special-tags.json', JSON.stringify({ meta: { method: '학교 홈페이지 특색교육 문장 분석 (scripts/extract-special.mjs). 교육목표·중점 나열은 근거로 쓰지 않음', schools: schools.length }, schools }, null, 1));
const c = {}; for (const s of schools) for (const t of s.tags) c[t.tag] = (c[t.tag] || 0) + 1;
console.log('학교', schools.length, '· 특색교육 찾은 곳', schools.filter((s) => s.special.length).length, '· 분야', JSON.stringify(c));
