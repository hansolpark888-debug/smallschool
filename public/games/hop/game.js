/* 작은학교 폴짝 등굣길 — 한 손가락 점프 게임 (2026-12-07). three.js r170(window.THREE), schools.js(window.SCHOOLS) 필요.
   그림·소리는 모두 코드로 직접 만든 것(외부 파일 없음). 서버 없이 최고 기록만 이 기기에 저장. */
(() => {
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SCH = window.SCHOOLS || [];
  const ITEM = {
    horse: { name: '승마', verb: '승마 타임' }, swim: { name: '수영', verb: '수영 타임' }, golf: { name: '골프', verb: '골프 타임' },
    violin: { name: '오케스트라', verb: '오케스트라 타임' }, drum: { name: '국악', verb: '국악 타임' }, robot: { name: '로봇', verb: '로봇 타임' },
    carrot: { name: '텃밭', verb: '텃밭 타임' }, tree: { name: '숲', verb: '숲 타임' }, bike: { name: '자전거', verb: '자전거 타임' }, sea: { name: '갯벌', verb: '갯벌 타임' },
  };
  const SITE = '/schools/';
  const GAME_LEN = 60;

  // ── 오늘의 학교: 한국 날짜로 하루에 한 곳씩 돌아감 ─────────────────
  const order = SCH.map((_, i) => i); { let s = 20261207; for (let i = order.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } }
  const dayNo = Math.floor((Date.now() + 9 * 3600e3) / 86400e3);
  const todayIdx = order[dayNo % order.length];
  let school = SCH[todayIdx];

  // ── 렌더러·장면 ────────────────────────────────────────────────
  const canvas = $('cv');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color('#dcebff'); scene.fog = new T.Fog('#dcebff', 40, 90);
  const cam = new T.PerspectiveCamera(48, 1, 0.1, 200);
  scene.add(new T.HemisphereLight('#ffffff', '#8fbf9f', 1.9));
  const sun = new T.DirectionalLight('#fff1d6', 2.3); sun.position.set(9, 18, 8); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 }); sun.shadow.bias = -0.0006;
  scene.add(sun); scene.add(sun.target);

  const matCache = {};
  const M = (c, e) => { const k = c + (e || ''); if (!matCache[k]) matCache[k] = new T.MeshLambertMaterial(e ? { color: c, emissive: e, emissiveIntensity: 0.6 } : { color: c }); return matCache[k]; };
  const C = { navy: M('#1b3a8c'), white: M('#ffffff'), yellow: M('#ffd45c'), grass: M('#a6dbb5'), grass2: M('#93cfa5'), sand: M('#f3e3bf'), road: M('#f7edd6'), sea: M('#9fc0ef'), tree: M('#4fae74'), tree2: M('#6cc28c'), trunk: M('#8a5a3b'), orange: M('#f6a35a'), brown: M('#c98b5a'), brown2: M('#8a5a3b'), dark: M('#17213f'), beak: M('#ff9a3c'), coral: M('#ff8a65'), red: M('#e5484d'), blue: M('#4f7cf0'), grey: M('#c9d1e3'), gold: M('#ffc933', '#ffb800') };
  const add = (g, m, x = 0, y = 0, z = 0, p = scene, shadow = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; p.add(o); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const sph = (r, s = 10) => new T.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0));
  const cyl = (a, b, h, s = 10) => new T.CylinderGeometry(a, b, h, s);
  const grp = (p = scene) => { const g = new T.Group(); p.add(g); return g; };

  function label(text, w, h, bg, fg, px) {
    const cv = document.createElement('canvas'); cv.width = Math.round(w * 512); cv.height = Math.round(h * 512);
    const g = cv.getContext('2d'), tex = new T.CanvasTexture(cv);
    if ('colorSpace' in tex && T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    const draw = () => {
      g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = Math.round(cv.height * px); g.font = '900 ' + size + 'px "Gothic A1","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      const mw = g.measureText(text).width, maxW = cv.width * 0.88; if (mw > maxW) { size = Math.floor(size * maxW / mw); g.font = '900 ' + size + 'px "Gothic A1","Apple SD Gothic Neo","Malgun Gothic",sans-serif'; }
      g.fillText(text, cv.width / 2, cv.height * 0.54); tex.needsUpdate = true;
    };
    draw(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    return new T.MeshLambertMaterial({ map: tex });
  }

  // ── 캐릭터 ────────────────────────────────────────────────────
  const skin = M('#f6d2b0'), hair = M('#3a2a20');
  const SHIRTS = ['#ff8a65', '#f7a8c4', '#6cc28c', '#7fb2ff', '#c8a8f0', '#ffd45c', '#ffffff'];
  function kid(shirt, bag, girl) {
    const k = new T.Group(), body = grp(k);
    add(box(0.2, 0.22, 0.14), M(shirt), 0, 0.36, 0, body);
    add(box(0.17, 0.17, 0.17), skin, 0, 0.56, 0, body);
    add(box(0.18, 0.06, 0.18), hair, 0, 0.66, 0, body);
    if (girl) { add(box(0.07, 0.3, 0.19), hair, -0.09, 0.52, 0, body); [-0.095, 0.095].forEach((z) => add(box(0.12, 0.2, 0.03), hair, -0.02, 0.53, z, body)); }
    add(box(0.07, 0.15, 0.14), bag, -0.13, 0.38, 0, body);
    const legs = [-0.05, 0.05].map((z) => { const p = grp(body); p.position.set(0, 0.25, z); add(box(0.07, 0.2, 0.07), C.navy, 0, -0.1, 0, p); return p; });
    const arms = [-0.13, 0.13].map((z) => { const p = grp(body); p.position.set(0, 0.45, z); add(box(0.05, 0.18, 0.05), skin, 0, -0.09, 0, p); return p; });
    k.userData = { body, legs, arms };
    return k;
  }
  function dog() { const g = new T.Group(), b = grp(g);
    add(box(0.52, 0.26, 0.26), C.brown, 0, 0.36, 0, b); add(box(0.26, 0.24, 0.24), C.brown, 0.34, 0.5, 0, b); add(box(0.1, 0.08, 0.14), C.brown2, 0.5, 0.45, 0, b);
    [-0.13, 0.13].forEach((z) => add(box(0.08, 0.16, 0.05), C.brown2, 0.3, 0.52, z, b));
    const tail = grp(b); tail.position.set(-0.26, 0.45, 0); add(box(0.05, 0.22, 0.05), C.brown, 0, 0.1, 0, tail);
    [[-0.18, 0.09], [0.18, 0.09], [-0.18, -0.09], [0.18, -0.09]].forEach(([x, z]) => add(box(0.07, 0.24, 0.07), C.brown2, x, 0.14, z, b));
    g.userData = { body: b, tail }; g.scale.setScalar(0.8); return g; }
  function cat() { const g = new T.Group(), b = grp(g);
    add(sph(0.22), C.orange, 0, 0.26, 0, b).scale.set(1.2, 1, 1);
    const h = grp(b); h.position.set(0.2, 0.5, 0); add(sph(0.17), C.orange, 0, 0, 0, h);
    [-0.08, 0.08].forEach((z) => { const e = add(new T.ConeGeometry(0.06, 0.14, 4), C.orange, 0, 0.16, z, h); });
    [-0.06, 0.06].forEach((z) => add(sph(0.022, 6), C.dark, 0.15, 0.03, z, h, false));
    const tail = grp(b); tail.position.set(-0.24, 0.3, 0); add(box(0.05, 0.4, 0.05), C.orange, 0, 0.18, 0, tail); tail.rotation.z = 0.4;
    g.userData = { body: b, tail }; return g; }
  function duck() { const g = new T.Group(), b = grp(g); add(sph(0.24), C.white, 0, 0.24, 0, b).scale.set(1.35, 0.85, 1); add(sph(0.15), C.white, 0.22, 0.46, 0, b); add(box(0.13, 0.04, 0.09), C.beak, 0.38, 0.44, 0, b); [-0.06, 0.06].forEach((z) => add(sph(0.02, 6), C.dark, 0.3, 0.5, z, b, false)); g.userData = { body: b }; return g; }
  function rabbit() { const g = new T.Group(), b = grp(g); add(sph(0.2), C.white, 0, 0.22, 0, b).scale.set(1.2, 1, 1); add(sph(0.14), C.white, 0.2, 0.4, 0, b);
    [-0.05, 0.05].forEach((z) => add(box(0.05, 0.28, 0.04), C.white, 0.18, 0.62, z, b)); add(sph(0.07, 6), C.white, -0.24, 0.26, 0, b); [-0.06, 0.06].forEach((z) => add(sph(0.02, 6), C.dark, 0.32, 0.43, z, b, false)); g.userData = { body: b }; return g; }
  const ANIMALS = ['dog', 'cat', 'duck', 'rabbit'], ANIMAL_MAKE = { dog, cat, duck, rabbit }, ANIMAL_NAME = { dog: '강아지', cat: '고양이', duck: '오리', rabbit: '토끼' };

  // 특색 아이템 모형
  function featModel(type) {
    const g = new T.Group();
    if (type === 'horse') {
      const c = M('#a8693f'), d = M('#4a2c1a');
      add(box(0.9, 0.42, 0.36), c, 0, 0.72, 0, g);
      const neck = add(box(0.24, 0.5, 0.24), c, 0.42, 1.0, 0, g); neck.rotation.z = -0.5;
      add(box(0.42, 0.22, 0.22), c, 0.66, 1.2, 0, g);
      add(box(0.12, 0.42, 0.06), d, 0.36, 1.1, 0, g).rotation.z = -0.5;
      [[-0.34, 0.12], [0.34, 0.12], [-0.34, -0.12], [0.34, -0.12]].forEach(([x, z]) => add(box(0.1, 0.52, 0.1), c, x, 0.26, z, g));
      add(box(0.08, 0.4, 0.08), d, -0.5, 0.62, 0, g).rotation.z = 0.5;
      add(box(0.36, 0.06, 0.4), C.red, 0, 0.95, 0, g);
    } else if (type === 'swim') {
      const t = add(new T.TorusGeometry(0.42, 0.16, 10, 24), C.coral, 0, 0.5, 0, g); t.rotation.x = -Math.PI / 2;
      for (let i = 0; i < 4; i++) { const s = add(new T.TorusGeometry(0.42, 0.165, 10, 5, Math.PI / 5), C.white, 0, 0.5, 0, g); s.rotation.x = -Math.PI / 2; s.rotation.z = i * Math.PI / 2; }
      g.rotation.x = 0.5;
    } else if (type === 'golf') {
      add(sph(0.26, 14), C.white, 0, 0.62, 0, g); add(cyl(0.04, 0.02, 0.36, 6), C.yellow, 0, 0.2, 0, g);
      add(cyl(0.025, 0.025, 1.2, 6), C.dark, 0.45, 0.6, 0, g); const fl = add(box(0.36, 0.22, 0.02), C.red, 0.63, 1.08, 0, g);
    } else if (type === 'violin') {
      const w = M('#b5652a'), d = M('#5a2d12');
      add(sph(0.3, 14), w, 0, 0.5, 0, g).scale.set(1, 1, 0.35); add(sph(0.24, 14), w, 0, 0.92, 0, g).scale.set(1, 1, 0.35);
      add(box(0.08, 0.7, 0.06), d, 0, 1.3, 0.06, g); add(sph(0.07, 8), d, 0, 1.68, 0.06, g);
      add(box(0.03, 1.0, 0.03), M('#e8d7b0'), 0.32, 0.9, 0.16, g).rotation.z = 0.8;
    } else if (type === 'drum') {
      const r = M('#d8423a'), b = M('#2a5bd7');
      add(new T.ConeGeometry(0.34, 0.5, 14), r, -0.28, 0.6, 0, g).rotation.z = Math.PI / 2;
      add(new T.ConeGeometry(0.34, 0.5, 14), b, 0.28, 0.6, 0, g).rotation.z = -Math.PI / 2;
      [-0.53, 0.53].forEach((x) => add(cyl(0.38, 0.38, 0.05, 16), C.white, x, 0.6, 0, g).rotation.z = Math.PI / 2);
      add(cyl(0.025, 0.025, 0.7, 6), C.yellow, 0.3, 1.1, 0.1, g).rotation.z = 0.6;
    } else if (type === 'robot') {
      add(box(0.5, 0.5, 0.4), C.grey, 0, 0.5, 0, g); add(box(0.44, 0.34, 0.36), C.grey, 0, 0.98, 0, g);
      [-0.1, 0.1].forEach((x) => add(sph(0.06, 8), M('#7fdcff', '#3ab0ff'), x, 1.0, 0.19, g, false));
      add(cyl(0.02, 0.02, 0.22, 6), C.dark, 0, 1.25, 0, g); add(sph(0.06, 8), C.red, 0, 1.38, 0, g);
      [-0.32, 0.32].forEach((x) => add(box(0.1, 0.36, 0.1), C.navy, x, 0.55, 0, g));
    } else if (type === 'carrot') {
      const c = add(new T.ConeGeometry(0.22, 0.9, 10), C.orange, 0, 0.55, 0, g); c.rotation.z = Math.PI;
      [-0.1, 0, 0.1].forEach((x, i) => add(box(0.06, 0.4, 0.06), C.tree, x, 1.15, 0, g).rotation.z = (i - 1) * 0.4);
    } else if (type === 'tree') {
      add(cyl(0.08, 0.12, 0.5, 6), C.trunk, 0, 0.25, 0, g);
      add(new T.ConeGeometry(0.5, 0.7, 8), C.tree, 0, 0.75, 0, g); add(new T.ConeGeometry(0.4, 0.6, 8), C.tree2, 0, 1.15, 0, g); add(new T.ConeGeometry(0.28, 0.5, 8), C.tree, 0, 1.5, 0, g);
    } else if (type === 'sea') { // 갯벌 칠게
      const k = M('#e8683c'), kd = M('#b8452a');
      add(sph(0.36, 14), k, 0, 0.42, 0, g).scale.set(1.2, 0.55, 0.9);
      [-1, 1].forEach((s) => {
        add(sph(0.15, 10), k, s * 0.52, 0.62, 0.18, g).scale.set(1, 0.8, 0.7);
        add(cyl(0.035, 0.035, 0.3, 6), kd, s * 0.38, 0.5, 0.14, g).rotation.z = s * 1.1;
        add(cyl(0.025, 0.025, 0.22, 6), kd, s * 0.12, 0.66, 0.2, g);
        add(sph(0.06, 8), C.white, s * 0.12, 0.8, 0.2, g); add(sph(0.032, 6), C.dark, s * 0.12, 0.81, 0.25, g);
        for (let i = 0; i < 3; i++) add(cyl(0.025, 0.02, 0.36, 5), kd, s * 0.5, 0.28, -0.2 + i * 0.16, g).rotation.z = s * 0.9;
      });
    } else if (type === 'bike') {
      [-0.4, 0.4].forEach((x) => add(new T.TorusGeometry(0.26, 0.04, 6, 18), C.dark, x, 0.3, 0, g));
      const f = (x, y, l, r) => { const o = add(cyl(0.03, 0.03, l, 6), C.red, x, y, 0, g); o.rotation.z = r; };
      f(-0.2, 0.42, 0.5, 1.0); f(0.18, 0.42, 0.52, -0.9); f(0, 0.56, 0.5, Math.PI / 2); f(0.36, 0.5, 0.42, 0.3);
      add(box(0.22, 0.05, 0.1), C.dark, -0.08, 0.72, 0, g); add(box(0.06, 0.05, 0.34), C.dark, 0.44, 0.74, 0, g);
    }
    return g;
  }


  // ── 소리 (Web Audio 직접 합성) ──────────────────────────────────
  const A = { ctx: null, out: null, sfx: null, mus: null, on: true, timer: null, eng: null };
  try { A.on = localStorage.getItem('ieum-hop-sound') !== 'off'; } catch (e) {}
  function audioInit() {
    if (!A.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      A.ctx = new AC(); const comp = A.ctx.createDynamicsCompressor(); comp.connect(A.ctx.destination);
      A.out = A.ctx.createGain(); A.out.gain.value = A.on ? 0.8 : 0; A.out.connect(comp);
      A.sfx = A.ctx.createGain(); A.sfx.gain.value = 0.9; A.sfx.connect(A.out);
      A.mus = A.ctx.createGain(); A.mus.gain.value = 0.32; A.mus.connect(A.out);
    }
    if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {});
  }
  const now = () => A.ctx ? A.ctx.currentTime : 0;
  function env(g, t0, a, peak, dur) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); }
  function tone(type, t0, dur, f, peak, filt, dest) { if (!A.ctx) return; const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; if (typeof f === 'number') o.frequency.setValueAtTime(f, t0); else f(o.frequency, t0); let node = o;
    if (filt) { const b = c.createBiquadFilter(); b.type = filt.type || 'bandpass'; b.Q.value = filt.q || 4; if (typeof filt.f === 'number') b.frequency.value = filt.f; else filt.f(b.frequency, t0); o.connect(b); node = b; }
    node.connect(g); g.connect(dest || A.sfx); env(g, t0, Math.min(0.02, dur / 4), peak, dur); o.start(t0); o.stop(t0 + dur + 0.05); }
  let noiseBuf = null;
  function noise(t0, dur, freq, peak, q = 1.2, type = 'bandpass', dest) { if (!A.ctx) return; const c = A.ctx; if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuf; b.type = type; if (typeof freq === 'number') b.frequency.value = freq; else freq(b.frequency, t0); b.Q.value = q; s.connect(b); b.connect(g); g.connect(dest || A.sfx); env(g, t0, 0.004, peak, dur); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.05); }
  const PENTA = [0, 2, 4, 7, 9];

  const note = (n) => 261.63 * Math.pow(2, n / 12);
  const pent = (i) => note(PENTA[i % 5] + 12 * Math.floor(i / 5));
  // ══ 폴짝 등굣길 ══════════════════════════════════════════════════
  const SFX = {
    dog() { const t = now(); [0, 0.16].forEach((d) => { tone('square', t + d, 0.12, (f, s) => { f.setValueAtTime(380, s); f.exponentialRampToValueAtTime(190, s + 0.11); }, 0.22, { f: 900, q: 2 }); noise(t + d, 0.06, 1400, 0.15); }); },
    cat() { tone('sawtooth', now(), 0.5, (f, t) => { f.setValueAtTime(460, t); f.linearRampToValueAtTime(760, t + 0.18); f.linearRampToValueAtTime(420, t + 0.5); }, 0.18, { f: (q, t) => { q.setValueAtTime(900, t); q.linearRampToValueAtTime(1700, t + 0.2); q.linearRampToValueAtTime(900, t + 0.5); }, q: 5 }); },
    duck() { const t = now(); [0, 0.15].forEach((d) => tone('sawtooth', t + d, 0.12, (f, s) => { f.setValueAtTime(280, s); f.linearRampToValueAtTime(220, s + 0.12); }, 0.22, { f: 1150, q: 7 })); },
    rabbit() { const t = now(); [0, 0.07, 0.14].forEach((d, i) => tone('sine', t + d, 0.06, 1200 + i * 300, 0.12)); },
    splash() { const t = now(); noise(t, 0.5, (f, s) => { f.setValueAtTime(2500, s); f.exponentialRampToValueAtTime(400, s + 0.5); }, 0.3, 0.8); tone('sine', t, 0.2, (f, s) => { f.setValueAtTime(900, s); f.exponentialRampToValueAtTime(300, s + 0.2); }, 0.12); },
    item() { const t = now(); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone('square', t + i * 0.055, 0.14, note(n + 12), 0.1, { type: 'lowpass', f: 4000, q: 1 })); [0, 0.1, 0.2, 0.3].forEach((d) => tone('sine', t + 0.35 + d, 0.08, 2600 + Math.random() * 1500, 0.05)); },
    bell() { const t = now(); [7, 4, 5, 0, 0, 5, 7, 4].forEach((n, i) => { const tt = t + i * 0.32; tone('sine', tt, 1.1, note(n + 12), 0.14); tone('sine', tt, 0.6, note(n + 24), 0.04); }); },
    fanfare() { const t = now(); [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [7, 0.52], [12, 0.62]].forEach(([n, d]) => { tone('square', t + d, 0.3, note(n + 12), 0.1, { type: 'lowpass', f: 3500, q: 1 }); tone('sawtooth', t + d, 0.3, note(n), 0.05, { type: 'lowpass', f: 1500, q: 1 }); }); },
    jump(c) { const t = now(); tone('square', t, 0.14, (f, s) => { f.setValueAtTime(320 + c * 200, s); f.exponentialRampToValueAtTime(900 + c * 500, s + 0.12); }, 0.11, { type: 'lowpass', f: 3200, q: 1 }); noise(t, 0.07, 3000, 0.06); },
    land(soft) { const t = now(); tone('sine', t, 0.12, (f, s) => { f.setValueAtTime(soft ? 260 : 190, s); f.exponentialRampToValueAtTime(90, s + 0.1); }, 0.32); noise(t, 0.05, soft ? 900 : 600, 0.14); },
    perfect(n) { const t = now(), f = pent(9 + Math.min(n, 14)); tone('triangle', t, 0.35, f, 0.2); tone('sine', t + 0.02, 0.5, f * 2, 0.1); if (n >= 3) tone('sine', t + 0.07, 0.45, f * 3, 0.05); },
    near() { const t = now(); [0, 0.07].forEach((d, i) => tone('square', t + d, 0.06, 700 - i * 180, 0.07, { type: 'lowpass', f: 2000, q: 1 })); },
    friend(i) { const t = now(); tone('triangle', t, 0.12, pent(12 + (i % 8)), 0.15); tone('triangle', t + 0.08, 0.16, pent(14 + (i % 8)), 0.13); },
    wobble() { tone('sine', now(), 0.12, (f, s) => { f.setValueAtTime(500, s); f.linearRampToValueAtTime(420, s + 0.12); }, 0.06); },
    grow() { const t = now(); [0, 2, 4, 7, 9, 12].forEach((n, i) => tone('triangle', t + i * 0.06, 0.25, note(n + 12), 0.12)); },
  };
  function sfx(name, ...a) { if (A.ctx && A.on && A.ctx.state === 'running') SFX[name](...a); }
  // 모으는 소리: 누르는 동안 음이 올라감
  let chargeOsc = null;
  function chargeSnd(on) {
    if (!A.ctx || !A.on || A.ctx.state !== 'running') { on = false; }
    if (on && !chargeOsc) { const c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'triangle'; o2.type = 'sine'; f.type = 'lowpass'; f.frequency.value = 2400;
      o.frequency.value = 220; o2.frequency.value = 440; const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 14; lg.gain.value = 10; lfo.connect(lg); lg.connect(o.frequency);
      o.connect(f); o2.connect(f); f.connect(g); g.connect(A.sfx); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.07, c.currentTime, 0.03); o.start(); o2.start(); lfo.start(); chargeOsc = { o, o2, g, lfo }; }
    if (!on && chargeOsc) { const e = chargeOsc; chargeOsc = null; try { e.g.gain.setTargetAtTime(0.0001, A.ctx.currentTime, 0.02); setTimeout(() => { try { e.o.stop(); e.o2.stop(); e.lfo.stop(); } catch (x) {} }, 200); } catch (x) {} }
  }
  function chargePitch(c) { if (chargeOsc) { const t = A.ctx.currentTime; chargeOsc.o.frequency.setTargetAtTime(220 + c * 660, t, 0.02); chargeOsc.o2.frequency.setTargetAtTime(440 + c * 1320, t, 0.02); } }
  // 배경 음악: 직접 지은 통통 튀는 8마디 (마림바 느낌)
  const SONG = { lead: [7, -1, 9, 7, 4, -1, 2, -1, 4, -1, 7, -1, 9, -1, -1, -1, 12, -1, 9, 7, 9, -1, 12, -1, 14, -1, 12, -1, 9, -1, -1, -1,
    7, -1, 9, 7, 4, -1, 2, 4, 7, -1, 4, -1, 2, -1, 0, -1, 2, -1, 4, 7, 9, -1, 7, -1, 4, -1, 2, -1, 0, -1, -1, -1],
    bass: [0, 5, 7, 0, 0, 5, 7, 0], chord: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] };
  function musicStart() {
    if (!A.ctx || A.timer) return;
    let step = 0, next = A.ctx.currentTime + 0.1;
    A.timer = setInterval(() => {
      if (!A.ctx || A.ctx.state !== 'running') return;
      const bpm = 112 + Math.min(24, st.jumps * 0.35) + (st.fever > 0 ? 8 : 0), s8 = 60 / bpm / 2;
      while (next < A.ctx.currentTime + 0.25) {
        const i = step % 8, bar = Math.floor(step / 8) % 8, li = step % 64;
        if (A.on && st.mode !== 'end' && st.mode !== 'fall') {
          if (i % 2 === 0) tone('sine', next, 0.14, (f, t) => { f.setValueAtTime(130, t); f.exponentialRampToValueAtTime(50, t + 0.12); }, i === 0 ? 0.35 : 0.2, null, A.mus);
          if (i % 2 === 1) noise(next, 0.03, 7000, 0.05, 1, 'highpass', A.mus);
          if (i === 0 || i === 4) tone('triangle', next, s8 * 1.8, note(SONG.bass[bar] - 24), 0.16, null, A.mus);
          if (i === 2 || i === 6) SONG.chord[bar % 4].forEach((n) => tone('sine', next, s8 * 1.2, note(n), 0.03, null, A.mus));
          const ln = SONG.lead[li]; if (ln >= 0) { tone('sine', next, s8 * 1.6, note(ln + 12), 0.07, null, A.mus); tone('triangle', next, 0.06, note(ln + 24), 0.03, null, A.mus); }
          if (st.fever > 0 && i % 2 === 0) tone('square', next, 0.05, note(SONG.chord[bar % 4][(i / 2) % 3] + 24), 0.03, { type: 'lowpass', f: 4000, q: 1 }, A.mus);
        }
        next += s8; step++;
      }
    }, 60);
  }
  const SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function sndUI() { document.querySelectorAll('.snd').forEach((b) => { b.innerHTML = A.on ? SND_ON : SND_OFF; }); }
  document.querySelectorAll('.snd').forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation()));
  document.querySelectorAll('.snd').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); audioInit(); musicStart(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.8 : 0; try { localStorage.setItem('ieum-hop-sound', A.on ? 'on' : 'off'); } catch (x) {} sndUI(); }));
  sndUI();
  const vib = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  // ── 바다·하늘 ───────────────────────────────────────────────────
  const sea = add(new T.PlaneGeometry(260, 260), C.sea, 0, -0.3, 0, scene, false); sea.rotation.x = -Math.PI / 2; sea.castShadow = false;
  const glints = [];
  for (let i = 0; i < 40; i++) { const g = add(box(0.5 + Math.random() * 0.6, 0.01, 0.05), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5 }), 0, -0.27, 0, scene, false); g.castShadow = false; glints.push({ m: g, ph: Math.random() * 6, ox: (Math.random() - 0.5) * 30, oz: (Math.random() - 0.5) * 34 }); }
  const rings = [];
  function ripple(x, z, y = -0.26, big = 1, color = '#ffffff') { const m = add(new T.RingGeometry(0.3, 0.42, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }), x, y, z, scene, false); m.rotation.x = -Math.PI / 2; m.castShadow = false; rings.push({ m, t: 0, big }); }

  // ── 소품 ───────────────────────────────────────────────────────
  function tree(p, x, z, s = 1, m = C.tree) { const g = grp(p); g.position.set(x, 0, z); g.scale.setScalar(s); add(cyl(0.08, 0.11, 0.6, 6), C.trunk, 0, 0.3, 0, g); add(new T.IcosahedronGeometry(0.55, 0), m, 0, 0.95, 0, g); return g; }
  function house(p, x, z, ry, roofMat) { const g = grp(p); g.position.set(x, 0, z); g.rotation.y = ry;
    add(box(1.3, 0.9, 1.1), C.white, 0, 0.45, 0, g); const s = new T.Shape(); s.moveTo(-0.8, 0); s.lineTo(0, 0.6); s.lineTo(0.8, 0); s.lineTo(-0.8, 0);
    const rg = new T.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false }); rg.translate(0, 0, -0.65); add(rg, roofMat, 0, 0.9, 0, g); add(box(0.3, 0.3, 0.05), C.yellow, 0.3, 0.5, 0.56, g); return g; }
  function islandBase(p, r, top = 0.2) { add(cyl(r + 0.45, r + 0.7, 0.5, 40), C.sand, 0, -0.25, 0, p); add(cyl(r, r + 0.2, 0.5, 40), C.grass, 0, top - 0.25, 0, p); }
  function schoolModel(p, lit, nextGrade) {
    const g = grp(p);
    add(box(4.4, 2.6, 2.4), C.white, 0, 1.3, 0, g);
    { const s = new T.Shape(); s.moveTo(-2.6, 0); s.lineTo(0, 1.25); s.lineTo(2.6, 0); s.lineTo(-2.6, 0); const rg = new T.ExtrudeGeometry(s, { depth: 2.9, bevelEnabled: false }); rg.translate(0, 0, -1.45); add(rg, C.navy, 0, 2.6, 0, g); }
    add(box(0.8, 1.05, 0.06), C.yellow, 0, 0.52, 1.21, g);
    const pos = [[-1.5, 0.75, 1, 1], [0, 1.42, 0.8, 0.55], [1.5, 0.75, 1, 1], [-1.5, 1.95, 1, 1], [0, 2.08, 1, 0.7], [1.5, 1.95, 1, 1]];
    const wins = pos.map(([x, y, sx, sy], i) => { const mat = new T.MeshLambertMaterial({ color: '#5b6f9e', emissive: '#ffb800', emissiveIntensity: i < lit ? 1 : 0 }); const w = add(box(0.72, 0.5, 0.06), mat, x, y, 1.22, g); w.scale.set(sx, sy, 1); return w; });
    const plate = new T.Mesh(new T.PlaneGeometry(1.6, 0.36), label(school.short, 1.6, 0.36, '#1b3a8c', '#ffffff', 0.62)); plate.position.set(0, 2.98, 1.0); plate.rotation.x = -0.45; g.add(plate);
    add(cyl(0.035, 0.035, 1.5, 6), C.dark, 1.9, 3.3, 0.6, g); const flag = grp(g); flag.position.set(1.9, 3.85, 0.6); add(box(0.7, 0.4, 0.03), C.yellow, 0.35, 0, 0, flag);
    g.userData = { wins, flag, nextGrade };
    return g;
  }

  // ── 디딤돌(패드) ────────────────────────────────────────────────
  const pads = [];
  const mossM = M('#9cc79e'), stoneM = M('#c9cfdc'), stone2M = M('#b4bccd'), lilyM = M('#5fb878'), lily2M = M('#7fcf93'), pinkM = M('#f7a8c4');
  function makePad(type, x, z, r, extra = {}) {
    const g = grp(); g.position.set(x, 0, z);
    const pad = Object.assign({ type, g, x, z, bx: x, r, top: 0.12, friends: [], pet: null, item: null, sinkT: 0, sinking: false, gone: false, dy: 0, vy: 0, ph: Math.random() * 6 }, extra);
    if (type === 'stone') {
      const s = add(cyl(r, r * 1.12, 0.5, 18), Math.random() < 0.5 ? stoneM : stone2M, 0, -0.13, 0, g); s.scale.set(1, 1, 0.9 + Math.random() * 0.2); s.rotation.y = Math.random() * 3;
      if (Math.random() < 0.6) add(cyl(r * 0.35, r * 0.38, 0.04, 8), mossM, (Math.random() - 0.5) * r * 0.8, 0.13, (Math.random() - 0.5) * r * 0.8, g, false);
    } else if (type === 'lily') {
      pad.top = 0.04;
      const l = add(new T.CylinderGeometry(r, r, 0.08, 26, 1, false, 0.35, Math.PI * 2 - 0.7), lilyM, 0, 0, 0, g); l.rotation.y = Math.random() * 6;
      add(cyl(r * 0.55, r * 0.55, 0.01, 18), lily2M, 0, 0.045, 0, g, false);
      const fl = grp(g); fl.position.set(r * 0.55, 0.05, -r * 0.3); for (let k = 0; k < 5; k++) { const pt = add(new T.ConeGeometry(0.07, 0.2, 4), pinkM, Math.cos(k * 1.256) * 0.07, 0.08, Math.sin(k * 1.256) * 0.07, fl, false); pt.rotation.z = Math.cos(k * 1.256) * -0.6; pt.rotation.x = Math.sin(k * 1.256) * 0.6; } add(sph(0.05, 6), C.yellow, 0, 0.1, 0, fl, false);
    } else if (type === 'duck') {
      pad.top = 0.42;
      const b = grp(g); pad.body = b;
      add(sph(r, 16), C.white, 0, 0.05, 0, b).scale.set(1.25, 0.45, 1);
      add(sph(r * 0.42, 12), C.white, r * 1.05, 0.55, 0, b); add(box(r * 0.42, r * 0.12, r * 0.28), C.beak, r * 1.5, 0.5, 0, b);
      [-1, 1].forEach((sd) => add(sph(0.05, 6), C.dark, r * 1.3, 0.66, sd * r * 0.2, b, false));
      add(new T.ConeGeometry(r * 0.3, r * 0.5, 4), C.white, -r * 1.25, 0.3, 0, b).rotation.z = 1.2;
      pad.babies = [0, 1, 2].map((k) => { const d = duck(); d.scale.setScalar(0.55); scene.add(d); return d; });
      pad.amp = 0.8 + Math.random() * 0.5; pad.w = 0.7 + Math.random() * 0.4;
    } else if (type === 'home') {
      pad.top = 0.2; const base = grp(g); base.position.set(0, 0, 0.6); islandBase(base, 3.2);
      house(base, -1.9, 1.3, 0.3, C.navy); house(base, 1.9, 1.4, -0.3, C.coral);
      tree(base, -2.6, -0.4, 0.9); tree(base, 2.7, -0.2, 1, C.tree2); tree(base, 0.2, 2.5, 0.9, C.tree2);
      const mail = grp(base); mail.position.set(-0.9, 0, 1.8); add(cyl(0.04, 0.04, 0.6, 6), C.dark, 0, 0.3, 0, mail); add(box(0.3, 0.22, 0.2), C.red, 0, 0.66, 0, mail);
    } else if (type === 'school') {
      pad.top = 0.2; const base = grp(g); base.position.set(-0.9, 0, -0.9); islandBase(base, 3.1);
      const sm = schoolModel(base, extra.grade, extra.grade); sm.scale.setScalar(0.62); sm.position.set(-0.9, 0.2, -0.9); sm.rotation.y = 0.45; pad.school = sm;
      tree(base, 1.9, -1.4, 0.8, C.tree2); tree(base, -2.6, 1.0, 0.85);
      const yard = add(new T.CircleGeometry(r, 36), new T.MeshLambertMaterial({ color: '#ffd45c', transparent: true, opacity: 0.55 }), 0, 0.21, 0, g, false); yard.rotation.x = -Math.PI / 2; yard.castShadow = false;
      const bull = add(new T.RingGeometry(r * 0.22, r * 0.3, 32), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }), 0, 0.22, 0, g, false); bull.rotation.x = -Math.PI / 2; bull.castShadow = false;
      const sign = grp(g); sign.position.set(r + 0.3, 0.2, 0.2); add(cyl(0.04, 0.04, 1.1, 6), C.dark, 0, 0.55, 0, sign);
      const txt = extra.grade < 6 ? `${extra.grade + 1}학년 교실` : '보너스 섬';
      const pl = new T.Mesh(new T.PlaneGeometry(1.1, 0.36), label(txt, 1.1, 0.36, '#ffd45c', '#1b3a8c', 0.56)); pl.position.set(0, 1.15, 0.03); sign.add(pl);
    }
    if (type !== 'home' && type !== 'school') { const sh = add(new T.RingGeometry(r * 1.02, r * 1.2, 28), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }), 0, -0.27, 0, g, false); sh.rotation.x = -Math.PI / 2; sh.castShadow = false; pad.foam = sh; }
    pads.push(pad); return pad;
  }
  function padTop(p) { return p.top + p.dy; }
  // 다음 칸 표시
  const aim = add(new T.RingGeometry(0.86, 1, 40), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }), 0, 0, 0, scene, false); aim.rotation.x = -Math.PI / 2; aim.castShadow = false;
  const dot = add(new T.CircleGeometry(0.12, 16), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }), 0, 0, 0, scene, false); dot.rotation.x = -Math.PI / 2; dot.castShadow = false;

  // ── 주변 꾸밈: 작은 섬, 돛단배, 오리 가족, 새 ──────────────────────
  const decor = [];
  function addDecor(x, z) {
    const r = Math.random(), g = grp(); g.position.set(x, 0, z); const d = { g, x, z, kind: 'isle', ph: Math.random() * 6 };
    if (r < 0.45) { const s = 0.8 + Math.random() * 0.9; islandBase(g, s, 0.15); tree(g, 0, 0, 0.7 + Math.random() * 0.4, Math.random() < 0.5 ? C.tree : C.tree2); if (s > 1.2) tree(g, s * 0.5, s * 0.3, 0.6); if (Math.random() < 0.4) { const c = cat(); c.position.set(-s * 0.4, 0.2, s * 0.3); g.add(c); d.anim = c; } }
    else if (r < 0.7) { d.kind = 'boat'; add(box(1.2, 0.3, 0.5), C.coral, 0, -0.1, 0, g); add(cyl(0.03, 0.03, 1.4, 6), C.dark, 0, 0.6, 0, g); const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(0, 1.1); s.lineTo(0.7, 0); s.lineTo(0, 0); add(new T.ShapeGeometry(s), C.white, 0.03, 0.1, 0, g).material = new T.MeshLambertMaterial({ color: '#ffffff', side: T.DoubleSide }); g.rotation.y = Math.random() * 6; }
    else if (r < 0.88) { d.kind = 'ducks'; [0, 1, 2, 3].forEach((k) => { const dk = duck(); dk.scale.setScalar(k ? 0.5 : 0.9); dk.position.set(-k * 0.6, -0.22, 0); g.add(dk); }); g.rotation.y = Math.random() < 0.5 ? 0 : Math.PI; }
    else { d.kind = 'rock'; add(new T.DodecahedronGeometry(0.5, 0), stone2M, 0, -0.1, 0, g); add(new T.DodecahedronGeometry(0.3, 0), stoneM, 0.5, -0.15, 0.2, g); const gl = new T.Group(); const b = sph(0.12, 8); add(b, C.white, 0, 0.32, 0, gl).scale.set(1.4, 1, 1); add(box(0.08, 0.03, 0.05), C.beak, 0.16, 0.36, 0, gl); g.add(gl); }
    decor.push(d);
  }
  const birds = [];
  for (let i = 0; i < 4; i++) { const b = grp(); const body = add(sph(0.12, 8), C.white, 0, 0, 0, b); body.scale.set(1.6, 0.8, 0.9); const wings = [-1, 1].map((sd) => { const p = grp(b); add(box(0.24, 0.02, 0.36), C.white, 0, 0, sd * 0.18, p); return p; }); birds.push({ b, wings, ph: i * 1.7, r: 4 + i }); }

  // ── 상태 ───────────────────────────────────────────────────────
  const st = {
    mode: 'title', score: 0, best: 0, combo: 0, maxCombo: 0, jumps: 0, perfects: 0, grade: 0, fever: 0, kidsIn: 0, legFriends: 0, legQuota: 0,
    pi: 0, legPos: 0, legLen: 6, charge: 0, held: false, holdT: 0, shake: 0, kick: 0, gen: 0, endReason: '', grad: false, padsMade: 0,
  };
  const P = { o: null, pad: null, ox: 0, oz: 0, fly: null, fall: null, sq: 1, face: -Math.PI / 2 };
  const followers = []; // {o,type,pad,ox,oz,fly,wait}

  function kidScale() { return 1.05 + Math.min(6, st.grade) * 0.07; }
  function makePlayer() { if (P.o) scene.remove(P.o); P.o = kid('#ffd45c', C.navy, false); scene.add(P.o); P.o.scale.setScalar(kidScale()); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  const lerp = (a, b, k) => a + (b - a) * k;

  // ── 길 만들기 ──────────────────────────────────────────────────
  const G = { grade: 0, legPos: 0, legLen: 6, legLeft: 0, itemAt: 0, petAt: -1 }; // 앞쪽 길을 미리 만들 때 쓰는 값
  function legSetup() {
    G.legPos = 0;
    G.legLen = G.grade >= 6 ? 7 + Math.min(2, Math.floor((G.grade - 6) / 2)) : 6 + Math.floor(G.grade / 2);
    G.legLeft = G.grade < 6 ? school.grades[G.grade] : 0; G.itemAt = 2 + Math.floor(Math.random() * Math.max(1, G.legLen - 3)); G.petAt = Math.random() < 0.45 ? 1 + Math.floor(Math.random() * (G.legLen - 1)) : -1;
  }
  function genNext() {
    const L = pads[pads.length - 1];
    const k = Math.min(1, st.padsMade / 70);
    G.legPos++;
    const isSchool = G.legPos > G.legLen;
    let type = 'stone', r;
    if (isSchool) { type = 'school'; r = 1.25; }
    else {
      const u = Math.random(), pl = st.padsMade > 4 ? 0.14 + 0.18 * k : 0, pd = st.padsMade > 12 && L.type !== 'duck' ? 0.1 + 0.1 * k : 0;
      if (u < pl) type = 'lily'; else if (u < pl + pd) type = 'duck';
      r = type === 'duck' ? 0.72 : type === 'lily' ? lerp(0.85, 0.6, k) * rnd(0.9, 1.1) : lerp(0.95, 0.58, k) * rnd(0.85, 1.15);
    }
    const lr = L.type === 'school' || L.type === 'home' ? 1.6 : L.r * (L.type === 'duck' ? 1.25 : 1);
    let h = -Math.PI / 2 + rnd(-0.7, 0.7) - (L.bx || L.x) * 0.07;
    if (L.type === 'school') h = -Math.PI / 2 + rnd(0.25, 0.65);
    const gap = lerp(0.9, 1.9, k) * rnd(0.75, 1.3) + (isSchool ? 0.6 : 0);
    const D = Math.min(5.4, lr + r * (type === 'duck' ? 1.25 : 1) + gap);
    const x = (L.bx !== undefined ? L.bx : L.x) + Math.cos(h) * D, z = L.z + Math.sin(h) * D;
    const pad = makePad(type, x, z, r, { grade: G.grade });
    pad.idx = pads.length - 1; st.padsMade++;
    if (st.mode !== 'title' && st.padsMade > 5) { pad.dy = 2.2 + Math.random() * 0.6; pad.vy = 0; }
    if (type !== 'school') {
      const left = G.legLen - G.legPos + 1;
      const n = Math.min(3, Math.ceil(G.legLeft / left));
      for (let i = 0; i < n; i++) { const f = kid(SHIRTS[(st.padsMade + i) % SHIRTS.length], [C.yellow, C.coral, C.blue][i % 3], (st.padsMade + i) % 2 === 0); f.scale.setScalar(1.05); scene.add(f); pad.friends.push({ o: f, type: 'kid', a: i * 2.1 + 0.6 }); }
      G.legLeft -= n;
      if (G.legPos === G.petAt && !n) { const t = ['dog', 'cat', 'rabbit', 'duck'][Math.floor(Math.random() * 4)]; const o = ANIMAL_MAKE[t](); o.scale.multiplyScalar(1.3); scene.add(o); pad.pet = { o, type: t }; }
      if (G.legPos === G.itemAt) { const m = featModel(school.item); m.scale.setScalar(0.55); scene.add(m); pad.item = m; }
    } else { G.grade++; legSetup(); }
    if (Math.random() < 0.55) addDecor(x + (Math.random() < 0.5 ? -1 : 1) * rnd(6.5, 11), z + rnd(-2, 2));
    return pad;
  }
  function ensureAhead() { while (pads.length - 1 < st.pi + 4) genNext(); }

  // ── 판 준비 ────────────────────────────────────────────────────
  function clearWorld() {
    pads.forEach(removePad); pads.length = 0;
    decor.forEach((d) => scene.remove(d.g)); decor.length = 0;
    followers.forEach((f) => scene.remove(f.o)); followers.length = 0;
  }
  function removePad(p) { if (p.gone) return; p.gone = true; scene.remove(p.g); p.friends.forEach((f) => scene.remove(f.o)); if (p.pet) scene.remove(p.pet.o); if (p.item) scene.remove(p.item); if (p.babies) p.babies.forEach((b) => scene.remove(b)); }
  function setupWorld() {
    clearWorld(); st.padsMade = 0; G.grade = 0; st.legFriends = 0; st.legQuota = school.grades[0];
    const home = makePad('home', 0, 0, 1.6); home.idx = 0;
    legSetup(); st.pi = 0; ensureAhead();
    makePlayer(); P.pad = home; P.ox = 0; P.oz = 0.2; P.fly = null; P.fall = null; P.face = -Math.PI / 2;
    const d = dog(); d.scale.multiplyScalar(1.25); scene.add(d); followers.push({ o: d, type: 'dog', pad: home, ox: -0.8, oz: 0.7, fly: null, buddy: true });
    for (let i = 0; i < 6; i++) addDecor((i % 2 ? 1 : -1) * rnd(6, 11), rnd(-4, 6) - i * 3);
  }

  // ── 점프 ───────────────────────────────────────────────────────
  function padPos(p) { return { x: p.x, z: p.z }; }
  function startCharge() { if (st.mode !== 'ready') return; st.mode = 'charge'; st.charge = 0; st.held = true; chargeSnd(true); }
  function release() {
    if (st.mode !== 'charge') return;
    chargeSnd(false);
    const c = st.charge, from = P.pad, to = pads[st.pi + 1];
    const sx = from.x + P.ox, sz = from.z + P.oz;
    const dist = 0.5 + c * 6.3, dur = 0.36 + dist * 0.035;
    let tx = to.x; if (to.type === 'duck') tx = to.bx + Math.sin((clock + dur) * to.w + to.ph) * to.amp;
    let dx = tx - sx, dz = to.z - sz; const dd = Math.hypot(dx, dz) || 1; dx /= dd; dz /= dd;
    const ex = sx + dx * dist, ez = sz + dz * dist;
    P.fly = { sx, sz, sy: padTop(from), ex, ez, t: 0, dur, hgt: 0.9 + dist * 0.24, flip: st.combo >= 2, to, dist, dirx: dx, dirz: dz };
    P.face = Math.atan2(dz, dx);
    from.vy = 3.2; // 디딤돌 튕김
    st.mode = 'fly'; st.jumps++; sfx('jump', c); $('hint').style.opacity = 0;
  }
  function landResult(f) {
    const to = f.to, from = P.pad;
    const dTo = Math.hypot(f.ex - to.x, f.ez - to.z), rTo = to.r * (to.type === 'duck' ? 1.25 : 1) + 0.08;
    if (!to.gone && !to.sinking && dTo <= rTo) return { pad: to, d: dTo, r: rTo };
    const dFr = Math.hypot(f.ex - from.x, f.ez - from.z), rFr = (from.type === 'home' ? 3.0 : from.type === 'school' ? 2.2 : from.r * (from.type === 'duck' ? 1.25 : 1)) + 0.05;
    if (!from.sinking && dFr <= rFr) return { pad: from, d: dFr, r: rFr, same: true };
    // 학교 섬은 운동장 밖 섬 위도 착지로 쳐 줌
    if (to.type === 'school' && Math.hypot(f.ex - (to.x - 0.9), f.ez - (to.z - 0.9)) <= 3.0) return { pad: to, d: dTo, r: rTo, edge: true };
    return null;
  }
  function land() {
    const f = P.fly; P.fly = null;
    const res = landResult(f);
    if (!res) { const along = (f.to.x - f.ex) * f.dirx + (f.to.z - f.ez) * f.dirz; fall(along > 0 ? 'short' : 'long', f.ex, f.ez); return; }
    const pad = res.pad; P.pad = pad; P.ox = f.ex - pad.x; P.oz = f.ez - pad.z;
    pad.vy = -2.6; P.sq = 0.6; st.shake = 0.06;
    if (res.same) { st.combo = 0; sfx('land', true); floatText('제자리!', f.ex, 1.4, f.ez, 'bad'); st.mode = 'ready'; updHud(); return; }
    st.pi = pads.indexOf(pad);
    const perfect = !res.edge && res.d <= Math.max(0.2, (pad.type === 'school' ? 1.25 : pad.r) * 0.3);
    let pts;
    if (perfect) { st.combo++; st.perfects++; st.maxCombo = Math.max(st.maxCombo, st.combo); pts = 2 * st.combo; P.ox *= 0.3; P.oz *= 0.3;
      sfx('perfect', st.combo); vib(18); st.kick = Math.min(3, 1 + st.combo * 0.4); ripple(pad.x, pad.z, padTop(pad) + 0.02, 1.4, '#ffd45c'); ripple(pad.x, pad.z, -0.26, 2);
      floatText(st.combo > 1 ? `딱! ×${st.combo}` : '딱!', pad.x, 1.9, pad.z, 'big', 1); burst(pad.x, padTop(pad) + 0.1, pad.z, ['#ffd45c', '#ffffff', '#ffc933'], 8 + Math.min(10, st.combo * 2), 2.2, 3.2);
      if (st.combo === 5 || st.combo === 10 || st.combo === 15) { flashScreen(0.35); toast(st.combo === 5 ? '딱딱딱딱딱! 다섯 번 연속' : st.combo + '번 연속 딱!', '이제 한 번 뛸 때마다 ' + (2 * (st.combo + 1)) + '점 이상이에요', 2.2); }
    } else { st.combo = 0; pts = 1; sfx('land'); vib(8); ripple(pad.x, pad.z, -0.26, 1);
      if (res.d > res.r * 0.78 && !res.edge) { floatText('아슬아슬!', f.ex, 1.6, f.ez, 'bad'); sfx('near'); P.wob = 0.6; } }
    if (st.fever > 0) { pts *= 2; st.fever--; if (st.fever <= 0) $('fever').classList.remove('on'); else $('fever').innerHTML = `${ITEM[school.item].name} 타임 · 점수 2배 <b>${st.fever}</b>번 남음`; }
    st.score += pts; floatText('+' + pts, f.ex + 0.5, 1.1, f.ez, st.fever > 0 ? 'gold' : '');
    // 친구·동물·아이템
    pad.friends.forEach((fr, i) => { followers.push({ o: fr.o, type: 'kid', pad, ox: Math.cos(fr.a) * 0.5, oz: Math.sin(fr.a) * 0.5, fly: null, wait: 0 }); st.legFriends++; st.kidsAll = (st.kidsAll || 0) + 1; burst(pad.x + Math.cos(fr.a) * 0.5, 0.8, pad.z + Math.sin(fr.a) * 0.5, ['#7fb2ff', '#ffffff'], 6, 1.2, 2.5); setTimeout(() => sfx('friend', st.legFriends + i), i * 90); });
    if (pad.friends.length) { floatText(`친구 +${pad.friends.length}`, pad.x - 0.8, 2.7, pad.z, '', 1.1); }
    pad.friends = [];
    if (pad.pet) { const pt = pad.pet; followers.push({ o: pt.o, type: pt.type, pad, ox: 0.5, oz: -0.4, fly: null, wait: 0 }); sfx(pt.type); st.score += 5; floatText(`${ANIMAL_NAME[pt.type]} 친구 +5`, pad.x, 2.2, pad.z, 'gold'); st.pets = (st.pets || 0) + 1; pad.pet = null; }
    if (pad.item) { scene.remove(pad.item); pad.item = null; eatItem(pad); }
    if (pad.type === 'lily') pad.sinkT = 0.0001;
    // 따라오기
    followers.forEach((fl, i) => { if (fl.pad === pad || fl.toSchool) return; const a = (i + 1) * 2.4, rr = pad.type === 'school' ? 1.0 + (i % 3) * 0.3 : Math.min(pad.r * 0.75, 0.35 + 0.12 * (i % 4));
      fl.next = { pad, ox: Math.cos(a) * rr, oz: Math.sin(a) * rr }; fl.wait = 0.12 + i * 0.07; });
    if (pad.type === 'school') arrive(pad);
    st.mode = 'ready'; updHud(); ensureAhead(); cleanupBehind();
  }
  function eatItem(pad) {
    const it = ITEM[school.item]; st.fever = 6; st.items = (st.items || 0) + 1;
    $('fever').innerHTML = `${it.name} 타임 · 점수 2배 <b>6</b>번 남음`; $('fever').classList.add('on');
    sfx('item'); flashScreen(0.5); vib([20, 30, 20]); burst(pad.x, 1, pad.z, ['#ffc933', '#ffffff', '#ffd45c'], 24, 3, 4);
    toast(school.fact, '학교 소개글: ' + school.evidence, 4.2);
  }
  function arrive(pad) {
    const g = st.grade;
    if (g < 6) {
      const need = school.grades[g], got = st.legFriends;
      const bonus = 30 + got * 10 + (need > 0 && got >= need ? 50 : 0);
      st.score += bonus; st.kidsIn += got;
      sfx('bell'); setTimeout(() => sfx('grow'), 300);
      const w = pad.school.userData.wins[g]; w.material.emissiveIntensity = 1;
      burst(pad.x - 1.4, 1.6, pad.z - 1.4, ['#ffd45c', '#ffffff', '#ff8a65', '#7fb2ff'], 22, 3, 4);
      floatText(`${g + 1}학년 교실 +${bonus}`, pad.x, 2.6, pad.z, 'big', 1.4);
      const real = need ? `${school.short} ${g + 1}학년은 실제로 ${need}명이에요` : `${school.short}는 올해 ${g + 1}학년이 없어요. 작은학교엔 이런 해도 있어요`;
      toast(need && got >= need ? `${g + 1}학년 반 친구 모두 함께 등교!` : `${g + 1}학년 교실 도착!`, real + ' (2026 학교알리미)', 3.4);
      st.grade++;
      if (st.grade === 6) { st.grad = true; st.score += 300; setTimeout(() => { sfx('fanfare'); flashScreen(0.6); toast('졸업 축하해요! +300', `${school.name} 전교생 ${school.students}명의 6년을 다 뛰었어요. 이제부터 보너스 섬!`, 4); burst(pad.x, 2, pad.z, ['#ffd45c', '#ffffff', '#ff8a65', '#7fb2ff', '#6cc28c'], 40, 4, 6); }, 900); }
      P.o.scale.setScalar(kidScale());
    } else { st.score += 100; sfx('bell'); floatText('보너스 섬 +100', pad.x, 2.4, pad.z, 'big', 1.2); st.grade++; }
    // 같이 온 친구들은 학교로 쏙
    followers.forEach((fl) => { if (fl.type === 'kid') { fl.toSchool = { t: 0, x: pad.x - 1.4, z: pad.z - 1.0 }; fl.wait = 0.3 + Math.random() * 0.4; } });
    st.legFriends = 0; st.legQuota = st.grade < 6 ? school.grades[st.grade] : 0;
  }
  function fall(why, x, z) {
    st.mode = 'fall'; st.endReason = why; P.fall = { x, z, t: 0 }; sfx('splash'); vib(60); st.shake = 0.25; ripple(x, z, -0.26, 2.2); ripple(x, z, -0.26, 1.2);
    burst(x, -0.1, z, ['#ffffff', '#9fc0ef'], 16, 1.8, 4);
    setTimeout(() => { if (st.mode === 'fall') endGame(); }, 1400);
  }
  function cleanupBehind() {
    for (let i = 0; i < st.pi - 3; i++) { const p = pads[i]; if (!p.gone && !followers.some((f) => f.pad === p)) removePad(p); }
    for (let i = decor.length - 1; i >= 0; i--) { const d = decor[i]; if (d.z > pads[st.pi].z + 16) { scene.remove(d.g); decor.splice(i, 1); } }
  }

  // ── 화면 글자 ──────────────────────────────────────────────────
  const fxEl = $('fx'), floats = [];
  function floatText(text, x, y, z, cls, life = 0.9) { const el = document.createElement('div'); el.className = 'ft ' + (cls || ''); el.textContent = text; fxEl.appendChild(el); floats.push({ el, p: new T.Vector3(x, y, z), t: 0, life }); }
  const parts = [], partGeo = box(0.12, 0.12, 0.12);
  for (let i = 0; i < 140; i++) { const m = new T.Mesh(partGeo, C.yellow); m.visible = false; scene.add(m); parts.push({ m, v: new T.Vector3(), t: 0, life: 0 }); }
  let partI = 0;
  function burst(x, y, z, colors, n = 10, sp = 3, up = 3) { for (let k = 0; k < n; k++) { const p = parts[partI++ % parts.length]; p.m.material = M(colors[k % colors.length]); p.m.position.set(x, y, z); p.m.visible = true; p.m.scale.setScalar(0.6 + Math.random() * 0.8);
    const a = Math.random() * Math.PI * 2, s = sp * (0.4 + Math.random()); p.v.set(Math.cos(a) * s, up * (0.6 + Math.random()), Math.sin(a) * s); p.t = 0; p.life = 0.6 + Math.random() * 0.5; } }
  const flash = $('flash');
  function flashScreen(op = 0.5) { flash.style.transition = 'none'; flash.style.opacity = op; requestAnimationFrame(() => { flash.style.transition = 'opacity .35s'; flash.style.opacity = 0; }); }
  let toastTimer = 0;
  function toast(title, sub, secs = 3.2) { const el = $('toast'); el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub || ''; el.querySelector('span').style.display = sub ? 'block' : 'none'; el.classList.add('on'); toastTimer = secs; }

  // ── HUD ────────────────────────────────────────────────────────
  function buildGrades() { $('grades').innerHTML = school.grades.map((n, i) => `<span title="${i + 1}학년 ${n}명"><i></i><em>${i + 1}</em></span>`).join(''); }
  function updHud() {
    $('score').textContent = st.score.toLocaleString('ko-KR');
    [...$('grades').children].forEach((el, i) => { el.classList.toggle('full', i < st.grade); el.classList.toggle('cur', i === st.grade); });
    const g = st.grade;
    $('leg').innerHTML = g < 6 ? `${g + 1}학년 가는 길 · 친구 <b>${st.legFriends}</b>/${st.legQuota}` : `졸업! 보너스 섬 <b>${g - 5}</b>`;
    $('combo').textContent = st.combo > 1 ? `연속 딱 ${st.combo}` : ''; $('combo').classList.toggle('on', st.combo > 1);
  }

  // ── 판 시작·끝 ──────────────────────────────────────────────────
  function loadSchool(s) {
    school = s; buildGrades();
    try { st.best = +(localStorage.getItem('ieum-hop-best-' + school.slug) || 0); } catch (e) { st.best = 0; }
    const it = ITEM[school.item];
    $('sKicker').textContent = s === SCH[todayIdx] ? '오늘의 등굣길' : '다른 학교';
    $('sName').textContent = school.name;
    $('sMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · 학년별 ${school.grades.join('·')}명`;
    $('sDot').textContent = it.name.slice(0, 2);
    $('sFeat').innerHTML = ''; $('sFeat').append(document.createTextNode(`길 위의 특색 아이템: ${it.name}`), Object.assign(document.createElement('div'), { textContent: `밟으면 다음 6번 점수 2배, 그리고 ${school.short} 이야기 한 줄`, style: 'font-weight:500;color:#4a5578;font-size:13px' }));
    if (st.mode === 'title') setupWorld();
  }
  function titleMode() { st.mode = 'title'; setupWorld(); $('hud').classList.remove('on'); $('end').classList.remove('on'); $('start').classList.add('on'); }
  function startGame() {
    audioInit(); musicStart();
    Object.assign(st, { score: 0, combo: 0, maxCombo: 0, jumps: 0, perfects: 0, grade: 0, fever: 0, kidsIn: 0, kidsAll: 0, pets: 0, items: 0, grad: false, endReason: '' });
    setupWorld(); document.body.classList.remove('ending');
    $('start').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on'); $('fever').classList.remove('on'); $('toast').classList.remove('on');
    $('best').textContent = `최고 ${st.best.toLocaleString('ko-KR')}`; $('hint').style.opacity = 1;
    updHud(); st.mode = 'ready'; ignoreUntil = performance.now() + 250;
  }
  // 이번 주 순위: 모든 게임 공용 (public/games/board.js, 서버 /api/game)
  const board = window.IeumBoard ? window.IeumBoard.mount($('board'), { game: 'hop' }) : null;
  function endGame() {
    st.mode = 'end'; chargeSnd(false); document.body.classList.add('ending'); $('hud').classList.remove('on'); $('toast').classList.remove('on'); toastTimer = 0; $('fever').classList.remove('on');
    const newBest = st.score > st.best; if (newBest) { st.best = st.score; try { localStorage.setItem('ieum-hop-best-' + school.slug, st.score); } catch (e) {} }
    $('eReason').textContent = st.endReason === 'short' ? '풍덩! 조금만 더 길게 눌러 봐요' : st.endReason === 'long' ? '풍덩! 살짝 덜 눌러도 돼요' : '풍덩! 연잎이 가라앉았어요';
    $('eScore').textContent = st.score.toLocaleString('ko-KR') + '점';
    $('eBest').textContent = newBest && st.score > 0 ? '새 최고 기록이에요!' : `이 학교 최고 기록 ${st.best.toLocaleString('ko-KR')}점`;
    $('eJumps').textContent = st.jumps; $('eCombo').textContent = st.maxCombo; $('eGrade').textContent = st.grade >= 6 ? '졸업' : `${st.grade + 1}학년`;
    $('cName').textContent = school.name; $('cMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · ${school.classes}학급 · 선생님 ${school.teachers}명`;
    $('cTitle').textContent = school.title; $('cFirst').textContent = school.first; $('cEv').textContent = school.evidence;
    $('cTags').innerHTML = ''; school.tags.forEach((t) => $('cTags').append(Object.assign(document.createElement('span'), { textContent: t })));
    $('cPol').innerHTML = ''; school.pols.forEach((t) => $('cPol').append(Object.assign(document.createElement('span'), { textContent: t })));
    $('cPolL').style.display = school.pols.length ? '' : 'none'; $('cPol').style.display = school.pols.length ? '' : 'none';
    $('cLink').href = SITE + encodeURIComponent(school.slug); $('copied').textContent = '';
    if (board) board.show(st.score, school);
    setTimeout(() => { $('end').classList.add('on'); $('end').scrollTop = 0; }, 150);
  }
  $('go').addEventListener('click', startGame);
  $('again').addEventListener('click', startGame);
  $('share').addEventListener('click', async () => {
    const text = `오늘의 작은학교 등굣길은 ${school.name}(${school.sido} ${school.sg})!\n폴짝 ${st.jumps}번, 연속 딱 ${st.maxCombo}번, ${st.grade >= 6 ? '졸업까지' : (st.grade + 1) + '학년까지'} 가서 ${st.score.toLocaleString('ko-KR')}점.\n${school.fact}`;
    const url = 'https://www.작은학교.kr/games/hop';
    if (navigator.share) { try { await navigator.share({ title: '작은학교 폴짝 등굣길', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + url); $('copied').textContent = '복사했어요. 카톡에 붙여 넣어 보세요.'; }
    catch (e) { $('copied').textContent = '복사가 안 되는 브라우저예요.'; }
  });
  { const sel = $('pickSchool'); const ORD = ['서울', '전남', '광주', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'], grp = {};
    SCH.forEach((s, i) => { const k = s.sido === '전남' || s.sido === '광주' ? '전남광주' : s.sido; (grp[k] = grp[k] || []).push(i); });
    const opt = (i) => { const s = SCH[i]; return `<option value="${i}"${i === todayIdx ? ' selected' : ''}>${i === todayIdx ? '오늘: ' : ''}${s.short} (${s.sg}, ${ITEM[s.item].name})</option>`; };
    sel.innerHTML = ORD.filter((k, j) => k !== '광주').map((k) => (k === '전남' ? '전남광주' : k)).filter((k) => grp[k]).map((k) => `<optgroup label="${k} ${grp[k].length}곳">${grp[k].map(opt).join('')}</optgroup>`).join('');
    sel.addEventListener('change', () => { loadSchool(SCH[+sel.value]); }); }
  let paused = false;
  $('resume').addEventListener('click', () => { $('pause').classList.remove('on'); paused = false; last = performance.now(); audioInit(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && ['ready', 'charge', 'fly'].includes(st.mode)) { if (st.mode === 'charge') { st.mode = 'ready'; chargeSnd(false); } paused = true; $('pause').classList.add('on'); } });

  // ── 입력: 아무 데나 꾹 → 떼면 폴짝 ───────────────────────────────
  let ignoreUntil = 0;
  const inGame = (e) => !e.target.closest || !e.target.closest('.sheet,.icon,.pause');
  window.addEventListener('pointerdown', (e) => { if (!inGame(e) || performance.now() < ignoreUntil) return; audioInit(); startCharge(); });
  window.addEventListener('pointerup', () => release());
  window.addEventListener('pointercancel', () => release());
  window.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { if (st.mode === 'ready') { e.preventDefault(); audioInit(); startCharge(); } else if (st.mode === 'charge') e.preventDefault(); } });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'Enter') release(); });
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  // ── 매 프레임 ──────────────────────────────────────────────────
  const camPos = new T.Vector3(0, 12, 12), camLook = new T.Vector3(0, 0, -2), vTmp = new T.Vector3();
  let clock = 0;
  const camOpt = { off: null }; // 홍보 영상 촬영용 카메라 위치(평소엔 비움)
  function animFigure(o, t, moving) { const ud = o.userData; if (ud.legs) { const s = moving ? Math.sin(t * 16) * 0.7 : 0; ud.legs[0].rotation.z = s; ud.legs[1].rotation.z = -s; } if (ud.tail) ud.tail.rotation.x = Math.sin(t * 18) * 0.6; }
  function update(dt) {
    clock += dt;
    const ingame = ['ready', 'charge', 'fly', 'fall'].includes(st.mode);
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('on'); }
    // 패드 움직임
    pads.forEach((p) => {
      if (p.gone) return;
      if (p.type === 'duck') { p.x = p.bx + Math.sin(clock * p.w + p.ph) * p.amp; p.g.position.x = p.x; const vx = Math.cos(clock * p.w + p.ph); p.body.rotation.y = vx > 0 ? 0 : Math.PI; p.body.position.y = Math.sin(clock * 3 + p.ph) * 0.03;
        p.babies.forEach((b, k) => { const tt = clock * p.w + p.ph - (k + 1) * 0.35; b.position.set(p.bx + Math.sin(tt) * p.amp, -0.2, p.z + 0.15 * (k % 2 ? 1 : -1)); b.rotation.y = Math.cos(tt) > 0 ? 0 : Math.PI; }); }
      // 스프링
      p.vy += (-p.dy * 90 - p.vy * 10) * dt; p.dy += p.vy * dt;
      if (st.mode === 'charge' && P.pad === p) p.dy = Math.max(p.dy - dt * 0.4, -0.12 * st.charge) ;
      if (p.type === 'lily' && p.sinkT > 0) { p.sinkT += dt; const life = lerp(2.0, 1.25, Math.min(1, st.padsMade / 70)); const k = p.sinkT / life;
        if (k > 0.45) { p.g.rotation.z = Math.sin(clock * 30) * 0.05 * k; if (Math.random() < dt * 6) ripple(p.x + rnd(-0.4, 0.4), p.z + rnd(-0.4, 0.4), -0.26, 0.5); }
        if (k > 0.45 && !p.warned && P.pad === p) { p.warned = true; sfx('wobble'); floatText('가라앉아요!', p.x, 1.6, p.z, 'bad'); }
        if (k >= 1 && !p.sinking) { p.sinking = true; if (P.pad === p && st.mode !== 'fly' && st.mode !== 'fall') { chargeSnd(false); fall('sink', p.x + P.ox, p.z + P.oz); } } }
      if (p.sinking) { p.dy -= dt * 0.6; if (p.dy < -0.8) removePad(p); }
      if (p.type !== 'duck') p.g.position.y = p.dy; else p.g.position.y = p.dy;
      if (p.foam) { p.foam.position.y = -0.27 - p.dy; p.foam.scale.setScalar(1 + Math.sin(clock * 2 + p.ph) * 0.05); }
      p.friends.forEach((f, i) => { f.o.position.set(p.x + Math.cos(f.a) * Math.min(0.5, p.r * 0.6), padTop(p) + Math.abs(Math.sin(clock * 6 + i)) * 0.15, p.z + Math.sin(f.a) * Math.min(0.5, p.r * 0.6)); f.o.rotation.y = -Math.PI / 2 + 0.3 * (i % 2 ? 1 : -1); const ud = f.o.userData; if (ud.arms) ud.arms[1].rotation.x = -2.6 + Math.sin(clock * 10 + i) * 0.5; });
      if (p.pet) { p.pet.o.position.set(p.x + 0.1, padTop(p) + Math.abs(Math.sin(clock * 5)) * 0.1, p.z); p.pet.o.rotation.y = -Math.PI / 2; animFigure(p.pet.o, clock, false); }
      if (p.item) { p.item.position.set(p.x, padTop(p) + 0.35 + Math.sin(clock * 4) * 0.12, p.z); p.item.rotation.y += dt * 2.2; if (Math.random() < dt * 6) burst(p.x + rnd(-0.4, 0.4), 0.5, p.z + rnd(-0.4, 0.4), ['#ffc933', '#ffffff'], 1, 0.3, 2); }
      if (p.school) { p.school.userData.flag.rotation.y = Math.sin(clock * 2.4) * 0.25; }
    });
    // 모으기
    if (st.mode === 'charge') { st.charge = Math.min(1, st.charge + dt / 0.95); chargePitch(st.charge); P.sq = 1 - 0.38 * st.charge; }
    else if (st.mode !== 'fly') P.sq += (1 - P.sq) * Math.min(1, dt * 14);
    // 플레이어
    if (P.o) {
      const s = kidScale(); let x, y, z;
      if (P.fly) { const f = P.fly; f.t += dt / f.dur; const k = Math.min(1, f.t); x = lerp(f.sx, f.ex, k); z = lerp(f.sz, f.ez, k); const ty = f.to.gone ? 0 : padTop(f.to); y = lerp(f.sy, ty, k) + Math.sin(k * Math.PI) * f.hgt;
        P.o.rotation.z = f.flip ? -k * Math.PI * 2 : 0; P.sq = 1 + Math.sin(k * Math.PI) * 0.15; if (k >= 1) { P.o.rotation.z = 0; P.o.position.set(x, y, z); land(); } }
      else if (P.fall) { P.fall.t += dt; x = P.fall.x; z = P.fall.z; y = Math.max(-1.6, 0.0 - P.fall.t * 2.2); P.o.rotation.z = 0; }
      else { x = P.pad.x + P.ox; z = P.pad.z + P.oz; y = padTop(P.pad); }
      if (!P.fly || P.fly) { P.o.position.set(x, y, z); }
      P.wob = Math.max(0, (P.wob || 0) - dt); const wob = P.wob ? Math.sin(clock * 30) * 0.25 * P.wob : 0;
      P.o.rotation.y = -P.face; P.o.rotation.x = wob;
      P.o.scale.set(s / Math.sqrt(P.sq), s * P.sq, s / Math.sqrt(P.sq));
      const ud = P.o.userData; ud.arms.forEach((a, i) => { a.rotation.z = st.mode === 'charge' ? -0.9 * st.charge : P.fly ? 2.5 : Math.sin(clock * 3 + i) * 0.1; });
      ud.legs.forEach((l, i) => { l.rotation.z = P.fly ? 0.5 + i * 0.3 : 0; });
    }
    // 따라오는 친구들
    for (let i = followers.length - 1; i >= 0; i--) { const fl = followers[i];
      if (fl.toSchool) { fl.wait -= dt; if (fl.wait > 0) { fl.o.position.set(fl.pad.x + fl.ox, padTop(fl.pad) + Math.abs(Math.sin(clock * 9 + i)) * 0.2, fl.pad.z + fl.oz); continue; }
        const ts = fl.toSchool; ts.t += dt / 0.55; const k = Math.min(1, ts.t); const sx = fl.pad.x + fl.ox, sz = fl.pad.z + fl.oz; fl.o.position.set(lerp(sx, ts.x, k), 0.2 + Math.sin(k * Math.PI) * 1.2, lerp(sz, ts.z, k)); fl.o.scale.setScalar(1.05 * (1 - k * 0.7));
        if (k >= 1) { scene.remove(fl.o); followers.splice(i, 1); if (Math.random() < 0.5) burst(ts.x, 0.8, ts.z, ['#ffd45c', '#ffffff'], 4, 1, 2); } continue; }
      if (fl.next) { fl.wait -= dt; if (fl.wait <= 0) { const sx = fl.pad.x + fl.ox, sz = fl.pad.z + fl.oz, sy = fl.pad.gone ? 0 : padTop(fl.pad); fl.fly = { sx, sz, sy, t: 0, n: fl.next }; fl.next = null; fl.pad = fl.fly.n.pad; fl.ox = fl.fly.n.ox; fl.oz = fl.fly.n.oz; } }
      if (fl.fly) { const f = fl.fly; f.t += dt / 0.42; const k = Math.min(1, f.t); const tx = fl.pad.x + fl.ox, tz = fl.pad.z + fl.oz; fl.o.position.set(lerp(f.sx, tx, k), lerp(f.sy, padTop(fl.pad), k) + Math.sin(k * Math.PI) * 1.1, lerp(f.sz, tz, k)); fl.o.rotation.y = -Math.atan2(tz - f.sz, tx - f.sx); if (k >= 1) { fl.fly = null; } }
      else { if (fl.pad.gone && !fl.next && P.pad && !P.pad.gone) { fl.next = { pad: P.pad, ox: rnd(-0.3, 0.3), oz: rnd(-0.3, 0.3) }; fl.wait = 0; }
        if (!fl.next) fl.o.rotation.y = -Math.PI / 2 + Math.sin(clock + i) * 0.3; fl.o.position.set(fl.pad.x + fl.ox, (fl.pad.gone ? -0.5 : padTop(fl.pad)) + (fl.buddy ? Math.abs(Math.sin(clock * 7)) * 0.08 : 0), fl.pad.z + fl.oz); }
      animFigure(fl.o, clock + i, !!fl.fly); const ud = fl.o.userData; if (ud.arms && !fl.fly) ud.arms[1].rotation.x = Math.sin(clock * 4 + i) * 0.2;
    }
    // 다음 칸 표시
    const nx = pads[st.pi + 1];
    if (nx && ingame && st.mode !== 'fall') { const rr = nx.type === 'school' ? 1.25 : nx.r * (nx.type === 'duck' ? 1.25 : 1); aim.visible = true; aim.position.set(nx.x, padTop(nx) + 0.03, nx.z); aim.scale.setScalar(rr * (1.08 + Math.sin(clock * 5) * 0.04)); aim.material.opacity = 0.5 + Math.sin(clock * 5) * 0.2;
      dot.visible = true; dot.position.set(nx.x, padTop(nx) + 0.035, nx.z); dot.scale.setScalar(Math.max(0.2, (nx.type === 'school' ? 1.25 : nx.r) * 0.3) / 0.12); dot.material.opacity = 0.35; }
    else { aim.visible = false; dot.visible = false; }
    // 꾸밈
    decor.forEach((d) => { if (d.kind === 'boat') { d.g.position.y = Math.sin(clock * 1.5 + d.ph) * 0.05; d.g.rotation.z = Math.sin(clock * 1.2 + d.ph) * 0.06; }
      else if (d.kind === 'ducks') { d.g.position.x = d.x + Math.sin(clock * 0.3 + d.ph) * 2; d.g.children.forEach((c, k) => { c.position.y = -0.22 + Math.sin(clock * 3 + k) * 0.02; }); }
      else if (d.anim) animFigure(d.anim, clock, false); });
    birds.forEach((b) => { const a = clock * 0.35 + b.ph; b.b.position.set(camLook.x + Math.cos(a) * b.r * 1.5, 4.5 + Math.sin(clock + b.ph) * 0.4, camLook.z - 3 + Math.sin(a) * b.r); b.b.rotation.y = -a - Math.PI / 2 * 0; b.b.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)) ; b.wings.forEach((w, i) => { w.rotation.x = Math.sin(clock * 9 + b.ph) * 0.6 * (i ? -1 : 1); }); });
    rings.forEach((r) => { r.t += dt; const k = r.t / 0.9; r.m.scale.setScalar(1 + k * 3 * r.big); r.m.material.opacity = 0.8 * (1 - k); }); for (let i = rings.length - 1; i >= 0; i--) if (rings[i].t > 0.9) { scene.remove(rings[i].m); rings[i].m.geometry.dispose(); rings[i].m.material.dispose(); rings.splice(i, 1); }
    glints.forEach((g) => { g.m.position.set(Math.round(camLook.x / 30) * 30 + g.ox, -0.27, Math.round(camLook.z / 34) * 34 + g.oz); g.m.material.opacity = 0.15 + Math.max(0, Math.sin(clock * 1.3 + g.ph)) * 0.5; });
    sea.position.x = camLook.x; sea.position.z = camLook.z;
    parts.forEach((p) => { if (!p.m.visible) return; p.t += dt; if (p.t > p.life) { p.m.visible = false; return; } p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5; p.m.scale.multiplyScalar(1 - dt * 1.2); });
    // 카메라
    const portrait = cam.aspect < 0.9;
    const cur = P.pad || pads[0];
    if (st.mode === 'title' || st.mode === 'end') {
      const a = clock * 0.15; vTmp.set(Math.sin(a) * 7, portrait ? 13 : 9, (portrait ? 13 : 10) + Math.cos(a) * 2); camPos.lerp(vTmp, 1 - Math.exp(-dt * 1.5)); camLook.lerp(vTmp.set(0, 0, portrait ? 2.6 : 0), 1 - Math.exp(-dt * 2));
    } else {
      const n2 = pads[st.pi + 1] || cur; let tx = (cur.x + n2.x) / 2, tz = (cur.z + n2.z) / 2;
      if (P.fly) { tx = (P.fly.ex + n2.x) / 2; tz = (P.fly.ez + n2.z) / 2; }
      const off = camOpt.off || (portrait ? [1.6, 13.5, 11.2] : [2.2, 10, 9]);
      vTmp.set(tx + off[0], off[1], tz + off[2]); camPos.lerp(vTmp, 1 - Math.exp(-dt * 3)); camLook.lerp(vTmp.set(tx, 0, tz - (portrait ? 0.6 : 0)), 1 - Math.exp(-dt * 3.5));
    }
    st.shake = Math.max(0, st.shake - dt * 0.8); st.kick = Math.max(0, st.kick - dt * 6);
    cam.position.copy(camPos); if (st.shake > 0) cam.position.add(vTmp.set((Math.random() - 0.5) * st.shake * 2, (Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake * 2));
    cam.lookAt(camLook); const fov = (portrait ? 54 : 46) - st.kick + (st.mode === 'charge' ? -st.charge * 2 : 0); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix(); }
    sun.position.set(camLook.x + 9, 18, camLook.z + 8); sun.target.position.copy(camLook);
    // 떠오르는 글자
    const w = canvas.clientWidth, hgt = canvas.clientHeight;
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > f.life) { f.el.remove(); floats.splice(i, 1); continue; }
      vTmp.copy(f.p); vTmp.y += f.t * 1.4; vTmp.project(cam); const k = f.t / f.life;
      f.el.style.transform = `translate(${(vTmp.x * 0.5 + 0.5) * w}px,${(-vTmp.y * 0.5 + 0.5) * hgt}px) translate(-50%,-50%) scale(${k < 0.15 ? 0.6 + k / 0.15 * 0.5 : 1.1 - (k - 0.15) * 0.15})`; f.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1; }
  }

  function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();
  let last = performance.now();
  function frame(t) { const raw = Math.min(0.05, (t - last) / 1000); last = t; if (!paused) update(raw); renderer.render(scene, cam); requestAnimationFrame(frame); }
  loadSchool(school); titleMode(); requestAnimationFrame(frame);
  window.__hop = { st, P, pads, camOpt, startGame, loadSchool, SCH, release, startCharge }; // 시험용
})();
