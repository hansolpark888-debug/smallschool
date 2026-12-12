/* 작은학교 동물 합창단 (v1, 2026-12-12) — 강당 무대 위 동물 9마리
   노래할 차례인 동물 둘레의 노란 고리가 작아져 머리에 닿을 때 그 동물을 톡 → 그 동물이 가락 한 음을 노래함(낮은 음 앞줄, 높은 음 뒷줄).
   놓치면 삑사리 하트 -1(3개, 12연속마다 +1). 차례 아닌 동물은 '쉿'(연속 끊김). 까마귀는 누르면 하트 -1. 24연속마다 '모두 함께 합창' 7초 2배.
   곡: 오케스트라 학교 = 반짝반짝 작은별(프랑스 민요)·환희의 송가(베토벤), 국악 학교 = 직접 지은 세마치 가락. three.js r170, schools.js 필요. */
(() => {
  'use strict';
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SITE = '/schools/';
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const SCH = (window.SCHOOLS || []).length ? window.SCHOOLS : [{ slug: '', name: '작은초등학교', short: '작은초', sido: '전남', sg: '', students: 30, classes: 6, teachers: 8, title: '', first: '', fact: '', evidence: '', grades: [5, 5, 5, 5, 5, 5] }];
  const order = SCH.map((_, i) => i); { let s = 20261214; for (let i = order.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } }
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
  try { A.on = localStorage.getItem('ieum-choir-sound') !== '0'; } catch (e) {}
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

  // ══ 동물 합창단 ══
  scene.background = new T.Color('#3a2a4a');
  scene.add(new T.HemisphereLight('#fff4e0', '#6a4a6a', 1.25));
  const key = new T.SpotLight('#fff1c4', 90, 30, 0.7, 0.5, 1.3); key.position.set(0, 10, 8); key.target.position.set(0, 1, -1); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key, key.target);
  const party = [new T.PointLight('#ff6fa0', 0, 14), new T.PointLight('#6fb4ff', 0, 14)]; party.forEach((l, i) => { l.position.set(i ? 4 : -4, 4, 3); scene.add(l); });
  // 무대
  add(new T.PlaneGeometry(60, 60), '#5a3a3a', 0, -0.9, 0, scene, false).rotation.x = -Math.PI / 2;
  add(box(12, 0.9, 7), '#c98b52', 0, -0.45, -1);
  add(box(14, 9, 0.3), '#4a3656', 0, 3.5, -4.2, scene, false);
  for (const sd of [-1, 1]) { for (let i = 0; i < 5; i++) add(cyl(0.34, 0.38, 8, 10), i % 2 ? '#a82838' : '#c23a4a', sd * (6.2 - i * 0.45), 3, -3.4 + i * 0.25); }
  add(box(12, 1, 0.4), '#c23a4a', 0, 6.6, -3.4);
  // 계단식 자리 3줄
  add(box(8.6, 1.1, 1.5), '#e8d3b0', 0, 0.55, -0.8); add(box(8.6, 2.2, 1.5), '#dcc49c', 0, 1.1, -2.3); add(box(8.7, 0.08, 1.52), '#c98b52', 0, 1.12, -0.8); add(box(8.7, 0.08, 1.52), '#c98b52', 0, 2.22, -2.3);
  // 현수막
  const banCv = document.createElement('canvas'); banCv.width = 1024; banCv.height = 160; const banTex = new T.CanvasTexture(banCv); banTex.colorSpace = T.SRGBColorSpace;
  add(new T.PlaneGeometry(7, 1.1), new T.MeshBasicMaterial({ map: banTex }), 0, 5.5, -4.0, scene, false);
  function drawBanner() { const c = banCv.getContext('2d'); c.fillStyle = '#fff6e0'; c.fillRect(0, 0, 1024, 160); c.strokeStyle = '#c23a4a'; c.lineWidth = 12; c.strokeRect(6, 6, 1012, 148); c.fillStyle = '#7a2030'; c.textAlign = 'center'; c.textBaseline = 'middle'; const n = `${school.short || '작은초'} 동물 합창단`; c.font = `900 ${n.length > 11 ? 66 : 78}px "Gothic A1", sans-serif`; c.fillText(n, 512, 84); c.fillStyle = '#ffd45c'; c.font = '900 64px sans-serif'; c.fillText('♪', 70, 84); c.fillText('♫', 954, 84); banTex.needsUpdate = true; }
  // 지휘하는 선생님(뒷모습 대신 옆에 선 선생님)
  const teacher = kid('#1b3a8c', 1, { pants: '#17213f' }); teacher.scale.setScalar(1.35); teacher.position.set(-3.3, 0, 2.6); teacher.rotation.y = 0.5; scene.add(teacher);
  const baton = add(cyl(0.02, 0.02, 0.5, 5), '#ffffff', 0, -0.4, 0.1, teacher.userData.armR);

  // 합창단 9마리: 앞줄(낮은 음) → 뒷줄(높은 음), 왼쪽 → 오른쪽
  const KINDS = ['bear', 'pig', 'frog', 'dog', 'duck', 'cat', 'bunny', 'chick', 'chick'];
  const slots = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) slots.push({ x: (c - 1) * 2.45 + (r === 1 ? 0.35 : 0), y: [0, 1.15, 2.25][r], z: [0.7, -0.8, -2.3][r] });
  const singers = slots.map((s, i) => { const o = animal(KINDS[i], i === 8 ? { c: '#fff0a8' } : {}); o.scale.setScalar(1.6); o.position.set(s.x, s.y, s.z); scene.add(o); const ring = add(new T.RingGeometry(0.62, 0.78, 36), new T.MeshBasicMaterial({ color: '#ffd45c', transparent: true, opacity: 0, side: T.DoubleSide, depthTest: false }), 0, 0, 0, scene, false); ring.renderOrder = 5; const glow = add(new T.CircleGeometry(0.6, 30), new T.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0, depthTest: false }), 0, 0, 0, scene, false); glow.renderOrder = 4; return { o, i, kind: KINDS[i], ring, glow, sing: 0, sad: 0, cue: null, bob: Math.random() * 6 }; });
  const headPos = (s, v = new T.Vector3()) => s.o.userData.h.getWorldPosition(v);
  // 까마귀(누르면 안 됨)
  const crow = { o: animal('duck', { c: '#2b2b38' }), on: false, slot: -1, t: 0 };
  crow.o.scale.setScalar(1.3); crow.o.visible = false; scene.add(crow.o);

  // 곡 (음악회와 같은 가락: 오케스트라 학교·국악 학교)
  const TW1 = [[72, 1], [72, 1], [79, 1], [79, 1], [81, 1], [81, 1], [79, 2], [77, 1], [77, 1], [76, 1], [76, 1], [74, 1], [74, 1], [72, 2]];
  const TW2 = [[79, 1], [79, 1], [77, 1], [77, 1], [76, 1], [76, 1], [74, 2]];
  const ODE1 = [[76, 1], [76, 1], [77, 1], [79, 1], [79, 1], [77, 1], [76, 1], [74, 1], [72, 1], [72, 1], [74, 1], [76, 1]];
  const ODE_A = [...ODE1, [76, 1.5], [74, 0.5], [74, 2], ...ODE1, [74, 1.5], [72, 0.5], [72, 2]];
  const ODE_B = [[74, 1], [74, 1], [76, 1], [72, 1], [74, 1], [76, 0.5], [77, 0.5], [76, 1], [72, 1], [74, 1], [76, 0.5], [77, 0.5], [76, 1], [74, 1], [72, 1], [74, 1], [67, 2], ...ODE1, [74, 1.5], [72, 0.5], [72, 2]];
  const SE_A = [[67, 2], [69, 1], [72, 2], [69, 1], [67, 1], [69, 1], [72, 1], [74, 3], [76, 2], [74, 1], [72, 1], [69, 1], [72, 1], [69, 1], [67, 1], [64, 1], [67, 3]];
  const SE_B = [[72, 2], [74, 1], [76, 2], [79, 1], [76, 1], [74, 1], [72, 1], [74, 3], [72, 1], [74, 1], [76, 1], [74, 1], [72, 1], [69, 1], [72, 2], [69, 1], [67, 3]];
  const isG = () => school.item === 'gugak';
  let chart = null;
  function buildChart() {
    const parts = isG() ? [{ n: [...SE_A, ...SE_B], bpm: 100, name: '세마치 가락' }, { n: [...SE_B, ...SE_A], bpm: 120, name: '빨라져요!' }, { n: [...SE_A, ...SE_B], bpm: 144, name: '휘모리!' }]
      : [{ n: [...TW1, ...TW2, ...TW2, ...TW1], bpm: 104, name: '반짝반짝 작은별' }, { n: ODE_A, bpm: 120, name: '환희의 송가' }, { n: ODE_B, bpm: 136, name: '가장 빨라요!' }];
    const uniq = [...new Set(parts.flatMap((p) => p.n.map((x) => x[0])))].sort((a, b) => a - b);
    const slotOf = (m) => Math.round((uniq.indexOf(m) * 8) / Math.max(1, uniq.length - 1));
    const notes = [], beats = [], segs = []; let t = 2.2, id = 0;
    parts.forEach((p, pi) => { const bt = 60 / p.bpm, app = pi === 0 ? 1.25 : pi === 1 ? 1.05 : 0.9; segs.push({ t, name: p.name, pi }); let b = 0; p.n.forEach(([m, d]) => { notes.push({ t: t + b * bt, m, slot: slotOf(m), app, id: id++, st: 0, crow: false }); b += d; }); const nb = Math.ceil(b); for (let k = 0; k < nb; k++) beats.push({ t: t + k * bt, n: k % (isG() ? 3 : 4), bt }); t += nb * bt + bt; });
    // 까마귀: 곡 중간중간 빈 박에 끼어듦
    chart = { notes, beats, segs, end: t, crows: [14, 27, 38, 47, 54].map((x) => ({ t: x, done: false })) };
  }

  // 소리: 동물마다 목소리 결
  const VOICE = { bear: ['triangle', 0.5], pig: ['square', 0.5], frog: ['square', 0.5], dog: ['triangle', 1], duck: ['square', 1], cat: ['sawtooth', 1], bunny: ['sine', 1], chick: ['square', 2] };
  function sing(s, m, d) { if (!A.ctx || !A.on) return; const [ty, oc] = VOICE[s.kind] || ['triangle', 1]; const f = hz(m) * (oc === 0.5 ? 0.5 : oc === 2 ? 1 : 1); tone(f, 0, Math.max(0.25, Math.min(0.6, d)), ty === 'square' ? 0.07 : 0.14, ty, null, ty === 'sine' ? null : 2200); tone(f * 2, 0, 0.12, 0.03, 'sine'); if (s.kind === 'frog') noise(0.05, 900, 0.06, 'bandpass'); if (s.kind === 'duck') tone(f * 1.5, 0.02, 0.1, 0.03, 'square', f, 1500); }
  const sfx = {
    bad() { tone(300, 0, 0.25, 0.08, 'sawtooth', 190, 1200); tone(318, 0, 0.25, 0.06, 'sawtooth', 200, 1200); },
    caw() { tone(700, 0, 0.18, 0.1, 'sawtooth', 380, 1600); tone(650, 0.22, 0.2, 0.1, 'sawtooth', 340, 1600); },
    shh() { noise(0.35, 4000, 0.08, 'highpass'); },
    fever() { [72, 76, 79, 84].forEach((m, i) => tone(hz(m), i * 0.06, 0.25, 0.06, 'triangle')); for (let i = 0; i < 30; i++) noise(0.05, 1500 + Math.random() * 800, 0.06, 'bandpass', Math.random() * 1.2); },
    applause() { for (let i = 0; i < 70; i++) noise(0.06, 1500 + Math.random() * 800, 0.07, 'bandpass', Math.random() * 2.2); },
  };
  function beatSound(b, at) { if (!A.ctx || !A.on) return; const CH = [[60, 64, 67], [60, 65, 69], [59, 62, 67]]; if (isG()) { if (b.n === 0) { tone(95, at, 0.3, 0.4, 'sine', 60); noise(0.06, 3200, 0.15, 'bandpass', at); } else { noise(0.05, 2600, 0.12, 'bandpass', at); noise(0.05, 2600, 0.1, 'bandpass', at + b.bt / 2); } if (st.fever > 0 && b.n === 0) tone(hz(55), at, b.bt * 2.6, 0.08, 'triangle'); return; }
    if (b.n === 0 || b.n === 2) tone(120, at, 0.22, b.n === 0 ? 0.45 : 0.3, 'sine', 45); else noise(0.05, 1800, 0.05, 'bandpass', at);
    if (b.n === 1 || b.n === 3) CH[(Math.floor(b.t / (b.bt * 4)) % 3 + 3) % 3].forEach((m) => tone(hz(m), at, 0.4, 0.045, 'triangle'));
    if (st.fever > 0 && b.n === 0) { tone(hz(48), at, b.bt * 3.6, 0.1, 'triangle'); tone(2640, at, 0.4, 0.03, 'sine'); } }

  let st = { mode: 'title', score: 0, best: 0 };
  let p0 = 0;
  const songT = () => (paused ? pauseAt : performance.now()) / 1000 - p0;
  function newGame() {
    buildChart(); singers.forEach((s) => { s.cue = null; s.sad = 0; s.sing = 0; }); crow.on = false; crow.o.visible = false;
    st = { mode: 'play', score: 0, best: best0(), hearts: 3, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0, fever: 0, feverN: 0, beatI: 0, seg: -1, crowsAvoided: 0, endReason: '', auto: st.auto };
    p0 = performance.now() / 1000; hud();
  }
  const MULT = () => Math.min(3, 1 + Math.floor(st.combo / 10) * 0.5) * (st.fever > 0 ? 2 : 1);
  function hit(n, s, t, how) {
    n.st = 1; s.cue = null; const d = Math.abs(n.t - t), perfect = how === 'auto' || d <= 0.08; const pts = Math.round((perfect ? 100 : 60) * MULT());
    st.score += pts; perfect ? st.perfect++ : st.good++; st.combo++; st.maxCombo = Math.max(st.maxCombo, st.combo);
    if (st.combo % 12 === 0 && st.hearts < 3) { st.hearts++; float('♥ +1', s.o.position.x, 3.2, s.o.position.z, 'gold'); }
    if (st.combo > 0 && st.combo % 24 === 0) { st.fever = 7; st.feverN++; $('fever').textContent = '모두 함께 합창! 점수 2배'; $('fever').classList.add('on'); sfx.fever(); flash(0.3); }
    s.sing = 1; sing(s, n.m, 0.4); const hp = headPos(s); float(perfect ? '딱!' : '좋아요', hp.x, hp.y + 0.9, hp.z, perfect ? 'big' : '', 0.7);
    burst(hp.x, hp.y + 0.4, hp.z, ['#ffd45c', '#ff9aa8', '#9fd0ff'], perfect ? 8 : 4, 2, 2.5);
  }
  function miss(n, s) { n.st = 2; s.cue = null; st.miss++; st.combo = 0; st.hearts--; s.sad = 1.2; sfx.bad(); vib(40); const hp = headPos(s); float('삑사리!', hp.x, hp.y + 0.9, hp.z, 'soft'); if (st.hearts <= 0) finish('hearts'); }
  // 누르기
  const vH = new T.Vector3();
  function screenOf(s) { headPos(s, vH); vH.project(cam); return { x: (vH.x * 0.5 + 0.5) * innerWidth, y: (-vH.y * 0.5 + 0.5) * innerHeight }; }
  function tapAt(x, y) {
    if (st.mode !== 'play') return; const t = songT();
    let bestS = null, bd = 1e9; const R = Math.min(innerWidth, innerHeight) * 0.16;
    if (crow.on) { const p = screenOf(crow); if (Math.hypot(p.x - x, p.y - (y + 20)) < R * 0.8) { crowHit(); return; } }
    singers.forEach((s) => { const p = screenOf(s); const d = Math.hypot(p.x - x, p.y - (y - 10)); if (d < bd) { bd = d; bestS = s; } });
    if (!bestS || bd > R) return;
    const n = chart.notes.find((q) => q.st === 0 && q.slot === bestS.i && Math.abs(q.t - t) <= 0.22);
    if (n) hit(n, bestS, t); else { st.combo = 0; bestS.sad = 0.5; sfx.shh(); const hp = headPos(bestS); float('쉿!', hp.x, hp.y + 0.9, hp.z, 'soft', 0.6); }
  }
  addEventListener('pointerdown', (e) => { if (st.mode !== 'play' || paused) return; if (e.target.closest && e.target.closest('button,a,select,.sheet')) return; e.preventDefault(); tapAt(e.clientX, e.clientY); }, { passive: false });
  function crowHit() { crow.on = false; crow.leave = 1; st.combo = 0; st.hearts--; sfx.caw(); vib(60); flash(0.3, '#e6dcff'); float('까악! 누르면 안 돼요', crow.o.position.x, 3.2, crow.o.position.z, 'big', 1.1); if (st.hearts <= 0) finish('hearts'); }

  function update(dt) {
    const clock = performance.now() / 1000;
    const t = st.mode === 'play' ? songT() : clock;
    // 동물들 움직임
    singers.forEach((s, i) => {
      const u = s.o.userData; s.sing = Math.max(0, s.sing - dt * 3); s.sad = Math.max(0, s.sad - dt);
      u.mouth.scale.set(1, 0.15 + s.sing * 1.2, 0.4 + s.sing * 0.3);
      u.b.position.y = Math.sin(s.sing * Math.PI) * 0.25 + (st.fever > 0 ? Math.abs(Math.sin(clock * 6 + i)) * 0.1 : 0);
      u.b.rotation.z = st.fever > 0 ? Math.sin(clock * 3 + i) * 0.12 : Math.sin(clock * 1.5 + s.bob) * 0.03;
      u.h.rotation.z = s.sad > 0 ? Math.sin(clock * 20) * 0.15 : 0; u.h.rotation.x = s.sad > 0 ? 0.3 : 0;
      // 신호 고리: 다가올수록 작아짐(1 = 지금!)
      const hp = headPos(s); s.ring.position.copy(hp); s.ring.position.z += 0.5; s.glow.position.copy(s.ring.position); s.glow.position.z -= 0.02; s.ring.lookAt(cam.position); s.glow.lookAt(cam.position);
      const n = st.mode === 'play' ? chart.notes.find((q) => q.st === 0 && q.slot === i && q.t - t < q.app && q.t - t > -0.25) : null;
      if (n) { const k = clamp((n.t - t) / n.app, 0, 1); s.ring.scale.setScalar(1 + k * 1.6); s.ring.material.opacity = 0.95 - k * 0.4; s.glow.material.opacity = 0.35 + (1 - k) * 0.4; s.ring.material.color.set(k < 0.18 ? '#ffffff' : '#ffd45c'); }
      else { s.ring.material.opacity = Math.max(0, s.ring.material.opacity - dt * 6); s.glow.material.opacity = Math.max(0, s.glow.material.opacity - dt * 6); }
    });
    // 선생님 지휘
    const tu = teacher.userData; tu.armR.rotation.z = 2.2 + Math.sin(t * Math.PI * 2 * 0.9) * 0.35; tu.armL.rotation.z = -2.0 - Math.sin(t * Math.PI * 2 * 0.9) * 0.3;
    party.forEach((l, i) => { l.intensity = lerp(l.intensity, st.fever > 0 || st.mode === 'done' ? 30 : 0, dt * 3); l.position.x = Math.sin(clock * 1.3 + i * 3) * 4.5; });
    // 까마귀
    if (crow.o.visible) { const u = crow.o.userData; if (crow.leave > 0) { crow.leave -= dt; crow.o.position.y += dt * 6; crow.o.position.x += dt * 4; if (crow.leave <= 0) crow.o.visible = false; } else { u.h.rotation.z = Math.sin(clock * 8) * 0.2; } }
    if (st.mode !== 'play') return;
    st.fever = Math.max(0, st.fever - dt); if (st.fever <= 0) $('fever').classList.remove('on');
    // 반주 예약
    while (st.beatI < chart.beats.length && chart.beats[st.beatI].t < t + 0.12) { const b = chart.beats[st.beatI++]; beatSound(b, Math.max(0, b.t - t)); }
    // 구간 안내
    while (st.seg + 1 < chart.segs.length && t >= chart.segs[st.seg + 1].t - 0.8) { st.seg++; const g = chart.segs[st.seg]; if (g.pi === 1) toast(g.name, school.fact, 3); else toast(g.name, g.pi === 0 ? '반짝이는 고리가 작아지면 그 친구를 톡!' : '가장 빨라요', 2.2); }
    // 까마귀 등장: 4초 머물다 날아감(누르면 하트 -1)
    chart.crows.forEach((c) => { if (!c.done && t >= c.t) { c.done = true; const x = [-3.4, 3.4][Math.random() < 0.5 ? 0 : 1]; crow.o.position.set(x, 1.3, -0.6); crow.o.visible = true; crow.on = true; crow.leave = 0; crow.until = t + 3.6; sfx.caw(); toast('까마귀가 날아왔어요', '까마귀는 누르지 마세요!', 1.8); } });
    if (crow.on && t >= crow.until) { crow.on = false; crow.leave = 1.2; st.crowsAvoided++; float('휴, 잘 참았어요 +50', crow.o.position.x, 3, crow.o.position.z, 'gold'); st.score += 50; }
    // 자동(시험용)
    if (st.auto) chart.notes.forEach((n) => { if (n.st === 0 && n.t <= t) hit(n, singers[n.slot], t, 'auto'); });
    // 놓침
    for (const n of chart.notes) { if (n.t > t) break; if (n.st === 0 && t > n.t + 0.22) { miss(n, singers[n.slot]); if (st.mode !== 'play') break; } }
    if (st.mode === 'play' && t > chart.end + 0.3) finish('done');
    hud(t);
  }
  function hud(t = 0) {
    if (st.mode !== 'play') return; const left = Math.max(0, Math.ceil(chart.end - t));
    $('score').textContent = st.score.toLocaleString('ko-KR'); $('best').textContent = '최고 ' + Math.max(st.best, st.score).toLocaleString('ko-KR');
    $('time').textContent = left; $('timeBox').classList.toggle('hurry', left <= 10); $('bar').style.transform = `scaleX(${clamp(1 - t / chart.end, 0, 1)})`;
    $('hearts').textContent = hearts(st.hearts); $('bCombo').textContent = `${st.combo} 연속`;
    const m = MULT(); if (m > 1) { $('flow').textContent = `×${m}`; $('flowBox').classList.add('on'); } else $('flowBox').classList.remove('on');
  }
  function endMsg(r) { if (r !== 'hearts') { sfx.applause(); flash(0.3); } return r === 'hearts' ? '노래가 멈췄어요' : '앙코르! 짝짝짝'; }
  function endInfo() { return { reason: st.endReason === 'hearts' ? '앗, 세 번 삑사리가 났어요' : `${school.short} 동물 합창단 공연 끝!`, stats: [st.perfect, st.maxCombo, st.feverN], goal: `까마귀 참기 <b>${st.crowsAvoided}</b>번` }; }
  function shareText() { return `동물 합창단 · ${school.name} 무대에서 ${st.maxCombo}연속 합창했어요! ${st.score.toLocaleString('ko-KR')}점`; }
  function onSchool() { drawBanner(); buildChart(); }
  function onResize(w, h) { const port = w / h < 0.9; cam.fov = port ? 60 : 40; cam.position.set(0, port ? 5.2 : 4.6, port ? 12.5 : 11); cam.lookAt(0, port ? 2.0 : 1.9, -1); if (port) cam.setViewOffset(w, h, 0, -h * 0.07, w, h); else cam.clearViewOffset(); }
  const TEST = { set auto(v) { st.auto = v; }, tapAt, screenOf, singers, get chart() { return chart; }, songT };
  function onResume(ms) { p0 += ms / 1000; }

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
    const newBest = st.score > st.best; if (newBest) try { localStorage.setItem('ieum-choir-best-' + school.slug, st.score); } catch (e) {}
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
  const best0 = () => { try { return +localStorage.getItem('ieum-choir-best-' + school.slug) || 0; } catch (e) { return 0; } };
  const board = window.IeumBoard ? window.IeumBoard.mount($('board'), { game: 'choir' }) : null;
  $('go').addEventListener('click', start); $('again').addEventListener('click', start);
  $('share').addEventListener('click', async () => {
    const text = shareText(), url = location.origin + '/games/choir';
    if (navigator.share) { try { await navigator.share({ title: '동물 합창단', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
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
  $('snd').addEventListener('click', (e) => { e.stopPropagation(); audio(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.8 : 0; try { localStorage.setItem('ieum-choir-sound', A.on ? '1' : '0'); } catch (x) {} sndIcon(); });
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
  window.__choir = { get st() { return st; }, start, test: TEST };
})();
