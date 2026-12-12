/* 작은학교 눈사람 굴리기 (v1, 2026-12-12) — 눈 오는 날 학교 운동장
   손가락을 누른 채 움직이면 눈덩이가 따라 굴러가며 커짐(눈 있는 곳만). 크기가 되면 노란 자리에 굴려 넣어 몸통, 한 번 더 머리 → 눈사람 완성.
   당근·나뭇가지·단추·목도리·털모자를 묻혀 가면 눈사람이 꾸며짐. 빠르게 나무·벤치·친구와 부딪히면 하트 -1(3개), 웅덩이는 녹고, 바둑이는 한 입 앙.
   three.js r170, schools.js 필요. 그림·소리는 모두 코드로 직접 만든 것. */
(() => {
  'use strict';
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SITE = '/schools/';
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const SCH = (window.SCHOOLS || []).length ? window.SCHOOLS : [{ slug: '', name: '작은초등학교', short: '작은초', sido: '전남', sg: '', students: 30, classes: 6, teachers: 8, title: '', first: '', fact: '', evidence: '', grades: [5, 5, 5, 5, 5, 5] }];
  const order = SCH.map((_, i) => i); { let s = 20261213; for (let i = order.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } }
  let schoolIdx = order[Math.floor((Date.now() + 9 * 3600e3) / 86400e3) % order.length];
  let school = SCH[schoolIdx];

  // ── 렌더러 ──
  const canvas = $('cv');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(50, 1, 0.1, 300);
  const mc = {};
  const M = (c) => mc[c] || (mc[c] = new T.MeshLambertMaterial({ color: c }));
  const add = (g, m, x = 0, y = 0, z = 0, p = scene, sh = true) => { const o = new T.Mesh(g, typeof m === 'string' ? M(m) : m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; p.add(o); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), sph = (r, s = 12) => new T.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0)), cyl = (a, b, h, s = 12) => new T.CylinderGeometry(a, b, h, s), cone = (r, h, s = 8) => new T.ConeGeometry(r, h, s);
  const grp = (p = scene) => { const g = new T.Group(); p.add(g); return g; };
  // 아기자기한 친구(사람) 인형: 큰 머리, 작은 몸
  const SKIN = ['#ffd9b8', '#f7c9a0', '#ffe0c4', '#eebf96'], HAIR = ['#2b2120', '#3a2a22', '#1f1a1a', '#5a3a26'];
  function kid(shirt, i = 0, o = {}) {
    const g = new T.Group(), b = grp(g);
    const body = add(cyl(0.2, 0.26, 0.5, 12), shirt, 0, 0.45, 0, b);
    const legL = grp(b), legR = grp(b); legL.position.set(-0.1, 0.22, 0); legR.position.set(0.1, 0.22, 0);
    add(cyl(0.07, 0.07, 0.24, 8), o.pants || '#2a3b6a', 0, -0.1, 0, legL); add(cyl(0.07, 0.07, 0.24, 8), o.pants || '#2a3b6a', 0, -0.1, 0, legR);
    add(box(0.12, 0.07, 0.18), '#ffffff', 0, -0.22, 0.03, legL); add(box(0.12, 0.07, 0.18), '#ffffff', 0, -0.22, 0.03, legR);
    const armL = grp(b), armR = grp(b); armL.position.set(-0.25, 0.62, 0); armR.position.set(0.25, 0.62, 0);
    add(cyl(0.055, 0.055, 0.3, 8), shirt, 0, -0.13, 0, armL); add(cyl(0.055, 0.055, 0.3, 8), shirt, 0, -0.13, 0, armR);
    add(sph(0.065, 8), SKIN[i % 4], 0, -0.3, 0, armL); add(sph(0.065, 8), SKIN[i % 4], 0, -0.3, 0, armR);
    const h = grp(b); h.position.y = 0.98; add(sph(0.3, 16), SKIN[i % 4], 0, 0, 0, h);
    const hr = add(sph(0.315, 16), HAIR[i % 4], 0, 0.07, -0.05, h); hr.scale.set(1, 0.82, 0.95);
    [-1, 1].forEach((sd) => { add(sph(0.04, 8), '#17213f', sd * 0.1, 0.0, 0.27, h); add(sph(0.045, 8), '#ff9aa8', sd * 0.17, -0.08, 0.23, h); });
    if (o.hat) { add(sph(0.33, 14), o.hat, 0, 0.12, 0, h).scale.set(1, 0.7, 1); add(sph(0.08, 8), '#ffffff', 0, 0.36, 0, h); }
    if (o.band) add(new T.TorusGeometry(0.3, 0.04, 6, 20), o.band, 0, 0.1, 0, h).rotation.x = Math.PI / 2 - 0.15;
    g.userData = { b, h, legL, legR, armL, armR };
    return g;
  }
  function animal(kind, o = {}) {
    const g = new T.Group(), b = grp(g), C = o.c || { dog: '#fffaf0', cat: '#ffb05c', chick: '#ffd84a', bunny: '#ffffff', frog: '#7fd16b', pig: '#ffb3c1', bear: '#b07a4f', duck: '#ffffff' }[kind] || '#fff';
    const body = add(sph(0.36, 14), C, 0, 0.36, 0, b); body.scale.set(1, kind === 'frog' ? 0.75 : 0.95, kind === 'dog' || kind === 'cat' ? 1.2 : 1);
    const h = grp(b); h.position.set(0, kind === 'frog' ? 0.62 : 0.78, kind === 'dog' || kind === 'cat' ? 0.22 : 0.06); add(sph(0.3, 16), C, 0, 0, 0, h);
    const eye = (x, y, z, r = 0.045) => add(sph(r, 8), '#17213f', x, y, z, h);
    if (kind === 'frog') { [-1, 1].forEach((sd) => { add(sph(0.11, 10), C, sd * 0.15, 0.2, 0.06, h); add(sph(0.06, 8), '#ffffff', sd * 0.15, 0.24, 0.13, h); eye(sd * 0.15, 0.24, 0.18, 0.035); }); }
    else { [-1, 1].forEach((sd) => eye(sd * 0.11, 0.04, 0.26)); }
    [-1, 1].forEach((sd) => add(sph(0.045, 8), '#ff9aa8', sd * 0.18, -0.06, 0.22, h));
    if (kind === 'dog') { [-1, 1].forEach((sd) => { const e = add(sph(0.12, 10), '#c98b52', sd * 0.27, 0.06, 0, h); e.scale.set(0.5, 1.2, 0.8); }); add(sph(0.06, 8), '#2b2b38', 0, -0.04, 0.3, h); add(sph(0.08, 8), '#c98b52', 0.1, 0.12, 0.2, h); }
    if (kind === 'cat') { [-1, 1].forEach((sd) => { const e = add(cone(0.1, 0.18, 4), C, sd * 0.17, 0.27, 0, h); e.rotation.z = -sd * 0.25; }); add(sph(0.035, 8), '#ff8fa3', 0, -0.04, 0.29, h); [-1, 1].forEach((sd) => add(box(0.14, 0.03, 0.12), '#e58a3a', sd * 0.2, 0.2, 0.1, h)); }
    if (kind === 'bunny') { [-1, 1].forEach((sd) => { const e = add(sph(0.08, 10), C, sd * 0.1, 0.4, 0, h); e.scale.set(0.8, 2.6, 0.6); add(sph(0.04, 8), '#ffb3c1', sd * 0.1, 0.4, 0.05, h).scale.set(0.8, 2.4, 0.4); }); add(sph(0.03, 8), '#ff8fa3', 0, -0.03, 0.29, h); }
    if (kind === 'chick' || kind === 'duck') { const bk = add(cone(0.07, 0.14, 6), '#ff9f2e', 0, -0.04, 0.32, h); bk.rotation.x = Math.PI / 2; add(cone(0.05, 0.12, 5), C, 0, 0.32, 0, h); }
    if (kind === 'pig') { const sn = add(cyl(0.09, 0.09, 0.06, 12), '#ff98aa', 0, -0.05, 0.3, h); sn.rotation.x = Math.PI / 2; [-1, 1].forEach((sd) => add(cone(0.08, 0.12, 4), C, sd * 0.16, 0.26, 0, h)); }
    if (kind === 'bear') { [-1, 1].forEach((sd) => add(sph(0.09, 10), C, sd * 0.2, 0.24, 0, h)); add(sph(0.09, 10), '#e8c9a8', 0, -0.06, 0.25, h).scale.set(1, 0.8, 0.6); add(sph(0.035, 8), '#2b2120', 0, -0.03, 0.31, h); }
    const mouth = add(sph(0.06, 10), '#c0394b', 0, -0.1, 0.27, h); mouth.scale.set(1, 0.15, 0.4);
    const legs = []; [[-0.16, 0.15], [0.16, 0.15], [-0.16, -0.15], [0.16, -0.15]].forEach(([x, z]) => legs.push(add(cyl(0.06, 0.06, 0.18, 8), C, x, 0.08, z, b)));
    g.userData = { b, h, mouth, legs };
    return g;
  }

  // ── 소리 ──
  const A = { ctx: null, out: null, on: true };
  try { A.on = localStorage.getItem('ieum-snow-sound') !== '0'; } catch (e) {}
  let nb = null;
  function audio() { if (!A.ctx) { try { A.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); A.out = A.ctx.createGain(); A.out.gain.value = A.on ? 0.8 : 0; const comp = A.ctx.createDynamicsCompressor(); A.out.connect(comp); comp.connect(A.ctx.destination); nb = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { return; } } if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); }
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function tone(f, t = 0, dur = 0.25, vol = 0.1, type = 'sine', f2, lp) { if (!A.ctx || !A.on) return; const o = A.ctx.createOscillator(), gn = A.ctx.createGain(), at = A.ctx.currentTime + Math.max(0, t); o.type = type; o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + dur * 0.8); gn.gain.setValueAtTime(0.0001, at); gn.gain.exponentialRampToValueAtTime(vol, at + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(gn); if (lp) { const fl = A.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; gn.connect(fl); fl.connect(A.out); } else gn.connect(A.out); o.start(at); o.stop(at + dur + 0.05); }
  function noise(dur, f, vol, type = 'bandpass', t = 0, f2) { if (!A.ctx || !A.on) return; const s = A.ctx.createBufferSource(), b = A.ctx.createBiquadFilter(), gn = A.ctx.createGain(), at = A.ctx.currentTime + Math.max(0, t); s.buffer = nb; b.type = type; b.frequency.setValueAtTime(f, at); if (f2) b.frequency.exponentialRampToValueAtTime(f2, at + dur); b.Q.value = 1.2; gn.gain.setValueAtTime(vol, at); gn.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(b); b.connect(gn); gn.connect(A.out); s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.05); }
  const vib = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  // ── 글자·불꽃 ──
  const fxEl = $('fx'), floats = [], vP = new T.Vector3();
  function float(text, x, y, z, cls = '', life = 0.9) { const el = document.createElement('div'); el.className = 'ft ' + cls; el.textContent = text; fxEl.appendChild(el); floats.push({ el, p: new T.Vector3(x, y, z), t: 0, life }); }
  function updFloats(dt) { for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > f.life) { f.el.remove(); floats.splice(i, 1); continue; } vP.copy(f.p); vP.y += f.t * 1.2; vP.project(cam); const k = f.t / f.life; f.el.style.transform = `translate(${(vP.x * 0.5 + 0.5) * innerWidth}px,${(-vP.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%) scale(${f.t < 0.1 ? 0.6 + f.t * 4 : 1})`; f.el.style.opacity = 1 - k * k; } }
  const parts = []; for (let i = 0; i < 90; i++) { const m = add(box(0.1, 0.1, 0.1), '#ffffff', 0, -99, 0, scene, false); m.visible = false; parts.push({ m, v: new T.Vector3(), t: 0, life: 0 }); } let pi = 0;
  function burst(x, y, z, cols, n = 10, sp = 2.5, up = 3) { for (let k = 0; k < n; k++) { const p = parts[pi++ % parts.length]; p.m.material = M(cols[k % cols.length]); p.m.position.set(x, y, z); p.m.visible = true; p.m.scale.setScalar(rnd(0.6, 1.4)); const a = Math.random() * 6.28, s = sp * rnd(0.3, 1); p.v.set(Math.cos(a) * s, up * rnd(0.6, 1.2), Math.sin(a) * s); p.t = 0; p.life = rnd(0.5, 0.9); } }
  function updParts(dt) { parts.forEach((p) => { if (!p.m.visible) return; p.t += dt; if (p.t > p.life) { p.m.visible = false; return; } p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 5; }); }
  function flash(op, c = '#fff6dc') { const f = $('flash'); f.style.background = c; f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; }); }
  let toastT = 0;
  function toast(b, s, d = 3) { const t = $('toast'); t.querySelector('b').textContent = b; t.querySelector('span').textContent = s || ''; t.querySelector('span').style.display = s ? '' : 'none'; t.classList.add('on'); toastT = d; }
  function hearts(n, max = 3) { return '♥'.repeat(Math.max(0, n)) + '♡'.repeat(Math.max(0, max - Math.max(0, n))); }

  // ══ 눈사람 굴리기 ══
  const GAME = 60, FW = 22, FD = 28; // 운동장 크기(x: ±11, z: ±14)
  scene.background = new T.Color('#dfeefa'); scene.fog = new T.Fog('#dfeefa', 28, 60);
  scene.add(new T.HemisphereLight('#ffffff', '#b9cde0', 1.6));
  const sun = new T.DirectionalLight('#fff4e0', 2.0); sun.position.set(6, 16, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 18, bottom: -18, near: 1, far: 50 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);

  // 눈 덮인 땅: 칸마다 눈 양(0~1), 캔버스 무늬로 그림
  const CS = 0.5, GX = Math.round(FW / CS), GZ = Math.round(FD / CS), PX = 1;
  const snow = new Float32Array(GX * GZ);
  const gcv = document.createElement('canvas'); gcv.width = GX * PX; gcv.height = GZ * PX; const gx = gcv.getContext('2d');
  const gtex = new T.CanvasTexture(gcv); gtex.colorSpace = T.SRGBColorSpace; gtex.anisotropy = 4; gtex.magFilter = T.LinearFilter; gtex.minFilter = T.LinearFilter; gtex.generateMipmaps = false;
  const ground = add(new T.PlaneGeometry(FW, FD), new T.MeshLambertMaterial({ map: gtex }), 0, 0, 0, scene, false); ground.rotation.x = -Math.PI / 2;
  add(new T.PlaneGeometry(140, 140), '#f4f8fc', 0, -0.02, 0, scene, false).rotation.x = -Math.PI / 2;
  const cellCol = (a) => { const r = Math.round(lerp(196, 255, a)), g = Math.round(lerp(176, 255, a)), b = Math.round(lerp(140, 255, a)); return `rgb(${r},${g},${b})`; };
  function paintCell(i, j) { const a = snow[j * GX + i]; gx.fillStyle = cellCol(a * a); gx.fillRect(i, j, 1, 1); }
  function paintAll() { for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) paintCell(i, j); gtex.needsUpdate = true; }
  const cellOf = (x, z) => [Math.floor((x + FW / 2) / CS), Math.floor((z + FD / 2) / CS)];

  // 학교·나무·울타리
  const school3 = grp(); school3.position.set(0, 0, -FD / 2 - 3.2);
  add(box(16, 5.2, 3), '#f3e6d2', 0, 2.6, 0, school3); add(box(16.6, 0.5, 3.4), '#ffffff', 0, 5.4, 0, school3); add(box(16.6, 0.35, 3.4), '#c94f4f', 0, 5.1, 0, school3);
  for (let fl = 0; fl < 2; fl++) for (let i = 0; i < 9; i++) { if (fl === 0 && i === 4) continue; const w = add(box(1, 0.9, 0.1), '#9fd0ff', -6.6 + i * 1.65, 1.4 + fl * 2.1, 1.52, school3); w.castShadow = false; }
  add(box(1.6, 2, 0.12), '#7a4f33', 0, 1, 1.54, school3);
  const signCv = document.createElement('canvas'); signCv.width = 512; signCv.height = 96; const signTex = new T.CanvasTexture(signCv); signTex.colorSpace = T.SRGBColorSpace;
  add(new T.PlaneGeometry(6, 1.1), new T.MeshBasicMaterial({ map: signTex }), 0, 4.45, 1.58, school3, false);
  function drawSign() { const c = signCv.getContext('2d'); c.fillStyle = '#1b3a8c'; c.fillRect(0, 0, 512, 96); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; const n = school.name || '작은초등학교'; c.font = `900 ${n.length > 8 ? 46 : 56}px "Gothic A1", sans-serif`; c.fillText(n, 256, 52); signTex.needsUpdate = true; }
  const roofSnow = add(box(16.8, 0.3, 3.6), '#ffffff', 0, 5.8, 0, school3);
  const trees = [];
  function tree(x, z, s = 1) { const g = grp(); g.position.set(x, 0, z); g.scale.setScalar(s); add(cyl(0.14, 0.2, 0.9, 8), '#7a4f33', 0, 0.45, 0, g); add(cone(1.0, 1.4, 9), '#3f8f5c', 0, 1.4, 0, g); add(cone(0.95, 0.5, 9), '#ffffff', 0, 1.85, 0, g); add(cone(0.75, 1.2, 9), '#4aa36a', 0, 2.2, 0, g); add(cone(0.6, 0.45, 9), '#ffffff', 0, 2.6, 0, g); return g; }
  for (let i = 0; i < 9; i++) { tree(-FW / 2 - 1.6, -12 + i * 3.1, rnd(0.9, 1.2)); tree(FW / 2 + 1.6, -12 + i * 3.1 + 1, rnd(0.9, 1.2)); }
  // 운동장 안 장애물: 나무 2, 벤치 1, 미끄럼틀 1
  const obst = [];
  function inTree(x, z) { const g = tree(x, z, 0.85); obst.push({ x, z, r: 0.55, o: g, kind: '나무' }); }
  inTree(-6.5, 3.5); inTree(6.8, -4.5);
  { const g = grp(); g.position.set(-5.5, 0, -8.5); add(box(2.4, 0.12, 0.6), '#c98b52', 0, 0.55, 0, g); add(box(2.4, 0.5, 0.1), '#c98b52', 0, 0.85, -0.28, g); add(box(2.5, 0.12, 0.7), '#ffffff', 0, 0.64, 0, g); [-1, 1].forEach((s) => add(box(0.1, 0.55, 0.5), '#5a6b8a', s * 1.05, 0.27, 0, g)); obst.push({ x: -5.5, z: -8.5, r: 1.2, o: g, kind: '벤치', w: 1.3, d: 0.45 }); }
  { const g = grp(); g.position.set(5.5, 0, 7); add(box(1.2, 1.6, 1.2), '#ff8a65', 0, 0.8, 0, g); const s = add(box(0.9, 0.12, 2.6), '#ffd45c', 0, 0.75, 1.6, g); s.rotation.x = 0.55; add(box(1.3, 0.2, 1.3), '#ffffff', 0, 1.7, 0, g); obst.push({ x: 5.5, z: 7, r: 0.95, o: g, kind: '미끄럼틀' }); }
  // 웅덩이(녹은 곳): 지나가면 눈덩이가 줄어요
  const puddles = [{ x: 0.5, z: 1.5, r: 1.3 }, { x: -2.5, z: 10, r: 1.0 }];
  // 썰매 발판: 지나가면 슝! 빨라져요
  const pads = [{ x: -7, z: -2, a: 0 }, { x: 7, z: 3, a: Math.PI }, { x: 1.5, z: -11, a: Math.PI / 2 }, { x: -3, z: 6.5, a: -Math.PI / 4 }];
  pads.forEach((p) => { const g = grp(); g.position.set(p.x, 0.03, p.z); g.rotation.y = p.a; const b = add(box(2.2, 0.04, 1.1), new T.MeshLambertMaterial({ color: '#6fa8ff', transparent: true, opacity: 0.85 }), 0, 0, 0, g, false); for (let k = 0; k < 3; k++) { const c = add(cone(0.28, 0.5, 3), '#ffffff', -0.6 + k * 0.6, 0.04, 0, g, false); c.rotation.z = -Math.PI / 2; c.scale.set(1, 1, 0.2); } p.g = g; });
  puddles.forEach((p) => { const m = add(new T.CircleGeometry(p.r, 24), new T.MeshLambertMaterial({ color: '#9cc6e8', transparent: true, opacity: 0.85 }), p.x, 0.015, p.z, scene, false); m.rotation.x = -Math.PI / 2; });
  // 내리는 눈
  const flakeG = new T.BufferGeometry(), FN = 500, fp = new Float32Array(FN * 3); for (let i = 0; i < FN; i++) { fp[i * 3] = rnd(-16, 16); fp[i * 3 + 1] = rnd(0, 14); fp[i * 3 + 2] = rnd(-20, 16); }
  flakeG.setAttribute('position', new T.BufferAttribute(fp, 3)); const flakes = new T.Points(flakeG, new T.PointsMaterial({ color: '#ffffff', size: 0.12, transparent: true, opacity: 0.9 })); scene.add(flakes);

  // 눈덩이
  const ballM = new T.MeshLambertMaterial({ color: '#fbfdff' });
  const ball = { g: grp(), m: null, x: 0, z: 8, vx: 0, vz: 0, r: 0.35, items: [] };
  ball.m = add(new T.SphereGeometry(1, 28, 20), ballM, 0, 0, 0, ball.g); { const pa = ball.m.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const k = 1 + Math.sin(pa.getX(i) * 9) * Math.cos(pa.getZ(i) * 7) * 0.025; pa.setXYZ(i, pa.getX(i) * k, pa.getY(i) * k, pa.getZ(i) * k); } ball.m.geometry.computeVertexNormals(); }
  const shadowDisc = add(new T.CircleGeometry(1, 20), new T.MeshBasicMaterial({ color: '#7c93b0', transparent: true, opacity: 0.25 }), 0, 0.02, 0, scene, false); shadowDisc.rotation.x = -Math.PI / 2;
  // 손가락 표시
  const aim = add(new T.RingGeometry(0.25, 0.38, 20), new T.MeshBasicMaterial({ color: '#1b3a8c', transparent: true, opacity: 0.55 }), 0, 0.03, 0, scene, false); aim.rotation.x = -Math.PI / 2; aim.visible = false;
  // 세우는 자리
  const spot = { g: grp(), x: 0, z: 0, ring: null, lbl: null };
  spot.ring = add(new T.RingGeometry(1.05, 1.35, 36), new T.MeshBasicMaterial({ color: '#ffd45c', transparent: true, opacity: 0.8, side: T.DoubleSide }), 0, 0.04, 0, spot.g, false); spot.ring.rotation.x = -Math.PI / 2;
  const lblCv = document.createElement('canvas'); lblCv.width = 256; lblCv.height = 96; const lblTex = new T.CanvasTexture(lblCv); lblTex.colorSpace = T.SRGBColorSpace;
  spot.lbl = new T.Sprite(new T.SpriteMaterial({ map: lblTex, depthTest: false })); spot.lbl.scale.set(2.6, 0.98, 1); spot.lbl.position.y = 2.2; spot.g.add(spot.lbl);
  let lblKey = '';
  function drawLbl(t, ready) { if (t === lblKey) return; lblKey = t; const c = lblCv.getContext('2d'); c.clearRect(0, 0, 256, 96); c.fillStyle = ready ? '#ffd45c' : 'rgba(255,255,255,.95)'; c.beginPath(); c.roundRect(8, 10, 240, 64, 30); c.fill(); c.beginPath(); c.moveTo(118, 72); c.lineTo(138, 72); c.lineTo(128, 90); c.fill(); c.fillStyle = '#1b3a8c'; c.font = '900 34px "Gothic A1", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 128, 44); lblTex.needsUpdate = true; }

  // 소품(눈사람 꾸미기)
  const ITEMS = [
    { k: 'carrot', name: '당근 코', pts: 40, w: 3, make: () => { const g = new T.Group(); const c = add(cone(0.09, 0.42, 8), '#ff8a1e', 0, 0.12, 0, g); c.rotation.z = Math.PI / 2; add(cone(0.05, 0.12, 5), '#3f8f5c', -0.24, 0.12, 0, g).rotation.z = Math.PI / 2; return g; } },
    { k: 'stick', name: '나뭇가지 팔', pts: 20, w: 3, make: () => { const g = new T.Group(); const s = add(cyl(0.035, 0.045, 0.8, 5), '#6b4226', 0, 0.06, 0, g); s.rotation.z = Math.PI / 2; add(cyl(0.025, 0.03, 0.25, 5), '#6b4226', 0.2, 0.13, 0, g).rotation.z = 0.8; return g; } },
    { k: 'coal', name: '단추', pts: 20, w: 3, make: () => { const g = new T.Group(); [-0.12, 0.12].forEach((x) => add(sph(0.08, 8), '#2b2b38', x, 0.08, 0, g)); return g; } },
    { k: 'scarf', name: '목도리', pts: 50, w: 2, make: () => { const g = new T.Group(); add(new T.TorusGeometry(0.22, 0.08, 8, 16), '#e5484d', 0, 0.1, 0, g).rotation.x = Math.PI / 2; return g; } },
    { k: 'hat', name: '털모자', pts: 50, w: 1.5, make: () => { const g = new T.Group(); add(sph(0.26, 12), '#4a7bd8', 0, 0.12, 0, g).scale.set(1, 0.75, 1); add(sph(0.1, 8), '#ffffff', 0, 0.34, 0, g); add(cyl(0.27, 0.27, 0.1, 14), '#ffffff', 0, 0.04, 0, g); return g; } },
  ];
  const items = [];
  function spawnItem() {
    const tot = ITEMS.reduce((a, b) => a + b.w, 0); let r = Math.random() * tot, def = ITEMS[0]; for (const d of ITEMS) { r -= d.w; if (r <= 0) { def = d; break; } }
    let x, z, ok = false; for (let k = 0; k < 20 && !ok; k++) { x = rnd(-FW / 2 + 1.5, FW / 2 - 1.5); z = rnd(-FD / 2 + 1.5, FD / 2 - 2); ok = Math.hypot(x - ball.x, z - ball.z) > 4 && obst.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + 1) && Math.hypot(x - spot.x, z - spot.z) > 2; }
    const o = def.make(); o.position.set(x, 0.05, z); scene.add(o); items.push({ def, o, x, z, t: 0 });
  }

  // 친구들(움직이는 장애물)과 강아지
  const friends = []; const SHIRTS = ['#ff8a65', '#6fa8ff', '#7fd16b', '#c38bff', '#ffd45c'];
  function makeFriends() {
    friends.forEach((f) => scene.remove(f.o)); friends.length = 0;
    const n = 3; for (let i = 0; i < n; i++) { const o = kid(SHIRTS[i % 5], i, { hat: ['#e5484d', '#4a7bd8', '#ffd45c'][i % 3] }); o.scale.setScalar(1.05); scene.add(o); friends.push({ o, x: rnd(-8, 8), z: rnd(-10, 2), tx: 0, tz: 0, sp: rnd(1.2, 1.8), fall: 0, ph: Math.random() * 6 }); }
    friends.forEach(pickGoal);
  }
  function pickGoal(f) { f.tx = rnd(-FW / 2 + 1.5, FW / 2 - 1.5); f.tz = rnd(-FD / 2 + 1.5, FD / 2 - 2); }
  const dog = { o: animal('dog'), x: -12, z: -14, on: false, t: 0, fed: 0 };
  dog.o.scale.setScalar(1.1); scene.add(dog.o); dog.o.visible = false;
  const snowball = { on: false, m: add(sph(0.22, 10), '#ffffff', 0, -9, 0), mark: add(new T.RingGeometry(0.45, 0.62, 24), new T.MeshBasicMaterial({ color: '#e5484d', transparent: true, opacity: 0.75 }), 0, 0.04, 0, scene, false) };
  snowball.mark.rotation.x = -Math.PI / 2; snowball.mark.visible = false; snowball.m.visible = false;
  const snowmen = []; // 다 만든 눈사람
  const cheer = []; // 눈사람 옆에서 손뼉 치는 친구

  // ── 상태 ──
  let st = { mode: 'title', score: 0, best: 0 };
  function newGame() {
    snowmen.forEach((s) => scene.remove(s)); snowmen.length = 0; items.forEach((it) => scene.remove(it.o)); items.length = 0;
    clearBallItems(); base = null;
    for (let i = 0; i < snow.length; i++) snow[i] = 1; paintAll();
    ball.x = 0; ball.z = 9; ball.vx = ball.vz = 0; ball.r = 0.35; makeFriends();
    dog.on = false; dog.o.visible = false; dog.t = 0;
    snowball.on = false; snowball.m.visible = false; snowball.mark.visible = false; ball.boost = 0;
    st = { mode: 'play', t: 0, score: 0, best: best0(), hearts: 3, made: 0, pieces: 0, acc: 0, crash: 0, phase: 'body', biggest: 0, grow: 0, endReason: '', gust: [20, 40], auto: st.auto };
    placeSpot(); for (let i = 0; i < 4; i++) spawnItem(); itemT = 0; hud();
  }
  let base = null, itemT = 0;
  function placeSpot() {
    let x, z, ok = false; for (let k = 0; k < 40 && !ok; k++) { x = rnd(-FW / 2 + 2.5, FW / 2 - 2.5); z = rnd(-FD / 2 + 2.5, FD / 2 - 4); ok = Math.hypot(x - ball.x, z - ball.z) > 7 && obst.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + 2) && snowmen.every((s) => Math.hypot(x - s.position.x, z - s.position.z) > 3) && puddles.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 1.5); }
    spot.x = x; spot.z = z; spot.g.position.set(x, 0, z); lblKey = '';
  }
  const need = () => (st.phase === 'body' ? 1.0 : 0.66);
  function clearBallItems() { ball.items.forEach((it) => ball.m.remove(it.o)); ball.items = []; }

  // 손가락 → 땅 위 목표점
  const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hitP = new T.Vector3();
  let target = null, holding = false;
  function toGround(cx, cy) { ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); return ray.ray.intersectPlane(plane, hitP) ? { x: hitP.x, z: hitP.z } : null; }
  function onPtr(e) { if (st.mode !== 'play' || paused) return; if (e.target.closest && e.target.closest('button,a,select,.sheet')) return; if (e.type === 'pointerdown') holding = true; if (!holding) return; e.preventDefault && e.preventDefault(); const p = toGround(e.clientX, e.clientY); if (p) target = p; }
  addEventListener('pointerdown', onPtr, { passive: false }); addEventListener('pointermove', onPtr, { passive: false });
  const up = () => { holding = false; target = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);

  const sfx = {
    crunch(v) { noise(0.06, 1800 + Math.random() * 800, 0.025 * v, 'highpass'); },
    pick() { [0, 4, 7].forEach((s, i) => tone(hz(79 + s), i * 0.05, 0.14, 0.06, 'triangle')); },
    crash() { noise(0.35, 900, 0.3, 'lowpass', 0, 200); tone(180, 0, 0.3, 0.12, 'sine', 70); },
    place() { tone(hz(60), 0, 0.3, 0.15, 'sine', hz(48)); noise(0.2, 600, 0.12, 'lowpass'); },
    done() { [72, 76, 79, 84, 88].forEach((m, i) => tone(hz(m), i * 0.08, 0.3, 0.07, 'triangle')); [0, 0.1, 0.2, 0.35].forEach((t) => noise(0.05, 2000, 0.06, 'bandpass', t)); },
    woof() { tone(420, 0, 0.09, 0.09, 'square', 260, 1800); tone(380, 0.13, 0.08, 0.07, 'square', 240, 1800); },
    ready() { tone(hz(84), 0, 0.12, 0.06, 'triangle'); tone(hz(91), 0.1, 0.2, 0.06, 'triangle'); },
  };

  function crash(what, x, z) {
    if (st.mode !== 'play' || ball.cool > 0) return; ball.cool = 1.4;
    const nx = ball.x - x, nz = ball.z - z, nd = Math.hypot(nx, nz) || 1, sp = -(ball.vx * nx + ball.vz * nz) / nd; // 부딪히는 쪽으로 빠르기
    if (sp > 3.4 && ball.r > 0.45) { shake = 0.6;
      st.hearts--; st.crash++; const lost = ball.r * 0.22; ball.r = Math.max(0.35, ball.r - lost); sfx.crash(); vib(60); flash(0.25, '#dfefff');
      burst(ball.x, ball.r, ball.z, ['#ffffff', '#eaf4ff'], 16, 3.5, 4); float(`꽝! ${what}`, ball.x, ball.r * 2 + 0.6, ball.z, 'big');
      if (ball.items.length) { const it = ball.items.pop(); ball.m.remove(it.o); }
      if (st.hearts <= 0) finish('crash');
    } else { tone(300, 0, 0.08, 0.05, 'sine', 200); }
  }

  function finishSnowman() {
    // 머리 올리고 얼굴 꾸미기
    const s = base; const hr = ball.r, br = s.userData.r, keys = s.userData.items.concat(ball.items.map((i) => i.def.k));
    const head = add(new T.SphereGeometry(hr, 24, 18), ballM, 0, br * 1.75 + hr * 0.85, 0, s); s.userData.head = head;
    [-1, 1].forEach((sd) => add(sph(hr * 0.09, 8), '#2b2b38', sd * hr * 0.33, br * 1.75 + hr * 1.0, hr * 0.88, s));
    for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.3; add(sph(hr * 0.06, 6), '#2b2b38', Math.sin(a) * hr * 0.5, br * 1.75 + hr * 0.6 - Math.cos(a) * hr * 0.1 + 0.05, Math.cos(a) * hr * 0.86, s); }
    const has = (k) => keys.includes(k);
    if (has('carrot')) { const c = add(cone(hr * 0.13, hr * 0.7, 8), '#ff8a1e', 0, br * 1.75 + hr * 0.85, hr * 1.1, s); c.rotation.x = Math.PI / 2; }
    else add(sph(hr * 0.1, 8), '#ff8a1e', 0, br * 1.75 + hr * 0.85, hr * 0.98, s);
    if (has('hat')) { const h = add(sph(hr * 0.85, 14), '#4a7bd8', 0, br * 1.75 + hr * 1.55, 0, s); h.scale.set(1, 0.7, 1); add(sph(hr * 0.25, 8), '#ffffff', 0, br * 1.75 + hr * 2.1, 0, s); }
    if (has('scarf')) { const sc = add(new T.TorusGeometry(hr * 0.85, hr * 0.2, 8, 20), '#e5484d', 0, br * 1.75 + hr * 0.12, 0, s); sc.rotation.x = Math.PI / 2; add(box(hr * 0.3, hr * 0.8, hr * 0.12), '#e5484d', hr * 0.4, br * 1.75 - hr * 0.25, hr * 0.75, s); }
    if (has('stick')) [-1, 1].forEach((sd) => { const a = add(cyl(0.05, 0.06, br * 1.4, 5), '#6b4226', sd * br * 1.35, br * 1.2, 0, s); a.rotation.z = sd * -1.0; });
    if (has('coal')) for (let i = 0; i < 3; i++) add(sph(br * 0.08, 8), '#2b2b38', 0, br * (0.6 + i * 0.32), br * 0.98 - Math.abs(i - 1) * br * 0.05, s);
    s.userData.pop = 0.001; snowmen.push(s);
    const accN = new Set(keys).size, pts = Math.round((br + hr) * 260 + accN * 80);
    st.score += pts; st.made++; st.acc += accN; sfx.done(); vib(30); flash(0.35);
    float(`눈사람 완성! +${pts}`, s.position.x, br * 2 + hr * 2 + 0.8, s.position.z, 'big', 1.4);
    burst(s.position.x, br * 2, s.position.z, ['#ffd45c', '#ff8a65', '#6fa8ff', '#ffffff'], 24, 4, 5);
    if (st.made === 1) toast(`${school.short} 운동장에 첫 눈사람!`, school.fact, 3.2); else if (accN >= 4) toast('꾸미기 대장!', `소품 ${accN}가지로 꾸몄어요`, 2);
    // 친구가 달려와 손뼉
    const f = friends[st.made % friends.length]; if (f) { f.tx = s.position.x + 1.6; f.tz = s.position.z + 0.6; f.cheer = 2.5; }
    base = null; st.phase = 'body'; ball.r = 0.35; clearBallItems(); ball.x = s.position.x; ball.z = s.position.z + 2.2; ball.vx = ball.vz = 0; placeSpot();
  }
  function placeBody() {
    const s = new T.Group(); s.position.set(spot.x, 0, spot.z); scene.add(s);
    const r = ball.r; add(new T.SphereGeometry(r, 24, 18), ballM, 0, r * 0.9, 0, s); s.userData = { r, items: ball.items.map((i) => i.def.k) };
    base = s; st.pieces++; sfx.place(); burst(spot.x, 0.3, spot.z, ['#ffffff'], 12, 2.5, 2);
    const pts = Math.round(r * 120); st.score += pts; float(`몸통 쿵! +${pts}`, spot.x, r * 2 + 0.5, spot.z, 'gold');
    st.phase = 'head'; clearBallItems(); ball.r = 0.3; ball.x = spot.x; ball.z = spot.z + r + 1.4; ball.vx = ball.vz = 0; lblKey = '';
    // 머리는 같은 자리에 올림: 자리 유지
  }

  function update(dt) {
    const clock = performance.now() / 1000;
    // 눈 내림
    const fa = flakeG.attributes.position.array; for (let i = 0; i < FN; i++) { fa[i * 3 + 1] -= dt * (1.2 + (i % 5) * 0.2); fa[i * 3] += Math.sin(clock + i) * dt * 0.3; if (fa[i * 3 + 1] < 0) fa[i * 3 + 1] = 14; } flakeG.attributes.position.needsUpdate = true;
    spot.ring.rotation.z += dt * 0.8; spot.lbl.position.y = 2.2 + Math.sin(clock * 3) * 0.12;
    snowmen.forEach((s) => { if (s.userData.pop < 1) { s.userData.pop = Math.min(1, s.userData.pop + dt * 3); const k = s.userData.pop; s.scale.set(1 + Math.sin(k * Math.PI) * 0.15, k < 1 ? 0.6 + k * 0.4 + Math.sin(k * Math.PI) * 0.2 : 1, 1 + Math.sin(k * Math.PI) * 0.15); } });
    if (st.mode === 'title') { camTo(0, 6, dt); return; }
    if (st.mode !== 'play') { updFriends(dt, clock); camTo(ball.x, ball.z, dt); return; }
    st.t += dt; ball.cool = Math.max(0, (ball.cool || 0) - dt);
    if (st.t >= GAME) { finish('time'); }
    // 눈이 펑펑
    if (st.gust.length && st.t >= st.gust[0]) { st.gust.shift(); for (let i = 0; i < snow.length; i++) snow[i] = Math.min(1, snow[i] + rnd(0.4, 0.8)); paintAll(); toast('눈이 펑펑!', '운동장에 새 눈이 쌓였어요', 2); flakes.material.size = 0.2; setTimeout(() => (flakes.material.size = 0.12), 3000); }
    // 조금씩 다시 쌓임
    for (let k = 0; k < 14; k++) { const i = (Math.random() * GX) | 0, j = (Math.random() * GZ) | 0, q = j * GX + i; if (snow[q] < 1) { snow[q] = Math.min(1, snow[q] + 0.25); paintCell(i, j); gtex.needsUpdate = true; } }
    // 자동(시험용): 자리/소품/눈 많은 곳으로
    if (st.auto) { const ready = ball.r >= need(); let tx = spot.x, tz = spot.z; if (!ready) { let bestv = -1; for (let k = 0; k < 30; k++) { const x = clamp(ball.x + rnd(-6, 6), -FW / 2 + 1, FW / 2 - 1), z = clamp(ball.z + rnd(-6, 6), -FD / 2 + 1, FD / 2 - 1); const [i, j] = cellOf(x, z); const v = (snow[j * GX + i] || 0) - Math.hypot(x - ball.x, z - ball.z) * 0.03; if (v > bestv && obst.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + ball.r + 0.8)) { bestv = v; tx = x; tz = z; } } st.autoT = st.autoT || { x: tx, z: tz, t: 0 }; st.autoT.t -= dt; if (st.autoT.t <= 0 || Math.hypot(ball.x - st.autoT.x, ball.z - st.autoT.z) < 1) st.autoT = { x: tx, z: tz, t: 1.2 }; tx = st.autoT.x; tz = st.autoT.z; } target = { x: tx, z: tz }; holding = true; }
    // 움직임
    const maxSp = (8.6 / (1 + (ball.r - 0.35) * 0.6)) * (ball.boost > 0 ? 1.7 : 1); ball.boost = Math.max(0, (ball.boost || 0) - dt);
    if (holding && target) { const dx = target.x - ball.x, dz = target.z - ball.z, d = Math.hypot(dx, dz); const want = Math.min(maxSp, d * 3.5); const k = 1 - Math.exp(-dt * 5.5); ball.vx += ((dx / (d || 1)) * want - ball.vx) * k; ball.vz += ((dz / (d || 1)) * want - ball.vz) * k; aim.visible = true; aim.position.set(target.x, 0.03, target.z); }
    else { const k = Math.exp(-dt * 2.2); ball.vx *= k; ball.vz *= k; aim.visible = false; }
    const sp = Math.hypot(ball.vx, ball.vz);
    ball.x += ball.vx * dt; ball.z += ball.vz * dt;
    // 운동장 밖으로 못 나감
    const lim = (v, a) => clamp(v, -a, a);
    if (Math.abs(ball.x) > FW / 2 - ball.r) { ball.x = lim(ball.x, FW / 2 - ball.r); ball.vx *= -0.4; }
    if (Math.abs(ball.z) > FD / 2 - ball.r) { ball.z = lim(ball.z, FD / 2 - ball.r); ball.vz *= -0.4; }
    // 장애물
    obst.forEach((o) => { const dx = ball.x - o.x, dz = ball.z - o.z, d = Math.hypot(dx, dz), m = o.r + ball.r * 0.9; if (d < m) { crash(o.kind, o.x, o.z); const nx = dx / (d || 1), nz = dz / (d || 1); ball.x = o.x + nx * m; ball.z = o.z + nz * m; const vn = ball.vx * nx + ball.vz * nz; if (vn < 0) { ball.vx -= 1.7 * vn * nx; ball.vz -= 1.7 * vn * nz; } } });
    if (base && st.phase === 'head') { const dx = ball.x - base.position.x, dz = ball.z - base.position.z, d = Math.hypot(dx, dz), m = base.userData.r * 0.95 + ball.r; if (d < m && ball.r < need()) { const nx = dx / (d || 1), nz = dz / (d || 1); ball.x = base.position.x + nx * m; ball.z = base.position.z + nz * m; } }
    snowmen.forEach((s) => { const dx = ball.x - s.position.x, dz = ball.z - s.position.z, d = Math.hypot(dx, dz), m = s.userData.r + ball.r * 0.9; if (d < m) { const nx = dx / (d || 1), nz = dz / (d || 1); ball.x = s.position.x + nx * m; ball.z = s.position.z + nz * m; ball.vx *= 0.3; ball.vz *= 0.3; } });
    // 눈 묻히기
    if (sp > 0.3) {
      const [ci, cj] = cellOf(ball.x, ball.z), rr = Math.ceil(ball.r * 0.7 / CS); let took = 0;
      for (let j = cj - rr; j <= cj + rr; j++) for (let i = ci - rr; i <= ci + rr; i++) { if (i < 0 || j < 0 || i >= GX || j >= GZ) continue; const cx = -FW / 2 + (i + 0.5) * CS, cz = -FD / 2 + (j + 0.5) * CS; if (Math.hypot(cx - ball.x, cz - ball.z) > ball.r * 0.75 + 0.2) continue; const q = j * GX + i; const a = snow[q]; if (a > 0.05) { const tk = a * Math.min(1, dt * 7); snow[q] -= tk; took += tk; paintCell(i, j); } }
      if (took > 0) { gtex.needsUpdate = true; const dr = (took * CS * CS * 0.085) / ball.r * (ball.r >= need() ? 0.3 : 1); ball.r = Math.min(1.5, ball.r + dr); st.grow += dr; st.score += Math.round(dr * 260); if (Math.random() < dt * 8) sfx.crunch(Math.min(1, took * 4)); }
    }
    // 웅덩이
    puddles.forEach((p) => { if (Math.hypot(ball.x - p.x, ball.z - p.z) < p.r && ball.r > 0.36) { ball.r = Math.max(0.35, ball.r - dt * 0.18); if (Math.random() < dt * 6) { float('녹아요!', ball.x, ball.r * 2 + 0.3, ball.z, 'soft', 0.6); noise(0.1, 3000, 0.04, 'highpass'); } } });
    // 썰매 발판
    pads.forEach((p) => { p.g.children.forEach((c, k) => { if (k) c.position.x = -0.6 + k * 0.6 - 0.6 + ((clock * 1.5 + k * 0.33) % 1) * 0.6; }); if (Math.hypot(ball.x - p.x, ball.z - p.z) < 1.1 + ball.r * 0.5 && (ball.boost || 0) <= 0.2) { ball.boost = 1.3; const dx = Math.cos(p.a), dz = -Math.sin(p.a); const v = Math.max(sp, 9); ball.vx = dx * v * 1.2; ball.vz = dz * v * 1.2; st.boosts = (st.boosts || 0) + 1; st.score += 30; tone(500, 0, 0.35, 0.08, 'sawtooth', 1400, 2500); noise(0.4, 2500, 0.1, 'highpass'); float('슝! +30', ball.x, ball.r * 2 + 0.5, ball.z, 'gold'); shake = 0.4; } });
    // 눈보라(빠를 때 뒤로 튀는 눈)
    if (sp > 5 && Math.random() < dt * 20) burst(ball.x - ball.vx * 0.05, 0.1, ball.z - ball.vz * 0.05, ['#ffffff', '#eaf4ff'], 2, 1.5, 2);
    // 눈싸움: 25초부터 친구가 눈뭉치를 던져요(빨간 표시 자리에 떨어짐)
    if (st.t > 25 && !snowball.on && (st.sbT = (st.sbT || 3) - dt) <= 0) { const f = friends[(Math.random() * friends.length) | 0]; if (f && f.fall <= 0) { st.sbT = rnd(2.8, 4.2) - Math.min(1.2, (st.t - 25) * 0.03); snowball.on = true; snowball.t = 0; snowball.fx = f.x; snowball.fz = f.z; snowball.tx = ball.x + ball.vx * 0.5; snowball.tz = ball.z + ball.vz * 0.5; snowball.mark.visible = true; snowball.m.visible = true; snowball.mark.position.set(snowball.tx, 0.04, snowball.tz); f.o.userData.armR.rotation.x = -2.5; tone(700, 0, 0.12, 0.05, 'sine', 1200); } }
    if (snowball.on) { snowball.t += dt / 1.1; const k = Math.min(1, snowball.t); snowball.m.position.set(lerp(snowball.fx, snowball.tx, k), 1 + Math.sin(k * Math.PI) * 4, lerp(snowball.fz, snowball.tz, k)); snowball.mark.scale.setScalar(0.6 + k * 0.6); if (k >= 1) { snowball.on = false; snowball.m.visible = false; snowball.mark.visible = false; burst(snowball.tx, 0.2, snowball.tz, ['#ffffff'], 8, 2, 2.5); noise(0.12, 1200, 0.12, 'lowpass'); if (Math.hypot(ball.x - snowball.tx, ball.z - snowball.tz) < ball.r + 0.7) { ball.r = Math.max(0.35, ball.r * 0.92); st.hitBy = (st.hitBy || 0) + 1; float('퍽! 눈뭉치', ball.x, ball.r * 2 + 0.5, ball.z, 'soft'); shake = 0.35; vib(25); } else { st.dodged = (st.dodged || 0) + 1; st.score += 20; float('휙~ 피했어요 +20', snowball.tx, 1, snowball.tz, 'gold', 0.7); } } }
    st.biggest = Math.max(st.biggest, ball.r);
    // 굴리기 그림
    ball.g.position.set(ball.x, ball.r, ball.z); ball.m.scale.setScalar(ball.r);
    if (sp > 0.01) { const ax = new T.Vector3(ball.vz, 0, -ball.vx).normalize(); ball.m.rotateOnWorldAxis(ax, (sp * dt) / ball.r); }
    shadowDisc.position.set(ball.x + 0.2, 0.02, ball.z + 0.2); shadowDisc.scale.setScalar(ball.r * 1.05);
    // 소품
    itemT += dt; if (itemT > 2.2 && items.length < 6) { itemT = 0; spawnItem(); }
    for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; it.t += dt; it.o.position.y = 0.08 + Math.abs(Math.sin(clock * 3 + i)) * 0.15; it.o.rotation.y += dt * 1.5;
      if (Math.hypot(it.x - ball.x, it.z - ball.z) < ball.r + 0.35) { scene.remove(it.o); items.splice(i, 1); const o = it.def.make(); o.position.copy(new T.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(0.95)); o.lookAt(o.position.clone().multiplyScalar(2)); o.scale.setScalar(1 / Math.max(0.35, ball.r) * 0.55); ball.m.add(o); ball.items.push({ def: it.def, o }); st.score += it.def.pts; sfx.pick(); float(`${it.def.name} +${it.def.pts}`, it.x, 1.2, it.z, 'gold'); } }
    ball.items.forEach((it) => it.o.scale.setScalar(0.55 / ball.r));
    // 세우기
    const ready = ball.r >= need(); spot.ring.material.color.set(ready ? '#ffd45c' : '#ffffff'); spot.ring.material.opacity = ready ? 0.95 : 0.6;
    drawLbl(ready ? (st.phase === 'body' ? '몸통 여기로!' : '머리 올려요!') : `${st.phase === 'body' ? '몸통' : '머리'} ${Math.min(99, Math.round((ball.r - 0.3) / (need() - 0.3) * 100))}%`, ready);
    if (ready && !st.readyRang) { st.readyRang = true; sfx.ready(); }
    if (!ready) st.readyRang = false;
    if (ready && Math.hypot(ball.x - spot.x, ball.z - spot.z) < 1.25 + (st.phase === 'head' ? (base ? base.userData.r : 0) : 0)) { if (st.phase === 'body') placeBody(); else finishSnowman(); }
    // 강아지: 15초부터 눈덩이를 쫓아와 한 입 앙!
    if (!dog.on && st.t > 15) { dog.on = true; dog.o.visible = true; dog.x = -FW / 2; dog.z = -FD / 2 + 2; dog.t = 0; dog.cool = 0; toast('바둑이가 나타났어요!', '눈덩이를 쫓아와요, 피해요', 2.2); sfx.woof(); }
    if (dog.on) { dog.t += dt; dog.cool = Math.max(0, dog.cool - dt); const dx = ball.x - dog.x, dz = ball.z - dog.z, d = Math.hypot(dx, dz), dsp = dog.cool > 0 ? -2.5 : 3.1 + st.t * 0.02; dog.x += (dx / (d || 1)) * dsp * dt; dog.z += (dz / (d || 1)) * dsp * dt; dog.x = clamp(dog.x, -FW / 2, FW / 2); dog.z = clamp(dog.z, -FD / 2, FD / 2);
      dog.o.position.set(dog.x, Math.abs(Math.sin(clock * 12)) * 0.12, dog.z); dog.o.rotation.y = Math.atan2(dx, dz) + (dog.cool > 0 ? Math.PI : 0);
      if (d < ball.r + 0.45 && dog.cool <= 0) { dog.cool = 2.6; ball.r = Math.max(0.35, ball.r * 0.86); sfx.woof(); burst(ball.x, ball.r, ball.z, ['#ffffff'], 10, 2.5, 3); float('앙! 한 입', dog.x, 1.4, dog.z, 'soft'); ball.vx += dx / (d || 1) * 3; ball.vz += dz / (d || 1) * 3; } }
    updFriends(dt, clock);
    camTo(ball.x, ball.z, dt);
    hud();
  }
  function updFriends(dt, clock) {
    friends.forEach((f) => {
      const u = f.o.userData;
      if (f.fall > 0) { f.fall -= dt; u.b.rotation.x = lerp(u.b.rotation.x, -1.4, dt * 8); if (f.fall <= 0) pickGoal(f); return; }
      u.b.rotation.x = lerp(u.b.rotation.x, 0, dt * 6);
      if (f.cheer > 0) { f.cheer -= dt; const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz); if (d > 0.3) { f.x += dx / d * 3 * dt; f.z += dz / d * 3 * dt; f.o.rotation.y = Math.atan2(dx, dz); } else { u.armL.rotation.z = -2.6 + Math.sin(clock * 14) * 0.3; u.armR.rotation.z = 2.6 - Math.sin(clock * 14) * 0.3; f.o.rotation.y = Math.PI; } f.o.position.set(f.x, Math.abs(Math.sin(clock * 10)) * 0.08, f.z); return; }
      u.armL.rotation.z = 0; u.armR.rotation.z = 0;
      const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz); if (d < 0.4) pickGoal(f);
      const sp = f.sp + (st.t || 0) * 0.012; f.x += (dx / (d || 1)) * sp * dt; f.z += (dz / (d || 1)) * sp * dt; f.o.rotation.y = Math.atan2(dx, dz);
      const w = Math.sin(clock * 9 + f.ph); u.legL.rotation.x = w * 0.6; u.legR.rotation.x = -w * 0.6; u.armL.rotation.x = -w * 0.5; u.armR.rotation.x = w * 0.5;
      f.o.position.set(f.x, Math.abs(w) * 0.05, f.z);
      if (st.mode === 'play' && Math.hypot(f.x - ball.x, f.z - ball.z) < ball.r + 0.35) { const fast = -(ball.vx * (ball.x - f.x) + ball.vz * (ball.z - f.z)) / (Math.hypot(ball.x - f.x, ball.z - f.z) || 1) > 3.4 && ball.r > 0.45; crash('친구랑 쿵', f.x, f.z); if (fast) { f.fall = 1.4; float('꽈당!', f.x, 1.6, f.z, 'soft'); } const nx = ball.x - f.x, nz = ball.z - f.z, nd = Math.hypot(nx, nz) || 1; ball.vx = nx / nd * 2.5; ball.vz = nz / nd * 2.5; f.x -= nx / nd * 0.4; f.z -= nz / nd * 0.4; }
    });
  }
  const camLook = new T.Vector3(0, 0, 4);
  function camTo(x, z, dt) { const k = 1 - Math.exp(-dt * 3); camLook.x = lerp(camLook.x, x * 0.75, k); camLook.z = lerp(camLook.z, clamp(z, -FD / 2 + 4, FD / 2), k); const far = innerWidth / innerHeight < 0.9 ? 1 : 0.8; const sp = Math.hypot(ball.vx, ball.vz); shake = Math.max(0, shake - dt * 3); cam.position.set(camLook.x + (Math.random() - 0.5) * shake, 12.5 * far + ball.r * 3, camLook.z + 9.5 * far + ball.r * 2 + (Math.random() - 0.5) * shake); cam.fov = (innerWidth / innerHeight < 0.9 ? 55 : 42) + Math.min(7, sp * 0.5); cam.updateProjectionMatrix(); cam.lookAt(camLook.x, 0, camLook.z - 1.2); sun.position.set(camLook.x + 6, 16, camLook.z + 8); sun.target.position.set(camLook.x, 0, camLook.z); }
  function hud() {
    if (st.mode !== 'play') return; const left = Math.max(0, Math.ceil(GAME - st.t));
    $('score').textContent = st.score.toLocaleString('ko-KR'); $('best').textContent = '최고 ' + Math.max(st.best, st.score).toLocaleString('ko-KR');
    $('time').textContent = left; $('timeBox').classList.toggle('hurry', left <= 10); $('bar').style.transform = `scaleX(${clamp(1 - st.t / GAME, 0, 1)})`;
    $('hearts').textContent = hearts(st.hearts); $('bMade').textContent = `눈사람 ${st.made}`; $('bAcc').textContent = `소품 ${ball.items.length + (base ? base.userData.items.length : 0)}`;
  }
  function endMsg(r) { return r === 'crash' ? '눈덩이가 와르르!' : `눈사람 ${st.made}개 완성!`; }
  function endInfo() {
    return { reason: st.endReason === 'crash' ? '앗, 세 번 부딪혀서 눈덩이가 부서졌어요' : st.made ? `${school.short} 운동장에 눈사람 ${st.made}개가 섰어요!` : `${school.short} 운동장에서 눈을 굴렸어요`,
      stats: [st.made, st.acc, (st.biggest * 2).toFixed(1) + 'm'], goal: st.made ? `썰매 발판 슝 <b>${st.boosts || 0}</b>번 · 눈뭉치 피하기 <b>${st.dodged || 0}</b>번` : '눈덩이를 키워 노란 동그라미에 굴려 넣으면 몸통, 한 번 더 하면 머리가 올라가요' };
  }
  function shareText() { return `눈사람 굴리기 · ${school.name} 운동장에 눈사람 ${st.made}개를 세웠어요! ${st.score.toLocaleString('ko-KR')}점`; }
  function onSchool() { drawSign(); }
  function onResize(w, h) { cam.fov = w / h < 0.9 ? 55 : 42; }
  let shake = 0;
  const TEST = { set auto(v) { st.auto = v; }, ball, spot };
  // 첫 화면: 눈 덮인 운동장
  for (let i = 0; i < snow.length; i++) snow[i] = 1; paintAll(); placeSpot(); makeFriends();
  function onResume() {}

  // ── 시작·끝 (공용) ──
  let paused = false, pauseAt = 0;
  function start() {
    document.body.classList.remove('ending'); audio(); newGame();
    $('start').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on'); $('tideMsg').classList.remove('on'); $('fever').classList.remove('on');
    $('hint').style.opacity = 1; setTimeout(() => { if (st.mode === 'play') $('hint').style.opacity = 0; }, 3500);
  }
  function finish(reason) {
    if (st.mode !== 'play') return; st.mode = 'done'; st.endT = 0; st.endReason = reason;
    $('tideMsg').textContent = endMsg(reason); $('tideMsg').classList.add('on'); $('hint').style.opacity = 0; $('toast').classList.remove('on'); $('fever').classList.remove('on');
  }
  function endScreen() {
    st.mode = 'over'; document.body.classList.add('ending'); $('hud').classList.remove('on'); $('tideMsg').classList.remove('on');
    const newBest = st.score > st.best; if (newBest) try { localStorage.setItem('ieum-snow-best-' + school.slug, st.score); } catch (e) {}
    const info = endInfo();
    $('eReason').textContent = info.reason; $('eScore').textContent = st.score.toLocaleString('ko-KR') + '점';
    $('eBest').textContent = newBest && st.score > 0 ? '새 최고 기록이에요!' : `이 학교 최고 기록 ${st.best.toLocaleString('ko-KR')}점`;
    info.stats.forEach((v, i) => { $('e' + i).textContent = v; }); $('eGoal').innerHTML = info.goal || '';
    $('cName').textContent = school.name; $('cMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · 선생님 ${school.teachers}명`;
    $('cTitle').textContent = school.title || ''; $('cFirst').textContent = school.first || ''; $('cEv').textContent = school.evidence || school.fact || '';
    $('cLink').textContent = `${school.short} 응원하러 가기`; $('cLink').href = school.slug ? SITE + encodeURIComponent(school.slug) + '#cheer' : '/schools'; $('copied').textContent = '';
    if (board) board.show(st.score, school);
    setTimeout(() => { $('end').classList.add('on'); $('end').scrollTop = 0; }, 150);
  }
  const best0 = () => { try { return +localStorage.getItem('ieum-snow-best-' + school.slug) || 0; } catch (e) { return 0; } };
  const board = window.IeumBoard ? window.IeumBoard.mount($('board'), { game: 'snow' }) : null;
  $('go').addEventListener('click', start); $('again').addEventListener('click', start);
  $('share').addEventListener('click', async () => {
    const text = shareText(), url = location.origin + '/games/snow';
    if (navigator.share) { try { await navigator.share({ title: '눈사람 굴리기', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + url); $('copied').textContent = '복사했어요. 카톡에 붙여 넣어 보세요.'; } catch (e) { $('copied').textContent = '복사가 안 되는 브라우저예요.'; }
  });
  function fillStart() {
    $('sMeta').textContent = `${school.name} · ${school.sido} ${school.sg} · 전교생 ${school.students}명`;
    $('sFeat').textContent = school.fact || '';
    const sel = $('pickSchool'); sel.innerHTML = '';
    const ORD = ['서울', '전남', '광주', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'], gp = {};
    SCH.forEach((s, i) => { const k = s.sido === '전남' || s.sido === '광주' ? '전남광주' : s.sido; (gp[k] = gp[k] || []).push(i); });
    ORD.filter((k) => k !== '광주').map((k) => (k === '전남' ? '전남광주' : k)).filter((k) => gp[k]).forEach((k) => { const og = document.createElement('optgroup'); og.label = `${k} ${gp[k].length}곳`; gp[k].forEach((i) => og.append(new Option(SCH[i].short + (SCH[i].sg ? ` (${SCH[i].sg})` : ''), i))); sel.append(og); });
    sel.value = schoolIdx;
  }
  $('pickSchool').addEventListener('change', (e) => { schoolIdx = +e.target.value; school = SCH[schoolIdx]; fillStart(); onSchool(); });
  const ICON_ON = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', ICON_OFF = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const sndIcon = () => { $('snd').innerHTML = A.on ? ICON_ON : ICON_OFF; };
  $('snd').addEventListener('click', (e) => { e.stopPropagation(); audio(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.8 : 0; try { localStorage.setItem('ieum-snow-sound', A.on ? '1' : '0'); } catch (x) {} sndIcon(); });
  sndIcon();
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.mode === 'play') { paused = true; pauseAt = performance.now(); $('pause').classList.add('on'); } });
  $('resume').addEventListener('click', () => { onResume(performance.now() - pauseAt); paused = false; $('pause').classList.remove('on'); last = performance.now(); });
  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; onResize(w, h); cam.updateProjectionMatrix(); }
  addEventListener('resize', resize);
  onSchool(); resize();
  let last = performance.now();
  function frame(t) { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (!paused) { update(dt); updFloats(dt); updParts(dt); if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); } if (st.mode === 'done') { st.endT += dt; if (st.endT > 2.2) endScreen(); } } renderer.render(scene, cam); requestAnimationFrame(frame); }
  fillStart(); $('start').classList.add('on'); requestAnimationFrame(frame);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => onSchool(true));
  window.__snow = { get st() { return st; }, start, test: TEST };
})();
