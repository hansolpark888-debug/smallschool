/* 작은학교 운동회 박 터뜨리기 — 위로 쓱 밀어 던지는 게임 (2026-12-07). three.js r170(window.THREE), schools.js(window.SCHOOLS) 필요.
   그림·소리는 모두 코드로 직접 만든 것(외부 파일 없음). 서버 없이 최고 기록만 이 기기에 저장. */
(() => {
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SCH = window.SCHOOLS || [];
  const ITEM = {
    horse: { name: '승마', verb: '승마 타임' }, swim: { name: '수영', verb: '수영 타임' }, golf: { name: '골프', verb: '골프 타임' },
    violin: { name: '오케스트라', verb: '오케스트라 타임' }, drum: { name: '국악', verb: '국악 타임' }, robot: { name: '로봇', verb: '로봇 타임' },
    carrot: { name: '텃밭', verb: '텃밭 타임' }, tree: { name: '숲', verb: '숲 타임' }, bike: { name: '자전거', verb: '자전거 타임' },
  };
  const SITE = '/schools/';
  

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
  try { A.on = localStorage.getItem('ieum-bak-sound') !== 'off'; } catch (e) {}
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
  // ══ 운동회 박 터뜨리기 소리 ════════════════════════════════════════
  const SFX = {
    dog() { const t = now(); [0, 0.16].forEach((d) => { tone('square', t + d, 0.12, (f, s) => { f.setValueAtTime(380, s); f.exponentialRampToValueAtTime(190, s + 0.11); }, 0.22, { f: 900, q: 2 }); noise(t + d, 0.06, 1400, 0.15); }); },
    // 휙: 던지는 소리 (세게 던질수록 높게)
    throw(p) { const t = now(); noise(t, 0.22, (f, s) => { f.setValueAtTime(700 + p * 600, s); f.exponentialRampToValueAtTime(2600 + p * 1800, s + 0.18); }, 0.16, 2.2); tone('triangle', t, 0.1, (f, s) => { f.setValueAtTime(260 + p * 120, s); f.exponentialRampToValueAtTime(520 + p * 300, s + 0.09); }, 0.06); },
    // 퍽: 박에 맞는 소리, 연속일수록 음이 올라감
    hit(n, perfect) { const t = now(); tone('sine', t, 0.16, (f, s) => { f.setValueAtTime(220, s); f.exponentialRampToValueAtTime(70, s + 0.14); }, 0.45); noise(t, 0.09, 900, 0.3, 0.9);
      const f = pent(7 + Math.min(n, 15)); tone('triangle', t + 0.02, 0.22, f, perfect ? 0.2 : 0.12); if (perfect) { tone('sine', t + 0.05, 0.45, f * 2, 0.11); tone('sine', t + 0.1, 0.4, f * 3, 0.05); } },
    miss() { const t = now(); tone('sine', t, 0.12, (f, s) => { f.setValueAtTime(160, s); f.exponentialRampToValueAtTime(80, s + 0.1); }, 0.2); noise(t, 0.08, 500, 0.12); },
    aww() { const t = now(); tone('sawtooth', t, 0.5, (f, s) => { f.setValueAtTime(330, s); f.linearRampToValueAtTime(220, s + 0.5); }, 0.05, { type: 'lowpass', f: 900, q: 1 }); },
    boing() { const t = now(); tone('sine', t, 0.35, (f, s) => { f.setValueAtTime(140, s); f.exponentialRampToValueAtTime(420, s + 0.08); f.exponentialRampToValueAtTime(160, s + 0.33); }, 0.3); },
    splash() { const t = now(); noise(t, 0.5, (f, s) => { f.setValueAtTime(2500, s); f.exponentialRampToValueAtTime(400, s + 0.5); }, 0.25, 0.8); },
    pop() { const t = now(); noise(t, 0.08, 2400, 0.35, 0.7); tone('square', t, 0.05, 1200, 0.08, { type: 'lowpass', f: 3000, q: 1 }); },
    // 펑! 박 터지는 소리 + 함성
    burst() { const t = now(); noise(t, 0.6, (f, s) => { f.setValueAtTime(3000, s); f.exponentialRampToValueAtTime(300, s + 0.5); }, 0.5, 0.6, 'lowpass'); tone('sine', t, 0.5, (f, s) => { f.setValueAtTime(120, s); f.exponentialRampToValueAtTime(40, s + 0.45); }, 0.6);
      for (let i = 0; i < 14; i++) tone('sine', t + 0.08 + i * 0.045, 0.07, 1800 + Math.random() * 2400, 0.04);
      SFX.cheer(t + 0.15); },
    cheer(t0) { if (!A.ctx) return; const t = t0 || now(), c = A.ctx; if (!noiseBuf) noise(t, 0.01, 1000, 0.0001);
      const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = 'bandpass'; b.frequency.value = 1300; b.Q.value = 0.9;
      lfo.frequency.value = 7; lg.gain.value = 0.05; lfo.connect(lg); lg.connect(g.gain); s.connect(b); b.connect(g); g.connect(A.sfx);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6); s.start(t); lfo.start(t); s.stop(t + 1.7); lfo.stop(t + 1.7); },
    fanfare(big) { const t = now() + 0.1; const seq = big ? [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [12, 0.6], [16, 0.72], [19, 0.84], [24, 1.0]] : [[7, 0], [7, 0.1], [12, 0.2], [16, 0.34]];
      seq.forEach(([n, d]) => { tone('square', t + d, 0.3, note(n + 12), 0.09, { type: 'lowpass', f: 3500, q: 1 }); tone('sawtooth', t + d, 0.3, note(n), 0.05, { type: 'lowpass', f: 1500, q: 1 }); }); },
    item() { const t = now(); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone('square', t + i * 0.055, 0.14, note(n + 12), 0.1, { type: 'lowpass', f: 4000, q: 1 })); [0, 0.1, 0.2, 0.3].forEach((d) => tone('sine', t + 0.35 + d, 0.08, 2600 + Math.random() * 1500, 0.05)); },
    kid(i) { const t = now(); tone('triangle', t, 0.1, pent(14 + (i % 6)), 0.08); },
    tick() { tone('square', now(), 0.04, 1500, 0.05, { type: 'lowpass', f: 3000, q: 1 }); },
    lower() { const t = now(); tone('triangle', t, 0.5, (f, s) => { f.setValueAtTime(900, s); f.exponentialRampToValueAtTime(300, s + 0.45); }, 0.05); },
  };
  // 호루라기: 떨리는 높은 소리
  SFX.whistle = (long) => { if (!A.ctx) return; const c = A.ctx, t = now(), d = long ? 0.9 : 0.35, o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    o.type = 'sine'; o.frequency.value = 2350; l.frequency.value = 28; lg.gain.value = 140; l.connect(lg); lg.connect(o.frequency); o.connect(g); g.connect(A.sfx); env(g, t, 0.02, 0.13, d); o.start(t); l.start(t); o.stop(t + d + 0.05); l.stop(t + d + 0.05); noise(t, d, 2400, 0.04, 3); };
  function sfx(name, ...a) { if (A.ctx && A.on && A.ctx.state === 'running') SFX[name](...a); }

  // 배경 음악: 직접 지은 경쾌한 운동회 행진곡 (2/4 박자 느낌, 8마디 반복)
  const SONG = {
    lead: [0, -1, 4, 7, 12, -1, 7, -1, 9, -1, 7, 4, 7, -1, -1, -1, 5, -1, 9, 12, 14, -1, 12, -1, 11, -1, 9, 7, 7, -1, -1, -1,
      0, -1, 4, 7, 12, -1, 7, -1, 9, -1, 12, 9, 7, -1, 4, -1, 5, -1, 4, 2, 7, -1, 2, -1, 0, -1, -1, -1, 12, -1, -1, -1],
    bass: [0, 0, 5, 0, 0, 0, 7, 0], chord: [[0, 4, 7], [0, 4, 7], [5, 9, 12], [0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] };
  function musicStart() {
    if (!A.ctx || A.timer) return;
    let step = 0, next = A.ctx.currentTime + 0.1;
    A.timer = setInterval(() => {
      if (!A.ctx || A.ctx.state !== 'running') return;
      const bpm = 124 + (st.mode === 'play' ? Math.min(20, st.stage * 3) : 0) + (st.fever > 0 ? 8 : 0) + (st.mode === 'play' && st.time < 10 ? 10 : 0), s8 = 60 / bpm / 2;
      while (next < A.ctx.currentTime + 0.25) {
        const i = step % 8, bar = Math.floor(step / 8) % 8, li = step % 64;
        if (A.on && st.mode !== 'end') {
          // 큰북(쿵)과 작은북(착)
          if (i === 0 || i === 4) tone('sine', next, 0.16, (f, t) => { f.setValueAtTime(120, t); f.exponentialRampToValueAtTime(45, t + 0.14); }, 0.38, null, A.mus);
          if (i === 2 || i === 6) noise(next, 0.09, 1900, 0.14, 0.8, 'bandpass', A.mus);
          if (i % 2 === 1) noise(next, 0.025, 8000, 0.04, 1, 'highpass', A.mus);
          if (i === 0 || i === 4) tone('triangle', next, s8 * 1.6, note(SONG.bass[bar] - 24 + (i === 4 ? 7 : 0)), 0.15, null, A.mus);
          if (i === 2 || i === 6) SONG.chord[bar].forEach((n) => tone('square', next, s8 * 0.7, note(n), 0.012, { type: 'lowpass', f: 2200, q: 1 }, A.mus));
          const ln = SONG.lead[li]; if (ln >= 0) { tone('square', next, s8 * 1.5, note(ln + 12), 0.035, { type: 'lowpass', f: 2600, q: 1 }, A.mus); tone('sine', next, s8 * 1.7, note(ln + 12), 0.05, null, A.mus); }
          if (st.fever > 0 && i % 2 === 0) tone('square', next, 0.05, note(SONG.chord[bar][(i / 2) % 3] + 24), 0.03, { type: 'lowpass', f: 4000, q: 1 }, A.mus);
        }
        next += s8; step++;
      }
    }, 60);
  }
  const SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function sndUI() { document.querySelectorAll('.snd').forEach((b) => { b.innerHTML = A.on ? SND_ON : SND_OFF; }); }
  document.querySelectorAll('.snd').forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation()));
  document.querySelectorAll('.snd').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); audioInit(); musicStart(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.8 : 0; try { localStorage.setItem('ieum-bak-sound', A.on ? 'on' : 'off'); } catch (x) {} sndUI(); }));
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

  // ── 상태 ───────────────────────────────────────────────────────
  const st = { mode: 'title', score: 0, best: 0, combo: 0, maxCombo: 0, throws: 0, hits: 0, perfects: 0, stage: 0, bursts: 0, time: 35, started: false, fever: 0, shake: 0, kick: 0, cool: 0, nextItem: 7, nextBall: 3, items: 0, kidsIn: 0, jump: 0, overT: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const GRAV = 13, ELEV = 0.9, ROPE_Y = 6.6, BAK_Y = 4.6;

  // ── 운동장 섬 ──────────────────────────────────────────────────
  const yard = grp(); yard.position.set(0, -0.05, -6); islandBase(yard, 15, 0.05);
  const dirt = add(new T.CircleGeometry(9.5, 48), M('#ead3a6'), 0, 0.006, -6, scene, false); dirt.rotation.x = -Math.PI / 2; dirt.castShadow = false;
  const lineM = new T.MeshBasicMaterial({ color: '#ffffff' });
  [[6.2, 6.35], [7.6, 7.75]].forEach(([a, b]) => { const r = add(new T.RingGeometry(a, b, 64), lineM, 0, 0.012, -6, scene, false); r.rotation.x = -Math.PI / 2; r.castShadow = false; });
  { const l = add(new T.PlaneGeometry(1.6, 0.08), lineM, 0, 0.013, 0.55, scene, false); l.rotation.x = -Math.PI / 2; l.castShadow = false; } // 던지는 선
  // 학교 (남색 지붕)
  const schoolG = grp(); schoolG.position.set(0, 0, -21.5); schoolG.scale.setScalar(1.1);
  let schoolM = null;
  function buildSchool() { if (schoolM) schoolG.remove(schoolM); schoolM = schoolModel(schoolG, 0, 0); }
  // 나무
  [[-8, -17], [-6.5, -19.5], [7.5, -17.5], [9, -13], [-10, -12], [10.5, -6], [-11, -4], [-9.5, 1], [9.5, 1.5], [-4.6, -20.5], [4.8, -20.8], [12, -9], [-12.5, -7], [-3, -18.6], [3.2, -18.4]].forEach(([x, z], i) => tree(scene, x, z, 1.1 + (i % 3) * 0.25, i % 2 ? C.tree : C.tree2));
  // 만국기: 학교 지붕에서 사방으로 늘어진 줄
  const flagCols = ['#e5484d', '#ffd45c', '#4f7cf0', '#6cc28c', '#ffffff', '#f7a8c4', '#ff8a65'];
  const flagGeo = (() => { const s = new T.Shape(); s.moveTo(-0.13, 0); s.lineTo(0.13, 0); s.lineTo(0, -0.26); s.lineTo(-0.13, 0); return new T.ShapeGeometry(s); })();
  const flags = [];
  function bunting(ax, ay, az, bx, by, bz, n) {
    const ropeM = M('#8a93ad');
    for (let i = 0; i <= n; i++) { const k = i / n, x = lerp(ax, bx, k), z = lerp(az, bz, k), y = lerp(ay, by, k) - Math.sin(k * Math.PI) * 1.0;
      if (i < n) { const k2 = (i + 1) / n, x2 = lerp(ax, bx, k2), z2 = lerp(az, bz, k2), y2 = lerp(ay, by, k2) - Math.sin(k2 * Math.PI) * 1.0; const len = Math.hypot(x2 - x, y2 - y, z2 - z);
        const r = new T.Mesh(cyl(0.012, 0.012, len, 4), ropeM); r.position.set((x + x2) / 2, (y + y2) / 2, (z + z2) / 2); r.lookAt(x2, y2, z2); r.rotateX(Math.PI / 2); scene.add(r); }
      if (i > 0 && i < n) { const f = new T.Mesh(flagGeo, new T.MeshLambertMaterial({ color: flagCols[(i + n) % flagCols.length], side: T.DoubleSide })); f.position.set(x, y, z); f.rotation.y = Math.atan2(bx - ax, bz - az) + Math.PI / 2; scene.add(f); flags.push({ f, ph: i * 0.7 + ax }); } }
  }
  bunting(0, 5.0, -20.6, -11, 3.2, -3, 18); bunting(0, 5.0, -20.6, 11, 3.2, -3, 18); bunting(0, 5.0, -20.6, -12, 3.0, -12, 12); bunting(0, 5.0, -20.6, 12, 3.0, -12, 12);
  // 바다 위 돛단배
  const boats = [];
  [[-17, -14, 0.4], [16, -20, 2.2], [-14, 8, 1.2]].forEach(([x, z, r]) => { const g = grp(); g.position.set(x, 0, z); g.rotation.y = r; add(box(1.4, 0.35, 0.6), C.coral, 0, -0.12, 0, g); add(cyl(0.03, 0.03, 1.6, 6), C.dark, 0, 0.7, 0, g); const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(0, 1.3); s.lineTo(0.8, 0); s.lineTo(0, 0); const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshLambertMaterial({ color: '#ffffff', side: T.DoubleSide })); m.position.set(0.03, 0.1, 0); g.add(m); boats.push({ g, ph: x }); });
  const birds = [];
  for (let i = 0; i < 4; i++) { const b = grp(); const body = add(sph(0.12, 8), C.white, 0, 0, 0, b); body.scale.set(1.6, 0.8, 0.9); const wings = [-1, 1].map((sd) => { const p = grp(b); add(box(0.24, 0.02, 0.36), C.white, 0, 0, sd * 0.18, p); return p; }); birds.push({ b, wings, ph: i * 1.7, r: 5 + i * 1.3 }); }

  // ── 박 매다는 장대 ──────────────────────────────────────────────
  const rig = grp(); rig.position.set(0, 0, -7);
  const poleM = M('#ffffff'), poleR = M('#e5484d');
  [-5.2, 5.2].forEach((x) => { add(cyl(0.08, 0.1, 7, 8), poleM, x, 3.5, 0, rig); for (let k = 0; k < 6; k++) add(cyl(0.085, 0.085, 0.4, 8), poleR, x, 0.6 + k * 1.2, 0, rig); add(sph(0.14, 8), C.yellow, x, 7.05, 0, rig); });
  add(box(10.4, 0.04, 0.04), M('#8a93ad'), 0, ROPE_Y, 0, rig);
  const windFlag = grp(rig); windFlag.position.set(5.2, 7.0, 0); add(box(0.9, 0.5, 0.03), C.yellow, 0.45, -0.2, 0, windFlag);
  const pend = grp(rig); pend.position.set(0, ROPE_Y, 0);
  const strM = M('#5a6380'); const str = add(cyl(0.015, 0.015, 1, 4), strM, 0, -0.5, 0, pend);
  const bakG = grp(pend);
  const B = { R: 0.58, need: 5, hit: 0, ready: false, open: 0, openV: 0, pop: 0, bannerK: 0, swing: 0, slide: 0, slideW: 0.8, bob: 0, ph: 0, t: 0, D: 7, color: '#4f7cf0', halves: [], banner: null, old: null, cx: 0, cy: BAK_Y, cz: -7, shake: 0 };
  function vBanner(text, color) {
    const cv = document.createElement('canvas'); cv.width = 160; cv.height = 640; const g = cv.getContext('2d'), tex = new T.CanvasTexture(cv);
    if ('colorSpace' in tex && T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    const draw = () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 160, 640); g.fillStyle = color; g.fillRect(0, 0, 160, 16); g.fillRect(0, 624, 160, 16); g.fillRect(0, 0, 10, 640); g.fillRect(150, 0, 10, 640);
      const ch = [...text.replace(/\s+/g, ' ')]; const size = Math.min(104, Math.floor(580 / ch.length)); g.font = '900 ' + size + 'px "Gothic A1","Apple SD Gothic Neo","Malgun Gothic",sans-serif'; g.fillStyle = '#1b3a8c'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const top = 320 - (ch.length * size) / 2 + size / 2; ch.forEach((c, i) => { if (c !== ' ') g.fillText(c, 80, top + i * size); }); tex.needsUpdate = true; };
    draw(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    return new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide });
  }
  function buildBak(cfg) {
    // 이전 박은 반으로 갈라진 채 떨어뜨림
    if (B.halves.length) { const old = { g: new T.Group(), t: 0 }; const wp = new T.Vector3(); bakG.getWorldPosition(wp); old.g.position.copy(wp); scene.add(old.g); [...bakG.children].forEach((c) => old.g.add(c)); B.olds = (B.olds || []); B.olds.push(old); }
    B.halves = []; B.R = cfg.R; B.color = cfg.color;
    const R = cfg.R, colA = M(cfg.color), colB = M(cfg.color2);
    [[Math.PI / 2, colA, 1], [Math.PI * 1.5, colB, -1]].forEach(([phi, m, side]) => {
      const piv = grp(bakG); piv.position.set(0, R, 0);
      const mat = new T.MeshLambertMaterial({ color: m.color, side: T.DoubleSide });
      const h = add(new T.SphereGeometry(R, 22, 16, phi, Math.PI), mat, 0, -R, 0, piv);
      add(new T.TorusGeometry(R * 0.995, 0.025, 6, 28, Math.PI), M('#ffffff'), 0, -R, 0, piv).rotation.y = Math.PI / 2;
      B.halves.push({ piv, side });
    });
    add(cyl(0.09, 0.12, 0.1, 10), C.yellow, 0, R + 0.03, 0, bakG);
    const bp = grp(bakG); bp.position.set(0, R * 0.2, 0); const bm = new T.Mesh(new T.PlaneGeometry(0.5, 2.0), vBanner(cfg.banner, cfg.color)); bm.position.y = -1.0; bp.add(bm); bp.scale.set(1, 0.001, 1); bp.visible = false; B.banner = bp;
    B.open = 0; B.openV = 0; B.bannerK = 0; B.pop = 0; bakG.scale.setScalar(0.001);
  }

  // ── 단계(박) 설정 ───────────────────────────────────────────────
  // 1~6학년 박: 그 학년 실제 학생 수만큼 맞히면 펑. 0명이면 '새 친구 기다려요' 박(3번).
  function stageCfg(s) {
    const g = s < 6 ? school.grades[s] : 0, k = Math.min(s, 6), bonus = Math.max(0, s - 6);
    const cols = [['#4f7cf0', '#ffffff'], ['#e5484d', '#ffffff']];
    const c = s === 6 ? ['#ffc933', '#ff8a65'] : cols[s % 2];
    return {
      need: s < 6 ? (g === 0 ? 3 : clamp(g, 1, 10)) : s === 6 ? 10 : 5,
      D: [6.5, 7, 7.5, 8, 8.5, 9, 8.6][k] + Math.min(1.6, bonus * 0.3),
      R: s === 6 ? 0.8 : 0.58,
      swing: [0, 0.14, 0.12, 0.2, 0.24, 0.3, 0.24][k] + Math.min(0.15, bonus * 0.03), swingW: 1.6 + k * 0.15 + bonus * 0.08,
      slide: [0, 0, 1.4, 2.0, 2.6, 3.0, 2.4][k] + Math.min(1, bonus * 0.2), slideW: [0, 0, 0.7, 0.85, 1.0, 1.15, 0.9][k] + Math.min(0.6, bonus * 0.1),
      bob: s >= 3 ? 0.45 : 0, wind: s >= 2 ? rnd(-1, 1) * (1.2 + Math.min(s, 9) * 0.2) : 0,
      ball: s >= 3, color: c[0], color2: c[1],
      banner: s < 6 ? (g === 0 ? '새 친구 기다려요' : `${s + 1}학년 ${g}명 환영`) : s === 6 ? '축 졸업' : '운동회 최고',
    };
  }
  let cfg = stageCfg(0), wind = 0;
  function setStage(s) {
    st.stage = s; cfg = stageCfg(s); buildBak(cfg);
    Object.assign(B, { need: cfg.need, hit: 0, ready: false, swing: cfg.swing, swingW: cfg.swingW, slide: cfg.slide, slideW: cfg.slideW, bob: cfg.bob, ph: rnd(0, 6), t: 0, D: cfg.D, growT: 0 });
    wind = cfg.wind; updHud();
  }

  // ── 던지는 아이·강아지·응원단 ─────────────────────────────────────
  const thrower = kid('#ffd45c', C.navy, false); scene.add(thrower); thrower.position.set(0, 0, 0.2); thrower.rotation.y = Math.PI / 2; thrower.scale.setScalar(1.4);
  const TH = { arm: 0, armV: 0, throwT: 1, aimP: 0 };
  const pup = dog(); scene.add(pup); const PUP = { home: new T.Vector3(1.1, 0, -0.9), bag: null, state: 'idle', carry: null };
  pup.position.copy(PUP.home); pup.rotation.y = Math.PI / 2;
  const crowd = []; // {o, x, z, state:'run'|'cheer', ph}
  const slots = []; for (let r = 0; r < 4; r++) for (let i = 0; i < 16; i++) { const x = (i - 7.5) * 0.66 + (r % 2 ? 0.33 : 0); slots.push({ x, z: -12.0 - r * 0.62 - Math.abs(x) * 0.05 }); }
  // 양옆 응원석: 동물 친구들과 선생님
  const sideFolk = [];
  function addSide(o, x, z, kind) { scene.add(o); o.position.set(x, 0, z); o.rotation.y = x < 0 ? 0 : Math.PI; o.rotation.y += x < 0 ? -0.6 : 0.6; sideFolk.push({ o, kind, ph: Math.random() * 6, x, z }); return o; }
  addSide(cat(), -3.2, -4.6, 'cat'); addSide(rabbit(), 3.3, -5.2, 'rabbit'); addSide(duck(), -3.6, -8.6, 'duck'); addSide(duck(), -3.1, -8.9, 'duck').scale.setScalar(0.6);
  { const t1 = addSide(kid('#6cc28c', M('#8a5a3b'), true), -5.6, -10.8, 'teacher'); t1.scale.setScalar(1.55); const t2 = addSide(kid('#7fb2ff', M('#8a5a3b'), false), 5.6, -10.8, 'teacher'); t2.scale.setScalar(1.6); }
  function clearCrowd() { crowd.forEach((c) => scene.remove(c.o)); crowd.length = 0; }
  function addRunner() {
    const i = crowd.length; if (i >= slots.length) return; const s = slots[i];
    const o = kid(SHIRTS[i % SHIRTS.length], [C.navy, C.red, C.blue, C.yellow][i % 4], i % 2 === 1); o.scale.setScalar(1.15); scene.add(o);
    o.position.set(rnd(-0.3, 0.3), 0, -15.6); crowd.push({ o, x: s.x, z: s.z, state: 'run', ph: Math.random() * 6 }); st.kidsIn++;
  }

  // ── 오재미(콩주머니) ─────────────────────────────────────────────
  const bags = []; const bagGeo = new T.SphereGeometry(0.15, 10, 8);
  const BAGC = [M('#e5484d'), M('#4f7cf0'), M('#ffffff'), M('#ffd45c')];
  const vA = new T.Vector3(), vB = new T.Vector3(), vTmp = new T.Vector3();
  function velFrom(p, yaw, out) { const s = 7.6 + p * 8.4, h = s * Math.cos(ELEV); return out.set(h * Math.sin(yaw), s * Math.sin(ELEV), -h * Math.cos(yaw)); }
  const HAND = new T.Vector3(0.3, 1.4, 0.0);
  function swipeToAim(dx, dy) { const H = Math.min(window.innerHeight, 900); if (-dy < 14) return null; return { p: clamp(-dy / (H * 0.5), 0, 1.25), yaw: clamp(Math.atan2(dx, -dy) * 0.8, -0.7, 0.7) }; }
  function throwBag(aim) {
    if (st.mode !== 'play' || st.cool > 0 || !aim) return false;
    const m = new T.Mesh(bagGeo, st.fever > 0 ? C.gold : BAGC[st.throws % 4]); m.scale.set(1, 0.78, 1); m.castShadow = true; scene.add(m);
    const b = { m, p: HAND.clone(), v: velFrom(aim.p, aim.yaw, new T.Vector3()), state: 'fly', t: 0, hit: false, grace: !B.ready, spin: rnd(4, 9) }; m.position.copy(b.p); bags.push(b);
    st.throws++; st.cool = 0.2; TH.throwT = 0; sfx('throw', clamp(aim.p, 0, 1));
    if (!st.started) { st.started = true; $('hint').style.opacity = 0; $('swipeHand').style.opacity = 0; sfx('whistle', false); }
    return true;
  }
  function removeBag(b) { scene.remove(b.m); const i = bags.indexOf(b); if (i >= 0) bags.splice(i, 1); }
  // 겨냥 점선
  const dots = []; const dotM = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false });
  for (let i = 0; i < 12; i++) { const d = new T.Mesh(new T.SphereGeometry(0.05, 6, 4), dotM); d.visible = false; scene.add(d); dots.push(d); }
  function showAim(aim) {
    if (!aim) { dots.forEach((d) => (d.visible = false)); return; }
    velFrom(aim.p, aim.yaw, vA); const tz = B.D / Math.max(0.1, -vA.z), share = st.stage === 0 && st.bursts === 0 ? 0.6 : 0.42, tMax = tz * share;
    dots.forEach((d, i) => { const t = (i + 1) / dots.length * tMax; d.visible = true; d.position.set(HAND.x + vA.x * t, HAND.y + vA.y * t - 0.5 * GRAV * t * t, HAND.z + vA.z * t); d.scale.setScalar(1 - i * 0.05); });
    dotM.opacity = 0.75 + Math.sin(clock * 10) * 0.15;
  }

  // ── 특색 풍선·큰 공 ─────────────────────────────────────────────
  let balloon = null, bigBall = null;
  function spawnBalloon() {
    const g = grp(), dir = Math.random() < 0.5 ? 1 : -1; const it = featModel(school.item); it.scale.setScalar(0.55); g.add(it);
    const cols = ['#e5484d', '#ffd45c', '#7fb2ff'], bl = [];
    cols.forEach((c, i) => { const x = (i - 1) * 0.32, y = 1.75 + (i === 1 ? 0.2 : 0); const b = add(sph(0.26, 12), M(c), x, y, 0, g); b.scale.set(1, 1.15, 1); bl.push(b); const s = add(cyl(0.008, 0.008, 1.0, 3), strM, x * 0.5, y - 0.6, 0, g, false); s.rotation.z = -x * 0.4; bl.push(s); });
    g.position.set(-7.5 * dir, 5.0, -(B.D - 1.4)); balloon = { g, dir, it, bl, state: 'fly', v: new T.Vector3(), t: 0 };
  }
  function spawnBall() {
    const g = grp(), dir = Math.random() < 0.5 ? 1 : -1, r = 0.7; const inner = grp(g);
    add(sph(r, 18), M('#ffffff'), 0, 0, 0, inner); [0, 1, 2].forEach((k) => { const t = add(new T.TorusGeometry(r * 1.002, 0.09, 6, 30), k === 1 ? C.blue : C.red, 0, 0, 0, inner); t.rotation.y = k * Math.PI / 3; });
    g.position.set(-8 * dir, r, -(B.D - 1.3)); bigBall = { g, inner, dir, r, t: 0, sp: 2.2 + Math.min(1.4, st.stage * 0.12) };
  }

  // ── 화면 글자·파티클 ───────────────────────────────────────────
  const fxEl = $('fx'), floats = [];
  function floatText(text, x, y, z, cls, life = 0.9) { const el = document.createElement('div'); el.className = 'ft ' + (cls || ''); el.textContent = text; fxEl.appendChild(el); floats.push({ el, p: new T.Vector3(x, y, z), t: 0, life }); }
  const parts = [], partGeo = box(0.1, 0.1, 0.1);
  for (let i = 0; i < 120; i++) { const m = new T.Mesh(partGeo, C.yellow); m.visible = false; scene.add(m); parts.push({ m, v: new T.Vector3(), t: 0, life: 0 }); }
  let partI = 0;
  function burst(x, y, z, colors, n = 10, sp = 3, up = 3) { for (let k = 0; k < n; k++) { const p = parts[partI++ % parts.length]; p.m.material = M(colors[k % colors.length]); p.m.position.set(x, y, z); p.m.visible = true; p.m.scale.setScalar(0.6 + Math.random() * 0.8);
    const a = Math.random() * Math.PI * 2, s = sp * (0.4 + Math.random()); p.v.set(Math.cos(a) * s, up * (0.6 + Math.random()), Math.sin(a) * s); p.t = 0; p.life = 0.5 + Math.random() * 0.5; } }
  // 꽃종이: 천천히 하늘하늘 떨어짐
  const confetti = [], confGeo = new T.PlaneGeometry(0.14, 0.09); const confM = flagCols.concat(['#ffc933']).map((c) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }));
  for (let i = 0; i < 160; i++) { const m = new T.Mesh(confGeo, confM[i % confM.length]); m.visible = false; scene.add(m); confetti.push({ m, v: new T.Vector3(), t: 0, life: 0, rs: new T.Vector3() }); }
  let confI = 0;
  function confettiBurst(x, y, z, n, power = 1) { for (let k = 0; k < n; k++) { const c = confetti[confI++ % confetti.length]; c.m.visible = true; c.m.position.set(x, y, z); const a = Math.random() * Math.PI * 2, s = rnd(1, 4.5) * power; c.v.set(Math.cos(a) * s, rnd(2, 6) * power, Math.sin(a) * s * 0.6 + 0.6); c.t = 0; c.life = rnd(2, 3.2); c.rs.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); } }
  const flash = $('flash');
  function flashScreen(op = 0.5) { flash.style.transition = 'none'; flash.style.opacity = op; requestAnimationFrame(() => { flash.style.transition = 'opacity .35s'; flash.style.opacity = 0; }); }
  let toastTimer = 0;
  function toast(title, sub, secs = 3.2) { const el = $('toast'); el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub || ''; el.querySelector('span').style.display = sub ? 'block' : 'none'; el.classList.add('on'); toastTimer = secs; }

  // ── 맞힘·놓침·펑 ───────────────────────────────────────────────
  function onHit(b, perfect) {
    B.hit++; st.hits++; st.combo++; st.maxCombo = Math.max(st.maxCombo, st.combo); if (perfect) st.perfects++;
    const mult = Math.min(5, 1 + Math.floor((st.combo - 1) / 3)), pts = (perfect ? 20 : 10) * mult * (st.fever > 0 ? 2 : 1); st.score += pts;
    floatText(`+${pts}`, B.cx, B.cy + B.R + 0.3, B.cz, perfect ? 'gold' : ''); if (perfect) floatText('명중!', B.cx, B.cy + B.R + 1.0, B.cz, 'big', 0.7);
    if (mult > 1 && st.combo % 3 === 1) floatText(`×${mult}`, B.cx + 1, B.cy, B.cz, 'gold', 0.8);
    B.shake = 1; B.pop = 0.25; st.jump = 1; sfx('hit', st.combo, perfect); vib(perfect ? 25 : 12);
    burst(b.p.x, b.p.y, b.p.z, [B.color, '#ffffff', '#ffd45c'], perfect ? 12 : 6, 2.5, 2.5);
    if (st.stage < 6 && school.grades[st.stage] > 0) { addRunner(); sfx('kid', st.kidsIn); }
    if (B.hit >= B.need) burstBak(); else updHud();
  }
  function onMiss(b, x, z) { if (b.grace || st.mode !== 'play') return; if (st.combo >= 5) { sfx('aww'); floatText('아이고!', x, 1.2, z, 'bad'); } else floatText('아깝다', x, 1.0, z, 'bad', 0.7); st.combo = 0; updHud(); }
  function burstBak() {
    const s = st.stage; B.ready = false; B.openV = 9; B.banner.visible = true; st.bursts++;
    sfx('burst'); sfx('fanfare', s === 5 || s === 6); flashScreen(0.45); st.shake = 0.35; st.kick = 5; vib([30, 40, 60]);
    confettiBurst(B.cx, B.cy, B.cz, s === 6 ? 150 : 90, s === 6 ? 1.3 : 1); burst(B.cx, B.cy, B.cz, ['#ffd45c', '#ffffff', B.color], 16, 4, 3);
    const addT = s < 6 ? 6 : s === 6 ? 10 : 4, bonus = s < 6 ? 30 * (s + 1) : s === 6 ? 300 : 100; st.time += addT; st.score += bonus;
    floatText(`+${addT}초`, B.cx, B.cy + 1.6, B.cz, 'big', 1.2); floatText(`+${bonus}`, B.cx, B.cy - 0.6, B.cz, 'gold', 1.2);
    if (s < 6) { const g = school.grades[s];
      if (g === 0) toast(`${s + 1}학년 교실은 새 친구를 기다려요`, `${school.short}의 올해 ${s + 1}학년 학생은 0명이에요 (학교알리미 2026 공시).`, 3.6);
      else toast(`${s + 1}학년 ${g}명 모두 환영! +${addT}초`, st.bursts === 1 ? `맞힌 횟수 = ${school.short}의 실제 ${s + 1}학년 학생 수예요 (학교알리미 2026 공시).` : '', 2.6); }
    else if (s === 6) toast(`졸업 축하해요! 전교생 ${school.students}명을 모두 만났어요`, '이제부터는 보너스 박이에요. 하나 터질 때마다 +100점', 3.6);
    else toast(`보너스 박 펑! +${addT}초`, '', 1.6);
    if (schoolM) schoolM.userData.wins.forEach((w, i) => { w.material.emissiveIntensity = i < Math.min(6, st.bursts) ? 1 : 0; });
    B.nextT = 1.5; updHud();
  }
  function eatItem() {
    const it = ITEM[school.item]; st.fever = 7; st.items++; sfx('pop'); sfx('item'); flashScreen(0.3); vib(30);
    toast(school.fact, `"${school.evidence}" (학교 소개글)`, 4.2);
    $('fever').innerHTML = `${it.verb}! 점수 <b>×2</b> <span id="fvT">7</span>초`; $('fever').classList.add('on');
    balloon.state = 'fall'; balloon.bl.forEach((m) => (m.visible = false)); balloon.v.set(0, 1.5, 0);
    const p = balloon.g.position; burst(p.x, p.y + 1.8, p.z, ['#e5484d', '#ffd45c', '#7fb2ff'], 14, 3, 2); floatText(`${it.name}!`, p.x, p.y + 1.2, p.z, 'big', 1);
  }

  // ── HUD ────────────────────────────────────────────────────────
  function buildGrades() { $('grades').innerHTML = school.grades.map((n, i) => `<span class="${n === 0 ? 'none' : ''}" title="${i + 1}학년 ${n}명"><i></i><em>${i + 1}</em></span>`).join(''); }
  function updHud() {
    $('score').textContent = st.score.toLocaleString('ko-KR');
    const s = st.stage;
    [...$('grades').children].forEach((el, i) => { el.classList.toggle('full', i < st.bursts); el.classList.toggle('cur', i === s && st.mode === 'play'); el.querySelector('i').style.height = i === s ? (B.hit / B.need * 100) + '%' : i < s ? '100%' : '0'; });
    const name = s < 6 ? `${s + 1}학년 박` : s === 6 ? '졸업 박' : `보너스 박 ${s - 6}`;
    $('leg').innerHTML = `${name} <b>${B.hit}</b>/${B.need}`;
    $('combo').textContent = st.combo > 1 ? `연속 ${st.combo}${st.combo >= 4 ? ' · ×' + Math.min(5, 1 + Math.floor((st.combo - 1) / 3)) : ''}` : ''; $('combo').classList.toggle('on', st.combo > 1);
    const w = Math.abs(wind) < 0.3 ? '' : (wind > 0 ? '바람 ' + '→'.repeat(Math.min(3, Math.ceil(Math.abs(wind) / 1.2))) : '바람 ' + '←'.repeat(Math.min(3, Math.ceil(Math.abs(wind) / 1.2))));
    $('wind').textContent = w; $('wind').style.display = w ? '' : 'none';
  }
  function updTime() { const t = Math.max(0, st.time); $('time').textContent = Math.ceil(t); $('time').classList.toggle('hurry', t < 8 && st.started); $('bar').style.transform = `scaleX(${clamp(t / 35, 0, 1)})`; $('barW').classList.toggle('hurry', t < 8 && st.started); }

  // ── 판 시작·끝 ──────────────────────────────────────────────────
  function loadSchool(s) {
    school = s; buildGrades(); buildSchool();
    try { st.best = +(localStorage.getItem('ieum-bak-best-' + school.slug) || 0); } catch (e) { st.best = 0; }
    const it = ITEM[school.item];
    $('sKicker').textContent = s === SCH[todayIdx] ? '오늘의 운동회' : '다른 학교';
    $('sName').textContent = school.name + ' 운동회';
    $('sMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · 학년별 ${school.grades.join('·')}명`;
    $('sDot').textContent = it.name.slice(0, 2);
    $('sFeat').innerHTML = ''; $('sFeat').append(document.createTextNode(`하늘에 뜨는 특색 풍선: ${it.name}`), Object.assign(document.createElement('div'), { textContent: `맞히면 7초 동안 점수 2배, 그리고 ${school.short} 이야기 한 줄`, style: 'font-weight:500;color:#4a5578;font-size:13px' }));
    if (st.mode === 'title') resetWorld();
  }
  function resetWorld() {
    bags.slice().forEach(removeBag); clearCrowd(); if (balloon) { scene.remove(balloon.g); balloon = null; } if (bigBall) { scene.remove(bigBall.g); bigBall = null; }
    (B.olds || []).forEach((o) => scene.remove(o.g)); B.olds = []; [...bakG.children].forEach((c) => bakG.remove(c)); B.halves = [];
    PUP.state = 'idle'; PUP.bag = null; if (PUP.carry) { scene.remove(PUP.carry.m); PUP.carry = null; } pup.position.copy(PUP.home);
    st.bursts = 0; setStage(0); B.growT = 0; rig.position.z = -B.D;
    if (schoolM) schoolM.userData.wins.forEach((w) => (w.material.emissiveIntensity = 0));
  }
  function titleMode() { st.mode = 'title'; resetWorld(); $('hud').classList.remove('on'); $('end').classList.remove('on'); $('start').classList.add('on'); }
  function startGame() {
    audioInit(); musicStart();
    Object.assign(st, { score: 0, combo: 0, maxCombo: 0, throws: 0, hits: 0, perfects: 0, bursts: 0, time: 35, started: false, fever: 0, cool: 0, nextItem: 7, nextBall: 3, items: 0, kidsIn: 0, overT: 0 });
    resetWorld(); document.body.classList.remove('ending');
    $('start').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on'); $('fever').classList.remove('on'); $('toast').classList.remove('on');
    $('best').textContent = `최고 ${st.best.toLocaleString('ko-KR')}`; $('hint').style.opacity = 1; $('swipeHand').style.opacity = 1;
    st.mode = 'play'; updHud(); updTime(); ignoreUntil = performance.now() + 250;
  }
  // 이번 주 순위: 모든 게임 공용 (public/games/board.js, 서버 /api/game)
  const board = window.IeumBoard ? window.IeumBoard.mount($('board'), { game: 'bak' }) : null;
  function endGame() {
    st.mode = 'end'; aiming = null; showAim(null); document.body.classList.add('ending'); $('hud').classList.remove('on'); $('toast').classList.remove('on'); toastTimer = 0; $('fever').classList.remove('on');
    const newBest = st.score > st.best; if (newBest) { st.best = st.score; try { localStorage.setItem('ieum-bak-best-' + school.slug, st.score); } catch (e) {} }
    $('eReason').textContent = st.stage >= 6 && st.bursts >= 7 ? '졸업까지 해냈어요! 운동회 끝!' : '삐익! 운동회 끝!';
    $('eReason').classList.toggle('ok', st.bursts >= 7);
    $('eScore').textContent = st.score.toLocaleString('ko-KR') + '점';
    $('eBest').textContent = newBest && st.score > 0 ? '새 최고 기록이에요!' : `이 학교 최고 기록 ${st.best.toLocaleString('ko-KR')}점`;
    $('eBak').textContent = st.bursts; $('eAcc').textContent = st.throws ? Math.round(st.hits / st.throws * 100) + '%' : '0%'; $('eCombo').textContent = st.maxCombo;
    $('eKids').textContent = st.kidsIn ? `친구 ${st.kidsIn}명이 응원단에 모였어요` : '';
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
    const text = `오늘의 작은학교 운동회는 ${school.name}(${school.sido} ${school.sg})!\n박 ${st.bursts}개 펑, 오재미 ${st.hits}번 맞혀서 ${st.score.toLocaleString('ko-KR')}점.\n${school.fact}`;
    const url = 'https://www.작은학교.kr/games/bak';
    if (navigator.share) { try { await navigator.share({ title: '작은학교 운동회 박 터뜨리기', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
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
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.mode === 'play') { aiming = null; showAim(null); paused = true; $('pause').classList.add('on'); } });

  // ── 입력: 위로 쓱 밀어서 던지기 ─────────────────────────────────
  let ignoreUntil = 0, aiming = null; // {x0,y0,id,aim}
  const inGame = (e) => !e.target.closest || !e.target.closest('.sheet,.icon,.pause');
  window.addEventListener('pointerdown', (e) => { if (!inGame(e) || performance.now() < ignoreUntil || st.mode !== 'play') return; audioInit(); aiming = { x0: e.clientX, y0: e.clientY, id: e.pointerId, aim: null }; });
  window.addEventListener('pointermove', (e) => { if (!aiming || e.pointerId !== aiming.id) return; aiming.aim = swipeToAim(e.clientX - aiming.x0, e.clientY - aiming.y0); TH.aimP = aiming.aim ? aiming.aim.p : 0; });
  const up = (e) => { if (!aiming || e.pointerId !== aiming.id) return; const a = swipeToAim(e.clientX - aiming.x0, e.clientY - aiming.y0); aiming = null; TH.aimP = 0; showAim(null);
    if (a) throwBag(a); else if (st.mode === 'play' && !st.started) { $('hint').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 300 }); } };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', (e) => { aiming = null; TH.aimP = 0; showAim(null); });
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  // ── 매 프레임 ──────────────────────────────────────────────────
  const camPos = new T.Vector3(0, 3, 6), camLook = new T.Vector3(0, 2.6, -7);
  let clock = 0;
  function animFigure(o, t, moving) { const ud = o.userData; if (ud.legs) { const s = moving ? Math.sin(t * 16) * 0.7 : 0; ud.legs[0].rotation.z = s; ud.legs[1].rotation.z = -s; } if (ud.tail) ud.tail.rotation.x = Math.sin(t * 18) * 0.6; }
  function bakUpdate(dt) {
    B.t += dt;
    // 장대 위치(거리)는 부드럽게
    rig.position.z += (-B.D - rig.position.z) * Math.min(1, dt * 3);
    const hx = B.slide * Math.sin(B.t * B.slideW + B.ph), th = B.swing * Math.sin(B.t * B.swingW * 1.0 + B.ph * 2), Lr = (ROPE_Y - BAK_Y) - B.R + B.bob * Math.sin(B.t * 1.3 + B.ph);
    pend.position.x = hx; pend.rotation.z = th; str.scale.y = Lr; str.position.y = -Lr / 2; bakG.position.y = -Lr - B.R;
    // 새 박이 뿅 나타남
    if (!B.ready && B.open === 0 && B.openV === 0) { B.growT += dt; const k = clamp(B.growT / 0.55, 0, 1); const e = k === 1 ? 1 : 1 - Math.pow(2, -9 * k) * Math.cos(k * 9); bakG.scale.setScalar(Math.max(0.001, e)); if (k >= 1) { B.ready = true; updHud(); } }
    else if (B.ready) { B.pop = Math.max(0, B.pop - dt); B.shake = Math.max(0, B.shake - dt * 4); const p = 1 + B.pop * 0.6; bakG.scale.set(p, 2 - p, p); bakG.rotation.z = Math.sin(clock * 50) * 0.12 * B.shake; }
    // 펑: 반쪽이 양옆으로 열리고 현수막이 내려옴
    if (B.openV || B.open) { B.openV += (-(B.open - 2.1) * 60 - B.openV * 6) * dt; B.open += B.openV * dt; B.halves.forEach((h) => (h.piv.rotation.z = h.side * B.open)); B.bannerK = Math.min(1, B.bannerK + dt * 2.2); const e = 1 - Math.pow(1 - B.bannerK, 3); B.banner.scale.y = Math.max(0.001, e); B.banner.rotation.y = Math.sin(clock * 2) * 0.15; bakG.scale.setScalar(1); bakG.rotation.z = 0; }
    if (B.nextT > 0) { B.nextT -= dt; if (B.nextT <= 0 && st.mode === 'play') setStage(st.stage + 1); }
    // 떨어지는 옛 박
    (B.olds || []).forEach((o) => { o.t += dt; o.g.position.y -= dt * (1 + o.t * 6); o.g.scale.setScalar(Math.max(0.001, 1 - o.t * 0.9)); if (o.t > 1.1) scene.remove(o.g); }); B.olds = (B.olds || []).filter((o) => o.t <= 1.1);
    bakG.getWorldPosition(vTmp); B.cx = vTmp.x; B.cy = vTmp.y + B.R * 0; B.cz = vTmp.z;
    // 박 중심: bakG 원점이 박 가운데
  }
  function bagUpdate(dt) {
    for (let i = bags.length - 1; i >= 0; i--) { const b = bags[i]; b.t += dt;
      if (b.state === 'fly' || b.state === 'drop') {
        const n = 3, h = dt / n;
        for (let k = 0; k < n && (b.state === 'fly' || b.state === 'drop'); k++) {
          b.v.y -= GRAV * h; if (b.state === 'fly') b.v.x += wind * h; b.p.addScaledVector(b.v, h);
          if (b.state === 'fly') {
            // 박에 맞았나
            if (B.ready) { const dx = b.p.x - B.cx, dy = b.p.y - B.cy, dz = b.p.z - B.cz, d = Math.hypot(dx, dy, dz); if (d < B.R + 0.27) { const perfect = Math.hypot(dx, dy) < B.R * 0.42; b.state = 'drop'; b.hit = true; b.v.set(dx * 3 + rnd(-1, 1), 2.5, 1.2); onHit(b, perfect); } }
            else if (B.halves.length && Math.hypot(b.p.x - B.cx, b.p.y - B.cy, b.p.z - B.cz) < B.R + 0.2) { b.state = 'drop'; b.grace = true; b.v.set(rnd(-1, 1), 1.5, 2); }
            if (balloon && balloon.state === 'fly') { const bp = balloon.g.position; if (Math.hypot(b.p.x - bp.x, b.p.y - (bp.y + 1.3), b.p.z - bp.z) < 0.95) { b.state = 'drop'; b.grace = true; b.v.multiplyScalar(-0.2); eatItem(); } }
            if (bigBall) { const gp = bigBall.g.position, dx = b.p.x - gp.x, dy = b.p.y - gp.y, dz = b.p.z - gp.z, d = Math.hypot(dx, dy, dz); if (d < bigBall.r + 0.15) { vA.set(dx, dy, dz).normalize(); const vn = b.v.dot(vA); b.v.addScaledVector(vA, -1.6 * vn).multiplyScalar(0.55); b.p.copy(gp).addScaledVector(vA, bigBall.r + 0.16); b.state = 'drop'; sfx('boing'); floatText('통!', b.p.x, b.p.y + 0.4, b.p.z, '', 0.6); } }
          }
          const r2 = Math.hypot(b.p.x, b.p.z + 6);
          if (b.p.y <= 0.1 && r2 < 15.2) { b.p.y = 0.1; const missed = !b.hit; b.state = 'ground'; b.t = 0; sfx('miss'); burst(b.p.x, 0.1, b.p.z, ['#ead3a6', '#d9bf8f'], 4, 1, 1.2); if (missed) { onMiss(b, b.p.x, b.p.z); if (PUP.state === 'idle' && st.mode === 'play') { PUP.state = 'go'; PUP.bag = b; b.state = 'wait'; } } }
          else if (b.p.y <= -0.25 && r2 >= 15.2) { b.state = 'sea'; b.t = 0; ripple(b.p.x, b.p.z, -0.26, 1); sfx('splash'); if (!b.hit) onMiss(b, b.p.x, b.p.z); }
        }
        b.m.position.copy(b.p); b.m.rotation.x += dt * b.spin; b.m.rotation.z += dt * b.spin * 0.6;
      } else if (b.state === 'ground') { if (b.t > 2.2) { b.m.scale.multiplyScalar(1 - dt * 6); if (b.t > 2.6) removeBag(b); } }
      else if (b.state === 'sea') { b.p.y -= dt * 0.6; b.m.position.copy(b.p); if (b.t > 0.8) removeBag(b); }
    }
  }
  function pupUpdate(dt) {
    const tgt = PUP.state === 'go' && PUP.bag ? PUP.bag.p : PUP.home; if (PUP.state === 'go' && (!PUP.bag || !bags.includes(PUP.bag))) PUP.state = 'back';
    if (PUP.state === 'idle') { pup.position.lerp(PUP.home, Math.min(1, dt * 4)); pup.rotation.y = Math.PI / 2 + Math.sin(clock * 0.7) * 0.4; animFigure(pup, clock, false); pup.position.y = 0; return; }
    const to = PUP.state === 'go' ? tgt : PUP.home; vA.set(to.x - pup.position.x, 0, to.z - pup.position.z); const d = vA.length();
    if (d < 0.35) { if (PUP.state === 'go') { PUP.state = 'back'; PUP.carry = PUP.bag; PUP.bag = null; PUP.carry.state = 'carried'; } else { PUP.state = 'idle'; PUP.bag = null; if (PUP.carry) { removeBag(PUP.carry); PUP.carry = null; if (Math.random() < 0.5) sfx('dog'); } } }
    else { vA.multiplyScalar(Math.min(d, dt * 6.5) / d); pup.position.add(vA); pup.rotation.y = -Math.atan2(to.z - pup.position.z, to.x - pup.position.x); pup.position.y = Math.abs(Math.sin(clock * 14)) * 0.12; animFigure(pup, clock, true); }
    if (PUP.carry) { vB.set(0.45, 0.42, 0).applyEuler(pup.rotation).add(pup.position); PUP.carry.p.copy(vB); PUP.carry.m.position.copy(vB); }
  }
  function update(dt) {
    clock += dt;
    const play = st.mode === 'play';
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('on'); }
    if (play) {
      st.cool = Math.max(0, st.cool - dt);
      if (st.started) { st.time -= dt; const sec = Math.ceil(st.time); if (st.time < 5 && sec !== st.lastSec && sec > 0) sfx('tick'); st.lastSec = sec;
        if (st.time <= 0) { st.time = 0; st.mode = 'over'; st.overT = 0; sfx('whistle', true); aiming = null; showAim(null); floatText('운동회 끝!', B.cx, B.cy + 1, B.cz, 'big', 1.4); } }
      updTime();
      if (st.fever > 0) { st.fever -= dt; const el = document.getElementById('fvT'); if (el) el.textContent = Math.max(0, Math.ceil(st.fever)); if (st.fever <= 0) $('fever').classList.remove('on'); }
      if (st.started) { st.nextItem -= dt; if (st.nextItem <= 0 && !balloon) { spawnBalloon(); st.nextItem = rnd(13, 17); }
        if (cfg.ball) { st.nextBall -= dt; if (st.nextBall <= 0 && !bigBall) { spawnBall(); st.nextBall = rnd(4.5, 7.5); } } }
    }
    if (st.mode === 'over') { st.overT += dt; if (st.overT > 1.4) endGame(); }
    bakUpdate(dt); bagUpdate(dt); pupUpdate(dt);
    if (aiming && aiming.aim && play) showAim(aiming.aim); else if (!aiming) showAim(null);
    // 풍선
    if (balloon) { const g = balloon.g; balloon.t += dt;
      if (balloon.state === 'fly') { g.position.x += balloon.dir * dt * (1.5 + Math.min(1, st.stage * 0.1)); g.position.y = 5.0 + Math.sin(balloon.t * 1.8) * 0.35; g.position.z += (-(B.D - 1.4) - g.position.z) * dt; g.rotation.z = Math.sin(balloon.t * 2) * 0.08; balloon.it.rotation.y += dt * 1.5; if (Math.abs(g.position.x) > 8) { scene.remove(g); balloon = null; } }
      else { balloon.v.y -= 9 * dt; g.position.addScaledVector(balloon.v, dt); balloon.it.rotation.y += dt * 8; if (Math.random() < dt * 20) burst(g.position.x, g.position.y + 0.4, g.position.z, ['#ffc933', '#ffffff'], 1, 0.6, 1); if (g.position.y < -1) { scene.remove(g); balloon = null; } } }
    // 큰 공
    if (bigBall) { const g = bigBall.g; bigBall.t += dt; g.position.x += bigBall.dir * bigBall.sp * dt; g.position.y = bigBall.r + Math.abs(Math.sin(bigBall.t * 2.1)) * (BAK_Y + 0.4 - bigBall.r); if (g.position.y < bigBall.r + 0.05 && !bigBall.thud) { bigBall.thud = true; burst(g.position.x, 0.1, g.position.z, ['#ead3a6'], 4, 1, 1); } else if (g.position.y > bigBall.r + 0.3) bigBall.thud = false; g.position.z += (-(B.D - 1.3) - g.position.z) * dt; bigBall.inner.rotation.z -= bigBall.dir * bigBall.sp * dt / bigBall.r; if (Math.abs(g.position.x) > 8.5) { scene.remove(g); bigBall = null; } }
    // 던지는 아이
    { const ud = thrower.userData; TH.throwT = Math.min(1, TH.throwT + dt * 4);
      const target = aiming && aiming.aim ? -1.2 - aiming.aim.p * 1.4 : TH.throwT < 1 ? lerp(-2.6, 1.8, Math.min(1, TH.throwT * 2.2)) : 0.15 * Math.sin(clock * 2);
      ud.arms[1].rotation.z += (target - ud.arms[1].rotation.z) * Math.min(1, dt * (TH.throwT < 1 ? 30 : 12)); ud.arms[0].rotation.z = Math.sin(clock * 2) * 0.1 + (st.jump > 0.5 ? -2 : 0);
      const lean = aiming && aiming.aim ? -0.08 : TH.throwT < 0.6 ? 0.18 * Math.sin(TH.throwT / 0.6 * Math.PI) : 0; ud.body.rotation.z = lean;
      if (aiming && aiming.aim) thrower.rotation.y = Math.PI / 2 - aiming.aim.yaw * 0.6; }
    // 응원단
    st.jump = Math.max(0, st.jump - dt * 2.5);
    crowd.forEach((c, i) => { const o = c.o, ud = o.userData;
      if (c.state === 'run') { vA.set(c.x - o.position.x, 0, c.z - o.position.z); const d = vA.length(); if (d < 0.08) { c.state = 'cheer'; o.position.set(c.x, 0, c.z); } else { vA.multiplyScalar(Math.min(d, dt * 6) / d); o.position.add(vA); o.rotation.y = -Math.atan2(vA.z, vA.x); o.position.y = Math.abs(Math.sin(clock * 14 + i)) * 0.12; animFigure(o, clock + i, true); } }
      else { o.rotation.y = -Math.PI / 2 + Math.sin(clock + c.ph) * 0.2; o.position.y = Math.abs(Math.sin(clock * 5 + c.ph)) * 0.08 + st.jump * 0.45 * Math.abs(Math.sin(c.ph + 1)); ud.arms.forEach((a, k) => (a.rotation.z = 0, a.rotation.x = (k ? -1 : 1) * (2.6 + Math.sin(clock * 9 + c.ph + k) * 0.4))); animFigure(o, clock, false); } });
    sideFolk.forEach((f) => { f.o.position.y = Math.abs(Math.sin(clock * 4 + f.ph)) * 0.08 + st.jump * 0.25; animFigure(f.o, clock + f.ph, false); if (f.o.userData.arms) f.o.userData.arms.forEach((a, k) => (a.rotation.x = (k ? -1 : 1) * (1.5 + Math.sin(clock * 6 + f.ph) * 0.6))); });
    // 꾸밈
    flags.forEach((f) => { f.f.rotation.x = Math.sin(clock * 3 + f.ph) * 0.35; });
    windFlag.rotation.y = (wind >= 0 ? 0 : Math.PI) + Math.sin(clock * 6) * 0.15 * (0.3 + Math.abs(wind) / 3); windFlag.scale.x = 0.4 + Math.min(1, Math.abs(wind) / 2.5) * 0.8;
    boats.forEach((b) => { b.g.position.y = Math.sin(clock * 1.5 + b.ph) * 0.05; b.g.rotation.z = Math.sin(clock * 1.2 + b.ph) * 0.05; });
    if (schoolM) schoolM.userData.flag.rotation.y = Math.sin(clock * 2.4) * 0.25;
    birds.forEach((b) => { const a = clock * 0.3 + b.ph; b.b.position.set(Math.cos(a) * b.r * 1.6, 7 + Math.sin(clock + b.ph) * 0.4, -10 + Math.sin(a) * b.r); b.b.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); b.wings.forEach((w, i) => { w.rotation.x = Math.sin(clock * 9 + b.ph) * 0.6 * (i ? -1 : 1); }); });
    rings.forEach((r) => { r.t += dt; const k = r.t / 0.9; r.m.scale.setScalar(1 + k * 3 * r.big); r.m.material.opacity = 0.8 * (1 - k); }); for (let i = rings.length - 1; i >= 0; i--) if (rings[i].t > 0.9) { scene.remove(rings[i].m); rings[i].m.geometry.dispose(); rings[i].m.material.dispose(); rings.splice(i, 1); }
    glints.forEach((g) => { g.m.position.set(g.ox * 1.4, -0.27, -6 + g.oz * 1.3); g.m.material.opacity = 0.15 + Math.max(0, Math.sin(clock * 1.3 + g.ph)) * 0.5; });
    parts.forEach((p) => { if (!p.m.visible) return; p.t += dt; if (p.t > p.life) { p.m.visible = false; return; } p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5; p.m.scale.multiplyScalar(1 - dt * 1.2); });
    confetti.forEach((c) => { if (!c.m.visible) return; c.t += dt; if (c.t > c.life || c.m.position.y < 0.02) { c.m.visible = false; return; } c.v.multiplyScalar(1 - Math.min(1, dt * 2.2)); c.v.y -= 2.2 * dt; c.m.position.addScaledVector(c.v, dt); c.m.position.x += Math.sin(clock * 5 + c.rs.x) * dt * 0.4; c.m.rotation.x += c.rs.x * dt; c.m.rotation.y += c.rs.y * dt; c.m.rotation.z += c.rs.z * dt; });
    // 카메라
    const portrait = cam.aspect < 0.9;
    if (st.mode === 'title' || st.mode === 'end') {
      const a = Math.sin(clock * 0.2) * 0.5; vTmp.set(Math.sin(a) * 9, portrait ? 6.5 : 5.5, -6 + Math.cos(a) * (portrait ? 13 : 11)); camPos.lerp(vTmp, 1 - Math.exp(-dt * 1.5)); camLook.lerp(vTmp.set(0, portrait ? 1.2 : 2, -7.5), 1 - Math.exp(-dt * 2));
    } else {
      const fx = clamp(B.cx, -3, 3);
      vTmp.set(fx * 0.12, portrait ? 2.4 : 2.3, portrait ? 5.2 : 5.6); camPos.lerp(vTmp, 1 - Math.exp(-dt * 3)); camLook.lerp(vTmp.set(fx * 0.3, portrait ? 3.5 : 3.0, -8), 1 - Math.exp(-dt * 3));
    }
    st.shake = Math.max(0, st.shake - dt * 0.8); st.kick = Math.max(0, st.kick - dt * 6);
    cam.position.copy(camPos); if (st.shake > 0) cam.position.add(vTmp.set((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake, 0));
    cam.lookAt(camLook); const fov = (portrait ? 64 : 50) - st.kick; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix(); }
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
  // 시험용: 지금 박을 맞히는 겨냥값 찾기
  function bakAt(ahead) { const t = B.t + ahead, hx = B.slide * Math.sin(t * B.slideW + B.ph), th = B.swing * Math.sin(t * B.swingW + B.ph * 2), L = (ROPE_Y - BAK_Y) + B.bob * Math.sin(t * 1.3 + B.ph); return { x: hx + L * Math.sin(th), y: ROPE_Y - L * Math.cos(th) }; }
  function solveAim(lead = true) { let best = null; for (let yi = -28; yi <= 28; yi++) for (let pi = 0; pi <= 60; pi++) { const yaw = yi * 0.025, p = pi * 0.02; velFrom(p, yaw, vA); const tz = (B.D + HAND.z) / -vA.z; const x = HAND.x + vA.x * tz + 0.5 * wind * tz * tz, y = HAND.y + vA.y * tz - 0.5 * GRAV * tz * tz; const c = lead ? bakAt(tz) : { x: B.cx, y: B.cy }; const err = Math.hypot(x - c.x, y - c.y); if (!best || err < best.err) best = { p, yaw, err }; } return best; }
  window.__bak = { st, B, setStage, eatItem: () => { if (!balloon) spawnBalloon(); eatItem(); }, startGame, loadSchool, SCH, throwBag, solveAim, swipeToAim, get cfg() { return cfg; } };
})();
