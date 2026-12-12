/* 작은학교 음악회 (v1, 2026-12-12) — 학교 강당 무대, 리듬 맞춰 톡톡
   세 줄로 내려오는 음표가 줄에 닿을 때 그 줄을 누름. 꼬리 음표는 꾹 누르고 있다가 뗌. '솔로!'는 마구 톡톡.
   8개 이어 맞힐 때마다 무대 위 친구 악기가 하나씩 더해지고(최대 5), 놓치면 하나씩 빠짐. 하트 3개(놓치면 -1, 10개 연속이면 +1).
   곡: 오케스트라 학교 = 반짝반짝 작은별(프랑스 민요) → 환희의 송가(베토벤), 국악 학교 = 직접 지은 세마치 가락.
   three.js r170(window.THREE), schools.js(window.SCHOOLS) 필요. 그림·소리는 모두 코드로 직접 만든 것. */
(() => {
  'use strict';
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SITE = '/schools/';
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const SCH = (window.SCHOOLS || []).length ? window.SCHOOLS : [{ slug: '', name: '작은초등학교', short: '작은초', sido: '전남', sg: '', students: 30, classes: 6, teachers: 8, title: '', first: '', fact: '', evidence: '', item: 'violin' }];
  const order = SCH.map((_, i) => i); { let s = 20261212; for (let i = order.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } }
  let schoolIdx = order[Math.floor((Date.now() + 9 * 3600e3) / 86400e3) % order.length];
  let school = SCH[schoolIdx];
  const isGugak = () => school.item === 'gugak';

  // ── 곡 ── [미디 음높이, 박]
  const TW1 = [[72, 1], [72, 1], [79, 1], [79, 1], [81, 1], [81, 1], [79, 2], [77, 1], [77, 1], [76, 1], [76, 1], [74, 1], [74, 1], [72, 2]];
  const TW2 = [[79, 1], [79, 1], [77, 1], [77, 1], [76, 1], [76, 1], [74, 2]];
  const TWINKLE = [...TW1, ...TW2, ...TW2, ...TW1];
  const ODE1 = [[76, 1], [76, 1], [77, 1], [79, 1], [79, 1], [77, 1], [76, 1], [74, 1], [72, 1], [72, 1], [74, 1], [76, 1]];
  const ODE_A = [...ODE1, [76, 1.5], [74, 0.5], [74, 2], ...ODE1, [74, 1.5], [72, 0.5], [72, 2]];
  const ODE_B = [[74, 1], [74, 1], [76, 1], [72, 1], [74, 1], [76, 0.5], [77, 0.5], [76, 1], [72, 1], [74, 1], [76, 0.5], [77, 0.5], [76, 1], [74, 1], [72, 1], [74, 1], [67, 2], ...ODE1, [74, 1.5], [72, 0.5], [72, 2]];
  const SE_A = [[67, 2], [69, 1], [72, 2], [69, 1], [67, 1], [69, 1], [72, 1], [74, 3], [76, 2], [74, 1], [72, 1], [69, 1], [72, 1], [69, 1], [67, 1], [64, 1], [67, 3]];
  const SE_B = [[72, 2], [74, 1], [76, 2], [79, 1], [76, 1], [74, 1], [72, 1], [74, 3], [72, 1], [74, 1], [76, 1], [74, 1], [72, 1], [69, 1], [72, 2], [69, 1], [67, 3]];
  // 마디 박 수, 곡 순서: {곡, 빠르기, 이름} 와 솔로(마구 톡톡) 사이사이
  function setlist() {
    if (isGugak()) return { bar: 3, parts: [
      { notes: [...SE_A, ...SE_B], bpm: 112, name: '세마치 가락', sub: '덩 기덕 쿵, 천천히 시작해요', hold: 8 },
      { solo: 6, bpm: 112 },
      { notes: orn([...SE_B, ...SE_A]), bpm: 128, name: '자진 가락', sub: '빨라져요', hold: 99 },
      { solo: 6, bpm: 128 } ] };
    return { bar: 4, parts: [
      { notes: TWINKLE, bpm: 108, name: '반짝반짝 작은별', sub: '천천히 시작해요', hold: 14 },
      { solo: 4, bpm: 108 },
      { notes: ODE_A, bpm: 122, name: '환희의 송가', sub: '조금 빨라져요', hold: 0 },
      { solo: 4, bpm: 122 },
      { notes: ODE_B, bpm: 138, name: '환희의 송가 2', sub: '가장 빨라요', hold: 0 } ] };
  }
  // 국악 꾸밈: 긴 음 끝을 한 칸 아래로 꺾음(마지막 음 빼고)
  const SCALE = [62, 64, 67, 69, 72, 74, 76, 79, 81];
  function orn(ns) { const out = []; ns.forEach(([m, d], k) => { if (d >= 2 && k < ns.length - 1) { const i = SCALE.indexOf(m); out.push([m, d - 1], [SCALE[Math.max(0, i - 1)], 1]); } else out.push([m, d]); }); return out; }
  const PENTA = [0, 2, 4, 7, 9]; // 솔 라 도 레 미 (솔=0)
  function laneOf(m) {
    if (isGugak()) { const r = m - 67, o = Math.floor(r / 12), pc = ((r % 12) + 12) % 12, d = PENTA.indexOf(pc) + o * 5; return ((d % 3) + 3) % 3; }
    const MAJ = [0, 2, 4, 5, 7, 9, 11], r = m - 72, o = Math.floor(r / 12), pc = ((r % 12) + 12) % 12, d = MAJ.indexOf(pc) + o * 7; return ((d % 3) + 3) % 3;
  }
  const LEAD = 2.0; // 첫 음 전 준비
  let chart = null;
  function buildChart() {
    const sl = setlist(), notes = [], beats = [], rolls = [], segs = []; let t = LEAD, idx = 0;
    // 준비 박(딱딱)
    const b0 = 60 / sl.parts[0].bpm; for (let k = sl.bar; k >= 1; k--) beats.push({ t: LEAD - k * b0, kind: 'count', n: sl.bar - k + 1, bar: sl.bar, chord: 0 });
    sl.parts.forEach((p, pi) => {
      const bt = 60 / p.bpm, travel = p.bpm < 110 ? 1.55 : p.bpm < 130 ? 1.3 : 1.12;
      if (p.solo) { rolls.push({ t0: t, t1: t + p.solo * bt, taps: 0 }); for (let k = 0; k < p.solo; k++) beats.push({ t: t + k * bt, kind: 'solo', n: (k % sl.bar) + 1, bar: sl.bar, chord: 0, bt }); segs.push({ t, solo: true, travel }); t += p.solo * bt; return; }
      segs.push({ t, name: p.name, sub: p.sub, travel, pi });
      let beat = 0; const start = t;
      p.notes.forEach(([m, d], k) => {
        const nt = start + beat * bt, last = k === p.notes.length - 1;
        notes.push({ t: nt, m, lane: laneOf(m), dur: d * bt, hold: d >= 2 && k >= p.hold && !last, travel, id: idx++, st: 0 });
        beat += d;
      });
      const nb = Math.round(beat);
      for (let k = 0; k < nb; k++) { const at = start + k * bt, mel = p.notes.reduce((a, n) => { if (a.b <= k + 1e-6) { a.m = n[0]; } a.b += n[1]; return a; }, { b: 0, m: p.notes[0][0] }).m; beats.push({ t: at, kind: 'beat', n: (k % sl.bar) + 1, bar: sl.bar, mel, bt }); }
      t = start + nb * bt;
    });
    // 마디마다 화음(오케스트라): 첫 박 가락음이 들어 있는 I·V·IV
    let chord = 0; beats.forEach((b) => { if (b.kind !== 'beat') { b.chord = chord; return; } if (b.n === 1) { const pc = ((b.mel % 12) + 12) % 12; chord = [0, 4, 7].includes(pc) ? 0 : [7, 11, 2].includes(pc) ? 7 : 5; } b.chord = chord; });
    chart = { notes, beats, rolls, segs, end: t, bar: sl.bar };
  }

  // ── 렌더러 ──
  const canvas = $('cv');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.background = new T.Color('#2a1c2e');
  const cam = new T.PerspectiveCamera(50, 1, 0.1, 200);
  const hemi = new T.HemisphereLight('#fff4e0', '#5a3a4a', 1.1); scene.add(hemi);
  const key = new T.SpotLight('#fff1c4', 70, 30, 0.62, 0.5, 1.4); key.position.set(0, 9, 6); key.target.position.set(0, 0.5, -0.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key, key.target);
  const solo = new T.SpotLight('#ffe08a', 0, 20, 0.22, 0.6, 1.2); solo.position.set(0, 9, 3); solo.target.position.set(0, 0.8, 0.6); scene.add(solo, solo.target);
  const party = [new T.PointLight('#ff6fa0', 0, 14), new T.PointLight('#6fb4ff', 0, 14)]; party.forEach((l, i) => { l.position.set(i ? 4 : -4, 4, 2); scene.add(l); });
  const mc = {};
  const M = (c) => mc[c] || (mc[c] = new T.MeshLambertMaterial({ color: c }));
  const add = (g, m, x = 0, y = 0, z = 0, p = scene, sh = true) => { const o = new T.Mesh(g, typeof m === 'string' ? M(m) : m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; p.add(o); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), sph = (r, s = 10) => new T.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0)), cyl = (a, b, h, s = 10) => new T.CylinderGeometry(a, b, h, s), cone = (r, h, s = 6) => new T.ConeGeometry(r, h, s);
  const grp = (p = scene) => { const g = new T.Group(); p.add(g); return g; };

  // 강당: 바닥·무대·뒷벽·막·현수막·객석
  add(new T.PlaneGeometry(60, 60), '#5a3a3a', 0, -0.9, 0, scene, false).rotation.x = -Math.PI / 2;
  add(box(11, 0.9, 5.2), '#a8693c', 0, -0.45, -0.6);
  add(box(11.2, 0.06, 5.3), '#c98b52', 0, 0.01, -0.6, scene, false);
  for (let i = 0; i < 9; i++) add(box(11.1, 0.012, 0.03), '#b57a45', 0, 0.045, -3 + i * 0.6, scene, false);
  add(box(6.6, 0.35, 1.5), '#b57a45', 0, 0.17, -2.2); // 뒷줄 단
  add(box(14, 7, 0.3), '#3a2a44', 0, 2.6, -3.4, scene, false);
  for (let i = 0; i < 7; i++) add(box(0.06, 6, 0.06), '#4a3656', -6 + i * 2, 2.6, -3.2, scene, false);
  for (const sd of [-1, 1]) { for (let i = 0; i < 5; i++) add(cyl(0.32, 0.36, 6.4, 10), i % 2 ? '#a82838' : '#c23a4a', sd * (5.9 - i * 0.42), 2.3, -2.6 + i * 0.25); add(box(4, 0.9, 0.4), '#a82838', sd * 4.3, 5.3, -2.4); }
  add(box(9, 0.9, 0.4), '#c23a4a', 0, 5.3, -2.6);
  const banCv = document.createElement('canvas'); banCv.width = 1024; banCv.height = 160; const banTex = new T.CanvasTexture(banCv); banTex.colorSpace = T.SRGBColorSpace;
  const banner = add(new T.PlaneGeometry(6.4, 1), new T.MeshBasicMaterial({ map: banTex }), 0, 4.3, -3.2, scene, false);
  function drawBanner() { const c = banCv.getContext('2d'); c.fillStyle = '#fff6e0'; c.fillRect(0, 0, 1024, 160); c.strokeStyle = '#c23a4a'; c.lineWidth = 12; c.strokeRect(6, 6, 1012, 148); c.fillStyle = '#7a2030'; c.textAlign = 'center'; c.textBaseline = 'middle'; const n = `${school.short || '작은초'} 작은 음악회`; c.font = `900 ${n.length > 11 ? 66 : 80}px "Gothic A1", sans-serif`; c.fillText(n, 512, 84); c.fillStyle = '#ffd45c'; c.font = '900 64px sans-serif'; c.fillText('♪', 70, 84); c.fillText('♫', 954, 84); banTex.needsUpdate = true; }
  // 객석(뒤통수)
  const crowd = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++) { const g = grp(); g.position.set(-5 + i + (r % 2) * 0.5 + rnd(-0.1, 0.1), -0.9, 3.4 + r * 1.1); add(cyl(0.28, 0.34, 0.9, 8), ['#46395a', '#3e4a6a', '#5a4048'][(i + r) % 3], 0, 0.45, 0, g); add(sph(0.22, 10), ['#2a2030', '#3a2a20', '#2a2a2a'][(i * 7 + r) % 3], 0, 1.12, 0, g); crowd.push({ g, ph: Math.random() * 6 }); }

  // 단원(친구들): 학교 학생 수만큼(6~20명), 층마다 악기
  const SKIN = ['#ffd9b8', '#f7c9a0', '#ffe0c4', '#eebf96'], HAIR = ['#2b2120', '#3a2a22', '#1f1a1a', '#5a3a26'], SHIRT = ['#ffffff', '#fff3d6', '#e6f0ff', '#ffe6ec'];
  function instr(kind, p) {
    const W = '#8a4f24', G = '#d9a520', S = '#c9ced8';
    if (kind === 'vio') { const v = add(box(0.1, 0.34, 0.05), W, 0.16, 0.78, 0.12, p); v.rotation.z = 1.1; add(box(0.012, 0.42, 0.012), '#f6efe0', 0.02, 0.86, 0.2, p).rotation.z = -0.4; }
    else if (kind === 'cello') { add(box(0.26, 0.62, 0.12), W, 0.22, 0.42, 0.18, p); add(box(0.03, 0.4, 0.03), '#2b1a10', 0.22, 0.92, 0.18, p); }
    else if (kind === 'key') { add(box(0.7, 0.06, 0.26), '#17213f', 0, 0.55, 0.3, p); add(box(0.64, 0.02, 0.12), '#ffffff', 0, 0.59, 0.36, p); add(box(0.06, 0.5, 0.06), '#17213f', -0.3, 0.27, 0.3, p); add(box(0.06, 0.5, 0.06), '#17213f', 0.3, 0.27, 0.3, p); }
    else if (kind === 'flute') { const f = add(cyl(0.018, 0.018, 0.5, 6), S, 0.2, 0.98, 0.14, p); f.rotation.z = Math.PI / 2 - 0.15; }
    else if (kind === 'tri') { const t = add(new T.TorusGeometry(0.1, 0.012, 4, 3), S, 0.2, 0.82, 0.18, p); t.rotation.z = Math.PI / 2; }
    else if (kind === 'drum') { add(cyl(0.24, 0.24, 0.22, 14), '#e5484d', 0, 0.42, 0.34, p); add(cyl(0.245, 0.245, 0.02, 14), '#fff6e0', 0, 0.54, 0.34, p); }
    else if (kind === 'janggu') { const j = grp(p); j.position.set(0, 0.5, 0.32); j.rotation.z = Math.PI / 2; add(cone(0.16, 0.3, 10), '#c23a4a', 0, 0.15, 0, j).rotation.x = Math.PI; add(cone(0.16, 0.3, 10), '#c23a4a', 0, -0.15, 0, j); }
    else if (kind === 'gaya') { const g = add(box(0.9, 0.05, 0.2), '#b8834a', 0.2, 0.5, 0.3, p); g.rotation.y = 0.3; }
    else if (kind === 'buk') { add(cyl(0.26, 0.26, 0.3, 14), '#a8693c', 0, 0.5, 0.34, p).rotation.x = Math.PI / 2; }
    else if (kind === 'haegeum') { add(box(0.02, 0.62, 0.02), '#5a3a22', 0.14, 0.72, 0.16, p); add(cyl(0.05, 0.05, 0.08, 8), '#5a3a22', 0.14, 0.44, 0.16, p); }
    else if (kind === 'kkwaeng') { const k = add(cyl(0.12, 0.12, 0.03, 14), G, 0.18, 0.9, 0.16, p); k.rotation.x = Math.PI / 2; }
    else if (kind === 'daegeum') { const f = add(cyl(0.02, 0.02, 0.62, 6), '#c9a46a', 0.22, 0.98, 0.14, p); f.rotation.z = Math.PI / 2 - 0.12; }
  }
  function kidModel(kind, i) {
    const g = new T.Group(), b = grp(g);
    add(cyl(0.16, 0.2, 0.5, 10), SHIRT[i % 4], 0, 0.5, 0, b); add(cyl(0.17, 0.17, 0.12, 10), '#17213f', 0, 0.2, 0, b);
    add(box(0.08, 0.2, 0.08), '#17213f', -0.08, 0.08, 0, b); add(box(0.08, 0.2, 0.08), '#17213f', 0.08, 0.08, 0, b);
    const h = grp(b); h.position.y = 0.95; add(sph(0.2, 12), SKIN[i % 4], 0, 0, 0, h); const hr = add(sph(0.21, 12), HAIR[i % 4], 0, 0.05, -0.03, h); hr.scale.set(1, 0.85, 1);
    [-1, 1].forEach((sd) => add(sph(0.025, 6), '#17213f', sd * 0.07, 0.0, 0.18, h));
    add(sph(0.03, 6), '#ff9aa8', -0.11, -0.06, 0.15, h); add(sph(0.03, 6), '#ff9aa8', 0.11, -0.06, 0.15, h);
    instr(kind, b); g.userData = { b, h };
    return g;
  }
  const LAYERS = { vio: ['vio', 'cello', 'key', 'flute', 'tri'], gugak: ['daegeum', 'gaya', 'buk', 'haegeum', 'kkwaeng'] };
  const NAMES = { vio: ['바이올린', '첼로', '피아노', '플루트', '트라이앵글'], gugak: ['대금', '가야금', '북', '해금', '꽹과리'] };
  const SHORT = { vio: ['바', '첼', '피', '플', '트'], gugak: ['대', '가', '북', '해', '꽹'] };
  let kids = [], drummer = null;
  function buildBand() {
    kids.forEach((k) => scene.remove(k.o)); kids = []; if (drummer) scene.remove(drummer.o);
    const set = isGugak() ? 'gugak' : 'vio', N = clamp(school.students | 0 || 12, 6, 20);
    // 자리: 앞줄 아치 + 뒷줄(단 위)
    const slots = []; const front = Math.ceil(N / 2), back = N - front;
    for (let i = 0; i < front; i++) { const a = (i - (front - 1) / 2) / Math.max(1, front - 1); slots.push([a * 4.4, 0.04, -0.2 + Math.abs(a) * -0.6 + 0.6]); }
    for (let i = 0; i < back; i++) { const a = (i - (back - 1) / 2) / Math.max(1, back - 1); slots.push([a * 3.0, 0.35, -2.2]); }
    // 층 나누기: 0층(가락) 몫이 가장 큼
    const per = [Math.max(2, Math.round(N * 0.28))]; let rest = N - per[0]; for (let l = 1; l < 5; l++) { const n = Math.round(rest / (5 - l)); per.push(n); rest -= n; }
    let s = 777 + (school.students | 0); const shuf = slots.map((_, i) => i); for (let i = shuf.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [shuf[i], shuf[j]] = [shuf[j], shuf[i]]; }
    let k = 0;
    per.forEach((n, l) => { for (let q = 0; q < n; q++, k++) { const [x, y, z] = slots[shuf[k]]; const o = kidModel(LAYERS[set][l], k); o.position.set(x, y, z); o.rotation.y = -x * 0.06; o.scale.setScalar(l === 0 ? 1 : 0.001); scene.add(o); kids.push({ o, l, sc: l === 0 ? 1 : 0, ph: Math.random() * 6, jump: 0 }); } });
    drummer = { o: kidModel(set === 'gugak' ? 'janggu' : 'drum', 99), jump: 0 }; drummer.o.position.set(0, 0.35, -2.95 + 0.5); scene.add(drummer.o);
    $('band').innerHTML = SHORT[set].map((t, i) => `<span title="${NAMES[set][i]}">${t}</span>`).join('');
  }

  // ── 소리 ──
  const A = { ctx: null, out: null, on: true, p0: 0, lat: 0 };
  try { A.on = localStorage.getItem('ieum-concert-sound') !== '0'; } catch (e) {}
  let nb = null;
  function audio() { if (!A.ctx) { try { A.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); A.out = A.ctx.createGain(); A.out.gain.value = A.on ? 0.8 : 0; const comp = A.ctx.createDynamicsCompressor(); A.out.connect(comp); comp.connect(A.ctx.destination); nb = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { return; } } if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); }
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function osc(at, f, dur, vol, type = 'sine', o = {}) {
    if (!A.ctx) return null; const c = A.ctx, n = c.createOscillator(), g = c.createGain(); let last = g; n.type = type; n.frequency.setValueAtTime(f, at); if (o.f2) n.frequency.exponentialRampToValueAtTime(o.f2, at + (o.glide || dur * 0.8));
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.setValueAtTime(0, at); lg.gain.linearRampToValueAtTime(f * 0.006, at + 0.25); l.connect(lg); lg.connect(n.frequency); l.start(at); l.stop(at + dur + 0.3); }
    n.connect(g); if (o.lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; fl.Q.value = o.q || 0.7; g.connect(fl); last = fl; }
    const a = o.a || 0.008; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + a);
    if (o.sus) { g.gain.setValueAtTime(vol, at + a); } else g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    last.connect(A.out); n.start(at); if (!o.sus) n.stop(at + dur + 0.05);
    return { n, g, stop(t) { const s = Math.max(t, c.currentTime); try { g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0.0001, s, 0.04); n.stop(s + 0.3); } catch (e) {} } };
  }
  function noise(at, dur, f, vol, type = 'bandpass', q = 1.2) { if (!A.ctx) return; const c = A.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(b); b.connect(g); g.connect(A.out); s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.05); }
  const now = () => (A.ctx ? A.ctx.currentTime : performance.now() / 1000);
  // 악기
  const I = {
    kick(at, v = 0.5) { osc(at, 120, 0.22, v, 'sine', { f2: 42, glide: 0.18 }); },
    tick(at, hi) { osc(at, hi ? 1800 : 1300, 0.05, 0.12, 'square', { lp: 4000 }); },
    deong(at) { osc(at, 95, 0.3, 0.45, 'sine', { f2: 60 }); noise(at, 0.06, 3200, 0.18); },
    kung(at) { osc(at, 80, 0.32, 0.4, 'sine', { f2: 52 }); },
    deok(at, v = 0.2) { noise(at, 0.05, 2600, v, 'bandpass', 2); osc(at, 420, 0.04, 0.05, 'triangle'); },
    cello(at, m, d) { osc(at, hz(m), d, 0.16, 'sawtooth', { lp: 700, a: 0.04, vib: 5 }); },
    piano(at, ms) { ms.forEach((m) => { osc(at, hz(m), 0.5, 0.07, 'triangle'); osc(at, hz(m) * 2, 0.25, 0.015, 'sine'); }); },
    flutePad(at, m, d) { osc(at, hz(m), d, 0.05, 'sine', { a: 0.12, vib: 5.5 }); osc(at, hz(m) * 2, d, 0.012, 'sine', { a: 0.12 }); },
    tri(at) { osc(at, 2640, 0.5, 0.05, 'sine'); osc(at, 3960, 0.3, 0.02, 'sine'); },
    gaya(at, m) { osc(at, hz(m) * 1.01, 0.7, 0.18, 'triangle', { f2: hz(m), glide: 0.06 }); osc(at, hz(m) * 2, 0.25, 0.04, 'sine'); },
    buk(at) { osc(at, 70, 0.4, 0.45, 'sine', { f2: 45 }); noise(at, 0.08, 500, 0.15, 'lowpass'); },
    haegeum(at, m, d) { osc(at, hz(m), d, 0.06, 'sawtooth', { lp: 1800, q: 3, a: 0.1, vib: 6 }); },
    kkwaeng(at, v = 0.06) { osc(at, 1250, 0.18, v, 'square', { lp: 6000 }); osc(at, 1710, 0.14, v * 0.8, 'square', { lp: 6000 }); },
    clap(at, v = 0.12) { for (let i = 0; i < 4; i++) noise(at + i * 0.012 + Math.random() * 0.01, 0.06, 1500 + Math.random() * 800, v * rnd(0.6, 1)); },
  };
  // 가락(내가 누를 때 나는 소리)
  function lead(m, d, sus) { if (!A.ctx || !A.on) return null; const at = A.ctx.currentTime; if (isGugak()) { osc(at, hz(m) * 2, Math.min(d, 0.35), 0.015, 'sine'); noise(at, 0.08, hz(m) * 2, 0.03); return osc(at, hz(m), sus ? 9 : Math.max(0.28, Math.min(d, 0.6)), 0.2, 'triangle', { a: 0.02, vib: 5, sus, f2: sus ? undefined : undefined }); }
    osc(at, hz(m) * 2, 0.08, 0.03, 'triangle'); return osc(at, hz(m), sus ? 9 : Math.max(0.3, Math.min(d, 0.6)), 0.16, 'sawtooth', { lp: 2600, a: 0.015, vib: 5.5, sus }); }
  const sfx = {
    bad() { if (!A.ctx || !A.on) return; const at = A.ctx.currentTime; osc(at, 300, 0.25, 0.08, 'sawtooth', { f2: 190, lp: 1200 }); osc(at, 318, 0.25, 0.06, 'sawtooth', { f2: 200, lp: 1200 }); },
    up() { if (!A.ctx || !A.on) return; const at = A.ctx.currentTime; [0, 4, 7, 12].forEach((s, i) => osc(at + i * 0.05, hz(84 + s), 0.18, 0.05, 'triangle')); },
    roll(k) { if (!A.ctx || !A.on) return; const sc = isGugak() ? [67, 69, 72, 74, 76, 79, 81, 84, 86, 88] : [72, 74, 76, 77, 79, 81, 83, 84, 86, 88]; const m = sc[k % sc.length]; if (isGugak()) I.gaya(A.ctx.currentTime, m); else osc(A.ctx.currentTime, hz(m), 0.2, 0.1, 'sawtooth', { lp: 3000 }); },
    applause(d = 2.2) { if (!A.ctx || !A.on) return; const at = A.ctx.currentTime; for (let i = 0; i < 70; i++) I.clap(at + Math.random() * d, 0.08); },
  };

  // ── 화면 요소 ──
  const lane = $('lane'), lx = lane.getContext('2d');
  let W = 0, H = 0, DPR = 1, L = { x: 0, w: 0, top: 0, hit: 0, pad: 0 };
  const COLORS = [['#ff7a7a', '#ffc2c2'], ['#ffd45c', '#ffeaa6'], ['#6fa8ff', '#bcd6ff']];
  function layout() { L.w = Math.min(W, 460); L.x = (W - L.w) / 2; L.top = H * 0.4; L.hit = H * 0.8; L.pad = Math.min(H * 0.12, 96); }
  let toastT = 0;
  function toast(b, s, d = 3) { const t = $('toast'); t.querySelector('b').textContent = b; t.querySelector('span').textContent = s || ''; t.querySelector('span').style.display = s ? '' : 'none'; t.classList.add('on'); toastT = d; }
  function flash(op, c = '#fff6dc') { const f = $('flash'); f.style.background = c; f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; }); }
  const vib = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  const pops = []; // 판정 글자 {text, x, y, t, cls}
  function pop(text, x, y, col = '#fff', size = 26) { pops.push({ text, x, y, t: 0, col, size }); }
  const sparks = [];
  function spark(x, y, col, n = 10) { for (let i = 0; i < n; i++) { const a = rnd(-Math.PI, 0), s = rnd(120, 360); sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rnd(0.35, 0.6), col }); } }

  // ── 상태 ──
  const NEED = 8, MULT = [1, 1.5, 2, 2.5, 3];
  let st = { mode: 'title' };
  function newGame() {
    buildChart(); buildBand();
    let best = 0; try { best = +localStorage.getItem('ieum-concert-best-' + school.slug) || 0; } catch (e) {}
    st = { mode: 'play', score: 0, best, hearts: 3, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0, level: 0, prog: 0, maxLevel: 0, seg: -1, beatI: 0, rollTaps: 0, holdsOk: 0, endReason: '', endT: 0, pressed: [0, 0, 0], held: {}, firstHit: false, auto: st.auto || false };
  }
  function songT() { return (pauseAt || performance.now()) / 1000 - A.p0; }
  function laneAt(x) { return clamp(Math.floor((x - L.x) / (L.w / 3)), 0, 2); }
  const laneX = (l) => L.x + L.w / 6 + l * L.w / 3;
  function hitNote(n, t, how) {
    n.st = 1; const d = Math.abs(n.t - t), perfect = how === 'auto' || d <= 0.07;
    const pts = Math.round((perfect ? 100 : 60) * MULT[st.level]); st.score += pts; if (perfect) st.perfect++; else st.good++;
    st.combo++; st.maxCombo = Math.max(st.maxCombo, st.combo); st.prog++;
    if (st.combo % 10 === 0 && st.hearts < 3) { st.hearts++; pop('♥ +1', laneX(n.lane), L.hit - 90, '#ff8a9a', 22); }
    if (st.prog >= NEED && st.level < 4) { st.level++; st.prog = 0; levelUp(); }
    pop(perfect ? '딱!' : '좋아요', laneX(n.lane), L.hit - 56, perfect ? '#ffd45c' : '#ffffff', perfect ? 30 : 24);
    spark(laneX(n.lane), L.hit, COLORS[n.lane][0], perfect ? 12 : 6);
    if (!st.firstHit) { st.firstHit = true; setTimeout(() => { if (st.mode === 'play') $('hint').style.opacity = 0; }, 1200); }
    drummer.jump = 1; kids.forEach((k) => { if (k.l === 0) k.jump = 1; });
  }
  function missNote(n, why) {
    n.st = 2; st.miss++; st.combo = 0; st.prog = 0; st.hearts--; pop(why || '놓쳤어요', laneX(n.lane), L.hit - 56, '#c9c2e0', 22); sfx.bad(); vib(40);
    if (st.level > 0) { st.level--; levelDown(); }
    if (st.hearts <= 0) { st.endReason = 'hearts'; finish(); }
  }
  function levelUp() {
    const set = isGugak() ? 'gugak' : 'vio'; st.maxLevel = Math.max(st.maxLevel, st.level); sfx.up();
    pop(`${NAMES[set][st.level]} 들어와요!`, W / 2, L.top + 34, '#ffe9a8', 22);
    if (st.level === 4) { $('fever').textContent = isGugak() ? '얼씨구! 모두 함께 ×3' : '모두 함께! ×3'; $('fever').classList.add('on'); sfx.applause(1.2); flash(0.35); }
  }
  function levelDown() { if (st.level < 4) $('fever').classList.remove('on'); }
  function press(l, id, t) {
    if (st.mode !== 'play') return;
    st.pressed[l] = 1;
    // 솔로 중이면 마구 톡톡
    const r = chart.rolls.find((r) => t >= r.t0 - 0.05 && t <= r.t1 + 0.05);
    if (r) { r.taps++; st.rollTaps++; const pts = Math.round(15 * MULT[st.level]); st.score += pts; sfx.roll(r.taps); spark(laneX(l), L.hit, '#ffd45c', 4); if (r.taps % 5 === 0) pop(`솔로 ${r.taps}!`, W / 2, L.hit - 110, '#ffd45c', 26); kids.forEach((k) => (k.jump = 0.6)); return; }
    let best = null, bd = 9;
    for (const n of chart.notes) { if (n.st || n.lane !== l) continue; const d = Math.abs(n.t - t); if (d < bd) { bd = d; best = n; } if (n.t > t + 0.4) break; }
    if (best && bd <= 0.19) {
      hitNote(best, t);
      if (best.hold) { best.st = 3; best.voice = lead(best.m, best.dur, true); st.held[id] = best; best.pid = id; } else lead(best.m, best.dur, false);
    } else {
      // 빈 줄 누름: 연속만 끊김
      if (best && bd <= 0.35) { st.combo = 0; st.prog = 0; pop('삑!', laneX(l), L.hit - 56, '#c9c2e0', 22); sfx.bad(); }
      else if (A.ctx && A.on) osc(A.ctx.currentTime, hz(isGugak() ? 62 : 60) * (l + 1) * 0.5 + 200, 0.08, 0.03, 'triangle');
    }
  }
  function release(id, t) {
    const n = st.held[id]; delete st.held[id];
    if (!n) return;
    const end = n.t + n.dur;
    if (t >= end - 0.18) holdDone(n); else { n.st = 1; if (n.voice) n.voice.stop(now()); pop('조금 짧았어요', laneX(n.lane), L.hit - 56, '#c9c2e0', 20); }
  }
  function holdDone(n) { if (n.st !== 3) return; n.st = 1; if (n.voice) n.voice.stop(now()); st.holdsOk++; const pts = Math.round(80 * MULT[st.level]); st.score += pts; pop(`쭉~ +${pts}`, laneX(n.lane), L.hit - 80, '#ffd45c', 22); spark(laneX(n.lane), L.hit, '#ffd45c', 10); }

  // 손가락
  const ptr = {};
  function onDown(e) {
    if (st.mode !== 'play' || paused) return; if (e.target.closest && e.target.closest('button,a,select,.sheet')) return;
    e.preventDefault(); const l = laneAt(e.clientX); ptr[e.pointerId] = l; press(l, e.pointerId, songT());
  }
  function onUp(e) { const l = ptr[e.pointerId]; if (l === undefined) return; delete ptr[e.pointerId]; st.pressed[l] = Object.values(ptr).includes(l) ? 1 : 0; if (st.mode === 'play') release(e.pointerId, songT()); }
  addEventListener('pointerdown', onDown, { passive: false }); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  // 컴퓨터: J K L 또는 ← ↓ →
  const KEYS = { KeyJ: 0, KeyK: 1, KeyL: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2, KeyA: 0, KeyS: 1, KeyD: 2 };
  addEventListener('keydown', (e) => { if (e.repeat || !(e.code in KEYS) || st.mode !== 'play' || paused) return; const id = 'k' + e.code; ptr[id] = KEYS[e.code]; press(KEYS[e.code], id, songT()); });
  addEventListener('keyup', (e) => { if (!(e.code in KEYS)) return; onUp({ pointerId: 'k' + e.code }); });

  // ── 반주 ──
  function scheduleBeat(b) {
    if (!A.ctx || !A.on) return; const at = A.ctx.currentTime + (b.t - songT()) - A.lat; if (at < A.ctx.currentTime - 0.03) return;
    const lv = st.level, g = isGugak(), n = b.n, bt = b.bt || 0.5;
    if (b.kind === 'count') { I.tick(at, n === 1); return; }
    const roots = { 0: 48, 5: 53, 7: 55 }, CH = { 0: [60, 64, 67], 5: [60, 65, 69], 7: [59, 62, 67] };
    if (g) {
      // 세마치: 덩 . 기덕 | 쿵 . 덕
      if (n === 1) I.deong(at); else if (n === 2) { I.deok(at, 0.14); I.deok(at + bt / 2, 0.12); } else { I.kung(at); I.deok(at + bt / 2, 0.16); }
      if (lv >= 1 && n === 1) { I.gaya(at, 55); I.gaya(at + bt, 62); }
      if (lv >= 2 && (n === 1 || b.kind === 'solo')) I.buk(at);
      if (lv >= 3 && n === 1) I.haegeum(at, b.kind === 'solo' ? 74 : b.mel - 5 > 60 ? b.mel - 5 : 67, bt * 2.8);
      if (lv >= 4) { I.kkwaeng(at, n === 1 ? 0.07 : 0.04); I.kkwaeng(at + bt / 2, 0.03); }
      if (b.kind === 'solo') { I.deok(at + bt / 4, 0.1); I.deok(at + bt * 3 / 4, 0.1); }
    } else {
      if (n === 1 || n === 3) I.kick(at, n === 1 ? 0.5 : 0.35); else I.clap(at, 0.05);
      if (lv >= 1 && (n === 1 || n === 3)) I.cello(at, roots[b.chord] + (n === 3 ? 7 : 0), bt * 1.8);
      if (lv >= 2 && (n === 2 || n === 4)) I.piano(at, CH[b.chord]);
      if (lv >= 3 && n === 1) I.flutePad(at, CH[b.chord][2] + 12, bt * 3.8);
      if (lv >= 4) { if (n === 1) I.tri(at); I.clap(at + bt / 2, 0.04); }
      if (b.kind === 'solo') { I.kick(at + bt / 2, 0.25); }
    }
  }

  // ── 갱신 ──
  function update(dt) {
    const clock = performance.now() / 1000;
    // 단원 움직임
    const t = st.mode === 'play' || st.mode === 'bow' ? songT() : clock;
    const bt = chart ? (chart.beats.find((b) => b.t > t) || {}).bt || 0.55 : 0.55;
    const pulse = Math.pow(1 - ((t - LEAD) / bt % 1 + 1) % 1, 3);
    kids.forEach((k) => {
      const want = st.mode === 'title' || k.l === 0 || (st.mode === 'play' && k.l <= st.level) || st.mode === 'bow' && k.sc > 0.5 ? 1 : 0;
      k.sc = lerp(k.sc, want, Math.min(1, dt * 7)); k.o.scale.setScalar(Math.max(0.001, k.sc));
      k.jump = Math.max(0, k.jump - dt * 4);
      const playing = want && st.mode === 'play';
      k.o.userData.b.position.y = (playing ? pulse * 0.05 : 0) + Math.sin(k.jump * Math.PI) * 0.12;
      k.o.userData.h.rotation.z = playing ? Math.sin(t * 3 + k.ph) * 0.08 : 0;
      if (st.mode === 'bow') k.o.userData.b.rotation.x = lerp(k.o.userData.b.rotation.x, 0.5, dt * 3);
      else k.o.userData.b.rotation.x = lerp(k.o.userData.b.rotation.x, 0, dt * 6);
    });
    if (drummer) { drummer.jump = Math.max(0, drummer.jump - dt * 5); drummer.o.userData.b.position.y = pulse * 0.07; }
    crowd.forEach((c, i) => { c.g.position.y = -0.9 + (st.level >= 4 && st.mode === 'play' || st.mode === 'bow' ? Math.abs(Math.sin(clock * 6 + c.ph)) * 0.18 : 0); });
    party.forEach((l, i) => { l.intensity = lerp(l.intensity, st.level >= 4 && st.mode === 'play' || st.mode === 'bow' ? 30 : 0, dt * 3); l.position.x = Math.sin(clock * 1.3 + i * 3) * 4.5; });
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }

    if (st.mode === 'play') {
      const tt = songT();
      // 반주 미리 예약
      while (st.beatI < chart.beats.length && chart.beats[st.beatI].t < tt + 0.15 + A.lat) { const b = chart.beats[st.beatI++]; scheduleBeat(b); }
      // 구간 안내
      while (st.seg + 1 < chart.segs.length && tt >= chart.segs[st.seg + 1].t - 0.6) { st.seg++; const s = chart.segs[st.seg]; if (s.solo) { toast('솔로!', '빛나는 줄을 마구 톡톡', 2); solo.intensity = 90; } else { solo.intensity = 0; if (s.pi === 0) toast(s.name, s.sub, 2.4); else if (s.pi === 2) toast(s.name, school.fact || s.sub, 3.2); else toast(s.name, s.sub, 2.2); } }
      const inRoll = chart.rolls.some((r) => tt >= r.t0 && tt <= r.t1); if (!inRoll && solo.intensity > 0 && chart.segs[st.seg] && !chart.segs[st.seg].solo) solo.intensity = 0;
      // 자동(시험용)
      if (st.auto) { for (const n of chart.notes) { if (n.st === 0 && n.t <= tt) { hitNote(n, tt, 'auto'); if (n.hold) { n.st = 3; n.voice = lead(n.m, n.dur, true); st.held['auto' + n.id] = n; } else lead(n.m, n.dur, false); } if (n.t > tt) break; } chart.rolls.forEach((r) => { if (tt >= r.t0 && tt <= r.t1 && Math.random() < dt * 9) press(1, 'autoR', tt); }); for (const id in st.held) { const n = st.held[id]; if (tt >= n.t + n.dur - 0.05) release(id, tt); } }
      // 꾹 누르는 음표 끝까지
      for (const id in st.held) { const n = st.held[id]; if (tt >= n.t + n.dur) { delete st.held[id]; holdDone(n); } else if (Math.random() < dt * 8) spark(laneX(n.lane), L.hit, '#ffd45c', 1); }
      // 놓친 음표
      for (const n of chart.notes) { if (n.t > tt) break; if (n.st === 0 && tt > n.t + 0.19) { missNote(n); if (st.mode !== 'play') break; } }
      if (st.mode === 'play' && tt >= chart.end + 0.4) { st.endReason = 'done'; finish(); }
      hud(tt);
    } else if (st.mode === 'bow') { st.endT += dt; if (st.endT > 2.4) endScreen(); }
    drawLane(dt);
  }

  function hud(tt) {
    $('score').textContent = st.score.toLocaleString('ko-KR'); $('best').textContent = '최고 ' + Math.max(st.best, st.score).toLocaleString('ko-KR');
    const left = Math.max(0, Math.ceil(chart.end - tt)); $('time').textContent = left; $('timeBox').classList.toggle('hurry', left <= 10);
    $('bar').style.transform = `scaleX(${clamp(1 - tt / chart.end, 0, 1)})`;
    $('hearts').textContent = '♥'.repeat(Math.max(0, st.hearts)) + '♡'.repeat(3 - Math.max(0, st.hearts));
    $('combo').textContent = st.combo >= 3 ? ` · ${st.combo} 연속` : '';
    [...$('band').children].forEach((s, i) => s.classList.toggle('on', i <= st.level));
    $('prog').style.width = st.level >= 4 ? '100%' : `${(st.prog / NEED) * 100}%`;
    if (st.level >= 1) { $('flow').textContent = `×${MULT[st.level]}`; $('flowBox').classList.add('on'); } else $('flowBox').classList.remove('on');
  }

  // 음표 줄 그리기
  function rr(x, y, w, h, r) { lx.beginPath(); lx.moveTo(x + r, y); lx.arcTo(x + w, y, x + w, y + h, r); lx.arcTo(x + w, y + h, x, y + h, r); lx.arcTo(x, y + h, x, y, r); lx.arcTo(x, y, x + w, y, r); lx.closePath(); }
  function yOf(n, tt) { return L.hit - ((n.t - tt) / n.travel) * (L.hit - L.top); }
  function drawLane(dt) {
    lx.setTransform(DPR, 0, 0, DPR, 0, 0); lx.clearRect(0, 0, W, H);
    if (st.mode === 'title' || st.mode === 'over') return;
    const tt = st.mode === 'play' ? songT() : chart.end + 1, lw = L.w / 3;
    // 바탕
    const gr = lx.createLinearGradient(0, L.top - 30, 0, H); gr.addColorStop(0, 'rgba(20,10,30,0)'); gr.addColorStop(0.18, 'rgba(20,10,30,.68)'); gr.addColorStop(1, 'rgba(20,10,30,.88)');
    lx.fillStyle = gr; lx.fillRect(L.x, L.top - 30, L.w, H - L.top + 30);
    for (let l = 0; l < 3; l++) { const x = L.x + l * lw; lx.fillStyle = st.pressed[l] ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.03)'; lx.fillRect(x + 3, L.top, lw - 6, L.hit - L.top); }
    // 박자 줄
    if (st.mode === 'play') { lx.strokeStyle = 'rgba(255,255,255,.12)'; lx.lineWidth = 1; for (const b of chart.beats) { if (b.t < tt - 0.1) continue; const seg = chart.segs.filter((s) => s.t <= b.t + 1e-3).pop(); const tr = seg ? seg.travel : 1.5; if (b.t - tt > tr) break; if (b.n !== 1) continue; const y = L.hit - ((b.t - tt) / tr) * (L.hit - L.top); lx.beginPath(); lx.moveTo(L.x + 6, y); lx.lineTo(L.x + L.w - 6, y); lx.stroke(); } }
    // 솔로 띠
    chart.rolls.forEach((r) => { const seg = chart.segs.find((s) => Math.abs(s.t - r.t0) < 1e-3), tr = seg.travel; const y0 = L.hit - ((r.t0 - tt) / tr) * (L.hit - L.top), y1 = L.hit - ((r.t1 - tt) / tr) * (L.hit - L.top); if (y0 < L.top || y1 > L.hit + 20) return; const a = Math.max(L.top, y1), b = Math.min(L.hit, y0); const g = lx.createLinearGradient(0, a, 0, b); g.addColorStop(0, 'rgba(255,212,92,.15)'); g.addColorStop(1, 'rgba(255,212,92,.55)'); lx.fillStyle = g; rr(L.x + 8, a, L.w - 16, b - a, 14); lx.fill(); if (b - a > 40) { lx.fillStyle = '#fff3c4'; lx.font = '900 24px "Gothic A1",sans-serif'; lx.textAlign = 'center'; lx.fillText('솔로! 마구 톡톡', W / 2, Math.max(a + 34, Math.min(b - 14, L.hit - 30))); } });
    // 음표
    const R = Math.min(lw * 0.22, 26);
    for (const n of chart.notes) {
      if (n.t - tt > n.travel + 0.1) break; if (n.st === 1 || n.st === 2) { if (n.st === 2 && tt - n.t < 0.4) { /* 흐리게 지나감 */ } else continue; }
      const x = laneX(n.lane); let y = yOf(n, tt); const c = COLORS[n.lane];
      if (n.hold) { const yEnd = L.hit - ((n.t + n.dur - tt) / n.travel) * (L.hit - L.top); const yh = n.st === 3 ? L.hit : y; lx.fillStyle = n.st === 3 ? 'rgba(255,212,92,.8)' : c[1] + 'aa'; rr(x - R * 0.42, Math.max(L.top, yEnd), R * 0.84, Math.max(0, yh - Math.max(L.top, yEnd)), R * 0.42); lx.fill(); if (n.st === 3) y = L.hit; }
      if (y < L.top - R) continue;
      lx.globalAlpha = n.st === 2 ? 0.3 : 1;
      lx.fillStyle = c[0]; lx.beginPath(); lx.ellipse(x, y, R, R * 0.78, -0.35, 0, 6.29); lx.fill();
      lx.fillStyle = 'rgba(255,255,255,.55)'; lx.beginPath(); lx.ellipse(x - R * 0.3, y - R * 0.25, R * 0.32, R * 0.18, -0.35, 0, 6.29); lx.fill();
      if (!n.hold) { lx.strokeStyle = c[0]; lx.lineWidth = Math.max(3, R * 0.16); lx.beginPath(); lx.moveTo(x + R * 0.88, y - R * 0.2); lx.lineTo(x + R * 0.88, y - R * 1.9); lx.quadraticCurveTo(x + R * 1.5, y - R * 1.4, x + R * 1.45, y - R * 0.9); lx.stroke(); }
      lx.globalAlpha = 1;
    }
    // 치는 줄 + 건반
    lx.fillStyle = 'rgba(255,255,255,.9)'; lx.fillRect(L.x + 6, L.hit - 2, L.w - 12, 4);
    for (let l = 0; l < 3; l++) { const x = L.x + l * lw, c = COLORS[l], p = st.pressed[l]; lx.fillStyle = p ? c[1] : c[0]; rr(x + 8, L.hit + 10 + (p ? 3 : 0), lw - 16, L.pad - (p ? 3 : 0), 16); lx.fill(); lx.fillStyle = 'rgba(0,0,0,.18)'; rr(x + 8, L.hit + L.pad + 4, lw - 16, 6, 3); lx.fill();
      lx.strokeStyle = 'rgba(255,255,255,.7)'; lx.lineWidth = 3; lx.beginPath(); lx.ellipse(laneX(l), L.hit, R * 1.02, R * 0.8, -0.35, 0, 6.29); lx.stroke(); }
    // 불꽃·판정
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t += dt; if (s.t > s.life) { sparks.splice(i, 1); continue; } s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 600 * dt; lx.globalAlpha = 1 - s.t / s.life; lx.fillStyle = s.col; lx.beginPath(); lx.arc(s.x, s.y, 4, 0, 6.29); lx.fill(); }
    lx.globalAlpha = 1; lx.textAlign = 'center';
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt; if (p.t > 0.8) { pops.splice(i, 1); continue; } const k = p.t / 0.8, sc = p.t < 0.1 ? 0.6 + p.t * 4 : 1; lx.globalAlpha = 1 - k * k; lx.font = `900 ${Math.round(p.size * sc)}px "Gothic A1",sans-serif`; lx.lineWidth = 5; lx.strokeStyle = 'rgba(30,10,30,.75)'; lx.strokeText(p.text, p.x, p.y - k * 30); lx.fillStyle = p.col; lx.fillText(p.text, p.x, p.y - k * 30); }
    lx.globalAlpha = 1;
  }

  // ── 시작·끝 ──
  function start() {
    document.body.classList.remove('ending'); audio(); Object.keys(ptr).forEach((k) => delete ptr[k]); newGame();
    A.lat = A.ctx ? clamp((A.ctx.outputLatency || A.ctx.baseLatency || 0), 0, 0.15) : 0; pauseAt = 0; A.p0 = performance.now() / 1000 + 0.2;
    $('start').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on'); $('tideMsg').classList.remove('on'); $('fever').classList.remove('on'); $('flowBox').classList.remove('on');
    $('hint').style.opacity = 1; solo.intensity = 0; hud(0);
  }
  function finish() {
    if (st.mode !== 'play') return; st.mode = 'bow'; st.endT = 0;
    for (const id in st.held) { const n = st.held[id]; if (n.voice) n.voice.stop(now()); } st.held = {};
    $('tideMsg').textContent = st.endReason === 'hearts' ? '연주가 멈췄어요' : isGugak() ? '얼쑤! 앙코르!' : '앙코르!'; $('tideMsg').classList.add('on'); $('hint').style.opacity = 0; $('toast').classList.remove('on'); $('fever').classList.remove('on');
    if (st.endReason !== 'hearts') { sfx.applause(2.4); flash(0.3); } solo.intensity = 0;
  }
  function endScreen() {
    st.mode = 'over'; document.body.classList.add('ending'); $('hud').classList.remove('on'); $('tideMsg').classList.remove('on');
    const newBest = st.score > st.best; if (newBest) try { localStorage.setItem('ieum-concert-best-' + school.slug, st.score); } catch (e) {}
    const set = isGugak() ? 'gugak' : 'vio', joined = st.maxLevel + 1;
    $('eReason').textContent = st.endReason === 'hearts' ? '앗, 음표를 세 번 놓쳤어요' : joined >= 5 ? `${school.short} 친구들과 끝까지 다 함께 연주했어요!` : `${school.short} 친구들과 한 곡을 마쳤어요`;
    $('eScore').textContent = st.score.toLocaleString('ko-KR') + '점';
    $('eBest').textContent = newBest && st.score > 0 ? '새 최고 기록이에요!' : `이 학교 최고 기록 ${st.best.toLocaleString('ko-KR')}점`;
    $('eP').textContent = st.perfect; $('eC').textContent = st.maxCombo; $('eB').textContent = `${joined}/5`;
    $('eGoal').innerHTML = `${NAMES[set].slice(0, joined).join(' · ')}${joined < 5 ? ` · 다음엔 <b>${NAMES[set][joined]}</b>까지!` : ''} · 솔로 <b>${st.rollTaps}</b>번`;
    $('cName').textContent = school.name; $('cMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · 선생님 ${school.teachers}명`;
    $('cTitle').textContent = school.title || ''; $('cFirst').textContent = school.first || ''; $('cEv').textContent = school.evidence || school.fact || '';
    $('cLink').textContent = `${school.short} 응원하러 가기`; $('cLink').href = school.slug ? SITE + encodeURIComponent(school.slug) + '#cheer' : '/schools'; $('copied').textContent = '';
    if (board) board.show(st.score, school);
    setTimeout(() => { $('end').classList.add('on'); $('end').scrollTop = 0; }, 150);
  }
  const board = window.IeumBoard ? window.IeumBoard.mount($('board'), { game: 'concert' }) : null;
  $('go').addEventListener('click', start); $('again').addEventListener('click', start);
  $('share').addEventListener('click', async () => {
    const text = `작은학교 음악회 · ${school.name} 친구들과 연주했어요! 최고 ${st.maxCombo}연속, ${st.score.toLocaleString('ko-KR')}점`;
    const url = location.origin + '/games/concert';
    if (navigator.share) { try { await navigator.share({ title: '작은학교 음악회', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + url); $('copied').textContent = '복사했어요. 카톡에 붙여 넣어 보세요.'; } catch (e) { $('copied').textContent = '복사가 안 되는 브라우저예요.'; }
  });
  function fillStart() {
    $('sKicker').textContent = '오늘의 학교 음악회'; $('sMeta').textContent = `${school.name} · ${school.sido} ${school.sg} · 전교생 ${school.students}명`;
    $('sFeat').textContent = school.fact || '작은학교 음악회'; $('sDot').textContent = isGugak() ? '국악' : '♪';
    const sel = $('pickSchool'); sel.innerHTML = '';
    const ORD = ['서울', '전남', '광주', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'], gp = {};
    SCH.forEach((s, i) => { const k = s.sido === '전남' || s.sido === '광주' ? '전남광주' : s.sido; (gp[k] = gp[k] || []).push(i); });
    ORD.filter((k) => k !== '광주').map((k) => (k === '전남' ? '전남광주' : k)).filter((k) => gp[k]).forEach((k) => { const og = document.createElement('optgroup'); og.label = `${k} ${gp[k].length}곳`; gp[k].forEach((i) => og.append(new Option(SCH[i].short + (SCH[i].sg ? ` (${SCH[i].sg})` : '') + (SCH[i].item === 'gugak' ? ' · 국악' : ''), i))); sel.append(og); });
    sel.value = schoolIdx;
  }
  $('pickSchool').addEventListener('change', (e) => { schoolIdx = +e.target.value; school = SCH[schoolIdx]; fillStart(); drawBanner(); buildChart(); buildBand(); });
  // 소리 버튼
  const ICON_ON = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', ICON_OFF = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const sndIcon = () => { $('snd').innerHTML = A.on ? ICON_ON : ICON_OFF; };
  $('snd').addEventListener('click', (e) => { e.stopPropagation(); audio(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.8 : 0; try { localStorage.setItem('ieum-concert-sound', A.on ? '1' : '0'); } catch (x) {} sndIcon(); });
  sndIcon();
  let paused = false, pauseAt = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.mode === 'play') { paused = true; if (A.ctx) A.ctx.suspend().catch(() => {}); pauseAt = performance.now(); $('pause').classList.add('on'); } });
  $('resume').addEventListener('click', () => { if (A.ctx) A.ctx.resume().catch(() => {}); if (pauseAt) { A.p0 += (performance.now() - pauseAt) / 1000; pauseAt = 0; } paused = false; $('pause').classList.remove('on'); last = performance.now(); });

  // ── 루프 ──
  function resize() {
    W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); cam.aspect = W / H;
    const half = W / H < 0.9 ? 3.9 : 5.4, dist = 10.5; cam.fov = clamp((2 * Math.atan(half / dist / cam.aspect) * 180) / Math.PI, 28, 82);
    cam.position.set(0, 3.3, 8.6); cam.lookAt(0, 1.5, -0.8);
    cam.setViewOffset(W, H, 0, H * (W / H < 0.9 ? 0.2 : 0.16), W, H); cam.updateProjectionMatrix();
    DPR = Math.min(2, devicePixelRatio || 1); lane.width = W * DPR; lane.height = H * DPR; layout();
  }
  addEventListener('resize', resize);
  school = SCH[schoolIdx]; buildChart(); buildBand(); resize();
  let last = performance.now();
  function frame(t) { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (!paused) update(dt); renderer.render(scene, cam); requestAnimationFrame(frame); }
  fillStart(); drawBanner(); $('start').classList.add('on'); requestAnimationFrame(frame);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawBanner);
  window.__concert = { get st() { return st; }, get chart() { return chart; }, set auto(v) { st.auto = v; }, start, press, release, songT };
})();
