/* 작은학교 텃밭 일손 (v2, 2026-12-11) — 학교 안 텃밭, 학교 강아지 바둑이·고양이 나비·두더지
   손가락으로 쓱 그어 잡초를 뽑고 반짝이는(익은) 작물을 거둠. 덜 자란 싹을 건드리면 하트 -1(3개).
   잡초는 퍼지고, 작물 옆에 오래 두면 작물이 시듦. 까치는 익은 작물을 쪼아 먹음(그어서 쫓기). 가끔 왕고구마(세 번 긋기).
   three.js r170(window.THREE), schools.js(window.SCHOOLS) 필요. 그림·소리는 모두 코드로 직접 만든 것. */
(() => {
  'use strict';
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SITE = '/schools/', GAME = 60;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const SCH = (window.SCHOOLS || []).length ? window.SCHOOLS : [{ slug: '', name: '작은초등학교', short: '작은초', sido: '전남', sg: '', students: 30, classes: 6, teachers: 8, title: '', first: '', fact: '', evidence: '' }];
  const order = SCH.map((_, i) => i); { let s = 20261210; for (let i = order.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } }
  let schoolIdx = order[Math.floor((Date.now() + 9 * 3600e3) / 86400e3) % order.length];
  let school = SCH[schoolIdx];

  // ── 렌더러 ──
  const canvas = $('cv');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.background = new T.Color('#cfeafb'); scene.fog = new T.Fog('#cfeafb', 30, 70);
  const cam = new T.PerspectiveCamera(50, 1, 0.1, 200);
  scene.add(new T.HemisphereLight('#ffffff', '#9fcf9f', 1.8));
  const sun = new T.DirectionalLight('#fff1d6', 2.4); sun.position.set(7, 16, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 }); sun.shadow.bias = -0.0006;
  scene.add(sun);
  const mc = {};
  const M = (c) => mc[c] || (mc[c] = new T.MeshLambertMaterial({ color: c }));
  const add = (g, m, x = 0, y = 0, z = 0, p = scene, sh = true) => { const o = new T.Mesh(g, typeof m === 'string' ? M(m) : m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; p.add(o); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), sph = (r, s = 10) => new T.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0)), cyl = (a, b, h, s = 10) => new T.CylinderGeometry(a, b, h, s), cone = (r, h, s = 6) => new T.ConeGeometry(r, h, s);
  const grp = (p = scene) => { const g = new T.Group(); p.add(g); return g; };

  // ── 밭 ──
  const COLS = 5, ROWS = 6, CW = 1.5, CD = 1.45;
  const cellX = (c) => (c - (COLS - 1) / 2) * CW, cellZ = (r) => (r - (ROWS - 1) / 2) * CD - 0.4;
  add(new T.PlaneGeometry(120, 120), '#a6dbb5', 0, 0, 0, scene, false).rotation.x = -Math.PI / 2;
  add(box(COLS * CW + 0.6, 0.2, ROWS * CD + 0.6), '#7a4f33', 0, 0.0, cellZ(2.5), scene, false);
  for (let c = 0; c < COLS; c++) { const r = add(box(CW * 0.78, 0.26, ROWS * CD + 0.1), '#9a6644', cellX(c), 0.12, cellZ(2.5)); r.receiveShadow = true; add(box(CW * 0.6, 0.02, ROWS * CD), '#a8724d', cellX(c), 0.26, cellZ(2.5), scene, false); }
  // 울타리·나무·집·리어카
  for (let i = 0; i < 14; i++) { const x = -4.6 + i * 0.7; add(box(0.1, 0.6, 0.1), '#e8d3b0', x, 0.3, cellZ(-1.2)); }
  add(box(9.4, 0.08, 0.06), '#e8d3b0', 0, 0.45, cellZ(-1.2)); add(box(9.4, 0.08, 0.06), '#e8d3b0', 0, 0.25, cellZ(-1.2));
  function tree(x, z, s) { const g = grp(); g.position.set(x, 0, z); g.scale.setScalar(s); add(cyl(0.12, 0.16, 0.8, 6), '#8a5a3b', 0, 0.4, 0, g); add(new T.IcosahedronGeometry(0.75, 0), Math.random() < 0.5 ? '#4fae74' : '#6cc28c', 0, 1.25, 0, g); }
  [[-5.2, -6.5, 1.2], [5.0, -6.8, 1.4], [-6.0, -2, 1], [6.2, -1.5, 1.1], [-6.2, 3, 1.2], [6.3, 3.4, 1]].forEach((t) => tree(...t));
  // 학교 건물(2층, 창가에 친구들)
  const kids = [];
  { const h = grp(); h.position.set(-0.6, 0, -8.4);
    add(box(7.4, 2.6, 1.8), '#fffaf0', 0, 1.3, 0, h); add(box(7.7, 0.22, 2.1), '#1b3a8c', 0, 2.7, 0, h); add(box(1.6, 3.4, 1.9), '#ffe9a8', 0.2, 1.7, 0.05, h); add(box(1.8, 0.22, 2.1), '#1b3a8c', 0.2, 3.5, 0.05, h);
    const clk = add(cyl(0.34, 0.34, 0.06, 18), '#ffffff', 0.2, 2.75, 1.03, h); clk.rotation.x = Math.PI / 2; add(box(0.04, 0.24, 0.02), '#17213f', 0.2, 2.8, 1.07, h); add(box(0.18, 0.04, 0.02), '#17213f', 0.27, 2.75, 1.07, h);
    add(box(0.9, 1.1, 0.05), '#8fc4ff', 0.2, 0.55, 0.96, h);
    const KC = ['#ffcf9e', '#f2b583', '#ffd8b1'], HAIR = ['#2b2b38', '#4a2f22', '#17213f'];
    [-3, -2, -1.2, 1.6, 2.4, 3.2].forEach((x, i) => [0.7, 1.9].forEach((y, j) => { add(box(0.62, 0.62, 0.05), '#ffd45c', x - 0.4, y, 0.91, h);
      if ((i + j) % 2 === 0) { const k = grp(h); k.position.set(x - 0.4, y - 0.12, 0.93); add(sph(0.17, 8), KC[(i + j) % 3], 0, 0, 0, k); add(sph(0.18, 8), HAIR[i % 3], 0, 0.07, -0.03, k).scale.set(1, 0.7, 1); kids.push({ k, ph: i * 1.7 + j }); } }));
    add(cyl(0.04, 0.04, 3.6, 6), '#d9dde8', 4.6, 1.8, 0.6, h); const fl = add(box(0.7, 0.45, 0.02), '#ffffff', 4.97, 3.3, 0.6, h); add(sph(0.11, 10), '#e5484d', 4.97, 3.3, 0.62, h);
    add(new T.PlaneGeometry(10, 3.2), '#e9d6a6', 0, 0.02, 2.2, h, false).rotation.x = -Math.PI / 2; // 운동장 흙
  }
  // 텃밭 팻말
  const signCv = document.createElement('canvas'); signCv.width = 256; signCv.height = 96; const signTex = new T.CanvasTexture(signCv);
  { const sg = grp(); sg.position.set(-3.0, 0, cellZ(-0.95)); add(box(0.08, 0.9, 0.08), '#8a5a3b', 0, 0.45, 0, sg); const pl = new T.Mesh(new T.BoxGeometry(1.5, 0.56, 0.06), [M('#c98b5a'), M('#c98b5a'), M('#c98b5a'), M('#c98b5a'), new T.MeshLambertMaterial({ map: signTex }), M('#c98b5a')]); pl.position.set(0.3, 0.95, 0); pl.castShadow = true; sg.add(pl); sg.rotation.y = 0.12; }
  function drawSign() { const c = signCv.getContext('2d'); c.fillStyle = '#f6e3bf'; c.fillRect(0, 0, 256, 96); c.strokeStyle = '#8a5a3b'; c.lineWidth = 8; c.strokeRect(4, 4, 248, 88); c.fillStyle = '#5a3a22'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 40px "Gothic A1", sans-serif'; const n = (school.short || '작은초') + ' 텃밭'; c.font = `900 ${n.length > 7 ? 32 : 40}px "Gothic A1", sans-serif`; c.fillText(n, 128, 50); signTex.needsUpdate = true; }
  const cart = grp(); cart.position.set(0, 0, cellZ(ROWS - 1) + 2.1);
  add(box(2.0, 0.6, 1.0), '#ffd45c', 0, 0.55, 0, cart); add(box(1.8, 0.1, 0.8), '#c98b5a', 0, 0.82, 0, cart);
  [-1, 1].forEach((sd) => { const w = add(cyl(0.32, 0.32, 0.12, 12), '#17213f', sd * 1.05, 0.32, 0, cart); w.rotation.z = Math.PI / 2; });
  add(box(0.08, 0.08, 1.2), '#8a5a3b', 1.4, 0.6, 0.0, cart).rotation.z = 0.3;
  const cartPile = grp(cart); cartPile.position.y = 0.86;

  // ── 모형 ──
  const KINDS = { cabbage: { name: '배추', pts: 20 }, radish: { name: '무', pts: 25 }, pepper: { name: '고추', pts: 15 }, potato: { name: '고구마', pts: 30 } };
  function cropModel(kind) {
    const g = new T.Group();
    if (kind === 'cabbage') { add(sph(0.36, 12), '#9fd37f', 0, 0.28, 0, g).scale.set(1, 0.85, 1); for (let i = 0; i < 5; i++) { const l = add(sph(0.26, 8), '#6cc28c', Math.cos(i * 1.26) * 0.28, 0.16, Math.sin(i * 1.26) * 0.28, g); l.scale.set(1, 0.45, 0.8); l.rotation.y = -i * 1.26; } }
    else if (kind === 'radish') { add(cyl(0.16, 0.13, 0.32, 10), '#f4f1e8', 0, 0.12, 0, g); for (let i = 0; i < 4; i++) { const l = add(box(0.1, 0.5, 0.04), '#5fb878', Math.cos(i * 1.57) * 0.07, 0.5, Math.sin(i * 1.57) * 0.07, g); l.rotation.z = Math.cos(i * 1.57) * 0.4; l.rotation.x = Math.sin(i * 1.57) * 0.4; } }
    else if (kind === 'pepper') { add(new T.IcosahedronGeometry(0.34, 0), '#4fae74', 0, 0.42, 0, g); add(cyl(0.04, 0.05, 0.3, 6), '#3f7f4f', 0, 0.15, 0, g); for (let i = 0; i < 5; i++) { const p = add(cone(0.06, 0.26, 6), '#e5484d', Math.cos(i * 1.26) * 0.3, 0.38, Math.sin(i * 1.26) * 0.3, g); p.rotation.x = Math.PI; } }
    else { for (let i = 0; i < 4; i++) { const l = add(sph(0.16, 6), '#7aa35a', Math.cos(i * 1.57) * 0.22, 0.18, Math.sin(i * 1.57) * 0.22, g); l.scale.set(1, 0.4, 1); } add(sph(0.2, 10), '#b04a7a', 0.05, 0.08, 0.05, g).scale.set(1.4, 0.8, 0.9); }
    return g;
  }
  function sproutModel() { const g = new T.Group(); add(cyl(0.02, 0.025, 0.2, 5), '#5fb878', 0, 0.1, 0, g); [-1, 1].forEach((sd) => { const l = add(sph(0.1, 6), '#8fdc7f', sd * 0.09, 0.22, 0, g); l.scale.set(1, 0.35, 0.6); l.rotation.z = sd * 0.4; }); return g; }
  function weedModel() { const g = new T.Group(); for (let i = 0; i < 6; i++) { const b = add(cone(0.06, rnd(0.35, 0.6), 4), i % 2 ? '#3d7d3a' : '#2f6a33', Math.cos(i * 1.05) * 0.12, 0.2, Math.sin(i * 1.05) * 0.12, g); b.rotation.z = Math.cos(i * 1.05) * 0.35; b.rotation.x = Math.sin(i * 1.05) * 0.35; } return g; }
  function birdModel() { const g = new T.Group(), b = grp(g); add(box(0.42, 0.22, 0.22), '#17213f', 0, 0, 0, b); add(box(0.2, 0.12, 0.23), '#ffffff', 0.02, -0.03, 0, b); add(box(0.18, 0.18, 0.18), '#17213f', 0.26, 0.08, 0, b); add(cone(0.05, 0.14, 4), '#ffb800', 0.4, 0.07, 0, b).rotation.z = -Math.PI / 2; add(box(0.34, 0.04, 0.12), '#17213f', -0.34, 0.04, 0, b);
    const wings = [-1, 1].map((sd) => { const w = grp(b); w.position.set(0, 0.08, sd * 0.11); add(box(0.3, 0.03, 0.34), '#1f3a7a', 0, 0, sd * 0.17, w); return w; }); g.userData = { wings, body: b }; return g; }
  function dogModel() { const g = new T.Group(), b = grp(g); const W = '#fffaf0', K = '#2b2b38';
    add(box(0.62, 0.32, 0.34), W, 0, 0.42, 0, b); add(box(0.24, 0.2, 0.36), K, -0.12, 0.5, 0, b); const hd = grp(b); hd.position.set(0.36, 0.66, 0); add(box(0.32, 0.3, 0.3), W, 0, 0, 0, hd); add(box(0.14, 0.12, 0.18), W, 0.2, -0.06, 0, hd); add(box(0.06, 0.06, 0.08), K, 0.28, -0.02, 0, hd);
    [-1, 1].forEach((sd) => { add(box(0.1, 0.18, 0.08), K, -0.04, 0.16, sd * 0.15, hd).rotation.x = sd * 0.3; add(box(0.05, 0.05, 0.02), K, 0.12, 0.05, sd * 0.1, hd); add(box(0.04, 0.04, 0.02), '#ff8fa3', 0.32, -0.1, sd * 0.01, hd); });
    const legs = [[0.2, 0.12], [0.2, -0.12], [-0.2, 0.12], [-0.2, -0.12]].map(([x, z]) => { const l = grp(b); l.position.set(x, 0.3, z); add(box(0.1, 0.26, 0.1), W, 0, -0.13, 0, l); return l; });
    const tail = grp(b); tail.position.set(-0.31, 0.52, 0); add(box(0.06, 0.26, 0.06), W, 0, 0.12, 0, tail); tail.rotation.z = -0.5;
    g.userData = { legs, tail, head: hd, body: b }; return g; }
  function catModel() { const g = new T.Group(), b = grp(g); const O = '#ffb05c', S = '#e58a3a';
    const bd = add(sph(0.26, 10), O, 0, 0.26, 0, b); bd.scale.set(1.4, 0.8, 1); add(box(0.08, 0.04, 0.4), S, -0.05, 0.43, 0, b); add(box(0.08, 0.04, 0.4), S, 0.12, 0.42, 0, b);
    const hd = grp(b); hd.position.set(0.34, 0.36, 0); add(sph(0.18, 10), O, 0, 0, 0, hd); [-1, 1].forEach((sd) => { add(cone(0.07, 0.14, 4), O, 0.0, 0.17, sd * 0.1, hd); add(box(0.02, 0.02, 0.06), '#17213f', 0.16, 0.03, sd * 0.07, hd); }); add(box(0.03, 0.03, 0.04), '#ff8fa3', 0.18, -0.02, 0, hd);
    const tail = grp(b); tail.position.set(-0.34, 0.24, 0); add(cyl(0.04, 0.05, 0.5, 6), S, 0, 0.22, 0, tail); tail.rotation.z = 0.9;
    g.userData = { tail, head: hd, body: b }; return g; }
  function moleModel() { const g = new T.Group(); const md = add(sph(0.36, 10), '#7a4f33', 0, 0.05, 0, g); md.scale.set(1, 0.4, 1); const m = grp(g); add(sph(0.2, 10), '#5b4636', 0, 0, 0, m).scale.set(1, 1.2, 1); add(sph(0.06, 8), '#ff8fa3', 0, 0.02, 0.19, m); [-1, 1].forEach((sd) => { add(sph(0.025, 6), '#000000', sd * 0.08, 0.1, 0.16, m); add(box(0.12, 0.04, 0.08), '#e8c3a6', sd * 0.16, -0.08, 0.1, m); }); m.position.y = -0.3; g.userData = { m }; return g; }
  const ringGeo = new T.RingGeometry(0.42, 0.55, 28);
  const glowMat = new T.MeshBasicMaterial({ color: '#ffd45c', transparent: true, opacity: 0.85, depthWrite: false });
  const kingMat = new T.MeshBasicMaterial({ color: '#c06bff', transparent: true, opacity: 0.85, depthWrite: false });
  const warnMat = new T.MeshBasicMaterial({ color: '#ff6b5c', transparent: true, opacity: 0.7, depthWrite: false });
  const petMat = new T.MeshBasicMaterial({ color: '#ff8fb8', transparent: true, opacity: 0.9, depthWrite: false });
  const petRing = new T.RingGeometry(0.5, 0.64, 28);

  // ── 소리 ──
  const A = { ctx: null, out: null, on: true };
  try { A.on = localStorage.getItem('ieum-farm-sound') !== '0'; } catch (e) {}
  let nb = null;
  function audio() { if (!A.ctx) { try { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); A.out = A.ctx.createGain(); A.out.gain.value = A.on ? 0.7 : 0; A.out.connect(A.ctx.destination); nb = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { return; } } if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); }
  function tone(f, t = 0, dur = 0.25, vol = 0.1, type = 'sine', f2) { if (!A.ctx || !A.on) return; const o = A.ctx.createOscillator(), gn = A.ctx.createGain(), at = A.ctx.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + dur * 0.8); gn.gain.setValueAtTime(0.0001, at); gn.gain.exponentialRampToValueAtTime(vol, at + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(gn); gn.connect(A.out); o.start(at); o.stop(at + dur + 0.05); }
  function noise(dur, f, vol, type = 'bandpass', t = 0, f2) { if (!A.ctx || !A.on) return; const s = A.ctx.createBufferSource(), b = A.ctx.createBiquadFilter(), gn = A.ctx.createGain(), at = A.ctx.currentTime + t; s.buffer = nb; b.type = type; b.frequency.setValueAtTime(f, at); if (f2) b.frequency.exponentialRampToValueAtTime(f2, at + dur); b.Q.value = 1.2; gn.gain.setValueAtTime(vol, at); gn.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(b); b.connect(gn); gn.connect(A.out); s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.05); }
  const P5 = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568, 1760, 2093];
  const sfx = {
    swish() { noise(0.16, 900, 0.12, 'bandpass', 0, 3500); },
    weed(n) { tone(220, 0, 0.1, 0.12, 'square', 120); noise(0.08, 400, 0.15, 'lowpass'); tone(P5[Math.min(10, n)], 0.02, 0.15, 0.06, 'triangle'); },
    harvest(n) { const f = P5[Math.min(10, n + 2)]; tone(f, 0, 0.3, 0.1, 'triangle'); tone(f * 1.5, 0.06, 0.3, 0.06); },
    bad() { tone(200, 0, 0.35, 0.14, 'sawtooth', 90); },
    wilt() { tone(330, 0, 0.5, 0.06, 'triangle', 160); },
    bird() { tone(1800, 0, 0.08, 0.06, 'square', 1200); tone(1700, 0.1, 0.08, 0.06, 'square', 1100); },
    king() { [0, 2, 4, 5, 7, 9, 10].forEach((n, i) => tone(P5[n], i * 0.06, 0.25, 0.08, 'square')); },
    hit() { tone(330, 0, 0.12, 0.1, 'triangle', 500); noise(0.1, 300, 0.2, 'lowpass'); },
    bark() { tone(520, 0, 0.09, 0.14, 'square', 330); tone(560, 0.14, 0.09, 0.14, 'square', 360); },
    meow() { tone(700, 0, 0.35, 0.09, 'triangle', 1100); tone(1100, 0.2, 0.25, 0.06, 'triangle', 600); },
    pop() { tone(300, 0, 0.12, 0.1, 'sine', 900); },
    bonk() { tone(180, 0, 0.12, 0.16, 'square', 90); noise(0.08, 800, 0.2); },
    bell() { [4, 2, 0, 2, 4, 4, 4].forEach((n, i) => tone(P5[n], i * 0.26, 0.8, 0.08)); },
  };
  const SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  const sndIcon = () => { $('snd').innerHTML = A.on ? SND_ON : SND_OFF; };
  $('snd').addEventListener('click', (e) => { e.stopPropagation(); audio(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.7 : 0; try { localStorage.setItem('ieum-farm-sound', A.on ? '1' : '0'); } catch (x) {} sndIcon(); });
  sndIcon();
  const vib = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  // ── 효과 ──
  const fxEl = $('fx'), floats = [];
  function float(text, x, y, z, cls = '', life = 0.9) { const el = document.createElement('div'); el.className = 'ft ' + cls; el.textContent = text; fxEl.appendChild(el); floats.push({ el, p: new T.Vector3(x, y, z), t: 0, life }); }
  const parts = [], pg = box(0.1, 0.1, 0.1);
  for (let i = 0; i < 160; i++) { const m = new T.Mesh(pg, M('#7a4f33')); m.visible = false; scene.add(m); parts.push({ m, v: new T.Vector3(), t: 0, life: 0 }); }
  let pi = 0;
  function burst(x, y, z, cols, n = 10, sp = 2.5, up = 3) { for (let k = 0; k < n; k++) { const p = parts[pi++ % parts.length]; p.m.material = M(cols[k % cols.length]); p.m.position.set(x, y, z); p.m.visible = true; p.m.scale.setScalar(rnd(0.6, 1.4)); const a = Math.random() * 6.28, s = sp * rnd(0.3, 1); p.v.set(Math.cos(a) * s, up * rnd(0.6, 1.2), Math.sin(a) * s); p.t = 0; p.life = rnd(0.5, 0.9); } }
  function flash(op) { const f = $('flash'); f.style.background = '#fff6dc'; f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; }); }
  let toastT = 0;
  function toast(b, s, d = 3) { const t = $('toast'); t.querySelector('b').textContent = b; t.querySelector('span').textContent = s || ''; t.querySelector('span').style.display = s ? '' : 'none'; t.classList.add('on'); toastT = d; }
  const flyers = []; // 날아가는 작물/잡초

  // ── 상태 ──
  let st = { mode: 'title' };
  const cells = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) cells.push({ r, c, x: cellX(c), z: cellZ(r), s: 'empty', t: 0, o: null, ring: null });
  const nb4 = (cl) => cells.filter((q) => Math.abs(q.r - cl.r) + Math.abs(q.c - cl.c) === 1);
  const free = (q) => q.s === 'empty' && !q.cat && !q.mole;
  function clearCell(cl) { if (cl.o) scene.remove(cl.o); if (cl.ring) scene.remove(cl.ring); cl.o = null; cl.ring = null; cl.s = 'empty'; cl.t = 0; cl.hits = 0; cl.bird = null; cl.choke = 0; cl.king = false; }
  function setCell(cl, s, kind) {
    clearCell(cl); cl.s = s; cl.kind = kind; cl.t = 0;
    if (s === 'sprout') { cl.o = sproutModel(); cl.grow = rnd(2.6, 4.2) * (kind === 'potato' ? 1.2 : 1); }
    else if (s === 'weed') { cl.o = weedModel(); cl.spread = rnd(4.5, 6); }
    cl.o.position.set(cl.x + rnd(-0.08, 0.08), 0.26, cl.z + rnd(-0.08, 0.08)); cl.o.rotation.y = Math.random() * 6; cl.o.scale.setScalar(0.01); scene.add(cl.o);
  }
  function ripen(cl) {
    scene.remove(cl.o); cl.s = 'ripe'; cl.t = 0; cl.o = cropModel(cl.kind); cl.o.position.set(cl.x, 0.26, cl.z); cl.o.rotation.y = Math.random() * 6; scene.add(cl.o);
    cl.ring = add(ringGeo, cl.king ? kingMat : glowMat, cl.x, 0.28, cl.z, scene, false); cl.ring.rotation.x = -Math.PI / 2;
    if (cl.king) cl.o.scale.setScalar(1.6);
    cl.life = cl.king ? 8 : rnd(6, 8);
  }
  function newGame() {
    cells.forEach(clearCell); flyers.forEach((f) => scene.remove(f.o)); flyers.length = 0; birds.forEach((b) => scene.remove(b.o)); birds.length = 0; clearAnimals(); drawSign();
    while (cartPile.children.length) cartPile.remove(cartPile.children[0]);
    let best = 0; try { best = +localStorage.getItem('ieum-farm-best-' + school.slug) || 0; } catch (e) {}
    st = { mode: 'play', t: 0, score: 0, best, hearts: 3, harvest: 0, weeds: 0, wilted: 0, bestMulti: 0, streak: 0, streakT: 0, fever: 0, kings: 0, plantT: 0, weedT: 1.5, birdT: 9, kingAt: [18, 40], lastMove: 0, firstHit: false, dogT: 7, catT: 19, moleT: 11, pets: 0, moles: 0, catches: 0, guard: 0, help: null };
    // 처음 밭: 익은 작물 몇 개 + 싹 + 잡초
    const pick = () => { const e = cells.filter(free); return e[Math.floor(Math.random() * e.length)]; };
    for (let i = 0; i < 5; i++) { const cl = pick(); setCell(cl, 'sprout', randKind()); cl.t = cl.grow - 0.2; }
    for (let i = 0; i < 6; i++) { const cl = pick(); setCell(cl, 'sprout', randKind()); cl.t = rnd(0, 1); }
    for (let i = 0; i < 5; i++) setCell(pick(), 'weed');
  }
  const randKind = () => ['cabbage', 'radish', 'pepper', 'potato'][Math.floor(Math.random() * 4)];
  const birds = [];

  // ── 긋기(스와이프) ──
  const trailCv = $('trail'), tg = trailCv.getContext('2d');
  let trail = [], stroke = null;
  const vP = new T.Vector3();
  function screenOf(x, y, z) { vP.set(x, y, z).project(cam); return { x: (vP.x * 0.5 + 0.5) * innerWidth, y: (-vP.y * 0.5 + 0.5) * innerHeight }; }
  function segHit(ax, ay, bx, by, px, py, r) { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1; const k = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1); return Math.hypot(ax + dx * k - px, ay + dy * k - py) < r; }
  function cellRadiusPx() { const a = screenOf(cellX(0), 0.3, cellZ(2)), b = screenOf(cellX(1), 0.3, cellZ(2)); return Math.abs(b.x - a.x) * 0.42; }
  function sweep(ax, ay, bx, by) {
    if (st.mode !== 'play') return;
    const R = cellRadiusPx();
    cells.forEach((cl) => {
      if (cl.s === 'empty' || cl.s === 'wilt' || stroke.hit.has(cl)) return;
      const sp = screenOf(cl.x, cl.s === 'ripe' ? 0.6 : 0.4, cl.z);
      if (!segHit(ax, ay, bx, by, sp.x, sp.y, R * (cl.s === 'ripe' ? 1.1 : 1))) return;
      stroke.hit.add(cl);
      if (cl.s === 'weed') pullWeed(cl);
      else if (cl.s === 'ripe') { if (cl.bird) shoo(cl.bird); if (cl.king) hitKing(cl); else pick(cl); }
      else if (cl.s === 'sprout' && cl.o.scale.x > 0.3) badSprout(cl);
    });
    if (dog && dog.state === 'wait' && !stroke.hit.has(dog)) { const sp = screenOf(dog.o.position.x, 0.5, dog.o.position.z); if (segHit(ax, ay, bx, by, sp.x, sp.y, R * 1.25)) { stroke.hit.add(dog); petDog(); } }
    if (cat && cat.state === 'sleep' && !stroke.hit.has(cat)) { const sp = screenOf(cat.o.position.x, 0.4, cat.o.position.z); if (segHit(ax, ay, bx, by, sp.x, sp.y, R * 1.25)) { stroke.hit.add(cat); petCat(); } }
    moles.forEach((m) => { if (m.gone || stroke.hit.has(m) || m.t < 0.25) return; const sp = screenOf(m.cell.x, 0.45, m.cell.z); if (segHit(ax, ay, bx, by, sp.x, sp.y, R)) { stroke.hit.add(m); bonkMole(m); } });
    birds.forEach((b) => { if (b.gone || stroke.hit.has(b)) return; const sp = screenOf(b.o.position.x, b.o.position.y, b.o.position.z); if (segHit(ax, ay, bx, by, sp.x, sp.y, R * 0.9)) { stroke.hit.add(b); shoo(b); } });
  }
  function mult() { return Math.min(3, 1 + Math.floor(st.streak / 4)) * (st.fever > 0 ? 2 : 1); }
  const cur = () => stroke || st.help || (st.help = { weeds: 0, crops: 0, good: 0, bad: 0, hit: new Set() });
  function good() { cur().good++; if (!st.firstHit) { st.firstHit = true; setTimeout(() => { if (st.mode === 'play') $('hint').style.opacity = 0; }, 1800); } }
  function pullWeed(cl) {
    const S = cur(); good(); S.weeds++; st.weeds++;
    const pts = 5 * Math.min(S.weeds, 8) * mult(); st.score += pts; float('+' + pts, cl.x, 1.2, cl.z, S.weeds >= 3 ? 'gold' : '');
    burst(cl.x, 0.4, cl.z, ['#7a4f33', '#9a6644', '#3d7d3a'], 10, 2, 3.5);
    const o = cl.o; cl.o = null; clearCell(cl); flyers.push({ o, t: 0, from: o.position.clone(), to: new T.Vector3(cl.x + rnd(-3, 3), 4, cl.z - 6), spin: rnd(6, 12), weed: true });
    sfx.weed(S.weeds); vib(8);
  }
  function pick(cl) {
    const S = cur(); good(); S.crops++; st.harvest++;
    const k = KINDS[cl.kind], pts = k.pts * mult(); st.score += pts; float(`${k.name} +${pts}`, cl.x, 1.4, cl.z, mult() >= 2 ? 'gold' : '');
    burst(cl.x, 0.5, cl.z, ['#ffd45c', '#ffffff', '#7a4f33'], 10, 2, 3.5);
    const o = cl.o; cl.o = null; clearCell(cl); flyers.push({ o, t: 0, from: o.position.clone(), to: new T.Vector3(rnd(-0.6, 0.6), 1.0, cart.position.z), spin: 3, crop: true });
    sfx.harvest(S.crops + S.weeds); vib(12);
  }
  function hitKing(cl) {
    cl.hits = (cl.hits || 0) + 1; good(); sfx.hit(); burst(cl.x, 0.5, cl.z, ['#7a4f33', '#c06bff'], 12, 2.4, 4); cl.o.scale.setScalar(1.6 + cl.hits * 0.15); vib(20);
    float(cl.hits < 3 ? `${cl.hits}/3 영차!` : '왕고구마!', cl.x, 1.8, cl.z, 'big');
    if (cl.hits >= 3) {
      st.kings++; st.harvest += 6; st.fever = 7; const pts = 150; st.score += pts; float('+' + pts, cl.x, 2.4, cl.z, 'big', 1.2);
      for (let i = 0; i < 6; i++) { const o = cropModel('potato'); o.position.set(cl.x, 0.4, cl.z); scene.add(o); flyers.push({ o, t: -i * 0.08, from: new T.Vector3(cl.x, 0.4, cl.z), to: new T.Vector3(rnd(-0.6, 0.6), 1.0, cart.position.z), spin: 4, crop: true }); }
      clearCell(cl); sfx.king(); flash(0.45);
      $('fever').textContent = '왕고구마! 7초 동안 점수 2배'; $('fever').classList.remove('on'); void $('fever').offsetWidth; $('fever').classList.add('on');
      if (school.fact) toast(school.fact, '', 3.4);
    }
  }
  function badSprout(cl) {
    stroke.bad++; st.hearts--; st.streak = 0; sfx.bad(); vib([40, 30, 40]); st.shake = 0.25; flash(0.2);
    float('앗! 아직 어린 싹', cl.x, 1.4, cl.z, 'bad', 1.1); burst(cl.x, 0.4, cl.z, ['#8fdc7f', '#5fb878'], 8, 1.5, 2.5); clearCell(cl);
    updHearts(); if (st.hearts <= 0) { st.endReason = 'hearts'; finish(); }
  }
  function shoo(b) { if (b.gone) return; b.gone = true; b.flee = 0; if (b.cell) b.cell.bird = null; st.score += 10; float('훠이! +10', b.o.position.x, 1.8, b.o.position.z, ''); sfx.bird(); good(); }
  function endStroke() {
    if (!stroke) return;
    const n = stroke.weeds + stroke.crops;
    if (n >= 3) { const bonus = n * n * 2; st.score += bonus; const c = stroke.lastXY; float(`${n}포기 한 번에! +${bonus}`, 0, 2.6, cellZ(2), 'big', 1.1); tone(P5[Math.min(10, n + 3)], 0, 0.4, 0.08); }
    st.bestMulti = Math.max(st.bestMulti, n);
    if (stroke.good > 0 && !stroke.bad) { st.streak++; st.streakT = 2.2; }
    stroke = null;
  }
  canvas.addEventListener('pointerdown', (e) => { if (st.mode !== 'play') return; audio(); stroke = { x: e.clientX, y: e.clientY, hit: new Set(), weeds: 0, crops: 0, good: 0, bad: 0, t: performance.now() }; trail = [{ x: e.clientX, y: e.clientY, t: performance.now() }]; sweep(e.clientX, e.clientY, e.clientX + 0.1, e.clientY); });
  addEventListener('pointermove', (e) => { if (!stroke) return; const d = Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y); if (d < 2) return; if (d > 26 && performance.now() - (stroke.sw || 0) > 160) { stroke.sw = performance.now(); sfx.swish(); } sweep(stroke.x, stroke.y, e.clientX, e.clientY); stroke.x = e.clientX; stroke.y = e.clientY; trail.push({ x: e.clientX, y: e.clientY, t: performance.now() }); });
  addEventListener('pointerup', endStroke); addEventListener('pointercancel', endStroke);

  // ── 동물 친구 ──
  let dog = null, cat = null; const moles = [];
  function clearAnimals() { if (dog) { scene.remove(dog.o); if (dog.ring) scene.remove(dog.ring); } if (cat) { scene.remove(cat.o); if (cat.ring) scene.remove(cat.ring); if (cat.cell) cat.cell.cat = false; } dog = cat = null; moles.forEach((m) => { scene.remove(m.o); m.cell.mole = null; }); moles.length = 0; }
  const BOTZ = () => cellZ(ROWS - 1) + 1.15, TOPZ = () => cellZ(0) - 1.3;
  function spawnDog() {
    let bc = 0, bs = -1; for (let c = 0; c < COLS; c++) { const sc = cells.filter((q) => q.c === c && (q.s === 'weed' || q.s === 'ripe')).length + Math.random() * 0.5; if (sc > bs) { bs = sc; bc = c; } }
    const o = dogModel(), side = Math.random() < 0.5 ? -1 : 1; o.position.set(side * 7, 0, BOTZ()); o.rotation.y = side > 0 ? Math.PI : 0; scene.add(o);
    dog = { o, c: bc, state: 'in', t: 0, from: o.position.clone(), to: new T.Vector3(cellX(bc), 0, BOTZ()), done: new Set() };
    sfx.bark();
  }
  function petDog() {
    dog.state = 'run'; dog.t = 0; if (dog.ring) { scene.remove(dog.ring); dog.ring = null; } st.pets++; st.help = { weeds: 0, crops: 0, good: 0, bad: 0, hit: new Set() };
    good(); sfx.bark(); vib(30); float('바둑이 출동!', dog.o.position.x, 1.6, dog.o.position.z, 'big', 1.1); burst(dog.o.position.x, 0.6, dog.o.position.z, ['#ff8fb8', '#ffffff'], 10, 2, 3);
    dog.o.rotation.y = Math.PI / 2; // 위(-z)로
  }
  function updDog(dt, clock) {
    if (!dog) return; dog.t += dt; const ud = dog.o.userData, o = dog.o;
    const runLegs = (sp) => ud.legs.forEach((l, i) => { l.rotation.z = Math.sin(clock * sp + (i % 2 ? 0 : Math.PI)) * 0.7; });
    ud.tail.rotation.x = Math.sin(clock * 18) * 0.6;
    if (dog.state === 'in') { const k = Math.min(1, dog.t / 0.9); o.position.lerpVectors(dog.from, dog.to, k); runLegs(20); o.position.y = Math.abs(Math.sin(clock * 20)) * 0.06;
      if (k >= 1) { dog.state = 'wait'; dog.t = 0; o.rotation.y = Math.PI / 2; dog.ring = add(petRing, petMat, o.position.x, 0.05, o.position.z, scene, false); dog.ring.rotation.x = -Math.PI / 2; float('쓰담쓰담 해 주세요!', o.position.x, 1.4, o.position.z, 'soft', 1.4); } }
    else if (dog.state === 'wait') { ud.legs.forEach((l) => (l.rotation.z = 0)); o.position.y = Math.abs(Math.sin(clock * 6)) * 0.12; ud.head.rotation.z = Math.sin(clock * 5) * 0.2; dog.ring.scale.setScalar(1 + Math.sin(clock * 8) * 0.1);
      if (dog.t > 5) { dog.state = 'leave'; dog.t = 0; scene.remove(dog.ring); dog.ring = null; float('바둑이가 심심해서 갔어요', o.position.x, 1.3, o.position.z, 'soft', 1.2); dog.from = o.position.clone(); dog.to = new T.Vector3(o.position.x > 0 ? 8 : -8, 0, o.position.z); o.rotation.y = dog.to.x > 0 ? 0 : Math.PI; } }
    else if (dog.state === 'run') { runLegs(30); o.position.z -= dt * 7.5; o.position.y = Math.abs(Math.sin(clock * 24)) * 0.15; if (Math.random() < dt * 30) burst(o.position.x, 0.3, o.position.z + 0.3, ['#9a6644', '#7a4f33'], 1, 0.8, 1.5);
      cells.forEach((cl) => { if (cl.c !== dog.c || dog.done.has(cl) || o.position.z > cl.z + 0.2) return; dog.done.add(cl);
        if (cl.s === 'weed') pullWeed(cl); else if (cl.s === 'ripe') { if (cl.bird) shoo(cl.bird); if (cl.king) hitKing(cl); else pick(cl); } else if (cl.mole) bonkMole(cl.mole); });
      if (o.position.z < TOPZ()) { const S = st.help, n = S ? S.weeds + S.crops : 0; if (n >= 3) { const bonus = n * n * 2; st.score += bonus; float(`바둑이 ${n}포기! +${bonus}`, o.position.x, 2.2, cellZ(1), 'big', 1.2); } st.bestMulti = Math.max(st.bestMulti, n); st.help = null; dog.state = 'leave'; dog.t = 0; dog.from = o.position.clone(); dog.to = new T.Vector3(o.position.x > 0 ? 8 : -8, 0, o.position.z - 0.5); o.rotation.y = dog.to.x > 0 ? 0 : Math.PI; } }
    else if (dog.state === 'leave') { const k = Math.min(1, dog.t / 1.0); o.position.lerpVectors(dog.from, dog.to, k); runLegs(20); if (k >= 1) { scene.remove(o); dog = null; } }
  }
  function spawnCat() {
    const e = cells.filter((q) => free(q) && q.r >= 1 && q.r <= 4); if (!e.length) return; const cl = e[Math.floor(Math.random() * e.length)];
    const o = catModel(); o.position.set(cl.x, 0.26, cl.z); o.rotation.y = Math.random() < 0.5 ? 0.3 : Math.PI - 0.3; o.scale.setScalar(0.01); scene.add(o); cl.cat = true;
    cat = { o, cell: cl, state: 'sleep', t: 0, z: 0 }; cat.ring = add(petRing, petMat, cl.x, 0.28, cl.z, scene, false); cat.ring.rotation.x = -Math.PI / 2;
    float('고양이가 낮잠 자요 Zz', cl.x, 1.3, cl.z, 'soft', 1.3);
  }
  function petCat() {
    cat.state = 'guard'; cat.t = 0; st.guard = 10; st.pets++; cat.cell.cat = false; scene.remove(cat.ring); cat.ring = null; good(); sfx.meow(); vib(30);
    float('냥! 나비가 밭을 지켜요', cat.o.position.x, 1.6, cat.o.position.z, 'big', 1.2); burst(cat.o.position.x, 0.6, cat.o.position.z, ['#ff8fb8', '#ffb05c'], 10, 2, 3);
    $('fever').textContent = '나비가 10초 동안 까치·두더지를 잡아요'; $('fever').classList.remove('on'); void $('fever').offsetWidth; $('fever').classList.add('on');
  }
  function updCat(dt, clock) {
    if (!cat) return; cat.t += dt; const o = cat.o, ud = o.userData;
    if (cat.state === 'sleep') { o.scale.setScalar(Math.min(1, cat.t / 0.3)); ud.tail.rotation.z = 0.9 + Math.sin(clock * 2) * 0.2; ud.body.scale.y = 1 + Math.sin(clock * 3) * 0.04; ud.head.rotation.x = 0.3; cat.ring.scale.setScalar(1 + Math.sin(clock * 8) * 0.1);
      if (Math.random() < dt * 1.2) float('z', o.position.x + 0.3, 0.9, o.position.z, 'soft', 0.8);
      if (cat.t > 7) { cat.cell.cat = false; scene.remove(cat.ring); scene.remove(o); cat = null; } return; }
    // 지키기: 가장 가까운 까치·두더지에게 폴짝
    ud.head.rotation.x = 0; ud.tail.rotation.z = 0.5 + Math.sin(clock * 10) * 0.3;
    const tg = [...birds.filter((b) => !b.gone && b.landed).map((b) => ({ b, x: b.o.position.x, z: b.o.position.z })), ...moles.filter((m) => !m.gone).map((m) => ({ m, x: m.cell.x, z: m.cell.z }))];
    if (tg.length) { tg.sort((a, b) => Math.hypot(a.x - o.position.x, a.z - o.position.z) - Math.hypot(b.x - o.position.x, b.z - o.position.z)); const g = tg[0], dx = g.x - o.position.x, dz = g.z - o.position.z, d = Math.hypot(dx, dz);
      o.rotation.y = Math.atan2(-dz, dx); const sp = 9 * dt; o.position.x += (dx / (d || 1)) * Math.min(d, sp); o.position.z += (dz / (d || 1)) * Math.min(d, sp); o.position.y = 0.26 + Math.abs(Math.sin(clock * 16)) * 0.35;
      if (d < 0.35) { st.catches++; st.score += 30 * (st.fever > 0 ? 2 : 1); float('냥펀치! +30', g.x, 1.8, g.z, 'gold'); sfx.meow(); burst(g.x, 0.6, g.z, ['#ffb05c', '#ffffff'], 10, 2, 3); if (g.b) { g.b.gone = true; g.b.flee = 0; if (g.b.cell) g.b.cell.bird = null; } else { g.m.gone = true; g.m.out = 0; } } }
    else { o.position.y = 0.26 + Math.abs(Math.sin(clock * 5)) * 0.05; o.rotation.y += dt * 0.8; }
    st.guard -= dt; if (st.guard <= 0 || st.mode !== 'play') { cat.state = 'gone'; }
    if (cat.state === 'gone') { o.scale.multiplyScalar(1 - dt * 4); if (o.scale.x < 0.05) { scene.remove(o); cat = null; } }
  }
  function spawnMole() {
    const e = cells.filter((q) => free(q) && nb4(q).some((n) => n.s === 'ripe' || n.s === 'sprout')); if (!e.length) return; const cl = e[Math.floor(Math.random() * e.length)];
    const o = moleModel(); o.position.set(cl.x, 0.26, cl.z); scene.add(o); const m = { o, cell: cl, t: 0, gone: false }; cl.mole = m; moles.push(m); sfx.pop(); burst(cl.x, 0.4, cl.z, ['#7a4f33', '#9a6644'], 8, 1.5, 3);
  }
  function bonkMole(m) { if (m.gone) return; m.gone = true; m.out = 0; st.moles++; good(); const pts = 20 * mult(); st.score += pts; float(`뿅! +${pts}`, m.cell.x, 1.4, m.cell.z, 'gold'); sfx.bonk(); vib(20); burst(m.cell.x, 0.5, m.cell.z, ['#ffd45c', '#ffffff'], 8, 2, 3); }
  function updMoles(dt, clock) {
    moles.forEach((m) => { m.t += dt; const mm = m.o.userData.m;
      if (m.gone) { m.out += dt; mm.position.y = Math.max(-0.4, mm.position.y - dt * 3); mm.scale.y = 0.6; if (m.out > 0.5) { scene.remove(m.o); m.cell.mole = null; m.dead = true; } return; }
      mm.position.y = Math.min(0.12, -0.3 + m.t * 2) + Math.sin(clock * 10) * 0.02; mm.rotation.y = Math.sin(clock * 3) * 0.6;
      if (m.t > 2.4) { const tg = nb4(m.cell).filter((n) => n.s === 'ripe' || n.s === 'sprout'); if (tg.length && st.mode === 'play') { const t = tg[0]; float('두더지가 냠냠', t.x, 1.3, t.z, 'bad'); burst(t.x, 0.4, t.z, ['#7a4f33', '#8fdc7f'], 8, 1.5, 2.5); if (t.bird) { t.bird.gone = true; t.bird.flee = 0; } clearCell(t); } m.gone = true; m.out = 0; } });
    for (let i = moles.length - 1; i >= 0; i--) if (moles[i].dead) moles.splice(i, 1);
  }

  // ── 진행 ──
  function update(dt) {
    const T0 = st.t || 0;
    if (st.mode === 'play') {
      st.t += dt; const p = clamp(st.t / GAME, 0, 1);
      st.fever = Math.max(0, st.fever - dt); if (st.fever <= 0) $('fever').classList.remove('on');
      st.streakT -= dt; if (st.streakT <= 0) st.streak = 0;
      // 심기: 빈 칸에 새싹(잡초 옆은 피함)
      st.plantT -= dt; if (st.plantT <= 0) { const e = cells.filter(free); if (e.length > 2) { const cl = e[Math.floor(Math.random() * e.length)]; setCell(cl, 'sprout', randKind()); if (st.kingAt.length && st.t > st.kingAt[0]) { st.kingAt.shift(); cl.king = true; cl.kind = 'potato'; cl.grow = 1.5; } } st.plantT = lerp(0.6, 0.38, p); }
      st.weedT -= dt; if (st.weedT <= 0) { const e = cells.filter(free); if (e.length) setCell(e[Math.floor(Math.random() * e.length)], 'weed'); st.weedT = lerp(2.4, 1.1, p) * rnd(0.7, 1.3); }
      st.birdT -= dt; if (st.birdT <= 0) { spawnBird(); st.birdT = rnd(6, 10) * (1 - p * 0.4); }
      st.dogT -= dt; if (st.dogT <= 0 && !dog) { spawnDog(); st.dogT = rnd(11, 14); }
      st.catT -= dt; if (st.catT <= 0 && !cat) { spawnCat(); st.catT = rnd(15, 19); }
      st.moleT -= dt; if (st.moleT <= 0) { spawnMole(); st.moleT = rnd(3.5, 6) * (1 - p * 0.35); }
      if (st.t >= GAME) { st.endReason = 'time'; finish(); }
    } else if (st.mode === 'dusk') { st.endT += dt; if (st.endT > 2.2) endScreen(); }
    // 칸
    const clock = performance.now() / 1000;
    cells.forEach((cl) => {
      if (cl.s === 'empty') return; cl.t += dt;
      if (cl.s === 'sprout') { const k = clamp(cl.t / cl.grow, 0, 1); cl.o.scale.setScalar(0.35 + k * 1.1); if (st.mode === 'play' && cl.t >= cl.grow) ripen(cl); }
      else if (cl.s === 'weed') { cl.o.scale.setScalar(Math.min(1, cl.t / 0.25) * (1 + Math.min(0.5, cl.t * 0.05))); cl.o.rotation.z = Math.sin(clock * 3 + cl.x) * 0.06;
        cl.spread -= dt; if (cl.spread <= 0 && st.mode === 'play') { cl.spread = rnd(5.5, 7.5); const e = nb4(cl).filter(free); if (e.length) setCell(e[Math.floor(Math.random() * e.length)], 'weed'); } }
      else if (cl.s === 'ripe') {
        cl.o.position.y = 0.26 + Math.abs(Math.sin(clock * 4 + cl.x)) * 0.06; cl.ring.scale.setScalar(1 + Math.sin(clock * 6 + cl.z) * 0.08);
        if (st.mode === 'play' && !cl.king) cl.life -= dt;
        if (cl.life < 2 && !cl.king) cl.ring.material = Math.sin(clock * 14) > 0 ? warnMat : glowMat;
        if (cl.life <= 0) wilt(cl, '시들었어요');
      }
      else if (cl.s === 'wilt') { cl.o.rotation.z = Math.min(0.9, cl.t * 1.5); cl.o.position.y = 0.26 - cl.t * 0.2; if (cl.t > 1) clearCell(cl); }
      // 잡초에 둘러싸이면 시듦
      if ((cl.s === 'sprout' || cl.s === 'ripe') && st.mode === 'play' && !cl.king) {
        const w = nb4(cl).filter((q) => q.s === 'weed').length;
        cl.choke = w >= 2 ? (cl.choke || 0) + dt * (w - 1) : Math.max(0, (cl.choke || 0) - dt);
        if (cl.choke > 3.2) wilt(cl, '잡초 때문에 시들었어요');
        if (cl.s === 'sprout' && cl.o) cl.o.children.forEach((m) => { if (m.material && m.material.color) {} });
      }
    });
    updDog(dt, clock); updCat(dt, clock); updMoles(dt, clock);
    kids.forEach((q) => { q.k.position.y = q.k.userData.y0 ?? (q.k.userData.y0 = q.k.position.y); q.k.position.y = q.k.userData.y0 + Math.abs(Math.sin(clock * 3 + q.ph)) * (st.mode === 'play' && st.fever > 0 ? 0.12 : 0.04); });
    // 까치
    birds.forEach((b) => { b.t += dt; const ud = b.o.userData; ud.wings.forEach((w, i) => { w.rotation.x = Math.sin(clock * (b.landed && !b.gone ? 4 : 22)) * (b.landed && !b.gone ? 0.1 : 0.8) * (i ? 1 : -1); });
      if (b.gone) { b.flee += dt; b.o.position.y += dt * 6; b.o.position.x += dt * 5 * b.dir; if (b.flee > 1.2) { scene.remove(b.o); b.dead = true; } return; }
      if (!b.landed) { const k = Math.min(1, b.t / 1.1); b.o.position.lerpVectors(b.from, b.to, k); b.o.position.y += Math.sin(k * Math.PI) * 1.2; if (k >= 1) { b.landed = true; b.t = 0; if (b.cell.s !== 'ripe') { b.gone = true; b.flee = 0; } } }
      else { b.o.userData.body.rotation.z = Math.sin(clock * 12) * 0.25; if (Math.random() < dt * 6) burst(b.cell.x, 0.5, b.cell.z, ['#e5484d', '#9fd37f'], 1, 1, 1.5);
        if (b.t > 2.2) { if (b.cell.s === 'ripe') { float('까치가 먹었어요', b.cell.x, 1.5, b.cell.z, 'bad'); clearCell(b.cell); } b.gone = true; b.flee = 0; b.cell.bird = null; } } });
    for (let i = birds.length - 1; i >= 0; i--) if (birds[i].dead) birds.splice(i, 1);
    // 날아가는 것
    for (let i = flyers.length - 1; i >= 0; i--) { const f = flyers[i]; f.t += dt / (f.weed ? 0.7 : 0.55); if (f.t < 0) continue; const k = Math.min(1, f.t);
      f.o.position.lerpVectors(f.from, f.to, k); f.o.position.y += Math.sin(k * Math.PI) * (f.weed ? 2 : 2.2); f.o.rotation.x += f.spin * dt; if (f.weed) f.o.scale.multiplyScalar(1 - dt * 0.8);
      if (k >= 1) { scene.remove(f.o); flyers.splice(i, 1); if (f.crop && cartPile.children.length < 40) { const o = f.o; o.position.set(rnd(-0.7, 0.7), cartPile.children.length * 0.012, rnd(-0.3, 0.3)); o.rotation.set(0, Math.random() * 6, 0); o.scale.setScalar(0.55); cartPile.add(o); } } }
    parts.forEach((p) => { if (!p.m.visible) return; p.t += dt; if (p.t > p.life) { p.m.visible = false; return; } p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); if (p.m.position.y < 0.28) { p.m.position.y = 0.28; p.v.multiplyScalar(0.5); } });
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
    // 카메라
    st.shake = Math.max(0, (st.shake || 0) - dt);
    const portrait = cam.aspect < 0.9;
    cam.position.set(0, portrait ? 14.4 : 9.6, portrait ? 10.6 : 11.4); if (st.shake) cam.position.x += rnd(-1, 1) * st.shake * 0.4;
    cam.lookAt(0, 0, portrait ? -0.2 : -1.0);
    // 떠오르는 글자
    const w = innerWidth, h = innerHeight;
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > f.life) { f.el.remove(); floats.splice(i, 1); continue; } vP.copy(f.p); vP.y += f.t * 1.2; vP.project(cam); const k = f.t / f.life; f.el.style.transform = `translate(${(vP.x * 0.5 + 0.5) * w}px,${(-vP.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${k < 0.15 ? 0.6 + k * 3 : 1})`; f.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1; }
    // 손가락 자국
    const now = performance.now(); trail = trail.filter((q) => now - q.t < 180);
    tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, trailCv.width, trailCv.height); const dpr = trailCv.width / innerWidth; tg.scale(dpr, dpr);
    if (trail.length > 1) { tg.lineCap = 'round'; tg.lineJoin = 'round'; for (let i = 1; i < trail.length; i++) { const k = 1 - (now - trail[i].t) / 180; tg.strokeStyle = `rgba(255,255,255,${0.85 * k})`; tg.lineWidth = 3 + 11 * k; tg.beginPath(); tg.moveTo(trail[i - 1].x, trail[i - 1].y); tg.lineTo(trail[i].x, trail[i].y); tg.stroke(); } }
    hud();
  }
  function wilt(cl, why) { const kind = cl.kind; cl.s = 'wilt'; cl.t = 0; if (cl.ring) { scene.remove(cl.ring); cl.ring = null; } if (cl.bird) { cl.bird.gone = true; cl.bird.flee = 0; } st.wilted++; sfx.wilt(); float(why, cl.x, 1.2, cl.z, 'soft', 1);
    if (cl.o) cl.o.traverse((m) => { if (m.isMesh) m.material = M('#9b7b4f'); }); }
  function spawnBird() {
    const ripe = cells.filter((q) => q.s === 'ripe' && !q.bird && !q.king); if (!ripe.length) return;
    const cl = ripe[Math.floor(Math.random() * ripe.length)], dir = Math.random() < 0.5 ? -1 : 1;
    const o = birdModel(); o.position.set(dir * 9, 4, cl.z - 3); o.rotation.y = dir > 0 ? Math.PI : 0; scene.add(o);
    const b = { o, cell: cl, t: 0, from: o.position.clone(), to: new T.Vector3(cl.x + 0.35 * dir, 0.75, cl.z), dir: -dir, landed: false }; cl.bird = b; birds.push(b);
  }

  // ── HUD ──
  let lastKey = '';
  function updHearts() { $('hearts').textContent = '♥'.repeat(Math.max(0, st.hearts)) + '♡'.repeat(3 - Math.max(0, st.hearts)); }
  function hud() {
    if (st.mode !== 'play') return;
    const left = Math.max(0, Math.ceil(GAME - st.t)), m = Math.min(3, 1 + Math.floor(st.streak / 4)), key = [st.score, left, st.harvest, st.weeds, m].join();
    if (key === lastKey) return; lastKey = key;
    $('score').textContent = st.score.toLocaleString('ko-KR'); $('best').textContent = '최고 ' + Math.max(st.best, st.score).toLocaleString('ko-KR');
    $('time').textContent = left; $('timeBox').classList.toggle('hurry', left <= 10); $('bar').style.transform = `scaleX(${clamp(1 - st.t / GAME, 0, 1)})`;
    $('bH').textContent = `수확 ${st.harvest}`; $('bW').textContent = `잡초 ${st.weeds}`;
    if (m >= 2) { $('flow').textContent = `연속 ×${m}`; $('flowBox').classList.add('on'); } else $('flowBox').classList.remove('on');
  }

  // ── 시작·끝 ──
  function start() {
    audio(); newGame(); updHearts(); lastKey = '';
    $('start').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on'); $('tideMsg').classList.remove('on'); $('fever').classList.remove('on'); $('flowBox').classList.remove('on');
    $('hint').style.opacity = 1; hud();
  }
  function finish() {
    if (st.mode !== 'play') return; endStroke(); st.mode = 'dusk'; st.endT = 0;
    $('tideMsg').textContent = st.endReason === 'hearts' ? '싹을 너무 많이 건드렸어요' : '해가 졌어요!'; $('tideMsg').classList.add('on'); $('hint').style.opacity = 0; $('toast').classList.remove('on'); $('flowBox').classList.remove('on');
    sfx.bell(); scene.background.set('#f6c9a0'); scene.fog.color.set('#f6c9a0');
  }
  function endScreen() {
    st.mode = 'over'; $('hud').classList.remove('on'); $('tideMsg').classList.remove('on');
    const newBest = st.score > st.best; if (newBest) try { localStorage.setItem('ieum-farm-best-' + school.slug, st.score); } catch (e) {}
    $('eReason').textContent = st.endReason === 'hearts' ? '앗, 어린 싹을 세 번 건드렸어요' : st.harvest >= 30 ? `리어카 가득! ${school.short} 급식에 보내요` : `해가 졌어요. ${school.short} 급식에 보내요`;
    $('eScore').textContent = st.score.toLocaleString('ko-KR') + '점';
    $('eBest').textContent = newBest && st.score > 0 ? '새 최고 기록이에요!' : `이 학교 최고 기록 ${st.best.toLocaleString('ko-KR')}점`;
    $('eH').textContent = st.harvest; $('eW').textContent = st.weeds; $('eM').textContent = `${st.bestMulti}포기`;
    $('eGoal').innerHTML = `쓰담쓰담 <b>${st.pets}</b> · 두더지 뿅 <b>${st.moles}</b> · 나비 냥펀치 <b>${st.catches}</b> · 왕고구마 <b>${st.kings}</b>`;
    $('cName').textContent = school.name; $('cMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · 선생님 ${school.teachers}명`;
    $('cTitle').textContent = school.title || ''; $('cFirst').textContent = school.first || ''; $('cEv').textContent = school.evidence || school.fact || '';
    $('cLink').textContent = `${school.short} 응원하러 가기`; $('cLink').href = school.slug ? SITE + encodeURIComponent(school.slug) + '#cheer' : '/schools'; $('copied').textContent = '';
    if (board) board.show(st.score, school);
    setTimeout(() => { $('end').classList.add('on'); $('end').scrollTop = 0; scene.background.set('#cfeafb'); scene.fog.color.set('#cfeafb'); }, 150);
  }
  // 이번 주 순위: 모든 게임 공용 (public/games/board.js, 서버 /api/game)
  const board = window.IeumBoard ? window.IeumBoard.mount($('board'), { game: 'farm' }) : null;
  $('go').addEventListener('click', start); $('again').addEventListener('click', start);
  $('share').addEventListener('click', async () => {
    const text = `텃밭 일손 · ${school.name} 텃밭에서 작물 ${st.harvest}개 거두고 잡초 ${st.weeds}포기 뽑았어요! ${st.score.toLocaleString('ko-KR')}점`;
    const url = location.origin + '/games/farm';
    if (navigator.share) { try { await navigator.share({ title: '작은학교 텃밭 일손', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + url); $('copied').textContent = '복사했어요. 카톡에 붙여 넣어 보세요.'; } catch (e) { $('copied').textContent = '복사가 안 되는 브라우저예요.'; }
  });
  function fillStart() {
    $('sKicker').textContent = '오늘의 학교 텃밭'; $('sMeta').textContent = `${school.name} · ${school.sido} ${school.sg} · 전교생 ${school.students}명`;
    $('sFeat').textContent = school.fact || '작은학교 텃밭';
    const sel = $('pickSchool'); sel.innerHTML = '';
    const ORD = ['서울', '전남', '광주', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'], gp = {};
    SCH.forEach((s, i) => { const k = s.sido === '전남' || s.sido === '광주' ? '전남광주' : s.sido; (gp[k] = gp[k] || []).push(i); });
    ORD.filter((k) => k !== '광주').map((k) => (k === '전남' ? '전남광주' : k)).filter((k) => gp[k]).forEach((k) => { const og = document.createElement('optgroup'); og.label = `${k} ${gp[k].length}곳`; gp[k].forEach((i) => og.append(new Option(SCH[i].short + (SCH[i].sg ? ` (${SCH[i].sg})` : ''), i))); sel.append(og); });
    sel.value = schoolIdx;
  }
  $('pickSchool').addEventListener('change', (e) => { schoolIdx = +e.target.value; school = SCH[schoolIdx]; fillStart(); drawSign(); });
  let paused = false;
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.mode === 'play') { paused = true; $('pause').classList.add('on'); } });
  $('resume').addEventListener('click', () => { paused = false; $('pause').classList.remove('on'); last = performance.now(); });

  // ── 루프 ──
  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.9 ? 52 : 36; cam.updateProjectionMatrix(); const d = Math.min(2, devicePixelRatio || 1); trailCv.width = w * d; trailCv.height = h * d; }
  addEventListener('resize', resize); resize();
  // 첫 화면용 밭
  newGame(); st.mode = 'title';
  let last = performance.now();
  function frame(t) { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (!paused) update(dt); renderer.render(scene, cam); requestAnimationFrame(frame); }
  fillStart(); $('start').classList.add('on'); requestAnimationFrame(frame);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawSign);
  window.__farm = { get st() { return st; }, get dog() { return dog; }, get cat() { return cat; }, moles, cells, screenOf, sweepLine(ax, ay, bx, by) { stroke = { x: ax, y: ay, hit: new Set(), weeds: 0, crops: 0, good: 0, bad: 0 }; sweep(ax, ay, bx, by); endStroke(); }, birds };
})();
