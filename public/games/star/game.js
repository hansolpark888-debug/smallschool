/* 작은학교 별빛 잇기 — 밤하늘의 별을 이어 그리는 힐링 게임 (2026-12-07).
   three.js r170(window.THREE), schools.js(window.SCHOOLS) 필요. 그림·소리는 모두 코드로 직접 만든 것(외부 파일 없음). 최고 기록·연속 일수는 이 기기에만, 이번 주 순위는 공용 board.js(/api/game). */
(() => {
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SCH = window.SCHOOLS || [];
  const ITEM = {
    horse: { name: '승마', con: '말자리' }, swim: { name: '수영', con: '튜브자리' }, golf: { name: '골프', con: '깃발자리' },
    violin: { name: '오케스트라', con: '바이올린자리' }, drum: { name: '국악', con: '장구자리' }, robot: { name: '로봇', con: '로봇자리' },
    carrot: { name: '텃밭', con: '당근자리' }, tree: { name: '숲', con: '나무자리' }, bike: { name: '자전거', con: '자전거자리' }, star: { name: '천체', con: '반짝별자리' },
  };
  const SITE = '/schools/';
  const KEY = 'ieum-star-';
  const store = { get(k, d) { try { const v = localStorage.getItem(KEY + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} } };

  // ── 오늘의 학교: 한국 날짜로 하루에 한 곳씩 돌아감 ─────────────────
  const order = SCH.map((_, i) => i); { let s = 20261207; for (let i = order.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } }
  const dayNo = Math.floor((Date.now() + 9 * 3600e3) / 86400e3);
  const todayIdx = order[dayNo % order.length], tomorrowIdx = order[(dayNo + 1) % order.length];
  let school = SCH[todayIdx];

  const rnd = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

  // ══ 3D 섬마을 (밤) ══════════════════════════════════════════════
  const canvas = $('cv');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setClearColor(0x000000, 0);
  const scene = new T.Scene();
  scene.fog = new T.Fog('#3a58a6', 26, 70);
  const cam = new T.PerspectiveCamera(52, 1, 0.1, 200);
  const hemi = new T.HemisphereLight('#9fb4ff', '#1d2a55', 1.25); scene.add(hemi);
  const moonL = new T.DirectionalLight('#c9d8ff', 1.25); moonL.position.set(-8, 14, 6); scene.add(moonL);
  const warm = new T.PointLight('#ffc46b', 0, 14, 1.6); warm.position.set(0, 2.2, -4.4); scene.add(warm);

  const matCache = {};
  const M = (c, e, ei = 0.9) => { const k = c + (e || '') + ei; if (!matCache[k]) matCache[k] = new T.MeshLambertMaterial(e ? { color: c, emissive: e, emissiveIntensity: ei } : { color: c }); return matCache[k]; };
  const C = { navy: M('#1b3a8c'), white: M('#ffffff'), yellow: M('#ffd45c'), grass: M('#8fcca2'), sand: M('#ecdcb6'), sea: M('#2c4a92'), tree: M('#3f9a66'), tree2: M('#5cb47f'), trunk: M('#7a4f33'), orange: M('#f6a35a'), brown: M('#c98b5a'), brown2: M('#8a5a3b'), dark: M('#17213f'), beak: M('#ff9a3c'), coral: M('#ff8a65'), red: M('#e5484d'), grey: M('#c9d1e3'), bulb: M('#fff1c4', '#ffd47a', 1.2) };
  const add = (g, m, x = 0, y = 0, z = 0, p = scene) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const sph = (r, s = 10) => new T.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0));
  const cyl = (a, b, h, s = 10) => new T.CylinderGeometry(a, b, h, s);
  const grp = (p = scene) => { const g = new T.Group(); p.add(g); return g; };
  function label(text, w, h, bg, fg, px) {
    const cv = document.createElement('canvas'); cv.width = Math.round(w * 512); cv.height = Math.round(h * 512);
    const g = cv.getContext('2d'), tex = new T.CanvasTexture(cv); if ('colorSpace' in tex && T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    const draw = () => { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = Math.round(cv.height * px); const f = (s) => '900 ' + s + 'px "Gothic A1","Apple SD Gothic Neo","Malgun Gothic",sans-serif'; g.font = f(size);
      const mw = g.measureText(text).width, maxW = cv.width * 0.88; if (mw > maxW) { size = Math.floor(size * maxW / mw); g.font = f(size); }
      g.fillText(text, cv.width / 2, cv.height * 0.54); tex.needsUpdate = true; };
    draw(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    return new T.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 });
  }
  // 캐릭터 (앞 게임들과 같은 모양)
  const skin = M('#f6d2b0'), hair = M('#3a2a20');
  const SHIRTS = ['#ff8a65', '#f7a8c4', '#6cc28c', '#7fb2ff', '#c8a8f0', '#ffd45c', '#ffffff'];
  function kid(shirt, bag, girl) {
    const k = new T.Group(), body = grp(k);
    add(box(0.2, 0.22, 0.14), M(shirt), 0, 0.36, 0, body);
    const head = grp(body); head.position.set(0, 0.56, 0);
    add(box(0.17, 0.17, 0.17), skin, 0, 0, 0, head); add(box(0.18, 0.06, 0.18), hair, 0, 0.1, 0, head);
    if (girl) { add(box(0.07, 0.3, 0.19), hair, -0.09, -0.04, 0, head); [-0.095, 0.095].forEach((z) => add(box(0.12, 0.2, 0.03), hair, -0.02, -0.03, z, head)); }
    add(box(0.07, 0.15, 0.14), bag, -0.13, 0.38, 0, body);
    const legs = [-0.05, 0.05].map((z) => { const p = grp(body); p.position.set(0, 0.25, z); add(box(0.07, 0.2, 0.07), C.navy, 0, -0.1, 0, p); return p; });
    const arms = [-0.13, 0.13].map((z) => { const p = grp(body); p.position.set(0, 0.45, z); add(box(0.05, 0.18, 0.05), skin, 0, -0.09, 0, p); return p; });
    k.userData = { body, head, legs, arms }; return k;
  }
  function dog() { const g = new T.Group(), b = grp(g);
    add(box(0.52, 0.26, 0.26), C.brown, 0, 0.36, 0, b); const h = grp(b); h.position.set(0.34, 0.5, 0); add(box(0.26, 0.24, 0.24), C.brown, 0, 0, 0, h); add(box(0.1, 0.08, 0.14), C.brown2, 0.16, -0.05, 0, h);
    [-0.13, 0.13].forEach((z) => add(box(0.08, 0.16, 0.05), C.brown2, -0.04, 0.02, z, h));
    const tail = grp(b); tail.position.set(-0.26, 0.45, 0); add(box(0.05, 0.22, 0.05), C.brown, 0, 0.1, 0, tail);
    [[-0.18, 0.09], [0.18, 0.09], [-0.18, -0.09], [0.18, -0.09]].forEach(([x, z]) => add(box(0.07, 0.24, 0.07), C.brown2, x, 0.14, z, b));
    g.userData = { body: b, tail, head: h }; g.scale.setScalar(0.8); return g; }
  function cat() { const g = new T.Group(), b = grp(g);
    add(sph(0.22), C.orange, 0, 0.26, 0, b).scale.set(1.2, 1, 1);
    const h = grp(b); h.position.set(0.2, 0.5, 0); add(sph(0.17), C.orange, 0, 0, 0, h);
    [-0.08, 0.08].forEach((z) => add(new T.ConeGeometry(0.06, 0.14, 4), C.orange, 0, 0.16, z, h));
    const tail = grp(b); tail.position.set(-0.24, 0.3, 0); add(box(0.05, 0.4, 0.05), C.orange, 0, 0.18, 0, tail); tail.rotation.z = 0.4;
    g.userData = { body: b, tail, head: h }; return g; }
  function duck(s = 1) { const g = new T.Group(), b = grp(g); add(sph(0.24), C.white, 0, 0.24, 0, b).scale.set(1.35, 0.85, 1); add(sph(0.15), C.white, 0.22, 0.46, 0, b); add(box(0.13, 0.04, 0.09), C.beak, 0.38, 0.44, 0, b); g.userData = { body: b }; g.scale.setScalar(s); return g; }
  function rabbit() { const g = new T.Group(), b = grp(g); add(sph(0.2), C.white, 0, 0.22, 0, b).scale.set(1.2, 1, 1); add(sph(0.14), C.white, 0.2, 0.4, 0, b);
    const ears = [-0.05, 0.05].map((z) => add(box(0.05, 0.28, 0.04), C.white, 0.18, 0.62, z, b)); add(sph(0.07, 6), C.white, -0.24, 0.26, 0, b); g.userData = { body: b, ears }; return g; }
  function tree(x, z, s = 1, m = C.tree) { const g = grp(); g.position.set(x, 0, z); g.scale.setScalar(s); add(cyl(0.08, 0.11, 0.6, 6), C.trunk, 0, 0.3, 0, g); add(new T.IcosahedronGeometry(0.55, 0), m, 0, 0.95, 0, g); return g; }
  function house(x, z, ry, roof, lit) { const g = grp(); g.position.set(x, 0, z); g.rotation.y = ry;
    add(box(1.3, 0.9, 1.1), C.white, 0, 0.45, 0, g); const s = new T.Shape(); s.moveTo(-0.8, 0); s.lineTo(0, 0.6); s.lineTo(0.8, 0); s.lineTo(-0.8, 0);
    const rg = new T.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false }); rg.translate(0, 0, -0.65); add(rg, roof, 0, 0.9, 0, g);
    add(box(0.3, 0.3, 0.05), lit ? M('#ffe2a0', '#ffc65c', 1.1) : M('#55648f'), 0.3, 0.5, 0.56, g); return g; }

  // 바다·섬
  const sea = add(new T.PlaneGeometry(300, 300), C.sea, 0, -0.3, 0); sea.rotation.x = -Math.PI / 2;
  const glintM = new T.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: 0.5, fog: false });
  const glints = []; for (let i = 0; i < 46; i++) { const g = add(box(rnd(0.4, 1.1), 0.01, 0.06), glintM.clone(), 0, -0.27, 0); glints.push({ m: g, ph: Math.random() * 6, x: rnd(-1.4, 1.4) + 5, z: -12 - i * 0.9 }); }
  const isl = grp(); isl.position.set(0, 0, -5);
  add(cyl(10.2, 10.8, 0.5, 48), C.sand, 0, -0.25, 0, isl); add(cyl(9.6, 9.9, 0.5, 48), C.grass, 0, -0.05, 0, isl);
  const yardM = add(new T.CircleGeometry(4.2, 40), M('#d9c497'), 0, 0.205, 1.2, isl); yardM.rotation.x = -Math.PI / 2;
  const path = add(box(1.1, 0.02, 4.4), M('#e8d9b4'), 0, 0.21, 4.2, isl);
  // 학교 (남색 지붕, 창문 6개 = 1~6학년 교실)
  const schoolG = grp(); schoolG.position.set(0, 0, -8.6);
  let schoolM = null;
  function schoolModel(p) {
    const g = grp(p);
    add(box(4.4, 2.6, 2.4), C.white, 0, 1.3, 0, g);
    { const s = new T.Shape(); s.moveTo(-2.6, 0); s.lineTo(0, 1.25); s.lineTo(2.6, 0); s.lineTo(-2.6, 0); const rg = new T.ExtrudeGeometry(s, { depth: 2.9, bevelEnabled: false }); rg.translate(0, 0, -1.45); add(rg, C.navy, 0, 2.6, 0, g); }
    const door = add(box(0.8, 1.05, 0.06), M('#ffe2a0', '#ffc65c', 0.5), 0, 0.52, 1.21, g);
    // 아래층 1·2·3학년, 위층 4·5·6학년 (왼쪽부터)
    const pos = [[-1.5, 0.78], [0, 0.78 + 0.62], [1.5, 0.78], [-1.5, 1.95], [0, 2.18], [1.5, 1.95]];
    const wins = pos.map(([x, y], i) => { const mat = new T.MeshLambertMaterial({ color: '#33416e', emissive: '#ffc65c', emissiveIntensity: 0 }); const w = add(box(0.74, 0.52, 0.06), mat, x, y, 1.22, g); if (i === 1) w.scale.set(0.8, 0.5, 1); w.userData = { k: 0, to: 0, col: '#ffc65c' }; w.id = i; return w; });
    const plate = new T.Mesh(new T.PlaneGeometry(1.6, 0.36), label(school.short, 1.6, 0.36, '#1b3a8c', '#ffffff', 0.62)); plate.position.set(0, 2.98, 1.0); plate.rotation.x = -0.45; g.add(plate);
    add(cyl(0.035, 0.035, 1.5, 6), C.dark, 1.9, 3.3, 0.6, g); const flag = grp(g); flag.position.set(1.9, 3.85, 0.6); add(box(0.7, 0.4, 0.03), C.yellow, 0.35, 0, 0, flag);
    g.userData = { wins, flag, door }; return g;
  }
  function buildSchool() { if (schoolM) schoolG.remove(schoolM); schoolM = schoolModel(schoolG); }
  // 마을·나무·가로등
  [[-6.6, -9.5, 1.3], [-7.6, -6.6, 1.1], [6.8, -9.2, 1.25], [7.6, -6, 1.1], [-8.3, -3.2, 1.0], [8.4, -2.4, 1.15], [-3.6, -11.2, 1.2], [3.8, -11, 1.3], [-8.6, 0.8, 0.9], [8.2, 1.5, 0.95], [-5.6, 3.2, 0.8], [5.8, 3.6, 0.85]].forEach(([x, z, s], i) => tree(x, z, s, i % 2 ? C.tree : C.tree2));
  house(-5.2, -6.8, 0.5, M('#e5484d'), true); house(5.4, -7.2, -0.5, M('#4f7cf0'), true); house(-6.8, -1.2, 1.1, M('#6cc28c'), false); house(6.9, -0.6, -1.0, M('#c8a8f0'), true);
  const lamps = [];
  [[-1.4, 3.6], [1.4, 3.6], [-2.6, -5.6], [2.6, -5.6]].forEach(([x, z]) => { const g = grp(); g.position.set(x, 0, z); add(cyl(0.04, 0.05, 1.5, 6), C.dark, 0, 0.75, 0, g); const b = add(sph(0.11, 10), C.bulb, 0, 1.55, 0, g); const halo = add(sph(0.32, 12), new T.MeshBasicMaterial({ color: '#ffd47a', transparent: true, opacity: 0.18, depthWrite: false }), 0, 1.55, 0, g); lamps.push({ b, halo }); });
  // 별 보는 아이들 (등을 보이고 하늘을 올려다봄)
  const mat = add(box(1.9, 0.03, 1.3), M('#f7a8c4'), 0.2, 0.22, 2.2); mat.rotation.y = 0.08;
  const watchers = [];
  [[-0.35, 2.35, '#7fb2ff', false], [0.55, 2.25, '#ffd45c', true]].forEach(([x, z, sh, girl]) => { const k = kid(sh, C.red, girl); k.position.set(x, 0.12, z); k.rotation.y = Math.PI / 2; scene.add(k); k.userData.legs.forEach((l) => (l.rotation.z = 1.5)); k.userData.body.position.y = -0.08; watchers.push(k); });
  const pup = dog(); pup.position.set(1.35, 0.18, 2.3); pup.rotation.y = Math.PI / 2 + 0.5; scene.add(pup);
  pup.userData.body.children.slice(-4).forEach((l) => (l.visible = false)); pup.userData.body.position.y = -0.18;
  const scope = grp(); scope.position.set(-1.3, 0.2, 2.1); [[0.18, 0.2], [-0.18, 0.2], [0, -0.22]].forEach(([x, z]) => { const l = add(cyl(0.02, 0.02, 0.9, 5), C.dark, x * 0.6, 0.42, z * 0.6, scope); l.rotation.set(z * 0.5, 0, -x * 0.5); });
  const tube = add(cyl(0.08, 0.11, 0.8, 10), C.white, 0, 0.95, -0.1, scope); tube.rotation.x = -0.9;
  const kitty = cat(); kitty.position.set(-1.0, 3.6, -8.2); kitty.rotation.y = Math.PI / 2; kitty.scale.setScalar(0.9); scene.add(kitty);
  const bunny = rabbit(); bunny.position.set(-3.2, 0.2, 1.4); bunny.rotation.y = 1.2; scene.add(bunny);
  const ducks = []; [[6.2, 6.0, 1], [6.9, 6.4, 0.6], [7.3, 5.6, 0.55]].forEach(([x, z, s], i) => { const d = duck(s); d.position.set(x, -0.3, z); d.rotation.y = 2.4; scene.add(d); ducks.push({ d, ph: i }); });
  const owl = grp(); owl.position.set(1.9 * 1, 4.25, -8.0); { add(sph(0.16, 10), M('#b98a5e'), 0, 0, 0, owl).scale.set(1, 1.15, 1); [-0.06, 0.06].forEach((x) => add(sph(0.045, 8), M('#ffe9a6', '#ffd45c', 0.8), x, 0.05, 0.13, owl)); }
  // 반딧불
  const flies = []; const flyM = new T.MeshBasicMaterial({ color: '#fff1a0', transparent: true, opacity: 0.9, fog: false });
  for (let i = 0; i < 26; i++) { const m = add(sph(0.045, 6), flyM.clone(), 0, 0, 0); const a = Math.random() * Math.PI * 2, r = rnd(4.5, 8.5); flies.push({ m, cx: Math.cos(a) * r, cz: -5 + Math.sin(a) * r * 0.8, ph: Math.random() * 9, sp: rnd(0.3, 0.7) }); }
  // 학년 친구들이 운동장에 나와 앉는 자리
  const yardKids = [];
  const kidSlots = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) kidSlots.push({ x: (i - 3) * 0.62 + (r % 2) * 0.31, z: -2.2 + r * 0.7 });
  function addYardKid(grade) { if (yardKids.length >= kidSlots.length) return; const s = kidSlots[yardKids.length]; const k = kid(SHIRTS[(yardKids.length * 3 + grade) % SHIRTS.length], [C.red, C.navy, M('#6cc28c')][grade % 3], Math.random() < 0.5);
    k.position.set(0, 0.2, -7.3); scene.add(k); yardKids.push({ o: k, x: s.x, z: s.z, state: 'walk', delay: yardKids.length % 3 * 0.25, ph: Math.random() * 6 }); }
  function clearYardKids() { yardKids.forEach((k) => scene.remove(k.o)); yardKids.length = 0; }

  // ══ 소리 (Web Audio 직접 합성) ══════════════════════════════════
  const A = { ctx: null, out: null, sfx: null, mus: null, amb: null, on: true, timer: null };
  A.on = store.get('sound', 'on') !== 'off';
  function audioInit() {
    if (!A.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      A.ctx = new AC(); const comp = A.ctx.createDynamicsCompressor(); comp.connect(A.ctx.destination);
      // 은은한 울림(짧은 메아리 두 줄)
      A.out = A.ctx.createGain(); A.out.gain.value = A.on ? 0.85 : 0; A.out.connect(comp);
      const wet = A.ctx.createGain(); wet.gain.value = 0.28; wet.connect(A.out);
      [0.19, 0.31].forEach((t, i) => { const d = A.ctx.createDelay(1); d.delayTime.value = t; const fb = A.ctx.createGain(); fb.gain.value = 0.38; const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400 - i * 600; d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); A['dl' + i] = d; });
      A.sfx = A.ctx.createGain(); A.sfx.gain.value = 0.9; A.sfx.connect(A.out); A.sfx.connect(A.dl0); A.sfx.connect(A.dl1);
      A.mus = A.ctx.createGain(); A.mus.gain.value = 0.5; A.mus.connect(A.out); A.mus.connect(A.dl1);
      A.amb = A.ctx.createGain(); A.amb.gain.value = 0.5; A.amb.connect(A.out);
    }
    if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {});
  }
  const now = () => A.ctx ? A.ctx.currentTime : 0;
  function env(g, t0, a, peak, dur) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); }
  function tone(type, t0, dur, f, peak, filt, dest, att) { if (!A.ctx) return; const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; if (typeof f === 'number') o.frequency.setValueAtTime(f, t0); else f(o.frequency, t0); let node = o;
    if (filt) { const b = c.createBiquadFilter(); b.type = filt.type || 'bandpass'; b.Q.value = filt.q || 1; b.frequency.value = filt.f; o.connect(b); node = b; }
    node.connect(g); g.connect(dest || A.sfx); env(g, t0, att || Math.min(0.012, dur / 4), peak, dur); o.start(t0); o.stop(t0 + dur + 0.05); }
  let noiseBuf = null;
  function nbuf() { if (!noiseBuf) { const c = A.ctx; noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; }
  function noise(t0, dur, freq, peak, q = 1, type = 'bandpass', dest, att = 0.004) { if (!A.ctx) return; const c = A.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = nbuf(); b.type = type; if (typeof freq === 'number') b.frequency.value = freq; else freq(b.frequency, t0); b.Q.value = q; s.connect(b); b.connect(g); g.connect(dest || A.sfx); env(g, t0, att, peak, dur); s.start(t0, Math.random()); s.stop(t0 + dur + 0.05); }
  const note = (n) => 261.63 * Math.pow(2, n / 12);
  // 직접 지은 자장가 (별을 이을 때마다 한 음씩 이어서 연주됨)
  const LULL = [4, 7, 9, 7, 4, 2, 0, 2, 4, 7, 9, 12, 9, 7, 4, 7, 9, 12, 14, 12, 9, 7, 9, 7, 4, 2, 4, 7, 2, 0, 2, 0];
  const CHORDS = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
  function bell(t, n, peak, dest) { const f = note(n); tone('sine', t, 1.6, f, peak, null, dest); tone('sine', t, 0.9, f * 2, peak * 0.32, null, dest); tone('triangle', t, 0.25, f * 3.01, peak * 0.12, null, dest); }
  const SFX = {
    star(i, flow) { const t = now(), n = LULL[i % LULL.length] + 12; bell(t, n, 0.16); if (flow >= 3) tone('sine', t + 0.01, 1.2, note(n - 5), 0.05); if (flow >= 4) tone('sine', t + 0.02, 1.4, note(n + 12), 0.035); noise(t, 0.05, 6000, 0.03, 2, 'highpass'); },
    first() { const t = now(); [0, 0.07, 0.14].forEach((d, i) => tone('sine', t + d, 0.5, note(24 + [0, 7, 12][i]), 0.04)); },
    lift() { const t = now(); tone('sine', t, 0.35, (f, s) => { f.setValueAtTime(520, s); f.exponentialRampToValueAtTime(300, s + 0.3); }, 0.05); noise(t, 0.25, 900, 0.03, 0.8, 'lowpass'); },
    harp(base) { const t = now(); [0, 4, 7, 12, 16, 19, 24, 28].forEach((n, i) => tone('triangle', t + i * 0.055, 1.4, note(base + n), 0.07, { type: 'lowpass', f: 3200 })); bell(t + 0.48, base + 24, 0.1); },
    whoosh() { const t = now(); noise(t, 0.6, (f, s) => { f.setValueAtTime(5000, s); f.exponentialRampToValueAtTime(900, s + 0.55); }, 0.06, 1.5, 'bandpass', A.sfx, 0.08); },
    wish() { const t = now(); [24, 28, 31, 36, 40].forEach((n, i) => tone('sine', t + i * 0.06, 0.7, note(n), 0.06)); noise(t, 0.4, 7000, 0.04, 1, 'highpass'); },
    window() { const t = now(); tone('sine', t, 0.9, note(31), 0.07); tone('sine', t + 0.06, 0.9, note(36), 0.05); },
    appear(i) { tone('sine', now(), 0.4, note(36 + [0, 2, 4, 7, 9][i % 5]), 0.018); },
    feat() { const t = now(); [0, 4, 7, 11, 14, 19, 23, 26].forEach((n, i) => tone('sine', t + i * 0.07, 0.9, note(n + 19), 0.06)); },
    tick() { tone('sine', now(), 0.25, note(36), 0.03); },
    dawn() { const t = now(); [[0, 4, 7, 12], [5, 9, 12, 17]].forEach((ch, k) => ch.forEach((n) => tone('sine', t + k * 1.2, 2.4, note(n), 0.05, null, A.mus, 0.4)));
      for (let i = 0; i < 9; i++) { const s = t + 0.8 + i * 0.32 + Math.random() * 0.1; tone('sine', s, 0.12, (f, x) => { f.setValueAtTime(3200 + Math.random() * 900, x); f.exponentialRampToValueAtTime(4400 + Math.random() * 800, x + 0.06); f.exponentialRampToValueAtTime(3000, x + 0.11); }, 0.03); } },
    woof() { const t = now(); tone('square', t, 0.1, (f, s) => { f.setValueAtTime(360, s); f.exponentialRampToValueAtTime(200, s + 0.09); }, 0.06, { f: 900, q: 2 }); },
  };
  function sfx(name, ...a) { if (A.ctx && A.on && A.ctx.state === 'running') SFX[name](...a); }
  // 배경: 파도, 풀벌레, 아주 조용한 화음 (멜로디는 플레이어가 별을 이어서 연주)
  let chordIdx = 0;
  function musicStart() {
    if (!A.ctx || A.timer) return;
    const c = A.ctx;
    { const s = c.createBufferSource(); s.buffer = nbuf(); s.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; const g = c.createGain(); g.gain.value = 0.05; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.09; lg.gain.value = 0.035; l.connect(lg); lg.connect(g.gain); s.connect(lp); lp.connect(g); g.connect(A.amb); s.start(); l.start(); }
    let nextPad = c.currentTime + 0.2, nextBug = c.currentTime + 1, nextBox = c.currentTime + 0.5, boxI = 0;
    A.timer = setInterval(() => {
      if (!A.ctx || A.ctx.state !== 'running' || !A.on) { nextPad = Math.max(nextPad, now()); nextBug = Math.max(nextBug, now()); nextBox = Math.max(nextBox, now()); return; }
      const t = now();
      if (t > nextPad - 0.1) { const ch = CHORDS[chordIdx % 4]; ch.forEach((n, i) => { tone('sine', nextPad, 4.4, note(n - 12), 0.03, { type: 'lowpass', f: 900 }, A.mus, 1.4); tone('triangle', nextPad + 0.05, 4.0, note(n), 0.008 + i * 0.002, { type: 'lowpass', f: 1400 }, A.mus, 1.6); }); nextPad += 4; if (st.mode !== 'play') chordIdx++; }
      if (t > nextBug - 0.1 && st.dawn < 0.5) { const f = 4300 + Math.random() * 600, k = (Math.random() * 3 + 2) | 0; for (let i = 0; i < k; i++) tone('sine', nextBug + i * 0.07, 0.04, f, 0.012, null, A.amb); nextBug += rnd(0.8, 2.4); }
      // 처음 화면에서는 오르골이 자장가를 혼자 천천히 연주
      if ((st.mode === 'title') && t > nextBox - 0.1) { bell(nextBox, LULL[boxI % LULL.length] + 12, 0.05, A.mus); boxI++; if (boxI % 8 === 0) chordIdx++; nextBox += boxI % 8 === 0 ? 1.1 : 0.55; }
      else if (st.mode !== 'title') nextBox = t + 0.5;
    }, 80);
  }
  const SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function sndUI() { document.querySelectorAll('.snd').forEach((b) => { b.innerHTML = A.on ? SND_ON : SND_OFF; }); }
  document.querySelectorAll('.snd').forEach((b) => { b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', (e) => { e.stopPropagation(); audioInit(); musicStart(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.85 : 0; store.set('sound', A.on ? 'on' : 'off'); sndUI(); }); });
  sndUI();
  const vib = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  // ══ 별자리 모양 (직접 그린 선, 좌표는 위가 +) ════════════════════════
  const circ = (n, cx, cy, r, a0 = Math.PI / 2, dir = -1) => Array.from({ length: n }, (_, i) => [cx + Math.cos(a0 + dir * i / n * Math.PI * 2) * r, cy + Math.sin(a0 + dir * i / n * Math.PI * 2) * r]);
  const SHAPES = {
    duck: { name: '오리자리', closed: true, p: [[0, 4], [1.5, 5], [3.5, 5], [5, 5.6], [5.3, 7.4], [6.6, 8.3], [7.9, 7.7], [9.6, 7.0], [8.1, 6.4], [7.7, 5.7], [8.7, 4.2], [8.2, 2.3], [6, 1.1], [3, 1.1], [1, 2.4]] },
    rabbit: { name: '토끼자리', closed: true, p: [[2.2, 1], [1.2, 2.7], [1.5, 4.8], [2.8, 6.1], [4.3, 6.4], [4.3, 8.6], [4.9, 10.2], [5.5, 8.6], [5.5, 6.9], [6.1, 7.8], [7.1, 9.7], [7.4, 8], [6.8, 6.4], [7.8, 5.6], [8, 4.5], [6.8, 4.1], [6.5, 2.6], [7.1, 1], [4.6, 0.8]] },
    cat: { name: '고양이자리', closed: false, p: [[9.6, 3.6], [9.1, 1.7], [6.8, 1], [7.3, 3], [7.1, 5.2], [6.7, 6.6], [6.9, 8.8], [5.6, 7.7], [4.1, 7.7], [2.8, 8.8], [3, 6.6], [2.6, 5.2], [2.4, 3], [3, 1], [5.2, 1]] },
    bird: { name: '새자리', closed: false, p: [[0, 6.2], [1.6, 7.4], [3.4, 7.3], [5, 5.4], [6.6, 7.3], [8.4, 7.4], [10, 6.2]] },
    dog: { name: '강아지자리', closed: true, p: [[0.9, 6.3], [2, 5.4], [7, 5.4], [7.6, 6.8], [8.2, 7.7], [9.6, 7.3], [9.9, 6.4], [8.9, 6], [8.5, 4.6], [8.3, 2], [7.4, 2], [7.2, 3.8], [3.6, 3.8], [3.4, 2], [2.5, 2], [2.4, 4.6], [1.8, 5.1]] },
    whale: { name: '고래자리', closed: true, p: [[0.4, 4.6], [1.8, 2.9], [4.6, 2.2], [7.6, 2.7], [9.4, 4.2], [10.8, 6.4], [9.7, 6.0], [9.1, 7.0], [8.6, 5.4], [6.9, 6.3], [4, 6.7], [1.6, 6.2]] },
    school: { name: '학교자리', closed: false, p: [[4, 0], [0.5, 0], [0.5, 5], [5, 8.6], [9.5, 5], [9.5, 0], [6, 0], [6, 2.7], [4, 2.7]] },
    heart: { name: '하트자리', closed: true, p: [[5, 1], [1.4, 4.8], [1, 7.3], [2.6, 8.9], [4.2, 8.7], [5, 7.4], [5.8, 8.7], [7.4, 8.9], [9, 7.3], [8.6, 4.8]] },
    fish: { name: '물고기자리', closed: true, p: [[0.6, 5], [2.6, 7], [5.6, 7.4], [7.6, 5.6], [9.6, 7.2], [9.2, 5], [9.6, 2.8], [7.6, 4.4], [5.6, 2.6], [2.6, 3]] },
    moon: { name: '초승달자리', closed: true, p: (() => { const o = []; for (let i = 0; i <= 8; i++) { const a = Math.PI * 0.62 + i / 8 * Math.PI * 1.76; o.push([5 + Math.cos(a) * 4.4, 5 + Math.sin(a) * 4.4]); } for (let i = 7; i >= 1; i--) { const a = Math.PI * 0.7 + i / 8 * Math.PI * 1.6; o.push([6.4 + Math.cos(a) * 3.4, 5.3 + Math.sin(a) * 3.4]); } return o; })() },
    star: { name: '반짝별자리', closed: true, p: Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.1 : 5; return [5 + Math.cos(a) * r, 5 + Math.sin(a) * r]; }) },
    horse: { name: '말자리', closed: true, p: [[1.3, 6.5], [2.6, 5.2], [6.6, 5.2], [7.3, 6.7], [8, 8.9], [9.6, 8.3], [9.8, 7.6], [8.6, 7.2], [8.2, 5.4], [8, 2], [7.2, 2], [7, 3.8], [3.4, 3.8], [3.2, 2], [2.4, 2], [2.2, 4.6], [1.1, 4.1]] },
    swim: { name: '튜브자리', closed: true, p: circ(12, 5, 5, 4.5) },
    golf: { name: '깃발자리', closed: false, p: [[1.4, 0], [4, 0], [4, 9.4], [7.8, 8.1], [4, 6.8], [4, 4]] },
    violin: { name: '바이올린자리', closed: true, p: [[5, 0.6], [3, 1], [2.2, 2.6], [2.8, 4.2], [3.2, 4.8], [2.6, 5.8], [3, 7.2], [4.3, 7.8], [4.6, 10], [5.4, 10], [5.7, 7.8], [7, 7.2], [7.4, 5.8], [6.8, 4.8], [7.2, 4.2], [7.8, 2.6], [7, 1]] },
    drum: { name: '장구자리', closed: true, p: [[0.6, 2.2], [0.6, 7.8], [3.2, 6], [6.8, 6], [9.4, 7.8], [9.4, 2.2], [6.8, 4], [3.2, 4]] },
    robot: { name: '로봇자리', closed: true, p: [[2, 1], [2, 6], [3.6, 6], [3.6, 8.6], [4.6, 8.6], [5, 10], [5.4, 8.6], [6.4, 8.6], [6.4, 6], [8, 6], [8, 1]] },
    carrot: { name: '당근자리', closed: true, p: [[5, 0.3], [3.2, 6.4], [4, 7], [3.3, 9.4], [4.8, 7.7], [5, 9.9], [5.4, 7.7], [6.9, 9.2], [6.1, 7], [6.8, 6.4]] },
    tree: { name: '나무자리', closed: true, p: [[4.4, 0.4], [4.4, 2], [1.2, 2], [3.4, 4.6], [2, 4.6], [4, 7.2], [3, 7.2], [5, 10], [7, 7.2], [6, 7.2], [8, 4.6], [6.6, 4.6], [8.8, 2], [5.6, 2], [5.6, 0.4]] },
    bike: { name: '자전거자리', closed: false, p: [...circ(8, 2.2, 2.6, 2.1, Math.PI, -1), [2.2, 2.6], [4.6, 2.6], [6.6, 6.2], [3.4, 6.2], [4.6, 2.6], [6.6, 6.2], [7.8, 2.6], ...circ(8, 7.8, 2.6, 2.1, Math.PI, 1).slice(0, 8)] },
  };
  const FEAT_SHAPE = { horse: 'horse', swim: 'swim', golf: 'golf', violin: 'violin', drum: 'drum', robot: 'robot', carrot: 'carrot', tree: 'tree', bike: 'bike', star: 'star' };
  // 모양을 [-1,1] 안으로
  Object.values(SHAPES).forEach((s) => { const xs = s.p.map((q) => q[0]), ys = s.p.map((q) => q[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const sc = 2 / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; s.u = s.p.map(([x, y]) => [(x - cx) * sc, (y - cy) * sc]); s.w = (x1 - x0) * sc / 2; s.h = (y1 - y0) * sc / 2; });
  function resample(s, n) {
    const P = s.u.slice(); if (s.closed) P.push(P[0]);
    const seg = []; let L = 0; for (let i = 0; i < P.length - 1; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); seg.push(l); L += l; }
    const at = (d) => { for (let i = 0; i < seg.length; i++) { if (d <= seg[i] || i === seg.length - 1) { const k = seg[i] ? clamp(d / seg[i], 0, 1) : 0; return [lerp(P[i][0], P[i + 1][0], k), lerp(P[i][1], P[i + 1][1], k)]; } d -= seg[i]; } return P[P.length - 1]; };
    const out = []; for (let i = 0; i < n; i++) out.push(at(n === 1 ? L * 0.5 : s.closed ? i * L / n : i * L / (n - 1)));
    return out;
  }

  // ══ 게임 상태 ═════════════════════════════════════════════════
  const NIGHT0 = 50, NIGHT_MAX = 65;
  const GRADE_SHAPES = ['duck', 'rabbit', 'cat', 'bird', 'dog', 'whale'], BONUS_SHAPES = ['heart', 'fish', 'moon', 'star', 'whale', 'duck', 'rabbit', 'dog'];
  const st = { mode: 'title', score: 0, best: 0, time: NIGHT0, started: false, stage: 0, stars: 0, cons: 0, one: 0, chain: 0, flow: 1, lastT: 0, fever: 0, hold: 0, dawn: 0, overT: 0, noteI: 0, nextShoot: 9, gradDone: false, lastSec: 99, wishes: 0 };
  let con = null; const done = []; // 완성한 별자리(작게 하늘에 남음)
  function stageInfo(s) {
    if (s < 3 || (s >= 4 && s <= 6)) { const g = s < 3 ? s : s - 1, n = school.grades[g]; return n > 0 ? { kind: 'grade', g, shape: GRADE_SHAPES[g], n, label: `${g + 1}학년 ${SHAPES[GRADE_SHAPES[g]].name}` } : { kind: 'wait', g, shape: 'star', n: 3, label: `${g + 1}학년 기다림별` }; }
    if (s === 3) return { kind: 'feat', shape: FEAT_SHAPE[school.item], n: 9, label: `특색 ${ITEM[school.item].con}` };
    if (s === 7) return { kind: 'grad', shape: 'school', n: 12, label: '졸업 학교자리' };
    const k = s - 8; const sh = BONUS_SHAPES[k % BONUS_SHAPES.length]; return { kind: 'bonus', k, shape: sh, n: Math.min(18, 9 + k * 2), label: `보너스 ${SHAPES[sh].name}` };
  }
  function diff(s) { return { bob: Math.min(16, Math.max(0, s - 1) * 1.5 + (s >= 8 ? (s - 7) * 1.5 : 0)), rot: s >= 5 ? Math.min(0.2, 0.04 * (s - 4)) : 0, drift: s >= 8 ? Math.min(30, 10 + (s - 8) * 4) : 0, R: Math.max(20, 31 - s * 1.1), clouds: s >= 2, dimAhead: s >= 5 }; }

  // 화면 배치
  let W = 360, H = 640, DPR = 1, area = { cx: 180, cy: 250, s: 140 }, horizonY = 400;
  const sky = $('sky'), g2 = sky.getContext('2d');
  function layout() {
    const top = 118, bottom = H * (W > H ? 0.66 : 0.6); horizonY = H * 0.64;
    const s = Math.min(W * (W > H ? 0.26 : 0.4), (bottom - top) * 0.46);
    area = { cx: W / 2, cy: (top + bottom) / 2, s };
  }
  function newCon(s) {
    const info = stageInfo(s), sh = SHAPES[info.shape], u = resample(sh, info.n), d = diff(s);
    // 모양이 넓으면 가로, 높으면 세로로 꽉 차게
    const stars = u.map(([x, y], i) => ({ ux: x, uy: y, x: 0, y: 0, lit: 0, ph: Math.random() * 6, w: rnd(0.8, 1.4), appear: 0 }));
    con = { ...info, sh, s, d, stars, done: 0, one: true, state: 'in', t: 0, rot: 0, art: 0, close: 0, startedT: 0, flyK: 0, slot: null, color: info.kind === 'feat' ? '#ffcf5c' : info.kind === 'grad' ? '#ffe9a6' : info.kind === 'wait' ? '#a9c4ff' : '#fff1c4' };
    updHud();
  }
  function starPos(c, st0, t, ox, oy, sc, alpha) {
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
    const x = st0.ux * cs - st0.uy * sn, y = st0.ux * sn + st0.uy * cs;
    st0.x = ox + x * sc + Math.sin(t * st0.w + st0.ph) * c.d.bob * alpha; st0.y = oy - y * sc + Math.cos(t * st0.w * 0.8 + st0.ph) * c.d.bob * alpha;
  }

  // ── 2D 그림 재료 ───────────────────────────────────────────────
  function glowSprite(col) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.12, col); gr.addColorStop(0.4, col.replace(')', ',.35)').replace('rgb', 'rgba')); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; }
  const GLOW = { w: glowSprite('rgb(220,232,255)'), y: glowSprite('rgb(255,214,110)'), b: glowSprite('rgb(150,185,255)') };
  let bgStars = [], milky = null;
  function buildSkyBg() {
    bgStars = []; const n = Math.round(W * H / 2600);
    for (let i = 0; i < n; i++) bgStars.push({ x: Math.random() * W, y: Math.pow(Math.random(), 1.3) * horizonY * 0.98, r: Math.random() < 0.08 ? rnd(1.2, 1.8) : rnd(0.4, 1.1), ph: Math.random() * 6, sp: rnd(0.6, 2.2) });
    milky = document.createElement('canvas'); milky.width = Math.ceil(W / 2); milky.height = Math.ceil(H / 2); const g = milky.getContext('2d');
    g.translate(milky.width / 2, milky.height * 0.36); g.rotate(-0.55);
    for (let i = 0; i < 260; i++) { const x = rnd(-milky.width, milky.width), y = (Math.random() + Math.random() + Math.random() - 1.5) * milky.height * 0.07, r = rnd(6, 26); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(190,205,255,0.05)'); gr.addColorStop(1, 'rgba(190,205,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 180; i++) { g.fillStyle = 'rgba(255,255,255,' + rnd(0.2, 0.7) + ')'; const x = rnd(-milky.width, milky.width), y = (Math.random() + Math.random() - 1) * milky.height * 0.06; g.fillRect(x, y, 0.8, 0.8); }
  }
  const clouds = [];
  function spawnCloud(x) { clouds.push({ x: x != null ? x : (Math.random() < 0.5 ? -120 : W + 120), y: rnd(area.cy - area.s * 0.8, area.cy + area.s * 0.7), w: rnd(90, 150), sp: rnd(9, 16), puffs: Array.from({ length: 5 }, (_, i) => ({ dx: (i - 2) * rnd(0.32, 0.42), dy: rnd(-0.18, 0.12), r: rnd(0.3, 0.46) })) }); const c = clouds[clouds.length - 1]; c.dir = c.x < 0 ? 1 : -1; }
  const parts = []; // 반짝이 가루
  function sparkle(x, y, n, col, sp = 60, life = 0.8) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = rnd(sp * 0.3, sp); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, t: 0, life: rnd(life * 0.6, life), r: rnd(1, 2.6), col }); } }
  const homes = []; // 교실 창문으로 날아가는 별빛
  const shoots = [];
  function spawnShoot() { const fromL = Math.random() < 0.5, y0 = rnd(area.cy - area.s * 1.1, area.cy - area.s * 0.2); shoots.push({ x: fromL ? -40 : W + 40, y: y0, vx: (fromL ? 1 : -1) * rnd(W * 0.55, W * 0.75), vy: rnd(70, 130), t: 0, life: 2.2, caught: false }); sfx('whoosh'); }
  const floats = [];
  const fxEl = $('fx');
  function floatText(text, x, y, cls, life = 1) { const el = document.createElement('div'); el.className = 'ft ' + (cls || ''); el.textContent = text; fxEl.appendChild(el); floats.push({ el, x, y, t: 0, life }); }
  let toastTimer = 0;
  function toast(title, sub, secs = 3.2) { const el = $('toast'); el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub || ''; el.querySelector('span').style.display = sub ? 'block' : 'none'; el.classList.add('on'); toastTimer = secs; }
  function flash(op = 0.25) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; }); }

  // ── 별 잇기 ────────────────────────────────────────────────────
  function connect() {
    const c = con, i = c.done, s0 = c.stars[i], tNow = clock;
    // 리듬(흐름): 앞 별과의 거리에 맞는 시간 안에 이으면 이어짐
    if (st.lastT > 0) { const prev = i > 0 ? c.stars[i - 1] : null; const allowed = prev ? 0.55 + Math.hypot(s0.x - prev.x, s0.y - prev.y) / H * 2.0 : 2.6; if (tNow - st.lastT <= allowed) st.chain++; else st.chain = 0; }
    st.lastT = tNow; st.flow = Math.min(4, 1 + Math.floor(st.chain / 4));
    c.done++; s0.lit = 1; st.stars++;
    const pts = 2 * st.flow * (st.fever > 0 ? 2 : 1); st.score += pts;
    floatText('+' + pts, s0.x, s0.y - 18, st.flow >= 3 ? 'gold' : 'soft', 0.7);
    sfx('star', st.noteI++, st.flow); vib(6);
    sparkle(s0.x, s0.y, st.flow >= 3 ? 10 : 6, c.kind === 'feat' ? '#ffcf5c' : '#fff6d8', 70);
    if (!st.started) { st.started = true; $('hint').style.opacity = 0; store.set('tut', 1); sfx('first'); }
    if (i === 0) c.startedT = tNow;
    if (st.flow >= 2 && st.chain % 4 === 0) floatText('흐름 ×' + st.flow, s0.x, s0.y - 44, 'big', 0.8);
    if (c.done >= c.stars.length) complete(); else updHud();
  }
  function complete() {
    const c = con; c.state = 'reveal'; c.t = 0; st.cons++; st.hold = 1.7;
    const one = c.one && c.stars.length >= 3; if (one) st.one++;
    let addT = 1, bonus = 0;
    if (c.kind === 'grade' || c.kind === 'wait') bonus = 10 * (c.g + 1);
    else if (c.kind === 'feat') bonus = 60;
    else if (c.kind === 'grad') { bonus = 120; addT = 3; }
    else { bonus = 20 + 5 * c.k; addT = 0; }
    if (one) { bonus *= 2; if (c.kind !== 'bonus') addT += 1; }
    st.score += bonus; st.time = Math.min(NIGHT_MAX, st.time + addT);
    if (addT) floatText(`밤 +${addT}초`, area.cx, area.cy - area.s * 0.35, 'big', 1.4);
    floatText(one ? `한 붓 그리기! +${bonus}` : `+${bonus}`, area.cx, area.cy + area.s * 0.25, one ? 'big' : 'gold', 1.4);
    sfx('harp', c.kind === 'grad' ? 0 : [0, 2, 4, 5, 7, 9][(st.cons - 1) % 6]); flash(c.kind === 'grad' ? 0.35 : 0.14); vib([10, 30, 14]);
    c.stars.forEach((s0) => sparkle(s0.x, s0.y, 5, c.color, 90, 1));
    // 별빛이 교실 창문으로 날아가 불을 켬
    if (c.kind === 'grade' || c.kind === 'wait') {
      const win = schoolM && schoolM.userData.wins[c.g];
      c.stars.forEach((s0, k) => homes.push({ x0: s0.x, y0: s0.y, t: -k * 0.04 - 0.5, life: 1.1, win: c.g, col: c.kind === 'wait' ? '#a9c4ff' : '#ffd45c', last: k === c.stars.length - 1 }));
      if (win) win.userData.col = c.kind === 'wait' ? '#8fb0ff' : '#ffc65c';
      if (c.kind === 'grade') { for (let k = 0; k < Math.min(3, c.n); k++) addYardKid(c.g); }
      if (c.kind === 'wait') toast(`${c.g + 1}학년 교실은 새 친구를 기다려요`, `${school.short}의 올해 ${c.g + 1}학년 학생은 0명이에요 (학교알리미 2026 공시). 그래서 별 대신 기다림별 3개를 띄웠어요.`, 4);
      else toast(`${c.g + 1}학년 ${c.n}명, 교실에 불이 켜졌어요`, st.cons <= 1 ? `별 ${c.n}개 = ${school.short}의 실제 ${c.g + 1}학년 학생 ${c.n}명 (학교알리미 2026 공시)` : (one ? '손을 떼지 않고 한 번에 그렸어요!' : ''), st.cons <= 1 ? 3.6 : 2.2);
    } else if (c.kind === 'feat') {
      st.fever = 8; sfx('feat');
      toast(school.fact, `"${school.evidence}" (학교 소개글)`, 4.6);
      $('fever').innerHTML = `${ITEM[school.item].name} 별빛! 점수 ×2 <span id="fvT">8</span>초`; $('fever').classList.add('on');
    } else if (c.kind === 'grad') {
      st.gradDone = true; for (let k = 0; k < 4; k++) addYardKid(k);
      toast(`졸업 축하해요! 전교생 ${school.students}명을 모두 만났어요`, '이제부터는 보너스 별자리예요. 달이 질 때까지 계속 그려 봐요', 4);
      sfx('woof');
    } else if (one) toast('한 붓 그리기 성공!', '', 1.4);
    updHud();
  }
  function lift() {
    const c = con; if (!c || c.state !== 'play') return;
    if (c.done > 0 && c.done < c.stars.length) { if (c.one) { c.one = false; sfx('lift'); const s0 = c.stars[c.done - 1]; floatText('손을 뗐어요', s0.x, s0.y + 26, 'soft', 0.8); } st.chain = Math.max(0, st.chain - 4); st.flow = Math.min(4, 1 + Math.floor(st.chain / 4)); updHud(); }
  }
  const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; const k = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0; return Math.hypot(px - ax - dx * k, py - ay - dy * k); };
  function traceSeg(ax, ay, bx, by) {
    const c = con;
    if (c && c.state === 'play') { let guard = 0; while (c.state === 'play' && c.done < c.stars.length && guard++ < 20) { const s0 = c.stars[c.done]; if (segDist(s0.x, s0.y, ax, ay, bx, by) <= c.d.R) connect(); else break; } }
    shoots.forEach((sh) => { if (!sh.caught && segDist(sh.x, sh.y, ax, ay, bx, by) < 38) catchShoot(sh); });
  }
  function catchShoot(sh) { sh.caught = true; st.wishes++; st.time = Math.min(NIGHT_MAX, st.time + 2); st.score += 20; sfx('wish'); vib(15); sparkle(sh.x, sh.y, 18, '#fff6d8', 120, 1); floatText('소원 빌었어요 +2초', sh.x, sh.y - 20, 'big', 1.2); }

  // ── 입력 ──────────────────────────────────────────────────────
  let ignoreUntil = 0, ptr = null;
  const inGame = (e) => !e.target.closest || !e.target.closest('.sheet,.icon,.pause');
  window.addEventListener('pointerdown', (e) => { if (!inGame(e) || performance.now() < ignoreUntil || st.mode !== 'play') return; audioInit(); ptr = { id: e.pointerId, x: e.clientX, y: e.clientY }; traceSeg(ptr.x, ptr.y, ptr.x, ptr.y); });
  window.addEventListener('pointermove', (e) => { if (!ptr || e.pointerId !== ptr.id) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; (evs.length ? evs : [e]).forEach((ev) => { const x = ev.clientX, y = ev.clientY; traceSeg(ptr.x, ptr.y, x, y); if (Math.hypot(x - ptr.x, y - ptr.y) > 6 && Math.random() < 0.5) parts.push({ x, y, vx: rnd(-14, 14), vy: rnd(-6, 18), t: 0, life: rnd(0.4, 0.8), r: rnd(0.8, 1.8), col: '#fff1c4' }); ptr.x = x; ptr.y = y; }); });
  const up = (e) => { if (!ptr || e.pointerId !== ptr.id) return; ptr = null; lift(); };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);

  // ── HUD ───────────────────────────────────────────────────────
  function buildGrades() { $('grades').innerHTML = school.grades.map((n, i) => `<span class="${n === 0 ? 'wait' : ''}" title="${i + 1}학년 ${n}명"><i></i><em>${i + 1}</em></span>`).join(''); }
  function gradeOfStage(s) { return s < 3 ? s : s >= 4 && s <= 6 ? s - 1 : -1; }
  function updHud() {
    $('score').textContent = st.score.toLocaleString('ko-KR');
    const curG = con ? gradeOfStage(con.s) : -1, doneG = new Set(done.filter((d) => d.g != null).map((d) => d.g)); if (con && con.state !== 'in' && con.state !== 'play' && con.g != null) doneG.add(con.g);
    [...$('grades').children].forEach((el, i) => { const full = doneG.has(i); el.classList.toggle('full', full); el.classList.toggle('cur', i === curG && !full && st.mode === 'play'); el.querySelector('i').style.height = full ? '100%' : i === curG && con ? (con.done / con.stars.length * 100) + '%' : '0'; });
    if (con) $('leg').innerHTML = `${con.label} <b>${con.done}</b>/${con.stars.length}`;
    $('flow').textContent = `흐름 ×${st.flow}`; $('flowBox').classList.toggle('on', st.flow > 1);
  }
  function updTime() { const t = Math.max(0, st.time); $('time').textContent = Math.ceil(t); $('bar').style.transform = `scaleX(${clamp(t / NIGHT0, 0, 1)})`; const dawnish = t < 10 && st.started; $('barW').classList.toggle('dawn', dawnish); $('timeBox').classList.toggle('dawn', dawnish); }

  // ── 날마다 다시 오는 장치 (이 기기에만 저장) ───────────────────────
  function dailyInfo() { const days = store.get('days', []); let streak = 0; const set = new Set(days); let d = set.has(dayNo) ? dayNo : dayNo - 1; while (set.has(d)) { streak++; d--; } const book = store.get('book', {}); return { streak, playedToday: set.has(dayNo), schools: Object.keys(book).length, book }; }
  function markPlayed() { const days = store.get('days', []); if (!days.includes(dayNo)) { days.push(dayNo); store.set('days', days.slice(-90)); } const book = store.get('book', {}); book[school.slug] = Math.max(book[school.slug] || 0, st.score); store.set('book', book); }
  function dailyHtml() { const d = dailyInfo(); return `<div><b>${d.streak ? d.streak + '일' : '첫 밤'}</b>연속 밤하늘</div><div><b>${d.schools}/${SCH.length}</b>모은 학교 하늘</div><div><b>${st.best.toLocaleString('ko-KR')}</b>이 학교 최고</div>`; }

  // ── 판 시작·끝 ──────────────────────────────────────────────────
  function loadSchool(s) {
    school = s; buildGrades(); buildSchool();
    st.best = +(store.get('best-' + school.slug, 0)) || 0;
    const it = ITEM[school.item];
    $('sKicker').textContent = s === SCH[todayIdx] ? '오늘의 밤하늘' : '다른 학교';
    $('sName').textContent = school.name + ' 별빛 잇기';
    $('sMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · 학년별 ${school.grades.join('·')}명`;
    $('sDot').textContent = it.name.slice(0, 2);
    $('sFeat').innerHTML = ''; $('sFeat').append(document.createTextNode(`3학년 다음에 뜨는 특색 별자리: ${it.con}`), Object.assign(document.createElement('div'), { textContent: `완성하면 8초 동안 점수 2배, 그리고 ${school.short} 이야기 한 줄`, style: 'font-weight:500;color:#4a5578;font-size:13px' }));
    $('sDaily').innerHTML = dailyHtml();
    if (st.mode === 'title') resetWorld();
  }
  function resetWorld() {
    done.length = 0; homes.length = 0; shoots.length = 0; clouds.length = 0; parts.length = 0; clearYardKids();
    if (schoolM) schoolM.userData.wins.forEach((w) => { w.userData.to = 0; w.userData.k = 0; w.material.emissiveIntensity = 0; });
    st.stage = 0; newCon(0); st.dawn = 0; $('sun').style.opacity = 0;
  }
  function titleMode() { st.mode = 'title'; resetWorld(); demo.reset(); $('hud').classList.remove('on'); $('end').classList.remove('on'); $('start').classList.add('on'); }
  function startGame() {
    audioInit(); musicStart();
    Object.assign(st, { score: 0, time: NIGHT0, started: false, stage: 0, stars: 0, cons: 0, one: 0, chain: 0, flow: 1, lastT: 0, fever: 0, hold: 0, overT: 0, nextShoot: rnd(8, 11), gradDone: false, lastSec: 99, wishes: 0 });
    resetWorld(); ptr = null; document.body.classList.remove('ending');
    $('start').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on'); $('fever').classList.remove('on'); $('toast').classList.remove('on');
    $('best').textContent = `최고 ${st.best.toLocaleString('ko-KR')}`; $('hint').style.opacity = 1;
    st.mode = 'play'; updHud(); updTime(); ignoreUntil = performance.now() + 250;
  }
  function endGame() {
    st.mode = 'end'; ptr = null; document.body.classList.add('ending'); $('hud').classList.remove('on'); $('toast').classList.remove('on'); toastTimer = 0; $('fever').classList.remove('on');
    const newBest = st.score > st.best; if (newBest) { st.best = st.score; store.set('best-' + school.slug, st.score); }
    markPlayed();
    $('eReason').textContent = st.gradDone ? '해가 떴어요. 졸업 별자리까지 그렸어요!' : '해가 떴어요. 오늘 밤도 수고했어요';
    $('eReason').classList.toggle('ok', st.gradDone);
    $('eScore').textContent = st.score.toLocaleString('ko-KR') + '점';
    $('eBest').textContent = newBest && st.score > 0 ? '새 최고 기록이에요!' : `이 학교 최고 기록 ${st.best.toLocaleString('ko-KR')}점`;
    $('eStars').textContent = st.stars; $('eCons').textContent = st.cons; $('eOne').textContent = st.one;
    // 한 판만 더: 바로 다음 목표
    const left = 8 - Math.min(8, st.stage + (con && con.state !== 'play' && con.state !== 'in' ? 1 : 0));
    $('eGoal').innerHTML = !st.gradDone ? `졸업 별자리까지 <b>별자리 ${left}개</b> 남았어요. 한 붓으로 그리면 밤이 더 길어져요` : newBest ? '오늘 최고 기록! 내일은 다른 학교 하늘에서 만나요' : `최고 기록까지 <b>${(st.best - st.score).toLocaleString('ko-KR')}점</b> 남았어요`;
    $('eDaily').innerHTML = dailyHtml();
    const tm = SCH[tomorrowIdx]; $('eTmr').textContent = `내일 밤 열리는 하늘: ${tm.short}`; $('eTmrS').textContent = `${tm.sido} ${tm.sg} · 학생 ${tm.students}명의 별 · 자정이 지나면 새 학교 별자리가 떠요`;
    drawGallery();
    $('cName').textContent = school.name; $('cMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · ${school.classes}학급 · 선생님 ${school.teachers}명`;
    $('cTitle').textContent = school.title; $('cFirst').textContent = school.first; $('cEv').textContent = school.evidence;
    $('cTags').innerHTML = ''; school.tags.forEach((t) => $('cTags').append(Object.assign(document.createElement('span'), { textContent: t })));
    $('cPol').innerHTML = ''; school.pols.forEach((t) => $('cPol').append(Object.assign(document.createElement('span'), { textContent: t })));
    $('cPolL').style.display = school.pols.length ? '' : 'none'; $('cPol').style.display = school.pols.length ? '' : 'none';
    $('cLink').href = SITE + encodeURIComponent(school.slug); $('copied').textContent = '';
    if (board) board.show(st.score, school);
    setTimeout(() => { $('end').classList.add('on'); $('end').scrollTop = 0; }, 200);
  }
  // 오늘 밤 그린 별자리 모음 그림
  function drawGallery() {
    const cv = $('gal'), g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#081233'); gr.addColorStop(1, '#1b3a8c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.2, 0.8)})`; g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
    g.fillStyle = '#ffd45c'; g.font = '900 26px "Gothic A1",sans-serif'; g.textAlign = 'left'; g.fillText(`${school.short} 밤하늘 · 내가 이은 별자리`, 24, 42);
    const list = done.slice(0, 15);
    if (!list.length) { g.fillStyle = '#cfdcff'; g.font = '700 24px "Gothic A1",sans-serif'; g.textAlign = 'center'; g.fillText('다음 밤엔 첫 별자리를 그려 봐요', w / 2, h / 2 + 10); return; }
    const cols = list.length <= 4 ? list.length : list.length <= 8 ? 4 : 5, rows = Math.ceil(list.length / cols), cw = (w - 40) / cols, ch = (h - 70) / rows, r = Math.min(cw, ch) * 0.3;
    list.forEach((d, i) => { const cx = 20 + cw * (i % cols + 0.5), cy = 64 + ch * (Math.floor(i / cols) + 0.42); drawMini(g, d, cx, cy, r, 1, 2.2); g.fillStyle = d.kind === 'feat' ? '#ffd45c' : '#dfe8ff'; g.font = `700 ${Math.round(Math.min(18, r * 0.42))}px "Gothic A1",sans-serif`; g.textAlign = 'center'; g.fillText(d.label.replace('보너스 ', ''), cx, cy + r + 24); });
  }
  function drawMini(g, d, cx, cy, r, a, lw = 1.2) {
    const P = d.sh.u, pts = d.pts;
    g.globalAlpha = a * 0.35; g.strokeStyle = d.color; g.lineWidth = lw * 0.8; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(cx + x * r, cy - y * r) : g.moveTo(cx + x * r, cy - y * r))); if (d.sh.closed) g.closePath(); g.stroke();
    g.globalAlpha = a * 0.9; g.lineWidth = lw; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * r, cy - y * r) : g.moveTo(cx + x * r, cy - y * r))); if (d.sh.closed && pts.length > 2) g.closePath(); g.stroke();
    g.fillStyle = '#ffffff'; pts.forEach(([x, y]) => { g.beginPath(); g.arc(cx + x * r, cy - y * r, lw * 1.2, 0, 7); g.fill(); }); g.globalAlpha = 1;
  }
  // 이번 주 순위: 모든 게임 공용 (public/games/board.js, 서버 /api/game)
  const board = window.IeumBoard ? window.IeumBoard.mount($('board'), { game: 'star' }) : null;
  $('go').addEventListener('click', startGame);
  $('again').addEventListener('click', startGame);
  $('share').addEventListener('click', async () => {
    const text = `오늘 밤 작은학교 별빛 잇기는 ${school.name}(${school.sido} ${school.sg}) 하늘!\n별 ${st.stars}개(학생 한 명이 별 하나)를 이어 별자리 ${st.cons}개, ${st.score.toLocaleString('ko-KR')}점.\n${school.fact}`;
    const url = 'https://www.작은학교.kr/games/star';
    if (navigator.share) { try { await navigator.share({ title: '작은학교 별빛 잇기', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + url); $('copied').textContent = '복사했어요. 카톡에 붙여 넣어 보세요.'; } catch (e) { $('copied').textContent = '복사가 안 되는 브라우저예요.'; }
  });
  { const sel = $('pickSchool'); const ORD = ['서울', '전남', '광주', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'], grp = {};
    SCH.forEach((s, i) => { const k = s.sido === '전남' || s.sido === '광주' ? '전남광주' : s.sido; (grp[k] = grp[k] || []).push(i); });
    const opt = (i) => { const s = SCH[i]; return `<option value="${i}"${i === todayIdx ? ' selected' : ''}>${i === todayIdx ? '오늘: ' : ''}${s.short} (${s.sg}, ${ITEM[s.item].name})</option>`; };
    sel.innerHTML = ORD.filter((k, j) => k !== '광주').map((k) => (k === '전남' ? '전남광주' : k)).filter((k) => grp[k]).map((k) => `<optgroup label="${k} ${grp[k].length}곳">${grp[k].map(opt).join('')}</optgroup>`).join('');
    sel.addEventListener('change', () => loadSchool(SCH[+sel.value])); }
  let paused = false;
  $('resume').addEventListener('click', () => { $('pause').classList.remove('on'); paused = false; last = performance.now(); audioInit(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.mode === 'play') { ptr = null; lift(); paused = true; $('pause').classList.add('on'); } });

  // ── 처음 화면 시연: 별자리가 혼자 그려짐 ──────────────────────────
  const demo = { t: 0, reset() { this.t = 0; } };

  // ══ 매 프레임 ══════════════════════════════════════════════════
  let clock = 0;
  const vTmp = new T.Vector3(), camPos = new T.Vector3(0, 4, 16), camLook = new T.Vector3(0, 6, -4);
  const DAY = { top: [8, 18, 51], mid: [20, 41, 107], hor: [58, 88, 166] }, DAWN = { top: [74, 111, 190], mid: [240, 169, 138], hor: [255, 214, 160] };
  const mix = (a, b, k) => a.map((v, i) => Math.round(lerp(v, b[i], k)));
  let lastDawn = -1;
  function applyDawn(k) {
    if (Math.abs(k - lastDawn) < 0.004) return; lastDawn = k; const r = document.documentElement.style;
    const t = mix(DAY.top, DAWN.top, k), m = mix(DAY.mid, DAWN.mid, k), h = mix(DAY.hor, DAWN.hor, k);
    r.setProperty('--top', `rgb(${t})`); r.setProperty('--mid', `rgb(${m})`); r.setProperty('--hor', `rgb(${h})`);
    scene.fog.color.setRGB(h[0] / 255, h[1] / 255, h[2] / 255, T.SRGBColorSpace);
    hemi.intensity = 1.25 + k * 1.2; moonL.color.setRGB(lerp(0.79, 1, k), lerp(0.85, 0.85, k), lerp(1, 0.7, k)); moonL.intensity = 1.25 + k * 1.4;
    C.sea.color.setRGB(lerp(0.17, 0.55, k), lerp(0.29, 0.6, k), lerp(0.57, 0.85, k), T.SRGBColorSpace);
  }
  function update(dt) {
    clock += dt;
    const play = st.mode === 'play';
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('on'); }
    if (play) {
      if (st.started && con && con.state === 'play') { st.time -= dt; const sec = Math.ceil(st.time); if (st.time < 6 && sec !== st.lastSec && sec > 0) sfx('tick'); st.lastSec = sec;
        if (st.time <= 0) { st.time = 0; st.mode = 'dawn'; st.overT = 0; ptr = null; sfx('dawn'); $('sun').style.opacity = 1; floatText('해가 떠요', W / 2, H * 0.4, 'big', 2); } }
      updTime();
      if (st.fever > 0) { st.fever -= dt; const el = document.getElementById('fvT'); if (el) el.textContent = Math.max(0, Math.ceil(st.fever)); if (st.fever <= 0) $('fever').classList.remove('on'); }
      if (st.started) { st.nextShoot -= dt; if (st.nextShoot <= 0) { spawnShoot(); st.nextShoot = rnd(9, 14); } }
      if (con.d.clouds && clouds.length < 2 && Math.random() < dt * 0.12) spawnCloud();
    }
    // 새벽
    const dawnTarget = st.mode === 'dawn' || st.mode === 'end' ? 1 : play && st.started && st.time < 10 ? (10 - st.time) / 10 * 0.22 : 0;
    st.dawn += (dawnTarget - st.dawn) * Math.min(1, dt * (st.mode === 'dawn' ? 0.9 : 2)); applyDawn(st.dawn);
    if (st.mode === 'dawn') { st.overT += dt; if (st.overT > 3) endGame(); }
    // 별자리 상태
    if (con) {
      const c = con; c.t += dt;
      if (c.state === 'in') { c.stars.forEach((s0, i) => { const k = clamp((c.t - i * 0.05) / 0.4, 0, 1); if (s0.appear === 0 && k > 0 && play) sfx('appear', i); s0.appear = k; }); if (c.t > 0.4 + c.stars.length * 0.05) { c.state = 'play'; if (play && st.started) st.lastT = Math.max(st.lastT, clock - 0.2); } }
      c.rot = c.d.rot * Math.sin(clock * 0.45 + c.s);
      const RV = c.kind === 'bonus' ? 1.0 : 1.6; if (c.state === 'reveal') { c.art = ease(c.t / (RV * 0.56)); c.close = ease(c.t / 0.3); if (c.t > RV) { c.state = 'fly'; c.t = 0; c.slot = slotFor(done.length); } }
      if (c.state === 'fly') { c.flyK = ease(c.t / 0.7); if (c.t > 0.7) { c.state = 'gone'; done.push({ sh: c.sh, pts: c.stars.map((s0) => [s0.ux, s0.uy]), color: c.color, kind: c.kind, label: c.label, g: c.kind === 'grade' || c.kind === 'wait' ? c.g : null, slot: c.slot, ph: Math.random() * 6 }); st.stage++; if (play || st.mode === 'title') newCon(st.stage); } }
    }
    // 처음 화면 시연 (자동으로 별을 이음)
    if (st.mode === 'title' && con && con.state === 'play') { demo.t += dt; if (demo.t > (con.done === 0 ? 1.0 : 0.32)) { demo.t = 0; const s0 = con.stars[con.done]; con.done++; s0.lit = 1; sparkle(s0.x, s0.y, 5, '#fff6d8', 60); if (con.done >= con.stars.length) { con.state = 'reveal'; con.t = 0; con.stars.forEach((q) => sparkle(q.x, q.y, 4, con.color, 80, 1)); } } }
    if (st.mode === 'title' && st.stage > 2) { st.stage = 0; done.length = 0; newCon(0); }
    // 교실 창문으로 가는 별빛
    for (let i = homes.length - 1; i >= 0; i--) { const h = homes[i]; h.t += dt; if (h.t > h.life) { const w = schoolM && schoolM.userData.wins[h.win]; if (w && w.userData.to < 1) { w.userData.to = 1; sfx('window'); } homes.splice(i, 1); } }
    // 창문 불빛
    if (schoolM) schoolM.userData.wins.forEach((w) => { w.userData.k += (w.userData.to - w.userData.k) * Math.min(1, dt * 3); w.material.emissive.set(w.userData.col); w.material.emissiveIntensity = w.userData.k * (1 + Math.sin(clock * 2 + w.id) * 0.04); });
    const litN = schoolM ? schoolM.userData.wins.filter((w) => w.userData.to > 0).length : 0;
    warm.intensity = lerp(warm.intensity, 1.5 + litN * 1.2, Math.min(1, dt * 2));
    // 3D 움직임
    yardKids.forEach((k, i) => { const o = k.o, ud = o.userData; if (k.delay > 0) { k.delay -= dt; return; }
      if (k.state === 'walk') { vTmp.set(k.x - o.position.x, 0, k.z - o.position.z); const d = vTmp.length(); if (d < 0.06) { k.state = 'look'; o.position.set(k.x, 0.2, k.z); } else { vTmp.multiplyScalar(Math.min(d, dt * 2.6) / d); o.position.add(vTmp); o.rotation.y = -Math.atan2(vTmp.z, vTmp.x); o.position.y = 0.2 + Math.abs(Math.sin(clock * 12 + i)) * 0.06; const s = Math.sin(clock * 12 + i) * 0.6; ud.legs[0].rotation.z = s; ud.legs[1].rotation.z = -s; } }
      else { o.rotation.y += (Math.PI / 2 + Math.sin(k.ph) * 0.3 - o.rotation.y) * Math.min(1, dt * 3); ud.legs.forEach((l) => (l.rotation.z = 0)); ud.head.rotation.z = 0.45; const cheer = con && con.state === 'reveal' ? 1 : 0; ud.arms.forEach((a, j) => { const tgt = cheer ? (j ? -1 : 1) * (2.6 + Math.sin(clock * 9 + k.ph + j) * 0.3) : (j === 0 && Math.sin(clock * 0.7 + k.ph) > 0.85 ? 2.4 + Math.sin(clock * 10) * 0.3 : 0); a.rotation.x += (tgt - a.rotation.x) * Math.min(1, dt * 8); }); o.position.y = 0.2 + (cheer ? Math.abs(Math.sin(clock * 7 + k.ph)) * 0.18 : 0); } });
    watchers.forEach((k, i) => { const ud = k.userData; ud.head.rotation.z = 0.55 + Math.sin(clock * 0.6 + i * 2) * 0.12; ud.head.rotation.x = Math.sin(clock * 0.4 + i) * 0.25; const pointing = i === 0 && con && (con.state === 'reveal' || Math.sin(clock * 0.5) > 0.7); ud.arms[1].rotation.x += ((pointing ? -2.6 : -0.3) - ud.arms[1].rotation.x) * Math.min(1, dt * 4); ud.arms[0].rotation.x = 0.3; });
    pup.userData.tail.rotation.x = Math.sin(clock * (con && con.state === 'reveal' ? 16 : 3)) * 0.6; pup.userData.head.rotation.z = 0.3 + Math.sin(clock * 0.5) * 0.15;
    kitty.userData.tail.rotation.x = Math.sin(clock * 1.4) * 0.5; kitty.userData.head.rotation.z = 0.35 + Math.sin(clock * 0.3) * 0.1;
    bunny.userData.ears.forEach((e, i) => (e.rotation.x = Math.sin(clock * 2 + i) * 0.15)); bunny.position.y = 0.2 + Math.max(0, Math.sin(clock * 1.3)) * (Math.sin(clock * 0.31) > 0.6 ? 0.1 : 0);
    ducks.forEach((d) => { d.d.position.y = -0.3 + Math.sin(clock * 1.2 + d.ph) * 0.03; d.d.position.x += Math.sin(clock * 0.2 + d.ph) * dt * 0.08; });
    owl.rotation.y = Math.sin(clock * 0.5) * 0.6;
    flies.forEach((f) => { const t = clock * f.sp + f.ph; f.m.position.set(f.cx + Math.sin(t) * 0.8, 0.6 + Math.sin(t * 1.7) * 0.4 + 0.4, f.cz + Math.cos(t * 0.8) * 0.6); f.m.material.opacity = (0.35 + Math.max(0, Math.sin(t * 3.1)) * 0.65) * (1 - st.dawn); });
    lamps.forEach((l) => (l.halo.material.opacity = 0.18 * (1 - st.dawn)));
    glints.forEach((g) => { g.m.position.set(g.x + Math.sin(clock * 0.8 + g.ph) * 0.4, -0.27, g.z); g.m.material.opacity = (0.1 + Math.max(0, Math.sin(clock * 1.6 + g.ph)) * 0.55) * (1 - st.dawn * 0.6); });
    if (schoolM) schoolM.userData.flag.rotation.y = Math.sin(clock * 1.2) * 0.2;
    // 카메라: 섬은 화면 아래, 하늘은 위
    const portrait = cam.aspect < 0.9;
    const sway = st.mode === 'title' ? Math.sin(clock * 0.15) * 2.2 : Math.sin(clock * 0.1) * 0.5;
    vTmp.set(sway, portrait ? 3.4 : 3.6, portrait ? 13.5 : 15.5); camPos.lerp(vTmp, 1 - Math.exp(-dt * 1.2));
    vTmp.set(sway * 0.2, portrait ? 6.8 : 6.2, -6); camLook.lerp(vTmp, 1 - Math.exp(-dt * 1.2));
    cam.position.copy(camPos); cam.lookAt(camLook);
    const fov = portrait ? 58 : 46; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // 2D 하늘
    drawSky(dt);
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > f.life) { f.el.remove(); floats.splice(i, 1); continue; } const k = f.t / f.life, fx = clamp(f.x, f.el.classList.contains('big') ? 120 : 60, W - (f.el.classList.contains('big') ? 120 : 60)); f.el.style.transform = `translate(${fx}px,${f.y - f.t * 30}px) translate(-50%,-50%) scale(${k < 0.15 ? 0.6 + k / 0.15 * 0.5 : 1.1 - (k - 0.15) * 0.15})`; f.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1; }
  }
  function slotFor(i) { const top = 172, step = Math.min(64, (horizonY - 40 - top) / 5); const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) % 6, x = side < 0 ? 30 : W - 30; return { x: x + (Math.floor(i / 12) % 2) * -side * 0, y: top + row * step + 10, r: 18 }; }
  function windowScreen(i) { const w = schoolM && schoolM.userData.wins[i]; if (!w) return { x: W / 2, y: H * 0.7 }; w.getWorldPosition(vTmp); vTmp.project(cam); return { x: (vTmp.x * 0.5 + 0.5) * W, y: (-vTmp.y * 0.5 + 0.5) * H }; }

  function drawSky(dt) {
    const g = g2; g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
    const night = 1 - st.dawn;
    sky.style.opacity = st.mode === 'dawn' || st.mode === 'end' ? (0.2 + 0.8 * night).toFixed(3) : '1';
    // 은하수·작은 별
    if (milky && night > 0.02) { g.globalAlpha = night * 0.9; g.drawImage(milky, 0, 0, W, H); }
    g.fillStyle = '#ffffff';
    bgStars.forEach((s) => { const a = (0.35 + 0.65 * Math.abs(Math.sin(clock * s.sp + s.ph))) * night * (s.y > horizonY * 0.85 ? 0.5 : 1); g.globalAlpha = a; g.fillRect(s.x, s.y, s.r, s.r); });
    g.globalAlpha = 1;
    // 달 (남은 밤 시간에 따라 서쪽으로 짐)
    { const k = st.mode === 'play' || st.mode === 'dawn' ? clamp(st.time / NIGHT_MAX, 0, 1) : 0.75; const mx = W - 34, my = lerp(horizonY - 8, 150, Math.pow(k, 0.8)); const a = night;
      g.globalAlpha = a * 0.5; g.drawImage(GLOW.y, mx - 50, my - 50, 100, 100); g.globalAlpha = a; g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(mx, my, 13, 0, 7); g.fill(); g.fillStyle = 'rgba(217,195,122,.9)'; g.beginPath(); g.arc(mx + 5, my - 3, 11, 0, 7); g.fill(); g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(mx - 2, my + 1, 10, 0, 7); g.fill(); g.globalAlpha = 1; }
    // 완성해서 하늘에 남은 별자리
    done.forEach((d) => { const tw = 0.55 + 0.15 * Math.sin(clock * 1.2 + d.ph); drawMini(g, d, d.slot.x, d.slot.y, d.slot.r, tw * Math.max(0.25, night)); });
    // 지금 별자리
    if (con && con.state !== 'gone') drawCon(g, con, night);
    // 구름 (지나가며 별을 가림)
    for (let i = clouds.length - 1; i >= 0; i--) { const c = clouds[i]; c.x += c.dir * c.sp * dt; if ((c.dir > 0 && c.x > W + 160) || (c.dir < 0 && c.x < -160)) { clouds.splice(i, 1); continue; }
      c.puffs.forEach((p) => { const r = p.r * c.w, x = c.x + p.dx * c.w, y = c.y + p.dy * c.w; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(120,140,200,${0.5 * night})`); gr.addColorStop(0.7, `rgba(90,110,180,${0.32 * night})`); gr.addColorStop(1, 'rgba(90,110,180,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); }
    // 별똥별
    for (let i = shoots.length - 1; i >= 0; i--) { const s = shoots[i]; s.t += dt; if (s.t > s.life || (s.caught && s.t > 0.2 && (s.fade = (s.fade || 1) - dt * 3) <= 0)) { shoots.splice(i, 1); continue; } if (!s.caught) { s.x += s.vx * dt; s.y += s.vy * dt; }
      const a = s.caught ? (s.fade || 1) : 1; const len = 70; const ang = Math.atan2(s.vy, s.vx); const tx = s.x - Math.cos(ang) * len, ty = s.y - Math.sin(ang) * len;
      const gr = g.createLinearGradient(tx, ty, s.x, s.y); gr.addColorStop(0, 'rgba(255,240,200,0)'); gr.addColorStop(1, `rgba(255,248,225,${0.95 * a})`); g.strokeStyle = gr; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(tx, ty); g.lineTo(s.x, s.y); g.stroke();
      g.globalAlpha = a; g.drawImage(GLOW.y, s.x - 22, s.y - 22, 44, 44); g.globalAlpha = 1;
      if (!s.caught && Math.random() < 0.6) parts.push({ x: s.x, y: s.y, vx: rnd(-10, 10), vy: rnd(-10, 10), t: 0, life: 0.6, r: 1.2, col: '#fff1c4' }); }
    // 교실로 날아가는 별빛
    homes.forEach((h) => { if (h.t < 0) return; const k = ease(h.t / h.life), tgt = windowScreen(h.win); const cx = lerp(h.x0, tgt.x, 0.5) + (h.x0 < tgt.x ? -60 : 60), cy = Math.min(h.y0, tgt.y) - 30;
      const x = (1 - k) * (1 - k) * h.x0 + 2 * (1 - k) * k * cx + k * k * tgt.x, y = (1 - k) * (1 - k) * h.y0 + 2 * (1 - k) * k * cy + k * k * tgt.y; g.globalAlpha = 0.9; g.drawImage(h.col === '#ffd45c' ? GLOW.y : GLOW.b, x - 14, y - 14, 28, 28); g.globalAlpha = 1; if (Math.random() < 0.5) parts.push({ x, y, vx: 0, vy: 8, t: 0, life: 0.5, r: 1.3, col: h.col }); });
    // 반짝이 가루
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t > p.life) { parts.splice(i, 1); continue; } p.vy += 30 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 2; g.globalAlpha = 1 - p.t / p.life; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if (parts.length > 500) parts.splice(0, parts.length - 500);
  }
  function drawCon(g, c, night) {
    let ox = area.cx, oy = area.cy, sc = area.s, alpha = 1;
    if (c.d.drift) ox += Math.sin(clock * 0.35 + c.s) * c.d.drift;
    if (c.state === 'fly') { const k = c.flyK; ox = lerp(ox, c.slot.x, k); oy = lerp(oy, c.slot.y, k); sc = lerp(sc, c.slot.r, k); }
    c.stars.forEach((s0) => starPos(c, s0, clock, ox, oy, sc, c.state === 'fly' ? 1 - c.flyK : 1));
    const S = c.stars, n = S.length, gold = c.kind === 'feat';
    // 완성 그림 (원래 모양 선)
    if (c.art > 0) { const P = c.sh.u, cs = Math.cos(c.rot), sn = Math.sin(c.rot), pt = ([x, y]) => [ox + (x * cs - y * sn) * sc, oy - (x * sn + y * cs) * sc];
      const pts = P.map(pt); if (c.sh.closed) pts.push(pts[0]); const segs = pts.length - 1, upto = c.art * segs;
      g.globalAlpha = (c.state === 'fly' ? 0.35 : 0.55) * night; g.strokeStyle = c.color; g.lineWidth = c.state === 'fly' ? 1 : 2; g.setLineDash([2, 5]); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < segs && i < upto; i++) { const k = Math.min(1, upto - i); g.lineTo(lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k)); } g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    // 이은 선
    const drawLines = (lw, col, a) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < c.done; i++) (i ? g.lineTo(S[i].x, S[i].y) : g.moveTo(S[i].x, S[i].y));
      if (c.sh.closed && c.done === n && n > 2 && c.close > 0) g.lineTo(lerp(S[n - 1].x, S[0].x, c.close), lerp(S[n - 1].y, S[0].y, c.close)); g.stroke(); };
    if (c.done > 1 || (c.sh.closed && c.close > 0)) { const f = c.state === 'fly' ? 1 - c.flyK : 1; drawLines(9 * f + 1, gold ? '#ffcf5c' : '#9fb8ff', 0.18); drawLines(3.2 * f + 0.8, gold ? '#ffe08a' : '#fff1c4', 0.95); g.globalAlpha = 1; }
    // 손가락까지 이어지는 실
    if (ptr && st.mode === 'play' && c.state === 'play' && c.done > 0) { const a = S[c.done - 1]; const gr = g.createLinearGradient(a.x, a.y, ptr.x, ptr.y); gr.addColorStop(0, 'rgba(255,241,196,.9)'); gr.addColorStop(1, 'rgba(255,241,196,.15)'); g.strokeStyle = gr; g.lineWidth = 2.4; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(ptr.x, ptr.y); g.stroke(); }
    // 별
    S.forEach((s0, i) => { if (s0.appear <= 0) return; const isNext = c.state === 'play' && i === c.done; const lit = i < c.done; let a = s0.appear * (0.75 + 0.25 * Math.sin(clock * 3 + s0.ph));
      if (!lit && !isNext && c.d.dimAhead && i > c.done + 2) a *= 0.32;
      clouds.forEach((cl) => { if (Math.abs(s0.x - cl.x) < cl.w * 0.9 && Math.abs(s0.y - cl.y) < cl.w * 0.35) a *= 0.45; });
      let r = lit ? 5.2 : isNext ? 6.2 : 3.6; if (c.state === 'fly') r *= lerp(1, 0.4, c.flyK);
      if (c.state === 'reveal') r *= 1 + 0.5 * Math.max(0, Math.sin(c.t * 6 - i * 0.4)) * (1 - c.t / 1.6);
      if (isNext) { const p = (clock * 1.4) % 1; g.globalAlpha = (1 - p) * 0.8; g.strokeStyle = gold ? '#ffcf5c' : '#fff1c4'; g.lineWidth = 2; g.beginPath(); g.arc(s0.x, s0.y, 10 + p * 18, 0, 7); g.stroke(); }
      g.globalAlpha = a * (lit || isNext ? 1 : 0.8); const spr = gold || lit ? GLOW.y : c.kind === 'wait' ? GLOW.b : GLOW.w, gs = r * 6; g.drawImage(spr, s0.x - gs / 2, s0.y - gs / 2, gs, gs);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(s0.x, s0.y, r * 0.45, 0, 7); g.fill(); });
    g.globalAlpha = 1;
    // 첫 별 안내: 손가락 그림자가 앞 별 몇 개를 그어 보임
    if (st.mode === 'play' && !st.started && c.state === 'play' && c.done === 0 && n > 0) {
      const path = S.slice(0, Math.min(3, n)); const T0 = 2.2, k = (clock % T0) / T0; let x = path[0].x, y = path[0].y;
      if (path.length > 1) { const seg = k * (path.length - 1) * 1.25, i = Math.min(path.length - 2, Math.floor(seg)), f = clamp(seg - i, 0, 1); x = lerp(path[i].x, path[i + 1].x, f); y = lerp(path[i].y, path[i + 1].y, f);
        g.globalAlpha = 0.5; g.strokeStyle = '#fff1c4'; g.lineWidth = 2; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(path[0].x, path[0].y); for (let j = 1; j <= i; j++) g.lineTo(path[j].x, path[j].y); g.lineTo(x, y); g.stroke(); g.setLineDash([]); }
      g.globalAlpha = 0.85; g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(x + 6, y + 10, 13, 0, 7); g.fill(); g.fillStyle = 'rgba(27,58,140,.9)'; g.beginPath(); g.arc(x + 6, y + 10, 5, 0, 7); g.fill(); g.globalAlpha = 1;
      g.font = '900 13px "Gothic A1",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffd45c'; g.fillText('여기서 시작', path[0].x, path[0].y - 22);
    }
    // 이름표
    if (c.state === 'reveal') { const a = clamp(c.t / 0.3, 0, 1) * clamp(((c.kind === 'bonus' ? 1 : 1.6) - c.t) / 0.3, 0, 1); g.globalAlpha = a; g.textAlign = 'center'; g.font = '900 20px "Gothic A1",sans-serif'; g.fillStyle = gold ? '#ffd45c' : '#ffffff';
      const sub = c.kind === 'grade' ? `학생 ${c.n}명` : c.kind === 'wait' ? '새 친구를 기다려요' : c.kind === 'feat' ? school.short + ' 특색' : c.kind === 'grad' ? `전교생 ${school.students}명` : '';
      g.fillText(c.label, area.cx, area.cy + area.s + 4); if (sub) { g.font = '700 14px "Gothic A1",sans-serif'; g.fillStyle = '#cfdcff'; g.fillText(sub, area.cx, area.cy + area.s + 28); } g.globalAlpha = 1; }
  }

  function resize() {
    W = window.innerWidth; H = window.innerHeight; DPR = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    sky.width = Math.round(W * DPR); sky.height = Math.round(H * DPR); layout(); buildSkyBg();
    done.forEach((d, i) => (d.slot = slotFor(i)));
  }
  window.addEventListener('resize', resize); resize();
  let last = performance.now();
  function frame(t) { const raw = Math.min(0.05, (t - last) / 1000); last = t; if (!paused) update(raw); renderer.render(scene, cam); requestAnimationFrame(frame); }
  loadSchool(school); titleMode(); requestAnimationFrame(frame);
  // 시험용
  window.__star = { st, get con() { return con; }, done, startGame, loadSchool, SCH, area: () => area, setTime: (v) => { st.time = v; }, shoot: spawnShoot, get shoots() { return shoots; } };
})();
