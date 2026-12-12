/* 작은학교 운동회 이어달리기 (v3, 2026-12-12) — 학교 운동회 계주
   아래 왼발·오른발 버튼을 번갈아 누르면 빨라짐(같은 발 두 번이면 휘청, 세 번이면 꽈당). 노란 바통 구역에서 앞서 출발한 친구와 가까울 때 '바통!'
   트랙 허들은 가운데 '폴짝'으로 넘음(걸리면 꽈당 하트 -1). 너무 일찍 내밀면 바통을 떨어뜨리고(하트 -1), 구역을 지나도 하트 -1(3개). 완벽한 바통 세 번이면 응원단 7초 점수 2배.
   1·2학년 → 3·4학년 → 5·6학년 → 선생님 순서로 이어 달리고, 강아지·토끼·오리팀과 겨룸. three.js r170, schools.js 필요. */
(() => {
  'use strict';
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SITE = '/schools/';
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const SCH = (window.SCHOOLS || []).length ? window.SCHOOLS : [{ slug: '', name: '작은초등학교', short: '작은초', sido: '전남', sg: '', students: 30, classes: 6, teachers: 8, title: '', first: '', fact: '', evidence: '', grades: [5, 5, 5, 5, 5, 5] }];
  const order = SCH.map((_, i) => i); { let s = 20261215; for (let i = order.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } }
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
  try { A.on = localStorage.getItem('ieum-relay-sound') !== '0'; } catch (e) {}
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

  // ══ 운동회 이어달리기 ══
  const GAME = 60, LEG = 52, ZONE = 12; // 한 사람 달리는 거리, 바통 구역 길이(m)
  scene.background = new T.Color('#bfe3ff'); scene.fog = new T.Fog('#bfe3ff', 40, 90);
  scene.add(new T.HemisphereLight('#ffffff', '#9fcf9f', 1.7));
  const sun = new T.DirectionalLight('#fff1d6', 2.2); sun.position.set(6, 14, 10); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 40 }); scene.add(sun, sun.target);
  const LANES = [0.9, -0.5, -1.9, -3.3];
  // 트랙: 60m 조각 세 개를 이어 계속 돌려 씀
  const tiles = [];
  for (let k = 0; k < 3; k++) {
    const g = grp(); add(box(60, 0.1, 6.4), '#d9674c', 30, -0.05, -1.2, g, false);
    for (let l = 0; l <= 4; l++) add(box(60, 0.02, 0.06), '#ffffff', 30, 0.01, 1.6 - l * 1.4, g, false);
    add(box(60, 0.1, 30), '#8fd19e', 30, -0.08, -19.4, g, false); add(box(60, 0.1, 30), '#8fd19e', 30, -0.08, 17, g, false);
    // 만국기 줄과 응원하는 가족들
    for (let i = 0; i < 30; i++) { const x = i * 2 + 1; const c = ['#e5484d', '#ffd45c', '#4a7bd8', '#7fd16b', '#ff8a65', '#c38bff'][(i + k) % 6]; const f = add(cone(0.22, 0.4, 3), c, x, 3.3, -5.2, g, false); f.rotation.z = Math.PI; }
    add(box(60, 0.02, 0.02), '#ffffff', 30, 3.55, -5.2, g, false);
    for (let i = 0; i < 12; i++) { add(cone(0.16, 0.4, 8), i % 2 ? '#ff8a65' : '#ffffff', i * 5 + 1, 0.2, 2.0, g); add(box(0.06, 0.02, 1.4), '#ffffff', i * 5, 0.012, 0.9, g, false); }
    for (let i = 0; i < 22; i++) { const p = kid(['#ff8a65', '#6fa8ff', '#7fd16b', '#c38bff', '#ffd45c'][(i * 3 + k) % 5], i, { pants: '#5a6b8a' }); p.position.set(i * 2.7 + rnd(0, 1), 0, -5.4 - (i % 2) * 0.9 + rnd(-0.2, 0.2)); p.scale.setScalar(rnd(0.85, 1.15)); p.rotation.y = 0; g.add(p); p.userData.cheer = Math.random() * 6; }
    tiles.push(g); g.position.x = k * 60 - 60;
  }
  // 학교 건물(멀리)
  const back = grp(); back.position.set(0, 0, -18);
  add(box(30, 6, 3), '#f3e6d2', 0, 3, 0, back); add(box(30.6, 0.5, 3.4), '#c94f4f', 0, 6.1, 0, back);
  for (let fl = 0; fl < 2; fl++) for (let i = 0; i < 14; i++) add(box(1.2, 1, 0.1), '#9fd0ff', -13 + i * 2, 1.6 + fl * 2.3, 1.52, back, false);
  const signCv = document.createElement('canvas'); signCv.width = 768; signCv.height = 96; const signTex = new T.CanvasTexture(signCv); signTex.colorSpace = T.SRGBColorSpace;
  add(new T.PlaneGeometry(10, 1.25), new T.MeshBasicMaterial({ map: signTex }), 0, 5.2, 1.6, back, false);
  function drawSign() { const c = signCv.getContext('2d'); c.fillStyle = '#1b3a8c'; c.fillRect(0, 0, 768, 96); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 54px "Gothic A1", sans-serif'; c.fillText(`${school.short || '작은초'} 운동회`, 384, 52); signTex.needsUpdate = true; }
  // 바통 구역 표시(움직이며 다시 씀)
  const zoneM = add(box(ZONE, 0.02, 1.3), new T.MeshLambertMaterial({ color: '#ffd45c', transparent: true, opacity: 0.55 }), 0, 0.02, LANES[0], scene, false);
  const finM = add(box(0.15, 0.03, 1.3), '#ffffff', 0, 0.03, LANES[0], scene, false);
  const baton = add(cyl(0.05, 0.05, 0.34, 8), '#ffd45c', 0, 0, 0, scene); baton.rotation.z = Math.PI / 2;

  // 우리 팀: 1·2학년 → 3·4학년 → 5·6학년 → 선생님 → 다시 1·2학년
  const TEAM = [{ name: '1·2학년', sc: 0.8, sp: 1 }, { name: '3·4학년', sc: 0.92, sp: 1.04 }, { name: '5·6학년', sc: 1.04, sp: 1.08 }, { name: '선생님', sc: 1.2, sp: 1.12 }];
  let shirt = '#4a7bd8';
  function mkRunner(k) { const tm = TEAM[k % 4]; const o = kid(tm.name === '선생님' ? '#1b3a8c' : shirt, k, { band: '#e5484d', pants: tm.name === '선생님' ? '#17213f' : '#2a3b6a' }); o.scale.setScalar(tm.sc); o.rotation.y = Math.PI / 2; scene.add(o); return { o, k, x: 0, v: 0, ph: 0, tm, state: 'wait' }; }
  // 맞수: 학교 동물들
  const RIV = [{ kind: 'dog', name: '강아지팀', v: 6.1 }, { kind: 'bunny', name: '토끼팀', v: 6.7 }, { kind: 'duck', name: '오리팀', v: 5.5 }];
  const rivals = RIV.map((r, i) => { const o = animal(r.kind); o.scale.setScalar(1.15); o.rotation.y = Math.PI / 2; scene.add(o); return { ...r, o, x: 0, lane: LANES[i + 1], ph: Math.random() * 6 }; });

  const spd = document.createElement('canvas'); spd.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; document.body.insertBefore(spd, $('fx')); const sx = spd.getContext('2d'); const lines = [];
  function drawSpeed(dt, v) { const w = innerWidth, h = innerHeight; if (spd.width !== w) { spd.width = w; spd.height = h; } sx.clearRect(0, 0, w, h); const k = clamp((v - 6) / 5, 0, 1) + (dash > 0 ? 0.6 : 0); if (k > 0 && Math.random() < k * 1.2) lines.push({ x: w + 20, y: rnd(h * 0.12, h * 0.75), l: rnd(60, 180), s: rnd(1400, 2400), a: rnd(0.25, 0.6) * Math.min(1, k) }); sx.lineCap = 'round'; for (let i = lines.length - 1; i >= 0; i--) { const L = lines[i]; L.x -= L.s * dt; if (L.x + L.l < 0) { lines.splice(i, 1); continue; } sx.strokeStyle = `rgba(255,255,255,${L.a})`; sx.lineWidth = 3; sx.beginPath(); sx.moveTo(L.x, L.y); sx.lineTo(L.x + L.l, L.y); sx.stroke(); } }
  let dash = 0, shake = 0;
  // 허들: 네 줄 모두 같은 자리에. 가운데 버튼 '폴짝'으로 넘음
  const hurdles = [];
  function mkHurdle(x) { const g = grp(); LANES.forEach((z) => { add(box(0.08, 0.7, 0.08), '#ffffff', 0, 0.35, z - 0.58, g); add(box(0.08, 0.7, 0.08), '#ffffff', 0, 0.35, z + 0.58, g); add(box(0.5, 0.04, 0.1), '#ffffff', -0.2, 0.02, z - 0.58, g); add(box(0.5, 0.04, 0.1), '#ffffff', -0.2, 0.02, z + 0.58, g); for (let k = 0; k < 4; k++) add(box(0.1, 0.22, 0.29), k % 2 ? '#ffffff' : '#e5484d', 0, 0.62, z - 0.435 + k * 0.29, g); }); g.position.x = x; scene.add(g); hurdles.push({ x, o: g, hit: false, done: false }); }
  function layHurdles(from, to, n) { let x = from; for (let i = 0; i < n; i++) { x += rnd(7, 11); if (x > to) break; mkHurdle(x); } }
  function clearHurdles(all) { for (let i = hurdles.length - 1; i >= 0; i--) if (all || hurdles[i].x < (cur ? cur.x : 0) - 25) { scene.remove(hurdles[i].o); hurdles.splice(i, 1); } }
  // 버튼(왼발·바통·오른발)
  const pad = document.createElement('div'); pad.id = 'pad'; pad.innerHTML = '<button id="fL" aria-label="왼발">왼발</button><button id="bt" aria-label="폴짝 또는 바통">폴짝</button><button id="fR" aria-label="오른발">오른발</button>'; $('hud').appendChild(pad);

  let st = { mode: 'title', score: 0, best: 0 };
  let cur = null, next = null, old = [];
  function newGame() {
    [cur, next, ...old].forEach((r) => r && scene.remove(r.o)); old = [];
    shirt = ['#4a7bd8', '#e5484d', '#3fa66a', '#f29a2e'][(school.students | 0) % 4];
    cur = mkRunner(0); cur.state = 'run'; cur.x = 0; next = mkRunner(1); next.x = LEG - ZONE + 0.5;
    rivals.forEach((r) => { r.x = 0; r.vv = 0; r.ahead = undefined; }); clearHurdles(true); layHurdles(6, LEG - ZONE - 5, 2); tiles.forEach((g, k) => (g.position.x = k * 60 - 60)); camX.v = 0;
    st = { mode: 'play', t: 0, score: 0, best: best0(), hearts: 3, legs: 0, perfect: 0, drops: 0, trips: 0, lastFoot: '', taps: 0, legEnd: LEG, zoneStart: LEG - ZONE, fever: 0, combo: 0, air: 0, jumps: 0, crash: 0, endReason: '', auto: st.auto, autoT: 0, dist: 0, maxV: 0, feet: 0, pen: 0 };
    hud();
  }
  const sfx = {
    step(l) { noise(0.04, l ? 900 : 700, 0.06, 'lowpass'); },
    trip() { tone(260, 0, 0.25, 0.1, 'triangle', 120); noise(0.2, 400, 0.15, 'lowpass', 0.1); },
    pass(p) { [0, 4, 7, p ? 12 : 7].forEach((s, i) => tone(hz(76 + s), i * 0.05, 0.16, 0.07, 'triangle')); },
    drop() { tone(900, 0, 0.08, 0.06, 'square', 700, 2500); tone(500, 0.1, 0.3, 0.08, 'triangle', 200); },
    whistle() { tone(2400, 0, 0.35, 0.06, 'sine', 2600); tone(2450, 0, 0.35, 0.05, 'sine'); },
    cheer() { for (let i = 0; i < 40; i++) noise(0.06, 1400 + Math.random() * 900, 0.05, 'bandpass', Math.random() * 1.2); },
  };
  // 발 누르기: 왼발·오른발을 번갈아. 같은 발 두 번이면 휘청(세 번 연속이면 꽈당)
  function foot(side) {
    if (st.mode !== 'play' || !cur || cur.state !== 'run' || st.pen > 0 || st.air > 0) return;
    st.taps++;
    if (side === st.lastFoot) { st.same = (st.same || 0) + 1; cur.v *= 0.72; tone(330, 0, 0.08, 0.05, 'triangle', 260); float('휘청', cur.x, 2.2 * cur.tm.sc, LANES[0], 'soft', 0.5); if (st.same >= 2) { st.trips++; st.pen = 1.0; cur.v = 0; st.same = 0; st.combo = 0; sfx.trip(); vib(50); float('어이쿠, 꽈당!', cur.x, 2.4, LANES[0], 'big'); } return; }
    st.same = 0; st.lastFoot = side; st.feet++; st.combo++;
    const vmax = 11.5 * cur.tm.sp * (st.fever > 0 ? 1.12 : 1) * (dash > 0 ? 1.3 : 1); cur.v = Math.min(vmax, cur.v + 1.7 * (1 - cur.v / (vmax + 1.5)) + 0.35); sfx.step(side === 'L'); burst(cur.x - 0.3, 0.05, LANES[0] + (side === 'L' ? 0.15 : -0.15), ['#c9785e', '#e8a48a'], 3, 1.2, 1.5); if (cur.v > 9) shake = Math.max(shake, 0.06);
    $(side === 'L' ? 'fL' : 'fR').classList.add('hit'); setTimeout(() => $(side === 'L' ? 'fL' : 'fR').classList.remove('hit'), 90);
  }
  function jump() { if (st.mode !== 'play' || !cur || st.pen > 0 || st.air > 0) return; st.air = 0.48; cur.v *= 0.97; tone(420, 0, 0.18, 0.06, 'triangle', 760); }
  function mid() { if (st.mode !== 'play' || !cur) return; const inZone = next && next.state === 'wait' && cur.x >= st.zoneStart - 1.5; if (inZone) pass(); else jump(); }
  function pass() {
    if (st.mode !== 'play' || !cur || !next || next.state === 'run') return;
    const inZone = cur.x >= st.zoneStart - 1.5; if (!inZone) return;
    const gap = next.x - cur.x;
    if (gap > 1.9) { // 너무 일찍 내밀어 떨어뜨림
      st.hearts--; st.drops++; st.pen = 1.1; cur.v *= 0.3; sfx.drop(); vib(60); float('앗, 바통을 떨어뜨렸어요', cur.x, 2.4, LANES[0], 'big'); st.combo = 0; if (st.hearts <= 0) finish('drop'); return;
    }
    const perfect = gap <= 0.8, pts = perfect ? 200 : 100; doPass(perfect ? '착! 완벽한 바통' : '바통 터치!', pts, perfect);
  }
  function doPass(txt, pts, perfect) {
    st.score += Math.round(pts * (st.fever > 0 ? 2 : 1)); st.legs++; if (perfect) { st.perfect++; st.perfRow = (st.perfRow || 0) + 1; } else st.perfRow = 0;
    sfx.pass(perfect); float(`${txt} +${pts}`, next.x, 2.6, LANES[0], perfect ? 'big' : 'gold');
    burst(next.x, 1.2, LANES[0], ['#ffd45c', '#ffffff', '#ff8a65'], perfect ? 14 : 6, 2.5, 3);
    next.state = 'run'; next.v = Math.max(next.v, cur.v * (perfect ? 1.1 : 0.8)); if (perfect) { dash = 1.6; shake = 0.25; tone(300, 0, 0.45, 0.08, 'sawtooth', 1200, 2400); noise(0.5, 3000, 0.1, 'highpass'); float('슝! 대시', next.x + 1, 3.2, LANES[0], 'big'); } cur.state = 'done'; old.push(cur); if (old.length > 3) scene.remove(old.shift().o);
    cur = next; st.lastFoot = ''; st.air = 0; st.legEnd = cur.x + LEG; st.zoneStart = st.legEnd - ZONE; next = mkRunner(cur.k + 1); next.x = st.zoneStart + 0.5; clearHurdles(false); layHurdles(cur.x + 3, st.zoneStart - 4, Math.min(4, 2 + st.legs));
    if (st.perfRow >= 3) { st.perfRow = 0; st.fever = 7; $('fever').textContent = '응원단 출동! 점수 2배'; $('fever').classList.add('on'); sfx.cheer(); flash(0.3); }
    if (st.legs === 2) toast(`${school.short} 운동회`, school.fact, 3);
    if (cur.tm.name === '선생님') toast('선생님 차례!', '선생님도 바통을 받아 달려요', 1.6);
  }
  ['fL', 'fR', 'bt'].forEach((id) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (paused) return; id === 'bt' ? mid() : foot(id === 'fL' ? 'L' : 'R'); }, { passive: false }));
  addEventListener('keydown', (e) => { if (e.repeat || st.mode !== 'play') return; if (e.code === 'ArrowLeft' || e.code === 'KeyF') foot('L'); else if (e.code === 'ArrowRight' || e.code === 'KeyJ') foot('R'); else if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); mid(); } });

  function runAnim(r, dt, vis) { const u = r.o.userData; r.ph += dt * (4 + r.v * 1.6); const sw = Math.sin(r.ph) * Math.min(1, r.v / 3 + 0.15); u.legL.rotation.x = sw * 0.9; u.legR.rotation.x = -sw * 0.9; u.armL.rotation.x = -sw * 1.0; u.armR.rotation.x = sw * 1.0; u.b.position.y = Math.abs(sw) * 0.08; u.b.rotation.x = Math.min(0.25, r.v * 0.03); }
  function update(dt) {
    const clock = performance.now() / 1000;
    // 응원하는 가족
    tiles.forEach((g) => g.children.forEach((c) => { if (c.userData.cheer !== undefined) { const u = c.userData; u.armL.rotation.z = -2.6 + Math.sin(clock * 8 + u.cheer) * 0.4; u.armR.rotation.z = 2.6 - Math.sin(clock * 8 + u.cheer + 1) * 0.4; u.b.position.y = Math.abs(Math.sin(clock * 6 + u.cheer)) * 0.1; } }));
    if (st.mode === 'title') { camAt(0, dt, true); return; }
    if (st.mode === 'play') {
      st.t += dt; if (st.t >= GAME) finish('time');
      dash = Math.max(0, dash - dt); shake = Math.max(0, shake - dt * 2); st.pen = Math.max(0, st.pen - dt); st.fever = Math.max(0, st.fever - dt); if (st.fever <= 0) $('fever').classList.remove('on');
      // 자동(시험용): 박자 맞춰 번갈아, 가까우면 바통
      if (st.auto) { st.autoT -= dt; if (st.autoT <= 0) { st.autoT = (window.__bot || 0.11) + Math.random() * 0.03; foot(st.lastFoot === 'L' ? 'R' : 'L'); } if (next && next.x - cur.x < 0.7 && cur.x > st.zoneStart - 1) pass(); const h = hurdles.find((h) => !h.done && h.x > cur.x); if (h && (h.x - cur.x) / Math.max(cur.v, 0.5) < 0.24 + (Math.random() - 0.5) * 0.1) jump(); }
      // 달리는 사람
      if (st.air <= 0) cur.v *= Math.exp(-dt * 1.3); if (st.pen > 0) cur.v *= Math.exp(-dt * 6);
      const px = cur.x; st.air = Math.max(0, st.air - dt);
      cur.x += cur.v * dt; st.dist += cur.v * dt;
      const hy = st.air > 0 ? Math.sin(Math.PI * (1 - st.air / 0.48)) * 1.1 * cur.tm.sc : 0;
      hurdles.forEach((h) => { if (h.done || px > h.x || cur.x < h.x) return; h.done = true; if (hy > 0.25) { st.jumps++; const pts = Math.round(40 * (st.fever > 0 ? 2 : 1)); st.score += pts; float(`폴짝! +${pts}`, h.x, 2.4, LANES[0], 'gold'); burst(h.x, 0.8, LANES[0], ['#ffffff', '#ffd45c'], 5, 2, 2); } else { h.hit = true; st.crash++; st.hearts--; st.pen = 1.0; cur.v = 0; st.combo = 0; st.perfRow = 0; sfx.trip(); vib(60); shake = 0.3; float('허들에 걸려 꽈당!', cur.x, 2.4, LANES[0], 'big'); if (st.hearts <= 0) finish('drop'); } });
      hurdles.forEach((h) => { if (h.hit && h.o.rotation.z > -1.45) h.o.rotation.z -= dt * 8; }); st.score += Math.round(cur.v * dt * 10); st.maxV = Math.max(st.maxV, cur.v);
      runAnim(cur, dt); cur.o.position.set(cur.x, hy, LANES[0]); if (st.air > 0) { const u = cur.o.userData; u.legL.rotation.x = -1.1; u.legR.rotation.x = 0.7; } if (st.pen > 0) { cur.o.userData.b.rotation.x = 1.2; cur.o.userData.b.position.y = 0.1; }
      // 기다리는 다음 사람: 가까워지면 출발
      if (next && next.state === 'wait') { const d = next.x - cur.x; const go = d < 7; const tv = go ? Math.min(cur.v * 0.6 + 0.6, 7) : 0; next.v = lerp(next.v, tv, 1 - Math.exp(-dt * 2.2)); next.x += next.v * dt; runAnim(next, dt); next.o.position.set(next.x, 0, LANES[0] + 0.25); next.o.rotation.y = go ? Math.PI / 2 : Math.PI / 2 - 0.9;
        if (!go) { const u = next.o.userData; u.armR.rotation.z = 2.4 + Math.sin(clock * 6) * 0.3; }
        // 구역 끝까지 못 넘기면 반칙
        if (next.x > st.legEnd) { st.hearts--; st.drops++; sfx.whistle(); float('삐익! 구역을 지났어요', next.x, 2.5, LANES[0], 'big'); doPass('다시 출발', 0, false); cur.v *= 0.4; if (st.hearts <= 0) finish('drop'); } }
      old.forEach((r) => { r.v *= Math.exp(-dt * 2.5); r.x += r.v * dt; runAnim(r, dt); r.o.position.set(r.x, 0, LANES[0] - 0.05); if (r.v < 0.4) { const u = r.o.userData; u.armL.rotation.z = -2.6 + Math.sin(clock * 9) * 0.3; u.armR.rotation.z = 2.6; r.o.rotation.y = Math.PI / 2 + 0.6; } });
      // 맞수
      rivals.forEach((r, i) => { const want = clamp(r.v + Math.min(1.6, st.t * 0.03) + Math.sin(st.t * 0.7 + i * 2) * 0.9 + clamp((st.dist - r.x) * 0.06, -0.6, 1.4), 3, 13); const hy = hurdles.some((h) => Math.abs(h.x - r.x) < 0.9) ? 0.7 : 0; r.vv = lerp(r.vv || 0, want, 1 - Math.exp(-dt * 1.5)); r.x += r.vv * dt; r.ph += dt * 12; r.o.position.set(r.x, Math.abs(Math.sin(r.ph)) * 0.25 + hy, r.lane); const u = r.o.userData; u.legs.forEach((l, j) => (l.rotation.x = Math.sin(r.ph + j * 1.6) * 0.8)); });
      // 앞지르기
      rivals.forEach((r) => { const ahead = st.dist > r.x; if (r.ahead !== undefined && ahead && !r.ahead) { st.score += 50; float(`${r.name} 앞질렀어요! +50`, cur.x, 3, LANES[0], 'gold'); } r.ahead = ahead; });
      // 바통 위치
      const u = cur.o.userData; u.armR.getWorldPosition(baton.position); baton.position.y -= 0.3 * cur.tm.sc;
    } else if (st.mode === 'done') { [cur, ...old].forEach((r) => { if (!r) return; r.v *= Math.exp(-dt * 2); r.x += r.v * dt; runAnim(r, dt); r.o.position.x = r.x; }); }
    // 구역 표시·카메라
    zoneM.position.x = st.zoneStart + ZONE / 2; finM.position.x = st.legEnd;
    const nearZone = cur && cur.x >= st.zoneStart - 6 && next && next.state === 'wait'; $('bt').classList.toggle('on', !!nearZone); if (!nearZone) $('bt').classList.remove('now'); const lab = nearZone ? '바통!' : '폴짝'; if ($('bt').textContent !== lab) $('bt').textContent = lab; const hz = cur && hurdles.find((h) => !h.done && h.x > cur.x && h.x - cur.x < 7); $('bt').classList.toggle('jmp', !nearZone && !!hz);
    if (nearZone) { const gap = next.x - cur.x; $('bt').classList.toggle('now', gap <= 0.8 && cur.x >= st.zoneStart - 1.5); }
    // 트랙 조각 돌려쓰기
    const cx = cur ? cur.x : 0; tiles.forEach((g) => { while (g.position.x + 60 < cx - 40) g.position.x += 180; });
    back.position.x = cx * 0.97;
    camAt(cx, dt);
    hud();
  }
  const camX = { v: 0 };
  function camAt(x, dt, snap) { camX.v = snap ? x : lerp(camX.v, x, 1 - Math.exp(-dt * 5)); const port = innerWidth / innerHeight < 0.9; const v = cur ? cur.v : 0; const jx = (Math.random() - 0.5) * shake, jy = (Math.random() - 0.5) * shake; cam.position.set(camX.v - 0.4 + jx, (port ? 4.6 : 3.2) + jy, port ? 12.5 : 9); cam.lookAt(camX.v + (port ? 0.6 : 2.0), 0.6, -1.6); cam.fov = (port ? 62 : 45) + Math.min(6, Math.max(0, v - 6) * 0.9) + (dash > 0 ? 4 : 0); cam.updateProjectionMatrix(); drawSpeed(dt, v); sun.position.set(camX.v + 6, 14, 10); sun.target.position.set(camX.v, 0, 0); }
  function hud() {
    if (st.mode !== 'play') return; const left = Math.max(0, Math.ceil(GAME - st.t));
    $('score').textContent = st.score.toLocaleString('ko-KR'); $('best').textContent = '최고 ' + Math.max(st.best, st.score).toLocaleString('ko-KR');
    $('time').textContent = left; $('timeBox').classList.toggle('hurry', left <= 10); $('bar').style.transform = `scaleX(${clamp(1 - st.t / GAME, 0, 1)})`;
    $('hearts').textContent = hearts(st.hearts); $('bLeg').textContent = `바통 ${st.legs}`; $('bWho').textContent = cur ? cur.tm.name : '';
    const rank = 1 + rivals.filter((r) => r.x > st.dist).length; $('bRank').textContent = `${rank}등`;
  }
  function endMsg(r) { if (r !== 'drop') sfx.whistle(); return r === 'drop' ? '하트를 다 잃었어요' : '삐익! 경기 끝'; }
  function endInfo() {
    const rank = 1 + rivals.filter((r) => r.x > st.dist).length, beat = rivals.filter((r) => r.x <= st.dist).map((r) => r.name);
    return { reason: st.endReason === 'drop' ? '앗, 넘어지고 놓치고… 하트를 다 썼어요' : rank === 1 ? `${school.short} 계주팀 1등!` : `${school.short} 계주팀 ${rank}등으로 들어왔어요`,
      stats: [st.legs, st.perfect, Math.round(st.dist) + 'm'], goal: beat.length ? `앞지른 팀: <b>${beat.join(' · ')}</b> · 넘은 허들 <b>${st.jumps}</b>` : '토끼팀이 가장 빨라요. 왼발·오른발을 꼭 번갈아!' };
  }
  function shareText() { return `운동회 이어달리기 · ${school.name} 계주팀이 바통 ${st.legs}번 넘기고 ${Math.round(st.dist)}m 달렸어요! ${st.score.toLocaleString('ko-KR')}점`; }
  function onSchool() { drawSign(); }
  function onResize(w, h) { cam.fov = w / h < 0.9 ? 62 : 45; }
  function onResume() {}
  const TEST = { set auto(v) { st.auto = v; }, foot, pass, jump, hurdles, get st() { return st; }, rivals, get cur() { return cur; } };
  // 첫 화면
  cur = mkRunner(0); cur.o.position.set(0, 0, LANES[0]); next = mkRunner(1); next.x = LEG - ZONE + 0.5; next.o.position.set(next.x, 0, LANES[0]); rivals.forEach((r) => r.o.position.set(0, 0, r.lane)); st.zoneStart = LEG - ZONE; st.legEnd = LEG;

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
    const newBest = st.score > st.best; if (newBest) try { localStorage.setItem('ieum-relay-best-' + school.slug, st.score); } catch (e) {}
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
  const best0 = () => { try { return +localStorage.getItem('ieum-relay-best-' + school.slug) || 0; } catch (e) { return 0; } };
  const board = window.IeumBoard ? window.IeumBoard.mount($('board'), { game: 'relay' }) : null;
  $('go').addEventListener('click', start); $('again').addEventListener('click', start);
  $('share').addEventListener('click', async () => {
    const text = shareText(), url = location.origin + '/games/relay';
    if (navigator.share) { try { await navigator.share({ title: '운동회 이어달리기', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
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
  $('snd').addEventListener('click', (e) => { e.stopPropagation(); audio(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.8 : 0; try { localStorage.setItem('ieum-relay-sound', A.on ? '1' : '0'); } catch (x) {} sndIcon(); });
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
  window.__relay = { get st() { return st; }, start, test: TEST };
})();
