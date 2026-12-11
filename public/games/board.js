/* 작은학교 게임 공용 '이번 주 다 같이 응원하기' (2026-12-07)
   모든 게임 점수를 같은 지역·학교 응원으로 합산합니다. 2026-12-11 사용자 결정: 학교끼리 비교·경쟁으로 보이지 않게
   순위·지역 대항전을 없애고, 이번 주 응원이 모인 학교 이름만 무작위로 몇 곳 보여 줍니다. 서버: /api/game (합계만 저장, 이름·IP 저장 안 함).
   쓰는 법(게임 끝 화면):
     <div id="board"></div>  ……  <script src="/games/board.js?v=1"></script>
     const board = IeumBoard.mount(document.getElementById('board'), { game: 'hop' });
     // 판이 끝날 때마다:
     board.show(점수, { name: '도암초등학교', sido: '전남', sg: '강진군' });   // sido 는 '전남'·'광주'도 됨(전남광주로 묶음)
   게임 이름(game)은 app/api/game/route.ts 의 GAMES 에 등록돼 있어야 합니다. */
(() => {
  // 사이트 전체 방문 세기(2026-12-10): 게임 화면이 열릴 때마다 1 (중복 포함, 출처 종류만)
  try {
    const r = document.referrer ? new URL(document.referrer).hostname : '';
    const source = !r ? 'direct' : r === location.hostname ? 'internal' : /(naver|google|daum|bing)\./.test(r) ? 'search' : /(instagram|facebook|kakao|band|youtube|threads)/.test(r) ? 'sns' : 'other';
    const body = JSON.stringify({ page: 'games', source });
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/visit', new Blob([body], { type: 'text/plain' })))) fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => null);
  } catch (e) { /* */ }
  if (window.IeumBoard) return;
  // 응원 점수 배율: app/api/game/route.ts 의 GAMES rate 와 같아야 함 (서버가 최종 계산). 잘한 한 판이 어느 게임이든 비슷하게 쌓이도록.
  const RATE = { bus: 1, hop: 2, bak: 1, star: 1, farm: 0.3 }, CHEER_MAX = 10000;
  const cheerOf = (game, score) => Math.min(CHEER_MAX, Math.round(score * (RATE[game] || 1)));
  const SIDOS = ['서울', '전남광주', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'];
  const CSS = `
.ib{max-width:460px;margin:0 auto 10px;background:#fff;border-radius:24px;padding:18px 18px 16px;box-shadow:0 14px 40px rgba(18,40,95,.25);color:#17213f;font-family:"Gothic A1","Apple SD Gothic Neo","Malgun Gothic",sans-serif;text-align:left}
.ib h2{font-size:22px;line-height:1.15;margin:4px 0 2px;color:#1b3a8c;font-weight:900}
.ib .ib-sub{font-size:13px;color:#6a7493;margin:0 0 4px}
.ib-fld{display:flex;align-items:center;gap:10px;margin-top:10px;font-weight:700;font-size:14px;color:#4a5578}
.ib-fld span{flex:none;width:76px}
.ib-fld select,.ib-fld input{flex:1;min-width:0;font-weight:700;font-size:16px;font-family:inherit;padding:10px;border-radius:12px;border:2px solid #dcebff;background:#fff;color:#1b3a8c;min-height:44px}
.ib [hidden]{display:none!important}
.ib-sch{background:#fff8de;border-radius:14px;padding:10px 12px;margin-top:10px;display:flex;align-items:center;gap:8px;font-size:14px;color:#4a5578;font-weight:700}
.ib-sch b{flex:1;min-width:0;color:#1b3a8c;font-size:16px;font-weight:900;line-height:1.25}
.ib-sch b small{display:block;font-size:12px;color:#6a7493;font-weight:700}
.ib-sch button{flex:none;border:0;background:none;color:#4a5578;font-weight:700;font-size:13px;font-family:inherit;text-decoration:underline;cursor:pointer;padding:8px 2px;min-height:44px}
.ib-hint{font-size:12.5px;color:#6a7493;margin:6px 0 0;line-height:1.45}
.ib-hint button{border:0;background:none;padding:6px 0;color:#1b3a8c;font-weight:800;font-size:12.5px;font-family:inherit;text-decoration:underline;cursor:pointer}
.ib-give{display:block;width:100%;border:0;border-radius:18px;background:#ffd45c;color:#1b3a8c;font-weight:900;font-size:18px;font-family:inherit;padding:16px;margin-top:12px;box-shadow:0 5px 0 #d9a520;cursor:pointer}
.ib-give:active{transform:translateY(3px);box-shadow:0 2px 0 #d9a520}
.ib-give[disabled]{opacity:.6}
.ib-msg{font-size:13px;color:#1b3a8c;font-weight:700;text-align:center;margin-top:6px;min-height:18px}
.ib-names-h{font-size:15px;font-weight:900;color:#1b3a8c;margin:14px 0 2px}
.ib-names{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.ib-names li{font-size:14px}
.ib-names li span{color:#6a7493}
.ib-names a,.ib-names span{display:inline-block;padding:7px 11px;border-radius:999px;background:#eef4ff;color:#1b3a8c;font-weight:700;text-decoration:none}
.ib-names .me a{background:#fff3c4}
.ib-all{display:inline-block;margin-top:8px;font-size:13px;font-weight:800;color:#1b3a8c}
.ib-note{font-size:13px;color:#6a7493;margin:8px 0 0}`;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; };
  const n = (v) => Number(v).toLocaleString('ko-KR');
  const sidoOf = (s) => (s === '전남' || s === '광주' || s === '광주권' || s === '전남권' ? '전남광주' : s);
  let list = null; const byLabel = new Map();
  const label = (r) => `${r[1]} · ${r[2]} ${r[3]}`;
  async function loadList() {
    if (list) return; try { list = await (await fetch('/api/game/schools')).json(); } catch (e) { list = []; }
    list.forEach((r) => byLabel.set(label(r), r[0]));
  }
  // 학교 화면의 '게임으로 응원하러 가기'로 왔으면 그 학교를 응원할 학교 칸에 미리 넣음 (하루 동안 기억)
  function cheerRow() { try { const c = JSON.parse(ls('ieum-cheer-school') || 'null'); if (!c || Date.now() - c.t > 864e5) return null; return (list || []).find((r) => r[0] === c.slug) || null; } catch (e) { return null; } }
  function mount(root, opts) {
    if (!document.getElementById('ib-css')) { const s = document.createElement('style'); s.id = 'ib-css'; s.textContent = CSS; document.head.appendChild(s); }
    const game = opts.game; const uid = 'ib' + Math.random().toString(36).slice(2, 7);
    root.innerHTML = `<div class="ib">
      <h2>이번 주 다 같이 응원하기</h2>
      <label class="ib-fld"><span>우리 지역</span><select aria-label="우리 지역"><option value="">고르기</option>${SIDOS.map((s) => `<option>${s}</option>`).join('')}</select></label>
      <div class="ib-sch" hidden><span>응원할 학교</span><b></b><button type="button">다른 학교</button></div>
      <label class="ib-fld ib-schin"><span>응원할 학교</span><input list="${uid}" autocomplete="off" spellcheck="false" placeholder="우리 학교·응원하고 싶은 학교"></label>
      <p class="ib-hint" hidden>비워 두면 지역에만 보태요. <button type="button" class="ib-today"></button></p>
      <datalist id="${uid}"></datalist>
      <button class="ib-give" type="button">내 점수 보태기</button>
      <div class="ib-msg" aria-live="polite"></div>
      <p class="ib-names-h">이번 주 응원이 모인 학교</p>
      <ul class="ib-names"><li><span>불러오는 중…</span></li></ul>
      <a class="ib-all" href="/cheer">모두 보기 ›</a>
      <p class="ib-note">순위 없이 응원만 모아요 · 월요일마다 새로 시작</p></div>`;
    const q = (s) => root.querySelector(s);
    const sel = q('select'), inp = q('input'), sch = q('.ib-sch'), schIn = q('.ib-schin'), hint = q('.ib-hint'), today = q('.ib-today'), give = q('.ib-give'), msg = q('.ib-msg'), rank = q('.ib-names'), dl = q('datalist');
    const S = { score: 0, gave: false, data: null, shown: null };
    const picked = () => { const v = inp.value.trim(); if (!v) return null; if (byLabel.has(v)) return byLabel.get(v); const hit = (list || []).filter((r) => r[1] === v || r[1].replace(/등학교$/, '') === v.replace(/등학교$/, '')); return hit.length === 1 ? hit[0][0] : undefined; };
    async function load() {
      const sc = picked() || '';
      try { S.data = await (await fetch(`/api/game?school=${encodeURIComponent(sc)}`, { cache: 'no-store' })).json(); } catch (e) { S.data = { ready: false }; }
      render();
    }
    function render() {
      const d = S.data;
      if (!d) { rank.innerHTML = '<li><span>불러오는 중…</span></li>'; return; }
      if (!d.ready) { rank.innerHTML = '<li><span>응원 서버를 준비하고 있어요. 곧 열려요.</span></li>'; give.disabled = true; return; }
      // 무작위로 8곳(고른 학교는 응원이 모였으면 맨 앞). 다시 불러와도 같은 화면에선 같은 학교를 유지해 깜빡이지 않게.
      const my = picked(), all = d.schools || [];
      if (!S.shown || all.length !== S.shown.n) { const b = all.filter((r) => r.key !== my); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } S.shown = { n: all.length, list: b.slice(0, 8) }; }
      const mine = my && all.find((r) => r.key === my);
      const rows = (mine ? [mine, ...S.shown.list.filter((r) => r.key !== my).slice(0, 7)] : S.shown.list).map((r) => `<li class="${r.key === my ? 'me' : ''}"><a href="/schools/${encodeURIComponent(r.key)}">${esc(r.name.replace(/초등학교$/, '초'))}</a></li>`);
      rank.innerHTML = rows.length ? rows.join('') : '<li><span>이번 주 첫 응원을 보태 보세요!</span></li>';
    }
    give.addEventListener('click', async () => {
      if (S.gave) return; const sido = sel.value; if (!sido) { msg.textContent = '우리 지역을 먼저 골라 주세요.'; return; }
      const sc = picked(); if (sc === undefined) { msg.textContent = '목록에서 학교를 골라 주세요. (비워 두면 지역에만 보태요)'; return; }
      if (!(S.score > 0)) { msg.textContent = '0점은 보탤 수 없어요. 한 판 더 해 봐요!'; return; }
      ls('ieum-game-sido', sido); if (sc) ls('ieum-cheer-last', sc); give.disabled = true;
      try { const r = await fetch('/api/game', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game, score: S.score, sido, school: sc }) }); const j = await r.json();
        if (j.ok) { S.gave = true; give.textContent = '보탰어요!'; msg.textContent = `${sido}${sc ? '와 응원한 학교' : ''}에 응원 점수 ${n(j.added || cheerOf(game, S.score))}점을 보탰어요.`; if (opts.onGive) opts.onGive(); load(); }
        else { give.disabled = false; msg.textContent = j.why === 'fast' ? '조금 있다가 다시 눌러 주세요.' : '지금은 보탤 수 없어요. 잠시 뒤 다시 해 주세요.'; } }
      catch (e) { give.disabled = false; msg.textContent = '연결이 안 돼요. 잠시 뒤 다시 해 주세요.'; }
    });
    // 응원할 학교: 오늘 게임의 학교(또는 학교 화면에서 고른 학교)를 고정 글로 보여 주고, '다른 학교'를 눌러야 입력칸이 열림
    function showSchool() {
      const id = picked(), row = id && (list || []).find((r) => r[0] === id);
      if (row) { sch.querySelector('b').innerHTML = `${esc(row[1])}<small>${esc(row[2])} ${esc(row[3])}</small>`; sch.hidden = false; schIn.hidden = true; hint.hidden = true; }
      else { sch.hidden = true; schIn.hidden = false; hint.hidden = false; today.hidden = !S.stage; if (S.stage) today.textContent = `오늘 게임 학교(${S.stage.name.replace(/등학교$/, '')})로 하기`; }
    }
    sch.querySelector('button').addEventListener('click', () => { inp.value = ''; showSchool(); inp.focus(); load(); });
    today.addEventListener('click', () => { if (S.stage) { inp.value = S.stage.label; showSchool(); load(); } });
    inp.addEventListener('change', () => { if (picked()) showSchool(); load(); });
        return {
      show(score, school) {
        S.score = Math.max(0, Math.round(score || 0)); S.gave = false; msg.textContent = ''; give.disabled = false; const c = cheerOf(game, S.score); give.textContent = `응원 점수 ${n(c)}점 보태기`; 
        const saved = ls('ieum-game-sido') || ls('ieum-bus-sido'); if (saved && SIDOS.includes(saved)) sel.value = saved;
        // 응원할 학교 기본값: 학교 화면에서 고르고 온 학교 > 지난번에 응원한 학교 > 비워 둠(오늘 게임 학교는 버튼으로만). 무대가 된 학교에만 점수가 쏠리지 않게.
        inp.value = ''; S.stage = school && school.name ? { name: school.name, label: `${school.name} · ${sidoOf(school.sido)} ${school.sg}` } : null;
        loadList().then(() => { const c = cheerRow(), lastId = ls('ieum-cheer-last'), last = lastId && (list || []).find((r) => r[0] === lastId);
          if (c) inp.value = label(c); else if (last) inp.value = label(last);
          if (!dl.children.length) dl.innerHTML = list.map((r) => `<option value="${esc(label(r))}"></option>`).join(''); showSchool(); load(); });
      },
    };
  }
  window.IeumBoard = { mount };
})();
