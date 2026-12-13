// 블로그 글감: 그날(한국 시간) 소식피드에 실제로 나오는 '오늘의 작은학교'·'모아보기'와 같은 규칙으로 고르고,
// 글을 쓰는 데 필요한 원자료(소개글 전문·특색·숫자·출처·사이트 링크)를 함께 내보냄. 지어내는 내용 없음.
// 쓰는 법: node --experimental-strip-types --no-warnings --import ./scripts/blog/register.mjs scripts/blog/material.mjs [YYYY-MM-DD] [--theme '정규식'] > out.json
//   --theme: 특별한 교육과정(예: 'IB|바칼로레아', '숲 ?교육|숲학교', '마을교육과정')으로 전국 학교 소개글·특색·활동을 찾아 theme 에 함께 내보냄
import { readFileSync } from 'node:fs';
import { dailyIntros, kstDay, mixDaily } from '../../lib/news.ts';
import { LISTS, listNews } from '../../lib/lists.ts';
import { groupOf } from '../../lib/regions.ts';

const args = process.argv.slice(2);
const ti = args.indexOf('--theme');
const themeRe = ti >= 0 && args[ti + 1] ? new RegExp(args[ti + 1]) : null;
if (ti >= 0) args.splice(ti, 2);
const day = args[0] || kstDay();
const load = (f) => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8')).schools;
const schools = [...load('real-schools.json'), ...load('national-schools.json')].map((s) => ({ ...s, intro: s.intro || null }));
const SITE = 'https://www.xn--9d0bw50c6gat00c.kr'; // 링크는 퓨니코드(네이버 블로그 자동 링크가 한글 주소에서 끊기지 않게). 글에는 '작은학교.kr'로 적음
const utm = (path) => `${SITE}${path}?utm_source=blog&utm_medium=naver_blog&utm_campaign=${day}`;
const bySlug = new Map(schools.map((s) => [s.slug, s]));
const pick = (s) => ({
  name: s.name, sido: groupOf(s.region_sido), sigungu: s.region_sigungu, address: s.address, type: s.type,
  total_students: s.total_students, total_classes: s.total_classes, teachers: s.teachers ?? null, grades: s.grades, data_as_of: s.data_as_of,
  intro_title: s.intro_title || null, intro: s.intro, intro_source: s.intro_source || '학교알리미 공시·학교 홈페이지 바탕(사이트 소개글)',
  tags: s.tags, activities: s.activities || [], programs: (s.programs || []).map((p) => p.title + (p.desc ? ': ' + p.desc : '')),
  special_programs: (s.special_programs || []).map((p) => p.title), care: s.care || null, transport: s.transport || null,
  site_url: utm(`/schools/${s.slug}`, s.slug), card_image: `${SITE}/schools/${s.slug}/card?type=square`
});
const intros = dailyIntros(schools, groupOf, { day, perGroup: 2 });
const lists = listNews(schools, day);
const feed = mixDaily(intros, lists);
const out = {
  day, site: SITE,
  feed_order: feed.map((n) => ({ kind: n.kind, title: n.title, school: n.school?.name || null, href: n.href || `/schools/${n.school.slug}` })),
  schools_today: intros.map((n) => pick(bySlug.get(n.school.slug))),
  collections_today: lists.map((n) => {
    const slug = n.href.split('/').pop(); const def = LISTS.find((l) => l.slug === slug);
    let members = schools.filter((s) => def.pick(s));
    if (def.ranked) members = members.sort((a, b) => def.ranked.by(a) - def.ranked.by(b)).slice(0, def.ranked.limit);
    return { question: def.question, title: def.title, lead: def.lead, source: def.source, note: def.note || null, count: members.length, list_url: utm(`/lists/${slug}`, slug),
      schools: members.map((s) => ({ name: s.name, sido: groupOf(s.region_sido), sigungu: s.region_sigungu, total_students: s.total_students, teachers: s.teachers ?? null, intro_title: s.intro_title || null, matched: (s.activities || []).filter((a) => def.pick({ ...s, activities: [a] })), site_url: utm(`/schools/${s.slug}`, s.slug) })) };
  }),
  feed_url: utm('/news', 'feed')
};
if (themeRe) {
  // 근거가 된 글 조각을 함께 내보내 사실 확인을 쉽게 함. 근거 많은 학교 먼저, 60곳까지
  const hits = schools.filter((s) => s.verification_status !== 'sample').map((s) => {
    const parts = [s.intro_title, s.intro, ...(s.programs || []).map((p) => p.title + ' ' + (p.desc || '')), ...(s.special_programs || []).map((p) => p.title), ...(s.activities || []), ...(s.tags || [])].filter(Boolean);
    const found = parts.filter((t) => themeRe.test(t)).map((t) => t.length > 160 ? t.slice(Math.max(0, t.search(themeRe) - 60), t.search(themeRe) + 100) : t);
    return { s, found };
  }).filter((x) => x.found.length).sort((a, b) => b.found.length - a.found.length);
  out.theme = { pattern: themeRe.source, count: hits.length, schools: hits.slice(0, 60).map(({ s, found }) => ({ ...pick(s), evidence: found })) };
}
process.stdout.write(JSON.stringify(out, null, 1));
