import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzePages, collectOne, parseRobots, decode } from '../scripts/collect-homepages.mjs';

const menu = ['방과후학교', '돌봄교실 안내', '학교 소개 및 연혁 페이지입니다'];
test('메뉴처럼 여러 쪽에 되풀이되는 줄과 짧은 줄은 세지 않는다', () => {
  const r = analyzePages([
    { url: 'https://a.es.kr/1', lines: [...menu, '우리 학교는 1인 1악기 국악 오케스트라를 운영하고 학년말 공연을 엽니다.'] },
    { url: 'https://a.es.kr/2', lines: [...menu, '매일 아침 독서 30분과 온작품읽기 수업으로 독서 습관을 기릅니다.', '미술 전시회와 연극 발표회를 엽니다.'] }
  ]);
  const tags = Object.fromEntries(r.tags.map((t) => [t.tag, t]));
  assert.ok(tags['문화예술'], '문화예술');
  assert.equal(tags['문화예술'].url.startsWith('https://a.es.kr/'), true);
  assert.ok(tags['독서·인문'], '독서·인문');
  assert.equal(tags['돌봄'], undefined, '메뉴의 돌봄·방과후는 세지 않음');
});
test('휴대전화가 든 줄은 근거로 쓰지 않는다', () => {
  const r = analyzePages([{ url: 'https://a.es.kr/', lines: ['생태 텃밭 숲 체험 문의는 010-1234-5678 로 연락 주세요 생태 생태'] }]);
  assert.equal(r.tags.length, 0);
});
test('robots.txt 규칙을 지킨다', () => {
  const r = parseRobots('User-agent: *\nDisallow: /board\nCrawl-delay: 3');
  assert.equal(r.allows('/board.php?id=1'), false);
  assert.equal(r.allows('/page.php?id=12'), true);
  assert.equal(r.delayMs, 3000);
});
test('EUC-KR 페이지를 읽는다', () => {
  const buf = Buffer.from([0xc6, 0xaf, 0xbb, 0xf6]); // "특색"
  assert.equal(decode(buf, 'text/html; charset=euc-kr'), '특색');
});
test('첫 화면의 meta refresh 를 따라가고 robots 가 막은 쪽은 열지 않는다', async () => {
  const pages = {
    'https://x.es.kr/': '<meta http-equiv="refresh" content="0;url=http://x.es.kr/main.php">',
    'https://x.es.kr/robots.txt': null,
    'https://x.es.kr/main.php': '<a href="/page.php?id=12">특색교육</a><a href="/secret/plan.php">교육과정</a><div>' + '학생 모두가 국악 오케스트라와 합창, 연극 공연에 참여합니다.' + '</div>',
    'https://x.es.kr/page.php?id=12': '<div>문화예술 특색교육으로 미술 전시와 음악 발표회를 운영합니다.</div>'
  };
  const asked = [];
  const get = async (url) => {
    asked.push(url);
    if (url.endsWith('robots.txt')) return { status: 200, type: 'text/plain', url, buf: Buffer.from('User-agent: *\nDisallow: /secret') };
    const html = pages[url];
    return html == null ? { status: 404, type: 'text/html', url, buf: Buffer.alloc(0) } : { status: 200, type: 'text/html; charset=utf-8', url, buf: Buffer.from(html) };
  };
  const r = await collectOne('http://x.es.kr/', { get, wait: async () => {} });
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.pages.map((p) => p.url), ['https://x.es.kr/main.php', 'https://x.es.kr/page.php?id=12']);
  assert.ok(!asked.some((u) => u.includes('/secret')), 'robots 가 막은 주소는 요청하지 않음');
  assert.equal(r.tags[0].tag, '문화예술');
});
