// 학구도 안내서비스(https://schoolzone.emac.kr/gis/gis.do) 를 브라우저로 연 상태에서 개발자 도구 콘솔에 붙여 넣어 실행.
// 우리 학교 이름마다 사이트의 '학교 검색'(totalSearch.do)을 한 번씩 불러 결과를 window.__res 에 모읍니다 (0.3초 간격, 작업자 3개).
// 끝나면 copy(JSON.stringify(window.__res)) 로 복사해 파일로 저장한 뒤 scripts/match-schoolzone-ids.py 로 맞춥니다.
(async () => {
  const base = 'https://raw.githubusercontent.com/hansolpark888-debug/smallschool/main/data/';
  const a = await fetch(base + 'real-schools.json').then((r) => r.json());
  const b = await fetch(base + 'national-schools.json').then((r) => r.json());
  const names = [...new Set([...a.schools, ...b.schools].map((s) => s.name))].sort();
  window.__res = {}; window.__done = 0;
  const parse = (h) => {
    const d = new DOMParser().parseFromString(h, 'text/html');
    const items = [...d.querySelectorAll('#school li[onclick]')].map((li) => (li.getAttribute('onclick').match(/moveSelectPoint3\((.*)\)/) || [])[1]).filter(Boolean);
    return { items, tot: +((d.querySelector('#schoolTotalCount') || {}).value) || 0 };
  };
  const wait = (ms) => new Promise((z) => setTimeout(z, ms));
  const worker = async (list) => {
    for (const n of list) {
      let all = [], page = 1;
      while (true) {
        const r = await fetch('/gis/totalSearch.do', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ searchText: n, searchType: 'total', searchPage: String(page), schzonePage: '1', keywordPage: '1', addressPage: '1' }) });
        const { items, tot } = parse(await r.text());
        all = all.concat(items);
        if (!items.length || all.length >= tot || page >= 10) break;
        page++; await wait(300);
      }
      window.__res[n] = all; window.__done++; await wait(300);
    }
  };
  const k = Math.ceil(names.length / 3);
  await Promise.all([0, 1, 2].map((i) => worker(names.slice(i * k, (i + 1) * k))));
  console.log('끝', Object.keys(window.__res).length);
})();
