/* 광주중앙초 운동장 OX 퀴즈 (2026-12-15)
   '놀이 시간' 시안(game-school3d)의 3D 학교·인형·곤충·작물 코드를 복사해 쓰고, 여럿이 함께 하는 OX 퀴즈를 더함.
   ?r=방번호 → 선생님 폰, ?host → 진행자 화면. ?net=local 은 같은 브라우저 탭끼리 시험용.
   통신: Supabase Realtime Broadcast (DB 표 없음). 시험용 window.__ox */
(() => {
  'use strict';
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2, PI = Math.PI, pick = (a) => a[(Math.random() * a.length) | 0];
  const touch = matchMedia('(pointer:coarse)').matches;

  // ── 렌더러 ──
  const renderer = new T.WebGLRenderer({ canvas: $('cv'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 2 : 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  scene.background = new T.Color('#e6efe8'); scene.fog = new T.Fog('#e6efe8', 120, 260);
  const cam = new T.PerspectiveCamera(42, 1, 0.3, 600);
  const hemi = new T.HemisphereLight('#dfe8f5', '#b9b39a', PI * 0.78); scene.add(hemi);
  const sunDir = new T.Vector3(-0.49, 0.77, 0.41).normalize();
  const sun = new T.DirectionalLight('#fff1da', PI * 0.95);
  sun.position.copy(sunDir).multiplyScalar(160).add(new T.Vector3(2, 0, 41)); sun.target.position.set(2, 0, 41); scene.add(sun, sun.target);
  sun.castShadow = true; { const c = sun.shadow.camera; c.left = -112; c.right = 112; c.top = 112; c.bottom = -112; c.near = 20; c.far = 340; }
  sun.shadow.mapSize.set(touch ? 2048 : 4096, touch ? 2048 : 4096); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2;

  const mc = {};
  const M = (c) => mc[c] || (mc[c] = new T.MeshLambertMaterial({ color: c }));
  const add = (g, m, x = 0, y = 0, z = 0, p = scene) => { const o = new T.Mesh(g, typeof m === 'string' ? M(m) : m); o.position.set(x, y, z); p.add(o); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), sph = (r, s = 12) => new T.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0)), cyl = (a, b, h, s = 12) => new T.CylinderGeometry(a, b, h, s), cone = (r, h, s = 8) => new T.ConeGeometry(r, h, s);
  const grp = (p = scene) => { const g = new T.Group(); p.add(g); return g; };

  // ── 걸을 수 있는 곳·땅 높이 ──
  const WK = window.WALK, wb = Uint8Array.from(atob(WK.bits), (c) => c.charCodeAt(0)), wh = Uint8Array.from(atob(WK.hgt), (c) => c.charCodeAt(0));
  function cellBlocked(x, z) { const gx = Math.floor((x - WK.x0) * WK.r), gz = Math.floor((z - WK.z0) * WK.r); if (gx < 0 || gz < 0 || gx >= WK.w || gz >= WK.h) return true; const i = gz * WK.w + gx; return (wb[i >> 3] >> (7 - (i & 7))) & 1; }
  function groundY(x, z) { const gx = clamp(Math.floor(x - WK.x0), 0, WK.hw - 1), gz = clamp(Math.floor(z - WK.z0), 0, WK.hh - 1); return wh[gz * WK.hw + gx] / 200; }
  // 텃밭 상자 6개 (모형에서 잰 가운데, 긴 쪽 39°)
  const BEDS = [[12.0, 82.0], [13.69, 79.93], [15.37, 77.86], [17.06, 75.79], [18.75, 73.72], [20.43, 71.65]];
  const BA = 39 * PI / 180, BU = [Math.cos(BA), Math.sin(BA)], BV = [-Math.sin(BA), Math.cos(BA)];
  const inBed = (x, z, mu = 0, mv = 0) => BEDS.some(([bx, bz]) => { const dx = x - bx, dz = z - bz, u = dx * BU[0] + dz * BU[1], v = dx * BV[0] + dz * BV[1]; return Math.abs(u) < 2.95 + mu && Math.abs(v) < 0.95 + mv; });
  let area = null; // 놀이 중 움직일 수 있는 네모 [x0,z0,x1,z1]
  function free(x, z) {
    if (area && (x < area[0] || x > area[2] || z < area[1] || z > area[3])) return false;
    if (area && area.open) return true;
    if (cellBlocked(x, z)) return false;
    if (inBed(x, z, 0.15, -0.12)) return false;
    return true;
  }

  const SEE = { uP: { value: new T.Vector3(0, -99, 0) }, uC: { value: new T.Vector3(0, 50, 0) } };
  // ── 학교 모형 불러오기 ──
  const N = 435088, BATCH = [[0, 0, 322992], [0, 1, 120], [0, 2, 168], [0, 3, 564], [0, 4, 60], [0, 5, 3132], [0, 6, 108], [1, 0, 248508]];
  async function fetchBytes(url, onp, guess) {
    const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status);
    const total = +r.headers.get('content-length') || guess;
    if (!r.body || !r.body.getReader) { const b = new Uint8Array(await r.arrayBuffer()); onp(1); return b; }
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onp(Math.min(1, got / total)); }
    const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }
  async function loadSchool(onp) {
    const b64 = await fetchBytes('school.txt', (p) => onp(p * 0.8), 3621348);
    const bin = atob(new TextDecoder().decode(b64)), gz = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) gz[i] = bin.charCodeAt(i);
    const ab = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const pos = new Float32Array(ab, 0, N * 3), nrm = new Int8Array(ab, N * 12, N * 3), c8 = new Uint8Array(ab, N * 15, N * 4), t16 = new Int16Array(ab, N * 19, N * 2), idx = new Uint32Array(ab, N * 23);
    const lut = new Float32Array(256); for (let i = 0; i < 256; i++) lut[i] = Math.pow(i / 255, 2.2);
    const col = new Float32Array(N * 3), ao = new Float32Array(N), uv = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { col[i * 3] = lut[c8[i * 4]]; col[i * 3 + 1] = lut[c8[i * 4 + 1]]; col[i * 3 + 2] = lut[c8[i * 4 + 2]]; ao[i] = c8[i * 4 + 3] / 255; uv[i * 2] = t16[i * 2] / 512; uv[i * 2 + 1] = t16[i * 2 + 1] / 512; }
    onp(0.88);
    // 텃밭 상자 위 원래 작물 잎은 빼고 게임 작물을 심음
    const keep = new Uint32Array(idx.length); let k = 0, off = 0; const groups = [];
    for (const [plant, id, cnt] of BATCH) {
      const s = k;
      for (let t = off; t < off + cnt; t += 3) {
        const a = idx[t], b = idx[t + 1], c = idx[t + 2];
        if (plant) { const cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3, cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3; if (cy > 0.47 && cy < 1.6 && inBed(cx, cz, 0.1, 0.1)) continue; }
        keep[k++] = a; keep[k++] = b; keep[k++] = c;
      }
      groups.push([s, k - s, id]); off += cnt;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nrm, 3, true));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setAttribute('aoA', new T.BufferAttribute(ao, 1));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(new T.BufferAttribute(keep.slice(0, k), 1));
    groups.forEach(([s, c, id], gi) => { if (c) g.addGroup(s, c, BATCH[gi][0] ? 7 : id); });
    g.boundingSphere = new T.Sphere(new T.Vector3(2, 6, 41), 130);
    const tl = new T.TextureLoader();
    const occ = tl.load('occ.jpg'); occ.flipY = false; occ.colorSpace = T.NoColorSpace;
    const patch = (m, see) => {
      m.onBeforeCompile = (s) => {
        s.uniforms.occMap = { value: occ };
        if (see) { s.uniforms.uP = SEE.uP; s.uniforms.uC = SEE.uC; s.fragmentShader = 'uniform vec3 uP;\nuniform vec3 uC;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nvec3 sd=uP-uC;float st=clamp(dot(vWp-uC,sd)/dot(sd,sd),0.,1.);float dd=length(vWp-(uC+sd*st));if(st<.93&&dd<2.6){float ch=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);if(dd<1.8||ch<.5)discard;}'); }
        s.vertexShader = 'attribute float aoA;\nvarying float vAo;\nvarying vec3 vWp;\nvarying float vNy;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo=aoA;vWp=position;vNy=normal.y;');
        s.fragmentShader = 'uniform sampler2D occMap;\nvarying float vAo;\nvarying vec3 vWp;\nvarying float vNy;\n' + s.fragmentShader.replace('#include <aomap_fragment>', 'float aoK=mix(.28,1.,vAo);\nif(vWp.y<.32&&vNy>.8){float q=texture2D(occMap,(vWp.xz-vec2(0.,41.))/184.+.5).r;aoK=mix(q,1.,.08);}\nreflectedLight.indirectDiffuse*=aoK;\nreflectedLight.directDiffuse*=mix(.7,1.,aoK);\n#include <aomap_fragment>');
      };
      m.customProgramCacheKey = () => 'school' + (m.map ? 1 : 0) + (see ? 's' : '');
      return m;
    };
    const mats = [patch(new T.MeshLambertMaterial({ vertexColors: true }))];
    let loaded = 0;
    for (let i = 1; i <= 6; i++) {
      const tx = tl.load('tex' + i + '.jpg', () => { loaded++; if (loaded === 6) renderer.shadowMap.needsUpdate = true; });
      tx.flipY = false; tx.colorSpace = T.SRGBColorSpace; tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.anisotropy = 4;
      mats.push(patch(new T.MeshLambertMaterial({ map: tx })));
    }
    mats[7] = patch(new T.MeshLambertMaterial({ vertexColors: true }), true);
    const mesh = new T.Mesh(g, mats); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
    // 받침 밑 부드러운 그늘
    const sh = new T.Mesh(new T.PlaneGeometry(260, 260), new T.MeshBasicMaterial({ color: '#c9d8cf' })); sh.rotation.x = -PI / 2; sh.position.set(2, -3.47, 41); scene.add(sh);
    renderer.shadowMap.needsUpdate = true;
    onp(1);
  }

  // ── 인형 ──
  const SKIN = ['#ffd9b8', '#f7c9a0', '#ffe0c4', '#eebf96'], HAIR = ['#2b2120', '#3a2a22', '#1f1a1a', '#5a3a26'];
  function kid(shirt, i = 0, o = {}) {
    const g = new T.Group(), b = grp(g);
    add(cyl(0.2, 0.26, 0.5, 12), shirt, 0, 0.45, 0, b);
    const legL = grp(b), legR = grp(b); legL.position.set(-0.1, 0.22, 0); legR.position.set(0.1, 0.22, 0);
    add(cyl(0.07, 0.07, 0.24, 8), o.pants || '#2a3b6a', 0, -0.1, 0, legL); add(cyl(0.07, 0.07, 0.24, 8), o.pants || '#2a3b6a', 0, -0.1, 0, legR);
    add(box(0.12, 0.07, 0.18), '#ffffff', 0, -0.22, 0.03, legL); add(box(0.12, 0.07, 0.18), '#ffffff', 0, -0.22, 0.03, legR);
    const armL = grp(b), armR = grp(b); armL.position.set(-0.25, 0.62, 0); armR.position.set(0.25, 0.62, 0);
    add(cyl(0.055, 0.055, 0.3, 8), shirt, 0, -0.13, 0, armL); add(cyl(0.055, 0.055, 0.3, 8), shirt, 0, -0.13, 0, armR);
    add(sph(0.065, 8), SKIN[i % 4], 0, -0.3, 0, armL); add(sph(0.065, 8), SKIN[i % 4], 0, -0.3, 0, armR);
    const h = grp(b); h.position.y = 0.98; add(sph(0.3, 16), SKIN[i % 4], 0, 0, 0, h);
    if (!o.hat) { const hr = add(sph(0.315, 16), HAIR[i % 4], 0, 0.07, -0.05, h); hr.scale.set(1, 0.82, 0.95); } else { const hr = add(sph(0.3, 14), HAIR[i % 4], 0, -0.02, -0.1, h); hr.scale.set(1.04, 0.9, 0.9); }
    if (o.tail) { add(sph(0.09, 8), HAIR[i % 4], 0, 0.05, -0.33, h); }
    [-1, 1].forEach((sd) => { add(sph(0.04, 8), '#17213f', sd * 0.1, 0.0, 0.27, h); add(sph(0.045, 8), '#ff9aa8', sd * 0.17, -0.08, 0.23, h); });
    if (o.hat) { add(sph(0.325, 14, ), o.hat, 0, 0.1, -0.01, h).scale.set(1.02, 0.72, 1.02); const v = add(cyl(0.2, 0.2, 0.03, 14), o.hat, 0, 0.06, 0.25, h); v.scale.set(1, 1, 0.8); }
    if (o.band) add(new T.TorusGeometry(0.3, 0.04, 6, 20), o.band, 0, 0.1, 0, h).rotation.x = PI / 2 - 0.15;
    g.userData = { b, h, legL, legR, armL, armR, ph: Math.random() * 6 };
    return g;
  }
  function animal(kind, o = {}) {
    const g = new T.Group(), b = grp(g), C = o.c || { dog: '#fffaf0', cat: '#ffb05c', mole: '#7a5a48' }[kind] || '#fff';
    const body = add(sph(0.36, 14), C, 0, 0.36, 0, b); body.scale.set(1, 0.95, 1.2);
    const h = grp(b); h.position.set(0, 0.78, 0.22); add(sph(0.3, 16), C, 0, 0, 0, h);
    [-1, 1].forEach((sd) => { add(sph(0.045, 8), '#17213f', sd * 0.11, 0.04, 0.26, h); add(sph(0.045, 8), '#ff9aa8', sd * 0.18, -0.06, 0.22, h); });
    if (kind === 'dog') { [-1, 1].forEach((sd) => { const e = add(sph(0.12, 10), '#3a3a3a', sd * 0.27, 0.06, 0, h); e.scale.set(0.5, 1.2, 0.8); }); add(sph(0.06, 8), '#2b2b38', 0, -0.04, 0.3, h); add(sph(0.1, 8), '#3a3a3a', 0.12, 0.12, 0.18, h); add(sph(0.14, 8), '#3a3a3a', -0.15, 0.5, -0.1, b); }
    if (kind === 'cat') { [-1, 1].forEach((sd) => { const e = add(cone(0.1, 0.18, 4), C, sd * 0.17, 0.27, 0, h); e.rotation.z = -sd * 0.25; }); add(sph(0.035, 8), '#ff8fa3', 0, -0.04, 0.29, h); }
    const legs = []; [[-0.16, 0.15], [0.16, 0.15], [-0.16, -0.15], [0.16, -0.15]].forEach(([x, z]) => legs.push(add(cyl(0.06, 0.06, 0.18, 8), C, x, 0.08, z, b)));
    const tail = add(cyl(0.04, 0.03, 0.3, 6), C, 0, 0.5, -0.42, b); tail.rotation.x = -0.8;
    g.userData = { b, h, legs, tail, ph: Math.random() * 6 };
    return g;
  }
  function animKid(g, sp, t, dt) {
    const u = g.userData; u.ph += dt * (4 + sp * 2.2); const a = Math.min(1, sp / 3) * 0.75;
    u.legL.rotation.x = Math.sin(u.ph) * a; u.legR.rotation.x = -Math.sin(u.ph) * a;
    if (!u.pose) { u.armL.rotation.x = -Math.sin(u.ph) * a * 0.9; u.armR.rotation.x = Math.sin(u.ph) * a * 0.9; u.armL.rotation.z = 0; u.armR.rotation.z = 0; }
    u.b.position.y = Math.abs(Math.sin(u.ph)) * 0.06 * Math.min(1, sp / 2);
    if (!u.lean) u.b.rotation.x = Math.min(0.18, sp * 0.03);
  }
  function animDog(g, sp, t, dt) {
    const u = g.userData; u.ph += dt * (5 + sp * 3); const a = Math.min(1, sp / 2) * 0.6;
    u.legs.forEach((l, i) => { l.rotation.x = Math.sin(u.ph + (i % 2 ? PI : 0) + (i > 1 ? PI / 2 : 0)) * a; });
    u.tail.rotation.z = Math.sin(t * 12) * 0.5; u.b.position.y = Math.abs(Math.sin(u.ph)) * 0.05 * Math.min(1, sp);
  }
  const blobG = new T.CircleGeometry(0.42, 20), blobM = new T.MeshBasicMaterial({ color: '#1d3b36', transparent: true, opacity: 0.2, depthWrite: false });
  function blob(r = 1) { const m = new T.Mesh(blobG, blobM); m.rotation.x = -PI / 2; m.scale.setScalar(r); m.renderOrder = 1; scene.add(m); return m; }
  const KS = 1.3;
  function actor(g, x, z, r = 1) { g.scale.multiplyScalar(KS); scene.add(g); r *= KS; const a = { g, x, z, vx: 0, vz: 0, face: 0, sh: blob(r), sp: 0 }; place(a); return a; }
  function place(a) { const y = groundY(a.x, a.z); a.g.position.set(a.x, y + (a.lift || 0), a.z); a.g.rotation.y = a.face; a.sh.position.set(a.x, y + 0.035, a.z); }
  function turnTo(a, ang, dt, k = 12) { let d = ang - a.face; d = Math.atan2(Math.sin(d), Math.cos(d)); a.face += d * Math.min(1, dt * k); }
  function walkTo(a, tx, tz, speed, dt, stop = 0.15) {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
    if (d < stop) { a.sp = lerp(a.sp, 0, Math.min(1, dt * 8)); return true; }
    const s = Math.min(speed, d / Math.max(dt, 0.001)); a.x += dx / d * s * dt; a.z += dz / d * s * dt; a.sp = s; turnTo(a, Math.atan2(dx, dz), dt); return false;
  }

  // ── 소리 ──
  const A = { ctx: null, out: null, on: true };
  try { A.on = localStorage.getItem('ieum-ox-sound') !== '0'; } catch (e) {}
  let nb = null;
  function audio() { if (!A.ctx) { try { A.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); A.out = A.ctx.createGain(); A.out.gain.value = A.on ? 0.8 : 0; const comp = A.ctx.createDynamicsCompressor(); A.out.connect(comp); comp.connect(A.ctx.destination); nb = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { return; } } if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); }
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function tone(f, t = 0, dur = 0.25, vol = 0.1, type = 'sine', f2) { if (!A.ctx || !A.on) return; const o = A.ctx.createOscillator(), gn = A.ctx.createGain(), at = A.ctx.currentTime + Math.max(0, t); o.type = type; o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + dur * 0.8); gn.gain.setValueAtTime(0.0001, at); gn.gain.exponentialRampToValueAtTime(vol, at + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(gn); gn.connect(A.out); o.start(at); o.stop(at + dur + 0.05); }
  function noise(dur, f, vol, type = 'bandpass', t = 0, f2) { if (!A.ctx || !A.on) return; const s = A.ctx.createBufferSource(), b = A.ctx.createBiquadFilter(), gn = A.ctx.createGain(), at = A.ctx.currentTime + Math.max(0, t); s.buffer = nb; b.type = type; b.frequency.setValueAtTime(f, at); if (f2) b.frequency.exponentialRampToValueAtTime(f2, at + dur); b.Q.value = 1.2; gn.gain.setValueAtTime(vol, at); gn.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(b); b.connect(gn); gn.connect(A.out); s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.05); }
  const vib = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  const SFX = {
    pop: () => { tone(hz(76), 0, 0.12, 0.12, 'triangle', hz(88)); },
    good: () => { [72, 76, 79].forEach((m, i) => tone(hz(m), i * 0.06, 0.16, 0.09, 'triangle')); },
    great: () => { [72, 76, 79, 84].forEach((m, i) => tone(hz(m), i * 0.07, 0.22, 0.1, 'triangle')); },
    bad: () => { tone(hz(55), 0, 0.3, 0.12, 'square', hz(43)); noise(0.15, 500, 0.12); },
    whoosh: () => noise(0.25, 900, 0.08, 'bandpass', 0, 2600),
    thud: () => { tone(110, 0, 0.12, 0.16, 'sine', 60); noise(0.08, 300, 0.1, 'lowpass'); },
    tap: () => tone(hz(67 + ((Math.random() * 5) | 0)), 0, 0.07, 0.07, 'triangle'),
    stamp: () => { [60, 64, 67, 72, 76].forEach((m, i) => tone(hz(m), i * 0.08, 0.3, 0.09, 'triangle')); },
    swish: () => noise(0.18, 1600, 0.09, 'bandpass', 0, 600),
    chirp: () => { tone(hz(88), 0, 0.06, 0.05, 'sine', hz(93)); tone(hz(91), 0.08, 0.06, 0.05, 'sine', hz(96)); },
    step: () => {},
  };

  // ── 글자·불꽃 ──
  const fxEl = $('fx'), floats = [], vP = new T.Vector3();
  function float(text, x, y, z, cls = '', life = 0.9) { const el = document.createElement('div'); el.className = 'ft ' + cls; el.textContent = text; fxEl.appendChild(el); floats.push({ el, p: new T.Vector3(x, y, z), t: 0, life }); }
  function updFloats(dt) { for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > f.life) { f.el.remove(); floats.splice(i, 1); continue; } vP.copy(f.p); vP.y += f.t * 1.4; vP.project(cam); const k = f.t / f.life; f.el.style.transform = `translate(${(vP.x * 0.5 + 0.5) * innerWidth}px,${(-vP.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%) scale(${f.t < 0.1 ? 0.6 + f.t * 4 : 1})`; f.el.style.opacity = 1 - k * k; } }
  const parts = []; for (let i = 0; i < 100; i++) { const m = add(box(0.1, 0.1, 0.1), '#ffffff', 0, -99, 0); m.visible = false; parts.push({ m, v: new T.Vector3(), t: 0, life: 0 }); } let pi = 0;
  function burst(x, y, z, cols, n = 10, sp = 2.5, up = 3, sz = 1) { for (let k = 0; k < n; k++) { const p = parts[pi++ % parts.length]; p.m.material = M(cols[k % cols.length]); p.m.position.set(x, y, z); p.m.visible = true; p.m.scale.setScalar(rnd(0.6, 1.4) * sz); const a = Math.random() * TAU, s = sp * rnd(0.3, 1); p.v.set(Math.cos(a) * s, up * rnd(0.6, 1.2), Math.sin(a) * s); p.t = 0; p.life = rnd(0.5, 0.9); } }
  function updParts(dt) { parts.forEach((p) => { if (!p.m.visible) return; p.t += dt; if (p.t > p.life) { p.m.visible = false; return; } p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 5; }); }
  function flash(op, c = '#fff6dc') { const f = $('flash'); f.style.background = c; f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; }); }
  let toastT = 0;
  function toast(emo, b, s, d = 2.6) { const t = $('toast'); t.querySelector('em').textContent = emo; t.querySelector('b').textContent = b; const sp = t.querySelector('span'); sp.textContent = s || ''; sp.style.display = s ? '' : 'none'; t.classList.add('on'); toastT = d; }
  let bigT = 0; function big(text, d = 1) { $('big').textContent = text; $('big').classList.add('on'); bigT = d; }
  const hearts = (n, max = 3) => '♥'.repeat(Math.max(0, n)) + '♡'.repeat(Math.max(0, max - Math.max(0, n)));

  // 글 표지판(스프라이트)
  function label(emo, text, bg = '#fffffb', fg = '#1d3b36') {
    const c = document.createElement('canvas'); c.width = 360; c.height = 150; const x = c.getContext('2d');
    x.fillStyle = 'rgba(24,61,55,.18)'; rr(x, 14, 22, 332, 104, 50); x.fill();
    x.fillStyle = bg; rr(x, 10, 12, 332, 104, 50); x.fill();
    x.beginPath(); x.moveTo(160, 114); x.lineTo(200, 114); x.lineTo(180, 140); x.closePath(); x.fill();
    x.font = '60px system-ui,"Apple Color Emoji","Segoe UI Emoji",sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(emo, 34, 66);
    x.fillStyle = fg; x.font = '900 50px "Gothic A1",system-ui,sans-serif'; x.fillText(text, 112, 68);
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
    const s = new T.Sprite(new T.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); s.scale.set(3.1, 1.3, 1); s.renderOrder = 30; s.center.set(0.5, 0); scene.add(s); return s;
  }
  function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

  // 길잡이 화살표 (가장 가까운, 아직 안 한 곳)
  const arrowShape = new T.Shape(); arrowShape.moveTo(0, 0.55); arrowShape.lineTo(0.42, 0); arrowShape.lineTo(0.16, 0); arrowShape.lineTo(0.16, -0.4); arrowShape.lineTo(-0.16, -0.4); arrowShape.lineTo(-0.16, 0); arrowShape.lineTo(-0.42, 0); arrowShape.closePath();
  const arrow = new T.Mesh(new T.ShapeGeometry(arrowShape), new T.MeshBasicMaterial({ color: '#ffb400', transparent: true, opacity: 0.95, depthTest: false })); arrow.renderOrder = 25; scene.add(arrow);
  // 내 표시 (나무 밑에서도 보이게)
  const meMark = new T.Mesh(cone(0.22, 0.36, 4), new T.MeshBasicMaterial({ color: '#ffb400', depthTest: false })); meMark.rotation.x = PI; meMark.renderOrder = 26; scene.add(meMark);
  const meRing = new T.Mesh(new T.RingGeometry(0.42, 0.55, 28), new T.MeshBasicMaterial({ color: '#ffcf3f', transparent: true, opacity: 0.9, depthTest: false })); meRing.rotation.x = -PI / 2; meRing.renderOrder = 24; scene.add(meRing);
  // ── 카메라 ──
  const camS = { tx: 2, ty: 0, tz: 40, D: 120, pitch: 0.95, yaw: 0.35 }, camD = { ...camS };
  function camFit(w, d, pitch) { const vf = cam.fov * PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect); return Math.max((w / 2) / Math.tan(hf / 2), (d * Math.sin(pitch) / 2) / Math.tan(vf / 2) + d * Math.cos(pitch) * 0.25) * 1.04; }
  function updCam(dt, snap) {
    const k = snap ? 1 : 1 - Math.exp(-dt * (S.mode === 'host' ? 2.4 : 3.2));
    for (const key of ['tx', 'ty', 'tz', 'D', 'pitch']) camS[key] = lerp(camS[key], camD[key], k);
    let dy = camD.yaw - camS.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); camS.yaw += dy * k;
    const cp = Math.cos(camS.pitch), sp = Math.sin(camS.pitch);
    cam.position.set(camS.tx + Math.sin(camS.yaw) * cp * camS.D, camS.ty + sp * camS.D, camS.tz + Math.cos(camS.yaw) * cp * camS.D);
    cam.lookAt(camS.tx, camS.ty, camS.tz);
    scene.fog.near = camS.D * 1.1 + 20; scene.fog.far = camS.D * 2.6 + 120;
  }
  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.8 ? 46 : 40; cam.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  // ── 조이스틱 ──
  const stick = $('stick'), knob = stick.querySelector('i'); let sid = null, s0 = [0, 0];
  const cv = $('cv');
  cv.addEventListener('pointerdown', (e) => { audio(); if (sid !== null) return; sid = e.pointerId; s0 = [e.clientX, e.clientY]; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.style.display = 'block'; knob.style.transform = ''; input.on = true; input.jx = input.jy = 0; try { cv.setPointerCapture(e.pointerId); } catch (er) {} $('hint').style.opacity = 0; });
  cv.addEventListener('pointermove', (e) => { if (e.pointerId !== sid) return; let dx = e.clientX - s0[0], dy = e.clientY - s0[1]; const d = Math.hypot(dx, dy), R = 50; if (d > R) { dx *= R / d; dy *= R / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; input.jx = dx / R; input.jy = dy / R; });
  const endStick = (e) => { if (e.pointerId !== sid) return; sid = null; input.on = false; input.jx = input.jy = 0; stick.style.display = 'none'; };
  cv.addEventListener('pointerup', endStick); cv.addEventListener('pointercancel', endStick); cv.addEventListener('lostpointercapture', endStick);
  addEventListener('keydown', (e) => { input.keys[e.key.toLowerCase()] = true; if (e.key === ' ' || e.key === 'Enter') { if (actBtn.classList.contains('on')) { e.preventDefault(); doAction(); } } });
  addEventListener('keyup', (e) => { input.keys[e.key.toLowerCase()] = false; });
  function moveVec() {
    let jx = input.jx, jy = input.jy; const K = input.keys;
    const kx = (K.arrowright || K.d ? 1 : 0) - (K.arrowleft || K.a ? 1 : 0), ky = (K.arrowdown || K.s ? 1 : 0) - (K.arrowup || K.w ? 1 : 0);
    if (kx || ky) { const l = Math.hypot(kx, ky); jx = kx / l * (K.shift ? 0.4 : 1); jy = ky / l * (K.shift ? 0.4 : 1); }
    const m = Math.min(1, Math.hypot(jx, jy)); if (m < 0.12) return [0, 0, 0];
    const y = camS.yaw, rx = Math.cos(y), rz = -Math.sin(y), fx = -Math.sin(y), fz = -Math.cos(y);
    let vx = rx * jx - fx * jy, vz = rz * jx - fz * jy; const l = Math.hypot(vx, vz); return [vx / l, vz / l, m];
  }
  function stepActor(a, vx, vz, dist) {
    const nx = a.x + vx * dist, nz = a.z + vz * dist;
    if (free(nx, nz)) { a.x = nx; a.z = nz; return true; }
    if (free(nx, a.z)) { a.x = nx; return true; }
    if (free(a.x, nz)) { a.z = nz; return true; }
    return false;
  }
  function drivePlayer(dt, maxSp, slow) {
    const [vx, vz, m] = you.lock ? [0, 0, 0] : moveVec();
    const sp = m < 0.55 && slow ? slow : maxSp * Math.min(1, m * 1.25);
    const tvx = vx * sp, tvz = vz * sp, k = 1 - Math.exp(-dt * 14);
    you.vx = lerp(you.vx, tvx, k); you.vz = lerp(you.vz, tvz, k);
    const v = Math.hypot(you.vx, you.vz);
    if (v > 0.05) { const steps = Math.ceil(v * dt / 0.2); for (let i = 0; i < steps; i++) stepActor(you, you.vx / v, you.vz / v, v * dt / steps); if (m > 0.1) turnTo(you, Math.atan2(vx, vz), dt, 14); }
    you.sp = v; return v;
  }
  function aimArrow(a) { arrow.rotation.set(-PI / 2, 0, a + PI); }
  // ═════════ 2. 텃밭 작물 캐기 ═════════
  const CROPS = {
    radish: { n: '무', emo: '🥬', taps: 5, pts: 30, fact: '하얀 뿌리도, 잎(무청)도 다 먹어요' },
    carrot: { n: '당근', emo: '🥕', taps: 4, pts: 25, fact: '우리가 먹는 주황 부분은 뿌리예요' },
    potato: { n: '감자', emo: '🥔', taps: 6, pts: 40, fact: '감자는 뿌리가 아니라 땅속 줄기예요' },
    sweet: { n: '고구마', emo: '🍠', taps: 7, pts: 45, fact: '고구마는 뿌리가 굵어진 덩이뿌리예요' },
  };
  function cropMesh(kind, king) {
    const g = new T.Group(), lv = grp(g), rt = grp(g);
    const L = { radish: '#4fae3f', carrot: '#3f9a3a', potato: '#5bb24a', sweet: '#4d9e3c' }[kind];
    const nl = kind === 'carrot' ? 7 : 5;
    for (let i = 0; i < nl; i++) { const a = (i / nl) * TAU + rnd(-0.2, 0.2); const l = add(kind === 'carrot' ? cyl(0.02, 0.035, 0.5, 5) : sph(0.13, 8), L, 0, 0, 0, lv); const lean = kind === 'carrot' ? 0.45 : 0.75; if (kind === 'carrot') { l.position.set(Math.sin(a) * 0.1, 0.24, Math.cos(a) * 0.1); l.rotation.set(Math.cos(a) * lean, 0, -Math.sin(a) * lean); add(sph(0.06, 6), '#5cbf4a', 0, 0.25, 0, l).scale.set(1.4, 0.6, 1.4); } else { l.scale.set(0.7, 0.28, 1.5); l.position.set(Math.sin(a) * 0.17, 0.16 + (i % 2) * 0.05, Math.cos(a) * 0.17); l.rotation.y = a; l.rotation.x = -0.5; } }
    if (kind === 'radish') { const r = add(sph(0.16, 12), '#f6f4ea', 0, -0.12, 0, rt); r.scale.set(1, 2.3, 1); add(sph(0.12, 10), '#bfe39a', 0, 0.12, 0, rt).scale.set(1, 0.6, 1); }
    if (kind === 'carrot') { const r = add(cone(0.12, 0.62, 10), '#ff8a2a', 0, -0.25, 0, rt); r.rotation.x = PI; }
    if (kind === 'potato') { [[0, 0], [0.16, 0.08], [-0.15, 0.06], [0.04, -0.16], [-0.06, 0.18]].forEach(([x, z], i) => { const p = add(sph(0.1 + (i % 2) * 0.02, 9), '#d8b26a', x, -0.18 - (i % 3) * 0.05, z, rt); p.scale.set(1.1, 0.9, 1); }); }
    if (kind === 'sweet') { [[0, 0, 0.3], [0.15, 0.05, -0.5], [-0.14, -0.05, 0.6]].forEach(([x, z, r]) => { const p = add(sph(0.11, 10), '#b0405e', x, -0.2, z, rt); p.scale.set(1, 1, 2.1); p.rotation.y = r; }); }
    if (king) { lv.scale.setScalar(1.9); rt.scale.setScalar(2.6); }
    rt.position.y = -0.25; rt.visible = false;
    const ring = new T.Mesh(new T.RingGeometry(0.34, 0.44, 24), new T.MeshBasicMaterial({ color: king ? '#c58bff' : '#ffd23f', transparent: true, opacity: 0.95, depthWrite: false })); ring.rotation.x = -PI / 2; ring.position.y = 0.02; ring.renderOrder = 3; g.add(ring); if (king) ring.scale.setScalar(2);
    g.userData = { lv, rt, ring };
    return g;
  }
  // ═════════ 3. 화단 관찰·곤충 잡기 ═════════
  const FLOWERS = {
    sun: { n: '해바라기', fact: '어린 해바라기는 해를 따라 고개를 돌려요' },
    balsam: { n: '봉숭아', fact: '꽃잎을 찧어 손톱을 곱게 물들여요' },
    moss: { n: '채송화', fact: '햇볕이 쨍한 날 활짝 피어요' },
    glory: { n: '나팔꽃', fact: '이른 아침에 피었다가 낮이면 오므라들어요' },
    cock: { n: '맨드라미', fact: '꽃 모양이 닭 볏을 닮았어요' },
  };
  const BUGS = {
    white: { n: '배추흰나비', emo: '🦋', pts: 30, fact: '애벌레가 배추·양배추 잎을 먹고 자라요', w: 30 },
    tiger: { n: '호랑나비', emo: '🦋', pts: 70, fact: '애벌레는 귤나무·산초나무 잎을 먹어요', w: 10 },
    lady: { n: '칠성무당벌레', emo: '🐞', pts: 25, fact: '진딧물을 잡아먹는 고마운 곤충이에요', w: 18 },
    dragon: { n: '고추잠자리', emo: '🪰', pts: 60, fact: '수컷은 다 자라면 몸이 빨갛게 변해요', w: 15 },
    hopper: { n: '방아깨비', emo: '🦗', pts: 45, fact: '뒷다리를 잡으면 방아 찧듯 몸을 끄덕여요', w: 12 },
    bee: { n: '꿀벌', emo: '🐝', pts: 0, fact: '꽃가루를 옮겨 열매 맺게 도와요. 잡지 말아요!', w: 15 },
  };
  function flowerMesh(kind) {
    const g = new T.Group();
    const stem = (h, x = 0, z = 0) => { add(cyl(0.025, 0.03, h, 5), '#3f8f3a', x, h / 2, z, g); };
    const leaf = (x, y, z, r) => { const l = add(sph(0.09, 7), '#4fa83f', x, y, z, g); l.scale.set(1.6, 0.3, 0.7); l.rotation.y = r; };
    if (kind === 'sun') { [[0, 0, 1.35], [0.35, 0.1, 1.1], [-0.3, -0.15, 1.2]].forEach(([x, z, h]) => { stem(h, x, z); leaf(x + 0.1, h * 0.5, z, 0.5); const head = grp(g); head.position.set(x, h, z); head.rotation.x = -0.5; for (let i = 0; i < 12; i++) { const p = add(sph(0.07, 6), '#ffc928', 0, 0, 0, head); const a = i / 12 * TAU; p.position.set(Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0); p.scale.set(1.8, 0.8, 0.4); p.rotation.z = a; } add(cyl(0.14, 0.14, 0.06, 14), '#6b4224', 0, 0, 0.01, head).rotation.x = PI / 2; }); }
    else if (kind === 'balsam') { for (let k = 0; k < 4; k++) { const x = rnd(-0.3, 0.3), z = rnd(-0.25, 0.25), h = rnd(0.45, 0.65); stem(h, x, z); leaf(x, h * 0.6, z, k); for (let i = 0; i < 3; i++) add(sph(0.06, 7), pick(['#ff5c8a', '#ff8fb1', '#e0457b', '#ffffff']), x + rnd(-0.07, 0.07), h * rnd(0.6, 1), z + rnd(-0.07, 0.07), g); } }
    else if (kind === 'moss') { for (let k = 0; k < 9; k++) { const x = rnd(-0.4, 0.4), z = rnd(-0.3, 0.3); add(sph(0.05, 6), '#5bb24a', x, 0.05, z, g).scale.set(1, 0.5, 1); const f = add(cyl(0.07, 0.04, 0.04, 6), pick(['#ff4d6d', '#ffb400', '#ff7ac8', '#ffffff', '#ff8a2a']), x, 0.11, z, g); add(sph(0.022, 5), '#ffe066', x, 0.135, z, g); } }
    else if (kind === 'glory') { add(cyl(0.02, 0.02, 1.3, 5), '#a5703e', 0, 0.65, 0, g); add(cyl(0.02, 0.02, 1.3, 5), '#a5703e', 0.5, 0.65, 0, g); add(cyl(0.015, 0.015, 0.5, 5), '#a5703e', 0.25, 1.25, 0, g).rotation.z = PI / 2; for (let i = 0; i < 9; i++) { const y = 0.2 + i * 0.12, x = (i % 2 ? 0.5 : 0) + rnd(-0.05, 0.05); leaf(x + 0.05, y, 0.03, i); if (i % 2 === 0) { const f = add(cone(0.09, 0.14, 10), pick(['#6a7dff', '#a46bff', '#ff6ab0']), x + 0.08, y + 0.05, 0.08, g); f.rotation.z = -PI / 2.4; } } }
    else if (kind === 'cock') { for (let k = 0; k < 3; k++) { const x = rnd(-0.25, 0.25), z = rnd(-0.2, 0.2), h = rnd(0.5, 0.7); stem(h, x, z); leaf(x, h * 0.5, z, k * 2); const c = add(sph(0.12, 8), pick(['#e5243b', '#ff3d6e', '#c81d4a']), x, h + 0.05, z, g); c.scale.set(1.3, 1, 0.5); } }
    return g;
  }
  function bugMesh(kind) {
    const g = new T.Group(); const wings = [];
    if (kind === 'white' || kind === 'tiger') {
      add(cyl(0.025, 0.02, 0.22, 6), '#2b2b2b', 0, 0, 0, g).rotation.x = PI / 2;
      const col = kind === 'white' ? '#fbfbf2' : '#ffd23f';
      [-1, 1].forEach((sd) => { const w = grp(g); const a = add(new T.CircleGeometry(0.17, 12), new T.MeshBasicMaterial({ color: col, side: T.DoubleSide }), sd * 0.15, 0, 0.04, w); a.rotation.x = -PI / 2; a.scale.set(1, 1.2, 1); const b2 = add(new T.CircleGeometry(0.11, 10), new T.MeshBasicMaterial({ color: col, side: T.DoubleSide }), sd * 0.11, 0.002, -0.12, w); b2.rotation.x = -PI / 2; if (kind === 'tiger') { const s = add(new T.CircleGeometry(0.06, 8), new T.MeshBasicMaterial({ color: '#222', side: T.DoubleSide }), sd * 0.2, 0.004, 0.06, w); s.rotation.x = -PI / 2; } else { const s = add(new T.CircleGeometry(0.03, 8), new T.MeshBasicMaterial({ color: '#333', side: T.DoubleSide }), sd * 0.16, 0.004, 0.05, w); s.rotation.x = -PI / 2; } wings.push([w, sd]); });
      if (kind === 'tiger') g.scale.setScalar(1.25);
    } else if (kind === 'lady') {
      const b = add(sph(0.11, 10), '#e5243b', 0, 0.05, 0, g); b.scale.set(1, 0.6, 1.15); add(sph(0.06, 8), '#1a1a1a', 0, 0.04, 0.12, g);
      [[0, 0.1, 0.02], [-0.06, 0.09, -0.04], [0.06, 0.09, -0.04], [-0.06, 0.08, 0.06], [0.06, 0.08, 0.06], [-0.04, 0.07, -0.09], [0.04, 0.07, -0.09]].forEach(([x, y, z]) => add(sph(0.022, 6), '#1a1a1a', x, y, z, g));
      g.scale.setScalar(1.3);
    } else if (kind === 'dragon') {
      add(cyl(0.025, 0.015, 0.5, 6), '#e5243b', 0, 0, -0.08, g).rotation.x = PI / 2; add(sph(0.05, 8), '#c81d1d', 0, 0, 0.18, g);
      [-1, 1].forEach((sd) => { [0.08, -0.02].forEach((z) => { const w = add(new T.PlaneGeometry(0.34, 0.07), new T.MeshBasicMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.7, side: T.DoubleSide }), sd * 0.18, 0.01, z, g); w.rotation.x = -PI / 2; wings.push([w, sd, true]); }); });
      g.scale.setScalar(1.3);
    } else if (kind === 'hopper') {
      const b = add(cyl(0.04, 0.025, 0.42, 6), '#7cc24a', 0, 0.07, 0, g); b.rotation.x = PI / 2 + 0.25; add(cone(0.045, 0.14, 6), '#7cc24a', 0, 0.13, 0.25, g).rotation.x = PI / 2.4;
      [-1, 1].forEach((sd) => { const l = add(cyl(0.012, 0.012, 0.3, 4), '#6aae3c', sd * 0.06, 0.09, -0.06, g); l.rotation.x = 1.1; });
      g.scale.setScalar(1.3);
    } else if (kind === 'bee') {
      const b = add(sph(0.08, 10), '#ffc928', 0, 0, 0, g); b.scale.set(1, 1, 1.35); add(new T.TorusGeometry(0.075, 0.02, 6, 14), '#2b2b2b', 0, 0, 0.02, g); add(new T.TorusGeometry(0.065, 0.02, 6, 14), '#2b2b2b', 0, 0, -0.06, g);
      [-1, 1].forEach((sd) => { const w = add(new T.CircleGeometry(0.07, 8), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, side: T.DoubleSide }), sd * 0.07, 0.07, 0, g); w.rotation.x = -PI / 2; wings.push([w, sd, true]); });
      g.scale.setScalar(1.5);
    }
    g.scale.multiplyScalar(1.6); g.userData.wings = wings; return g;
  }

  // ═════════════════ OX 퀴즈 ═════════════════
  const QS = new URLSearchParams(location.search);
  const HOST = QS.has('host');
  const NETK = QS.get('net') === 'local' ? 'local' : 'sb';
  const SB_URL = 'https://zilnpsbdvabcwrimsxzg.supabase.co', SB_KEY = 'sb_publishable_-faKEyLohfEvG4oLbFFERA_6X6RXjUY';
  const now = () => performance.now() / 1000;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const S = { mode: 'load', met: new Set() };
  const input = { jx: 0, jy: 0, on: false, keys: {} };
  let you = null;
  if (HOST) document.body.classList.add('host');

  // ── 통신 ──
  // 선생님 폰 → 진행자: '<방>-up' (진행자만 들음). 진행자 → 모두: '<방>-dn'.
  // Supabase 무료 한도(초당 100건)를 넘지 않게 폰은 1초 넘게 한 번, 진행자는 1초에 한 번 모아서 보냄.
  function makeNet(room, listen, onMsg, onStatus) {
    const up = 'ieum-ox-' + room + '-up', dn = 'ieum-ox-' + room + '-dn';
    const rxT = listen === 'up' ? up : dn, txT = listen === 'up' ? dn : up;
    if (NETK === 'local') {
      const rx = new BroadcastChannel(rxT), tx = new BroadcastChannel(txT);
      rx.onmessage = (e) => onMsg(e.data); setTimeout(() => onStatus('ok'), 30);
      return { send(m) { tx.postMessage(m); return Promise.resolve(true); }, close() { rx.close(); tx.close(); } };
    }
    if (!window.supabase) { setTimeout(() => onStatus('err'), 0); return { send() { return Promise.resolve(false); }, close() {} }; }
    const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const ch = sb.channel(rxT, { config: { broadcast: { self: false, ack: false } } });
    ch.on('broadcast', { event: 'm' }, (m) => onMsg(m.payload));
    ch.subscribe((s) => onStatus(s === 'SUBSCRIBED' ? 'ok' : s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' ? 'err' : 'off'));
    let fails = 0;
    return {
      async send(m) {
        try {
          const r = await fetch(SB_URL + '/realtime/v1/api/broadcast', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ topic: txT, event: 'm', payload: m }] }), keepalive: m.t === 'bye' });
          if (!r.ok) throw Error('send ' + r.status);
          if (fails) { fails = 0; onStatus('ok'); } return true;
        } catch (e) { fails++; if (fails === 3) onStatus('senderr'); console.warn(e); return false; }
      },
      close() { try { sb.removeAllChannels(); } catch (e) {} },
    };
  }

  // ── 운동장 O/X 칸 ──
  const CX = 2, CZ = 46, HW = 11, HD = 8.5, LINE = 0.35;
  function zoneOf(x, z) { if (Math.abs(x - CX) > HW || Math.abs(z - CZ) > HD) return null; if (x < CX - LINE) return 'O'; if (x > CX + LINE) return 'X'; return null; }
  const court = grp();
  const courtY = groundY(CX, CZ) + 0.035;
  const halfM = { O: new T.MeshBasicMaterial({ color: '#4d8df0', transparent: true, opacity: 0.2, depthWrite: false }), X: new T.MeshBasicMaterial({ color: '#ff6b6b', transparent: true, opacity: 0.2, depthWrite: false }) };
  ['O', 'X'].forEach((k, i) => { const m = new T.Mesh(new T.PlaneGeometry(HW, HD * 2), halfM[k]); m.rotation.x = -PI / 2; m.position.set(CX + (i ? HW / 2 : -HW / 2), courtY, CZ); m.renderOrder = 1; court.add(m); });
  { const lm = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false });
    const ln = (x, z, w, d) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), lm); m.rotation.x = -PI / 2; m.position.set(x, courtY + 0.004, z); m.renderOrder = 2; court.add(m); };
    ln(CX, CZ - HD, HW * 2 + 0.16, 0.16); ln(CX, CZ + HD, HW * 2 + 0.16, 0.16); ln(CX - HW, CZ, 0.16, HD * 2); ln(CX + HW, CZ, 0.16, HD * 2); ln(CX, CZ, LINE * 2, HD * 2); }
  function groundLetter(ch, col) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.lineWidth = 34; x.strokeStyle = col; x.lineCap = 'round';
    if (ch === 'O') { x.beginPath(); x.arc(128, 128, 86, 0, TAU); x.stroke(); } else { x.beginPath(); x.moveTo(52, 52); x.lineTo(204, 204); x.moveTo(204, 52); x.lineTo(52, 204); x.stroke(); }
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(new T.PlaneGeometry(6.5, 6.5), new T.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0.85, depthWrite: false })); m.rotation.x = -PI / 2; m.renderOrder = 3; return m;
  }
  const letO = groundLetter('O', '#2f6fd6'), letX = groundLetter('X', '#e5484d');
  letO.position.set(CX - HW / 2, courtY + 0.01, CZ); letX.position.set(CX + HW / 2, courtY + 0.01, CZ); court.add(letO, letX);
  let courtFx = { t: 0, ans: null };
  function updCourt(dt, t) {
    const qOn = (HOST ? H.ph : Q.ph) === 'q';
    const base = qOn ? 0.26 + 0.08 * Math.sin(t * 6) : 0.18;
    if (courtFx.t > 0) {
      courtFx.t -= dt; const good = courtFx.ans, bad = good === 'O' ? 'X' : 'O';
      halfM[good].opacity = 0.42 + 0.12 * Math.sin(t * 10); halfM[bad].opacity = 0.06;
      if (courtFx.t <= 0) courtFx.ans = null;
    } else { halfM.O.opacity = halfM.X.opacity = base; }
  }

  // ── 이름표 ──
  const TAGK = HOST ? 0.034 : 0.042;
  function nameTag(text, out) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 96; const x = c.getContext('2d');
    x.font = '900 46px "Gothic A1",system-ui,sans-serif'; const w = Math.min(300, x.measureText(text).width + 44);
    x.fillStyle = out ? 'rgba(120,135,130,.85)' : 'rgba(29,59,54,.86)'; rr(x, 160 - w / 2, 10, w, 70, 34); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 160, 47, 280);
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: tx, depthTest: false, transparent: true, opacity: out ? 0.75 : 1, sizeAttenuation: false })); s.scale.set(TAGK * 3.33, TAGK, 1); s.center.set(0.5, 0); s.renderOrder = 28; scene.add(s); return s;
  }

  // ── 다른 선생님들 ──
  const SHIRTS = ['#ff8fa3', '#7fc8f8', '#9be36b', '#c9a0ff', '#ffb05c', '#ffcf3f', '#5bc0be', '#f28b82'];
  const others = new Map();
  const hashN = (s) => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
  function ensureOther(id, n, c) {
    let o = others.get(id);
    if (o && (o.n !== n || o.c !== c)) { const pk = o.pet ? KLIST.indexOf(o.pet.kind) : -1; dropOther(id); o = ensureOther(id, n, c); setOtherPet(o, pk); return o; }
    if (!o) {
      const a = actor(kidFor(id, c), CX + rnd(-3, 3), CZ + 12);
      o = { id, n, c, a, tag: nameTag(n, false), out: false, tx: a.x, tz: a.z, tf: 0, seen: now(), first: true };
      others.set(id, o);
    }
    return o;
  }
  function kidFor(id, c) { return kid(SHIRTS[c % 8] || SHIRTS[0], hashN(id) % 4, { hat: SHIRTS[c % 8] || SHIRTS[0] }); }
  function setOtherOut(o, out) { if (o.out === out) return; o.out = out; scene.remove(o.tag); o.tag = nameTag((out ? '👻 ' : '') + o.n, out); }
  function setOtherTarget(o, x, z, f) { if (o.first) { o.a.x = x; o.a.z = z; o.a.face = f; o.first = false; } o.tx = x; o.tz = z; o.tf = f; o.seen = now(); }
  function dropOther(id) { const o = others.get(id); if (!o) return; scene.remove(o.a.g, o.a.sh, o.tag); if (o.pet) scene.remove(o.pet.g, o.pet.sh); others.delete(id); }
  function updOthers(dt, t) {
    others.forEach((o) => {
      const a = o.a, d = Math.hypot(o.tx - a.x, o.tz - a.z);
      if (d > 30) { a.x = o.tx; a.z = o.tz; }
      if (walkTo(a, o.tx, o.tz, clamp(d * 1.6, 2, 9), dt, 0.12)) turnTo(a, o.tf, dt, 6);
      animKid(a.g, a.sp, t, dt); place(a);
      o.tag.position.set(a.x, groundY(a.x, a.z) + 2.25, a.z);
      if (o.pet) { follow(o.pet, a, dt, t); animCrit(o.pet, t, dt); }
    });
  }

  // ── 동물 친구 (살금살금 다가가 잡으면 나를 따라다님) ──
  const PIG_FACTS = [
    ['비둘기는 걸을 때 고개를 까딱여요', '머리를 잠깐씩 멈춰 세상을 또렷하게 보려는 거예요'],
    ['비둘기는 먼 곳에서도 집을 찾아와요', '그래서 옛날에는 편지를 나르는 전서구로 썼어요'],
    ['비둘기는 엄마·아빠 모두 젖을 먹여요', '목 안 주머니에서 만든 "비둘기 젖"으로 새끼를 키워요'],
  ];
  const KINDS = {
    pigeon: { n: '비둘기', emo: '🐦', fact: null, sc: 1, r: 1.9, spd: 0.9 },
    dog: { n: '강아지', emo: '🐶', fact: ['강아지가 친구가 됐어요', '강아지는 사람보다 냄새를 1만 배 넘게 잘 맡아요'], sc: 0.85, r: 2.0, spd: 1.4 },
    cat: { n: '고양이', emo: '🐱', fact: ['고양이가 친구가 됐어요', '고양이는 하루에 12~16시간쯤 잠을 자요'], sc: 0.75, r: 1.9, spd: 1.0 },
    rabbit: { n: '토끼', emo: '🐰', fact: ['토끼가 친구가 됐어요', '토끼 앞니는 평생 계속 자라서 풀을 갉아 닳게 해요'], sc: 1.05, r: 1.9, spd: 1.2 },
    pig: { n: '돼지', emo: '🐷', fact: ['돼지가 친구가 됐어요', '돼지는 땀을 거의 못 흘려서 진흙 목욕으로 몸을 식혀요'], sc: 0.95, r: 2.1, spd: 0.8 },
    horse: { n: '조랑말', emo: '🐴', fact: ['조랑말이 친구가 됐어요', '말은 선 채로도 꾸벅꾸벅 잠깐씩 잘 수 있어요'], sc: 1.15, r: 2.5, spd: 1.3 },
  };
  const KLIST = Object.keys(KINDS);
  function pigeonMesh() {
    const g = new T.Group(), b = grp(g);
    const body = add(sph(0.2, 12), '#8f97a6', 0, 0.26, 0, b); body.scale.set(0.9, 0.85, 1.35);
    const neck = add(sph(0.12, 10), '#6d8f88', 0, 0.37, 0.15, b); neck.scale.set(1, 1.15, 1);
    const h = grp(b); h.position.set(0, 0.49, 0.2); add(sph(0.095, 10), '#5f6776', 0, 0, 0, h);
    const bk = add(cone(0.03, 0.1, 6), '#e9c58a', 0, -0.015, 0.11, h); bk.rotation.x = PI / 2;
    [-1, 1].forEach((sd) => { add(sph(0.02, 6), '#ff7a3a', sd * 0.06, 0.025, 0.055, h); add(sph(0.009, 5), '#111', sd * 0.072, 0.028, 0.06, h); });
    const wings = []; [-1, 1].forEach((sd) => { const w = grp(b); w.position.set(sd * 0.15, 0.32, 0); const m = add(sph(0.13, 8), '#7c8494', sd * 0.03, 0, -0.05, w); m.scale.set(0.35, 0.62, 1.35); add(box(0.04, 0.02, 0.12), '#3f4552', sd * 0.04, -0.03, -0.12, w); wings.push([w, sd]); });
    const tail = add(box(0.17, 0.03, 0.22), '#4f5664', 0, 0.23, -0.31, b); tail.rotation.x = 0.35;
    const legs = [-1, 1].map((sd) => add(cyl(0.016, 0.016, 0.13, 5), '#e07a5f', sd * 0.06, 0.065, 0.02, b));
    g.userData = { b, h, wings, legs, tail }; g.scale.setScalar(1.7); return g;
  }
  // 네 발 동물: animal() 과 같은 뼈대(b,h,legs,tail)라 animDog 로 움직임
  function beast(kind) {
    if (kind === 'dog' || kind === 'cat') return animal(kind);
    const g = new T.Group(), b = grp(g), legs = [];
    if (kind === 'rabbit') {
      const C = '#f7f3ee'; const body = add(sph(0.3, 14), C, 0, 0.3, -0.02, b); body.scale.set(0.95, 0.9, 1.15);
      const h = grp(b); h.position.set(0, 0.62, 0.2); add(sph(0.22, 14), C, 0, 0, 0, h);
      [-1, 1].forEach((sd) => { const e = add(sph(0.07, 8), C, sd * 0.08, 0.3, -0.03, h); e.scale.set(0.7, 3.2, 0.5); e.rotation.z = -sd * 0.12; const ein = add(sph(0.045, 8), '#ffb3c1', sd * 0.08, 0.3, 0.0, h); ein.scale.set(0.6, 2.8, 0.3); ein.rotation.z = -sd * 0.12; add(sph(0.035, 8), '#2b1f2a', sd * 0.09, 0.03, 0.18, h); add(sph(0.035, 8), '#ff9aa8', sd * 0.13, -0.05, 0.15, h); });
      add(sph(0.03, 6), '#ff8fa3', 0, -0.03, 0.22, h);
      [[-0.13, 0.15], [0.13, 0.15], [-0.15, -0.14], [0.15, -0.14]].forEach(([x, z]) => legs.push(add(cyl(0.05, 0.05, 0.14, 8), C, x, 0.07, z, b)));
      const tail = add(sph(0.09, 8), '#ffffff', 0, 0.32, -0.36, b);
      g.userData = { b, h, legs, tail, hop: true, ph: Math.random() * 6 }; return g;
    }
    if (kind === 'pig') {
      const C = '#ffb6c1'; const body = add(sph(0.36, 14), C, 0, 0.38, 0, b); body.scale.set(1, 0.9, 1.35);
      const h = grp(b); h.position.set(0, 0.55, 0.42); add(sph(0.26, 14), C, 0, 0, 0, h);
      const sn = add(cyl(0.11, 0.12, 0.1, 14), '#ff9aaa', 0, -0.04, 0.25, h); sn.rotation.x = PI / 2;
      [-1, 1].forEach((sd) => { add(sph(0.022, 6), '#b5546a', sd * 0.04, -0.04, 0.31, h); const e = add(cone(0.08, 0.14, 4), C, sd * 0.15, 0.22, 0, h); e.rotation.z = -sd * 0.5; add(sph(0.035, 8), '#17213f', sd * 0.1, 0.06, 0.2, h); });
      [[-0.18, 0.25], [0.18, 0.25], [-0.18, -0.25], [0.18, -0.25]].forEach(([x, z]) => legs.push(add(cyl(0.07, 0.07, 0.2, 8), C, x, 0.1, z, b)));
      const tail = add(new T.TorusGeometry(0.06, 0.02, 6, 12, PI * 1.6), C, 0, 0.45, -0.48, b);
      g.userData = { b, h, legs, tail, ph: Math.random() * 6 }; return g;
    }
    // 조랑말
    const C = '#b07a4f', D = '#4a2e20';
    const body = add(sph(0.38, 14), C, 0, 0.78, 0, b); body.scale.set(0.85, 0.8, 1.55);
    const nk = add(cyl(0.13, 0.17, 0.55, 10), C, 0, 1.08, 0.48, b); nk.rotation.x = 0.55;
    const h = grp(b); h.position.set(0, 1.35, 0.68); const hd = add(sph(0.18, 12), C, 0, 0, 0.05, h); hd.scale.set(0.85, 0.9, 1.5);
    add(sph(0.12, 10), '#d9b08a', 0, -0.05, 0.27, h).scale.set(1, 0.8, 0.9);
    [-1, 1].forEach((sd) => { add(sph(0.032, 8), '#17213f', sd * 0.12, 0.05, 0.12, h); const e = add(cone(0.05, 0.14, 4), C, sd * 0.08, 0.18, -0.04, h); e.rotation.z = -sd * 0.2; });
    const mane = add(box(0.06, 0.12, 0.5), D, 0, 1.2, 0.4, b); mane.rotation.x = 0.55;
    [[-0.17, 0.38], [0.17, 0.38], [-0.17, -0.38], [0.17, -0.38]].forEach(([x, z]) => { const l = add(cyl(0.065, 0.06, 0.62, 8), C, x, 0.31, z, b); legs.push(l); add(cyl(0.07, 0.07, 0.07, 8), D, 0, -0.3, 0, l); });
    const tail = add(cyl(0.05, 0.08, 0.5, 6), D, 0, 0.72, -0.62, b); tail.rotation.x = -0.5;
    g.userData = { b, h, legs, tail, ph: Math.random() * 6 }; return g;
  }
  function critterMesh(kind) { const g = kind === 'pigeon' ? pigeonMesh() : beast(kind); if (kind !== 'pigeon') g.scale.multiplyScalar(KINDS[kind].sc * KS); return g; }
  const FIELD = [-24, 26, 27, 66];
  const critters = [];
  // 자리: 운동장(비둘기) / 둘레(다른 동물)
  const HOMES = { pigeon: [FIELD], dog: [[-22, 22, -6, 36], [18, 22, 28, 40]], cat: [[-26, 9, -5, 19], [-24, 50, -12, 64]], rabbit: [[4, 62, 26, 70], [-24, 36, -14, 50]], pig: [[16, 50, 28, 64], [-12, 58, 0, 66]], horse: [[18, 30, 28, 48]] };
  function spotIn(rect, awayX, awayZ) {
    for (let k = 0; k < 30; k++) { const x = rnd(rect[0], rect[2]), z = rnd(rect[1], rect[3]); if (!free(x, z) || inBed(x, z, 0.6, 0.6)) continue; if (Math.abs(x - CX) < HW && Math.abs(z - CZ) < HD && k < 25) continue; if (awayX !== undefined && Math.hypot(x - awayX, z - awayZ) < 9) continue; return [x, z]; }
    return [CX - 16, CZ + 10];
  }
  function makeCritters() {
    const plan = { pigeon: 7, dog: 3, cat: 3, rabbit: 4, pig: 3, horse: 2 };
    for (const kind in plan) for (let i = 0; i < plan[kind]; i++) {
      const home = HOMES[kind][i % HOMES[kind].length], g = critterMesh(kind); scene.add(g); const [x, z] = spotIn(home);
      critters.push({ kind, home, g, x, z, y: 0, st: 'walk', tx: x, tz: z, wait: rnd(0, 3), face: rnd(0, TAU), ph: rnd(0, 6), peck: 0, sp: 0, sh: blob(kind === 'horse' ? 1.3 : kind === 'pigeon' ? 0.55 : 0.85), fl: null });
    }
  }
  function critFly(p, fromX, fromZ) {
    if (p.kind !== 'pigeon') { // 땅 동물: 반대쪽으로 우다다 도망
      const a = Math.atan2(p.x - fromX, p.z - fromZ); let tx = p.x + Math.sin(a) * 7, tz = p.z + Math.cos(a) * 7;
      if (!free(tx, tz)) { const s = spotIn(p.home, fromX, fromZ); tx = s[0]; tz = s[1]; }
      p.st = 'flee'; p.tx = tx; p.tz = tz; p.ft = 2.5; return;
    }
    const [x1, z1] = spotIn(FIELD, fromX, fromZ); p.st = 'fly'; p.fl = { x0: p.x, z0: p.z, x1, z1, k: 0, dur: Math.hypot(x1 - p.x, z1 - p.z) / 9 + 0.8 };
    p.face = Math.atan2(x1 - p.x, z1 - p.z);
  }
  function peopleNear(x, z, r, fast) {
    if (you && Math.hypot(you.x - x, you.z - z) < r && (!fast || you.sp > 3.1)) return you;
    for (const o of others.values()) if (Math.hypot(o.a.x - x, o.a.z - z) < r && (!fast || o.a.sp > 3.4)) return o.a;
    return null;
  }
  function turnF(p, ang, dt, k = 6) { let da = ang - p.face; da = Math.atan2(Math.sin(da), Math.cos(da)); p.face += da * Math.min(1, dt * k); }
  // 따라오기 (내 동물·다른 사람 동물 공통)
  function follow(p, ow, dt, t) {
    const bx = ow.x - Math.sin(ow.face) * 1.7 + Math.cos(ow.face) * 0.7, bz = ow.z - Math.cos(ow.face) * 1.7 - Math.sin(ow.face) * 0.7;
    const dx = bx - p.x, dz = bz - p.z, d = Math.hypot(dx, dz);
    if (d > 28) { p.x = bx; p.z = bz; }
    if (d > 0.35) { const s = Math.min(9, d * 1.8) * dt; p.x += dx / d * Math.min(s, d); p.z += dz / d * Math.min(s, d); p.sp = Math.min(9, d * 1.8); turnF(p, Math.atan2(dx, dz), dt, 8); }
    else { p.sp = lerp(p.sp, 0, Math.min(1, dt * 6)); turnF(p, Math.atan2(ow.x - p.x, ow.z - p.z), dt, 3); }
  }
  function animCrit(p, t, dt) {
    const u = p.g.userData, gy = groundY(p.x, p.z);
    if (p.kind === 'pigeon') {
      const flying = p.st === 'fly' || (p.st === 'pet' && p.sp > 3.2);
      u.wings.forEach(([w, sd]) => (w.rotation.z = flying ? sd * (0.3 + Math.sin(t * 34 + p.ph) * 0.9) : 0));
      if (p.st !== 'fly') p.y = gy + (p.st === 'pet' ? clamp((p.sp - 2.5) * 0.35, 0, 1.2) : 0);
      const walking = p.sp > 0.1 && p.sp < 3.2;
      u.h.position.z = 0.2 + (walking ? Math.max(0, Math.sin(t * 14 + p.ph)) * 0.06 : 0);
      u.h.position.y = 0.49 - (p.peck > 0 ? Math.max(0, Math.sin(t * 9 + p.ph)) * 0.2 : 0);
    } else {
      animDog(p.g, p.sp, t, dt);
      p.y = gy + (u.hop ? Math.abs(Math.sin(t * 9 + p.ph)) * Math.min(1, p.sp / 1.5) * 0.35 : 0);
      if (p.kind === 'cat' && p.sp < 0.1) u.h.rotation.x = 0.15 + Math.sin(t * 1.2 + p.ph) * 0.08;
    }
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.y = p.face;
    const lift = p.y - gy; p.sh.position.set(p.x, gy + 0.035, p.z); p.sh.visible = lift < 3; p.sh.scale.setScalar((p.kind === 'horse' ? 1.3 : p.kind === 'pigeon' ? 0.55 : 0.85) * clamp(1 - lift / 5, 0.3, 1));
  }
  function updCritters(dt, t) {
    critters.forEach((p) => {
      const K = KINDS[p.kind];
      if (p.st === 'walk') {
        const scare = peopleNear(p.x, p.z, 3.3, true) || peopleNear(p.x, p.z, 0.9, false);
        if (scare) { critFly(p, scare.x, scare.z); if (scare === you) { SFX.whoosh(); float(p.kind === 'pigeon' ? '푸드덕!' : '우다다!', p.x, 1.4, p.z, 's'); } }
        else {
          p.wait -= dt;
          if (p.wait <= 0) { if (Math.random() < 0.45) p.peck = rnd(1, 2.4); else { for (let k = 0; k < 6; k++) { const x = p.x + rnd(-3, 3), z = p.z + rnd(-3, 3), H0 = p.home; if (free(x, z) && !inBed(x, z, 0.6, 0.6) && x > H0[0] - 2 && x < H0[2] + 2 && z > H0[1] - 2 && z < H0[3] + 2) { p.tx = x; p.tz = z; break; } } } p.wait = rnd(1.5, 4); }
          const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
          if (d > 0.1 && p.peck <= 0) { const s = Math.min(K.spd * dt, d); p.x += dx / d * s; p.z += dz / d * s; p.sp = K.spd; turnF(p, Math.atan2(dx, dz), dt); } else p.sp = lerp(p.sp, 0, Math.min(1, dt * 6));
          p.peck -= dt;
        }
      } else if (p.st === 'flee') {
        p.ft -= dt; const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
        if (d > 0.2 && p.ft > 0) { const s = Math.min(6.5 * dt, d), nx = p.x + dx / d * s, nz = p.z + dz / d * s; if (free(nx, nz)) { p.x = nx; p.z = nz; } else p.ft = 0; p.sp = 6.5; turnF(p, Math.atan2(dx, dz), dt, 10); }
        else { p.st = 'walk'; p.tx = p.x; p.tz = p.z; p.wait = rnd(0.5, 2); }
      } else if (p.st === 'fly') {
        const f = p.fl; f.k += dt / f.dur; const k = Math.min(1, f.k);
        p.x = lerp(f.x0, f.x1, k); p.z = lerp(f.z0, f.z1, k); p.y = lerp(groundY(f.x0, f.z0), groundY(f.x1, f.z1), k) + Math.sin(k * PI) * (3 + f.dur);
        if (k >= 1) { p.st = 'walk'; p.tx = p.x; p.tz = p.z; p.wait = rnd(0.5, 2); }
      } else if (p.st === 'pet') { if (you) follow(p, you, dt, t); }
      animCrit(p, t, dt);
    });
  }
  function nearCritter() { let best = null, bd = 9; critters.forEach((p) => { if (p.st !== 'walk') return; const d = Math.hypot(p.x - you.x, p.z - you.z); if (d < KINDS[p.kind].r && d < bd) { bd = d; best = p; } }); return best; }
  let pigN = 0, myPet = null; const petKinds = new Set();
  function grabCritter(p) {
    if (you.sp > 2.6) { critFly(p, you.x, you.z); SFX.whoosh(); float('앗! 살금살금 다가가요', p.x, 1.6, p.z, 's', 1.2); return; }
    const K = KINDS[p.kind];
    if (myPet && myPet !== p) { myPet.st = 'walk'; myPet.tx = myPet.x; myPet.tz = myPet.z; myPet.wait = rnd(1, 3); float('또 만나~', myPet.x, 1.4, myPet.z, 'g s', 0.9); }
    myPet = p; p.st = 'pet'; const first = !petKinds.has(p.kind); petKinds.add(p.kind); ME.k.pig = petKinds.size; S.met.add(K.n);
    const pts = 40 + (first ? 30 : 0); addScore(pts, p.x, p.z, `${K.n} 친구 +${pts}`); SFX.great(); vib(25); burst(p.x, 1, p.z, ['#ffd23f', '#ff8fa3', '#ffffff'], 10, 1.6, 2.4, 0.7);
    const f = p.kind === 'pigeon' ? PIG_FACTS[pigN++ % PIG_FACTS.length] : K.fact; toast(K.emo, f[0], f[1], 2.8);
    ME.pk = KLIST.indexOf(p.kind); ME.dirty = true;
  }
  // 다른 사람이 데리고 다니는 동물
  function setOtherPet(o, pk) {
    const kind = KLIST[pk] || null;
    if ((o.pet && o.pet.kind) === kind) return;
    if (o.pet) { scene.remove(o.pet.g, o.pet.sh); o.pet = null; }
    if (!kind) return;
    const g = critterMesh(kind); scene.add(g);
    o.pet = { kind, g, x: o.a.x - 1.5, z: o.a.z + 1, y: 0, face: 0, sp: 0, ph: rnd(0, 6), peck: 0, st: 'pet', sh: blob(kind === 'horse' ? 1.3 : kind === 'pigeon' ? 0.55 : 0.85) };
  }

  // ── 화단 곤충 ──
  const FZ = [-26.5, 8.6, -4.5, 18.2];
  const Bugs = {
    fl: [], bugs: [], spawnT: 0, swing: -1, checked: false, sp: new Set(),
    build() {
      const kinds = ['sun', 'balsam', 'moss', 'glory', 'cock'];
      const pts = [[-24.5, 14.6], [-22, 15.4], [-19.4, 14.8], [-16.8, 15.5], [-14.2, 14.9], [-11.6, 15.5], [-9, 14.9], [-6.6, 15.4], [-23.2, 11.4], [-19.8, 11.9], [-15.6, 11.6], [-11.8, 12], [-8.2, 11.6]];
      pts.forEach(([x, z], i) => { const kind = kinds[i % 5]; const g = flowerMesh(kind); g.position.set(x, groundY(x, z), z); g.rotation.y = rnd(-0.4, 0.4); scene.add(g); this.fl.push({ x, z, kind, g }); });
      this.net = grp(); add(cyl(0.025, 0.025, 1.1, 6), '#c98b52', 0, 0.55, 0, this.net); const rim = add(new T.TorusGeometry(0.24, 0.025, 6, 20), '#ffffff', 0, 1.18, 0, this.net); rim.rotation.y = PI / 2;
      const bag = add(cone(0.24, 0.42, 12, true), new T.MeshLambertMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.7, side: T.DoubleSide }), 0, 1.18, 0, this.net); bag.rotation.z = PI / 2; bag.position.x = -0.2;
      this.net.visible = false;
      for (let i = 0; i < 6; i++) this.spawn(i === 0 ? 'lady' : i === 1 ? 'white' : i === 2 ? 'dragon' : null);
    },
    topOf(f) { return { sun: 1.3, balsam: 0.62, moss: 0.14, glory: 1.0, cock: 0.75 }[f.kind]; },
    spawn(kind) {
      if (!kind) { const tot = Object.values(BUGS).reduce((s, b) => s + b.w, 0); let r = Math.random() * tot; for (const k in BUGS) { r -= BUGS[k].w; if (r <= 0) { kind = k; break; } } }
      const g = bugMesh(kind); scene.add(g); const f = pick(this.fl), Z = FZ;
      const b = { kind, g, x: f.x + rnd(-1.5, 1.5), z: f.z + rnd(-1, 1.5), y: 1.2, tx: f.x, tz: f.z, ty: 1, t: rnd(0, 5), state: 'free', wait: rnd(0, 2), flee: 0, ph: rnd(0, 6), sh: blob(kind === 'lady' ? 0.3 : 0.45), hx: 0, hz: 1, hx0: 0, hz0: 0 };
      if (kind === 'lady') { b.on = f; b.x = f.x + rnd(-0.2, 0.2); b.z = f.z + rnd(-0.2, 0.2); b.y = groundY(f.x, f.z) + this.topOf(f); }
      if (kind === 'hopper') { b.x = rnd(Z[0] + 1.5, Z[2] - 1.5); b.z = rnd(15.8, 17.8); b.y = groundY(b.x, b.z); }
      if (kind === 'white' || kind === 'tiger' || kind === 'bee' || kind === 'dragon') { b.x = f.x + rnd(-6, 6); b.z = f.z + rnd(2, 5); b.y = rnd(1.3, 2.4); }
      b.x = clamp(b.x, Z[0] + 0.5, Z[2] - 0.5); b.z = clamp(b.z, Z[1] + 0.5, Z[3] - 0.3);
      this.bugs.push(b);
    },
    near() { return !!you && you.x > FZ[0] - 2 && you.x < FZ[2] + 2 && you.z > FZ[1] - 1 && you.z < FZ[3] + 3; },
    closeBug() { return you && this.bugs.some((b) => b.state === 'free' && b.kind !== 'bee' && Math.hypot(b.x - you.x, b.z - you.z) < 1.9); },
    update(dt, t) {
      const Z = FZ, runFast = !!you && you.sp > 3.2;
      this.fl.forEach((f) => { f.g.rotation.z = Math.sin(t * 1.6 + f.x) * 0.03; });
      this.spawnT -= dt; if (this.spawnT <= 0 && this.bugs.filter((b) => b.state !== 'gone').length < 7) { this.spawn(); this.spawnT = rnd(1.6, 3); }
      this.bugs = this.bugs.filter((b) => {
        b.t += dt; const g = b.g, dP = you ? Math.hypot(b.x - you.x, b.z - you.z) : 99;
        g.userData.wings.forEach(([w, sd, rigid]) => { if (rigid) w.rotation.z = Math.sin(t * 60 + b.ph) * 0.4 * sd; else w.rotation.z = Math.sin(t * (b.kind === 'tiger' ? 14 : 18) + b.ph) * 0.9 * sd; });
        if (b.state === 'caught') { b.ct += dt; const tip = this.netTip(); b.x = tip.x; b.y = tip.y; b.z = tip.z; if (b.ct > 0.7) { b.state = 'gone'; b.ty = b.y + 6; b.tx = b.x + rnd(-4, 4); b.tz = b.z - 6; float('안녕~', b.x, b.y + 0.4, b.z, 'g s', 0.8); } }
        else if (b.state === 'gone') { b.x = lerp(b.x, b.tx, dt * 1.2); b.z = lerp(b.z, b.tz, dt * 1.2); b.y += dt * 2.4; if (b.y > 9) { scene.remove(g); scene.remove(b.sh); return false; } }
        else {
          const scared = (runFast && dP < (b.kind === 'dragon' ? 3.6 : b.kind === 'tiger' ? 3 : 2.4)) || (this.swing > 0 && dP < 2 && b.kind !== 'lady');
          if (scared && b.kind !== 'lady' && b.flee <= 0) { b.flee = 0.9; const l = dP || 1; b.fx = (b.x - you.x) / l; b.fz = (b.z - you.z) / l; if (b.kind === 'hopper') { b.hop = 0; b.hx = b.x + b.fx * 2.2; b.hz = b.z + b.fz * 2.2; b.hx0 = b.x; b.hz0 = b.z; } }
          if (b.kind === 'lady') { b.wait -= dt; if (b.wait < -8) { b.on = pick(this.fl); b.wait = rnd(0, 2); } const f = b.on; b.x = lerp(b.x, f.x + Math.sin(b.t * 0.7) * 0.15, dt * 2); b.z = lerp(b.z, f.z + Math.cos(b.t * 0.6) * 0.15, dt * 2); b.y = lerp(b.y, groundY(f.x, f.z) + this.topOf(f) + 0.02, dt * 3); g.rotation.y = b.t; }
          else if (b.kind === 'hopper') {
            if (b.flee > 0 || b.hop !== undefined) { b.hop = (b.hop || 0) + dt / 0.45; const k = Math.min(1, b.hop); b.x = lerp(b.hx0, b.hx, k); b.z = lerp(b.hz0, b.hz, k); b.y = groundY(b.x, b.z) + Math.sin(k * PI) * 0.8; if (k >= 1) { b.hop = undefined; b.flee = 0; } }
            else { b.wait -= dt; if (b.wait <= 0) { b.wait = rnd(1.8, 3.4); b.hop = 0; b.hx0 = b.x; b.hz0 = b.z; const a = rnd(0, TAU); b.hx = clamp(b.x + Math.cos(a) * 1.3, Z[0] + 1, Z[2] - 1); b.hz = clamp(b.z + Math.sin(a) * 1.3, Z[1] + 2, Z[3] - 0.5); } b.y = groundY(b.x, b.z); }
            g.rotation.y = Math.atan2(b.hx - b.hx0 || 1, b.hz - b.hz0 || 0);
          } else {
            b.flee -= dt; b.wait -= dt;
            if (b.wait <= 0) { b.wait = b.kind === 'dragon' ? rnd(1.6, 3) : rnd(1.5, 3.5); const f = pick(this.fl); b.tx = f.x + rnd(-1.2, 1.2); b.tz = f.z + rnd(-0.6, 2.6); b.ty = groundY(f.x, f.z) + (b.kind === 'dragon' ? rnd(1.1, 1.9) : this.topOf(f) + rnd(0.2, 0.9)); }
            let sp = { white: 1.3, tiger: 2.1, dragon: 6, bee: 2.2 }[b.kind];
            let tx = b.tx, tz = b.tz; if (b.flee > 0) { tx = b.x + b.fx * 4; tz = b.z + b.fz * 4; sp *= b.kind === 'dragon' ? 1.3 : 2.2; b.ty = 2.6; }
            const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz);
            if (d > 0.1) { const s = Math.min(sp * dt, d); b.x += dx / d * s; b.z += dz / d * s; g.rotation.y = Math.atan2(dx, dz); }
            const wob = b.kind === 'dragon' ? 0.05 : 0.25; b.y = lerp(b.y, b.ty, dt * 2) + Math.sin(b.t * 7 + b.ph) * wob * dt * 6;
            b.x = clamp(b.x, Z[0] - 1, Z[2] + 1); b.z = clamp(b.z, Z[1], Z[3] + 1);
          }
        }
        g.position.set(b.x, b.y, b.z); b.sh.position.set(b.x, groundY(b.x, b.z) + 0.035, b.z); b.sh.visible = b.state !== 'gone' && b.y < 4;
        return true;
      });
      if (!you) return;
      const u = you.g.userData, showNet = this.near() || this.swing >= 0;
      this.net.visible = showNet;
      if (this.swing >= 0) { this.swing += dt / 0.36; const k = this.swing; u.pose = true; u.armR.rotation.x = -2.6 + k * 3.2; u.armR.rotation.z = -0.4; if (k > 0.35 && !this.checked) { this.checked = true; this.tryCatch(); } if (k >= 1) { this.swing = -1; u.pose = false; } }
      if (showNet) { const hand = new T.Vector3(); you.g.updateMatrixWorld(true); u.armR.children[1].getWorldPosition(hand); this.net.position.copy(hand); this.net.position.y -= 0.6; this.net.rotation.set(0, you.face, 0); this.net.rotateX(this.swing >= 0 ? -0.4 + this.swing * 2.2 : 0.35); }
    },
    netTip() { const v = new T.Vector3(0, 1.18, 0); this.net.localToWorld(v); return v; },
    swingNet() { if (this.swing >= 0) return; this.swing = 0; this.checked = false; SFX.swish(); },
    tryCatch() {
      const fx = Math.sin(you.face), fz = Math.cos(you.face); let best = null, bd = 9;
      this.bugs.forEach((b) => { if (b.state !== 'free') return; const dx = b.x - you.x, dz = b.z - you.z, d = Math.hypot(dx, dz); if (d > 1.9 || b.y > 2.8) return; const dot = d < 0.6 ? 1 : (dx * fx + dz * fz) / d; if (dot < 0.15) return; if (d < bd) { bd = d; best = b; } });
      if (!best) { float('휙~', you.x, 1.8, you.z, 's'); return; }
      const info = BUGS[best.kind];
      if (best.kind === 'bee') { best.flee = 1.4; best.fx = fx; best.fz = fz; SFX.bad(); vib(70); flash(0.3, '#ffe08a'); addScore(-10, you.x, you.z, '앗 따끔! -10', 'r'); toast('🐝', '꿀벌은 놓아줘요', info.fact, 2.4); S.met.add('꿀벌'); return; }
      best.state = 'caught'; best.ct = 0; ME.k.bug++;
      const first = !this.sp.has(best.kind); this.sp.add(best.kind); S.met.add(info.n);
      const pts = info.pts + (first ? 30 : 0); addScore(pts, best.x, best.z, `${info.n} +${pts}`); SFX.great(); vib(20);
      if (first) toast(info.emo, info.n, info.fact, 2.4);
    },
  };

  // ── 텃밭 관찰 ──
  const Crops = {
    spots: [], sp: new Set(), mag: null,
    build() {
      const kinds = ['radish', 'carrot', 'potato', 'sweet'];
      BEDS.forEach(([bx, bz], bi) => [-2.05, -0.7, 0.7, 2.05].forEach((k, j) => {
        const x = bx + BU[0] * k, z = bz + BU[1] * k, kind = kinds[(bi + j) % 4], g = cropMesh(kind); g.position.set(x, 0.45, z); g.rotation.y = rnd(0, TAU); scene.add(g);
        g.userData.lv.scale.setScalar(0.9); this.spots.push({ x, z, kind, g, look: 0, seen: false });
      }));
      this.mag = label('🔍', '관찰 중', '#fff6c9'); this.mag.visible = false; this.mag.scale.set(3, 1.25, 1);
    },
    update(dt, t) {
      let watching = null;
      this.spots.forEach((s) => {
        const u = s.g.userData; u.ring.visible = !s.seen; if (!s.seen) u.ring.material.opacity = 0.55 + 0.35 * Math.sin(t * 5 + s.x);
        if (!you) return;
        const d = Math.hypot(s.x - you.x, s.z - you.z);
        if (!s.seen && d < 1.9 && you.sp < 0.6) { s.look += dt; if (!watching || s.look > watching.look) watching = s; } else s.look = Math.max(0, s.look - dt * 2);
        if (!s.seen && s.look > 1.0) this.observe(s);
      });
      if (watching && !watching.seen) { this.mag.visible = true; this.mag.position.set(watching.x, 1.5, watching.z); } else this.mag.visible = false;
    },
    observe(s) {
      s.seen = true; const info = CROPS[s.kind], first = !this.sp.has(s.kind); this.sp.add(s.kind); S.met.add(info.n); ME.k.crop++;
      const pts = first ? 50 : 15; addScore(pts, s.x, s.z, `${info.n} 관찰 +${pts}`, 'g'); SFX.good(); burst(s.x, 1, s.z, ['#9be36b', '#ffd23f', '#ffffff'], 8, 1.4, 2, 0.7);
      if (first) toast(info.emo, info.n, info.fact, 2.6);
      const u = s.g.userData; u.rt.visible = true; u.rt.position.y = 0.05; setTimeout(() => { u.rt.visible = false; u.rt.position.y = -0.25; }, 1600);
    },
  };

  // ── 장소 팻말 ──
  const signs = [];
  function makeSigns() {
    [[-15.5, 19.5, '🦋', '곤충 채집'], [9.6, 71, '🥕', '텃밭 관찰'], [CX - 17, CZ - 10, '🐾', '동물 친구'], [CX, CZ - HD - 1.2, '⭕', 'OX 운동장']].forEach(([x, z, e, tx]) => { const s = label(e, tx); s.position.set(x, 3.3, z); s.base = 3.3; signs.push(s); });
  }

  // ── 문제 기본값 ──
  const DEF_QS = [
    '감자는 뿌리가 아니라 땅속 줄기다 | O | 감자는 줄기가 굵어진 덩이줄기예요',
    '고구마도 감자처럼 줄기가 굵어진 것이다 | X | 고구마는 뿌리가 굵어진 덩이뿌리예요',
    '칠성무당벌레는 진딧물을 잡아먹는다 | O | 그래서 텃밭에 고마운 곤충이에요',
    '거미는 곤충이다 | X | 곤충은 다리가 6개, 거미는 8개예요',
    '비둘기는 걸을 때 고개를 앞뒤로 까딱인다 | O | 머리를 잠깐씩 멈춰 또렷하게 보려는 거예요',
    '나팔꽃은 저녁에 피었다가 아침에 진다 | X | 나팔꽃은 이른 아침에 피어요',
    '방아깨비는 수컷이 암컷보다 훨씬 크다 | X | 암컷이 수컷보다 훨씬 커요',
    '배추흰나비 애벌레는 배추·양배추 잎을 먹고 자란다 | O',
    '꿀벌은 꽃가루를 옮겨 열매가 맺히도록 돕는다 | O',
    '초등학교 수업일수는 1년에 190일 이상이다 | O | 초·중등교육법 시행령에 정해져 있어요',
    '초등학교 1·2학년에는 과학 교과가 따로 있다 | X | 1·2학년은 바른·슬기·즐거운 생활로 배워요',
    '해바라기 꽃은 다 자란 뒤에도 하루 종일 해를 따라 돈다 | X | 해를 따라 도는 건 어릴 때뿐, 다 피면 대부분 동쪽을 봐요',
  ].join('\n');
  function parseQs(text) {
    const out = [], bad = [];
    text.split('\n').forEach((line, i) => {
      const s = line.trim(); if (!s) return;
      const p = s.split('|').map((v) => v.trim());
      const a = (p[1] || '').toUpperCase().replace('○', 'O').replace('×', 'X').replace('⭕', 'O').replace('❌', 'X');
      if (!p[0] || (a !== 'O' && a !== 'X')) { bad.push(i + 1); return; }
      out.push({ q: p[0].slice(0, 120), a, e: (p[2] || '').slice(0, 120) });
    });
    return { out, bad };
  }

  // ── 문제 진행 상태(폰·진행자 공통 보기) ──
  const Q = { ph: 'lobby', qid: 0, qn: 0, text: '', end: 0, ans: null, exp: '', lockAt: 0, revSeen: -1, endSeen: false, lockSent: -1 };
  const ME = { pk: -1, id: '', n: '', c: 0, alive: true, score: 0, k: { bug: 0, pig: 0, crop: 0 }, known: false };
  function addScore(v, x, z, txt, cls = 'y') { ME.score = Math.max(0, ME.score + v); ME.dirty = true; if (txt) float(txt, x, 2, z, cls); updChips(); }
  function updChips() { $('kBug').textContent = ME.k.bug; $('kPig').textContent = ME.k.pig; $('kCrop').textContent = ME.k.crop; $('kScore').textContent = ME.score.toLocaleString('ko-KR') + '점'; }

  // ═════════ 선생님 폰 ═════════
  let net = null, room = '', sendT = 0, lastSent = { x: 0, z: 0, t: -99 }, netOk = false, lastDn = 0, nPlayers = 1, nAlive = 1;
  const actBtn = $('act');
  function setAct(html, hot) { if (!html) { actBtn.classList.remove('on', 'hot'); return; } if (actBtn.dataset.h !== html) { actBtn.innerHTML = html; actBtn.dataset.h = html; } actBtn.classList.add('on'); actBtn.classList.toggle('hot', !!hot); }
  actBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); audio(); doAction(); actBtn.classList.add('hit'); setTimeout(() => actBtn.classList.remove('hit'), 90); });
  function doAction() {
    if (!you || you.lock || S.mode !== 'play') return;
    const p = nearCritter();
    if (p && (!Bugs.closeBug() || Math.hypot(p.x - you.x, p.z - you.z) < 1.2)) { grabCritter(p); return; }
    if (Bugs.near()) Bugs.swingNet();
  }
  function myMsg(t, extra) { return Object.assign({ t, i: ME.id, n: ME.n, c: ME.c, x: Math.round(you.x * 10) / 10, z: Math.round(you.z * 10) / 10, f: Math.round(you.face * 100) / 100, s: ME.score, k: [ME.k.bug, ME.k.pig, ME.k.crop], pk: ME.pk }, extra || {}); }
  function sendMe(t = 'p', extra) { if (!net || !you) return; net.send(myMsg(t, extra)); lastSent = { x: you.x, z: you.z, t: now() }; ME.dirty = false; }
  function onDown(d) {
    if (!d || d.t !== 's') return;
    lastDn = now(); if (!netOk) { netOk = true; }
    nPlayers = 0; nAlive = 0; const seen = new Set();
    (d.P || []).forEach((p) => {
      const [id, n, c, x, z, f, al] = p; nPlayers++; if (al) nAlive++;
      if (id === ME.id) { ME.known = true; if (ME.alive !== !!al) { ME.alive = !!al; updMe(); } return; }
      seen.add(id); const o = ensureOther(id, n, c); setOtherOut(o, !al); setOtherTarget(o, x, z, f); setOtherPet(o, p[8] ?? -1);
    });
    others.forEach((o, id) => { if (!seen.has(id)) dropOther(id); });
    $('aliveTag').textContent = `방 ${room} · 살아남은 선생님 ${nAlive}/${nPlayers}`;
    // 단계
    if (d.ph === 'q') {
      if (d.qid !== Q.qid) { Q.qid = d.qid; Q.qn = d.qn; Q.text = d.q; Q.end = now() + d.left; Q.ph = 'q'; showQuestion(); }
      else if (Q.ph === 'q' && Math.abs(now() + d.left - Q.end) > 1.5) Q.end = now() + d.left;
    } else if (d.ph === 'lock') { if (Q.ph === 'q' && d.qid === Q.qid && Q.lockSent !== Q.qid) lockNow(); }
    else if (d.ph === 'rev') { if (Q.revSeen !== d.qid) { Q.revSeen = d.qid; Q.qid = d.qid; Q.ph = 'rev'; showReveal(d); } }
    else if (d.ph === 'end') { if (!Q.endSeen) { Q.endSeen = true; Q.ph = 'end'; showEnd(d); } }
    else if (d.ph === 'lobby') { if (Q.ph !== 'lobby') { Q.ph = 'lobby'; Q.endSeen = false; hideQ(); $('final').classList.remove('on'); if (S.mode === 'final') S.mode = 'play'; } }
    if (d.ph !== 'q' && d.ph !== 'lock' && you && you.lock && now() - Q.lockAt > 1) { you.lock = false; }
  }
  function updMe() {
    const el = $('me'); el.classList.toggle('out', !ME.alive);
    el.textContent = ME.alive ? '살아 있어요' : '탈락 · 구경 중 👻';
  }
  function showQuestion() {
    $('qNum').textContent = `${Q.qn}번 문제`; $('qText').textContent = Q.text; $('qbox').classList.add('on'); $('rev').classList.remove('on');
    SFX.stamp(); vib([30, 40, 30]); if (ME.alive) big('문제!', 0.9);
  }
  function hideQ() { $('qbox').classList.remove('on'); $('zone').classList.remove('on'); arrow.visible = false; }
  function lockNow() {
    Q.lockSent = Q.qid; Q.lockAt = now(); Q.ph = 'lock';
    if (ME.alive) { you.lock = true; you.vx = you.vz = 0; big('그대로 멈춰요!', 1.2); SFX.thud(); vib(60); }
    const zn = zoneOf(you.x, you.z), q = Q.qid;
    setTimeout(() => sendMe('fin', { q, zn }), Math.random() * 500);
    $('qTime').textContent = '0';
  }
  function showReveal(d) {
    hideQ(); courtFx = { t: 4.5, ans: d.ans };
    const iWasOut = (d.out || []).includes(ME.id);
    $('revAns').innerHTML = `정답은 <b class="${d.ans === 'O' ? 'o' : 'x'}">${d.ans}</b>`;
    if (d.all) { $('revH').textContent = '모두 틀렸어요!'; $('revP').textContent = (d.e ? d.e + ' · ' : '') + '이번 문제는 없던 걸로 하고 다 같이 살아요'; SFX.good(); }
    else if (iWasOut) { $('revH').textContent = '아쉽게 탈락 👻'; $('revP').textContent = (d.e ? d.e + ' · ' : '') + '계속 둘러보며 놀 수 있어요'; SFX.bad(); vib(120); ME.alive = false; updMe(); }
    else if (ME.alive) { $('revH').textContent = '살았어요! 🎉'; $('revP').textContent = d.e || `${d.left}명이 살아남았어요`; SFX.great(); burst(you.x, 1.5, you.z, ['#ffd23f', '#9be36b', '#ff8fa3', '#7fc8f8'], 18, 3, 4); }
    else { $('revH').textContent = `${d.left}명 남았어요`; $('revP').textContent = d.e || ''; }
    $('rev').classList.add('on'); setTimeout(() => $('rev').classList.remove('on'), 4200);
    (d.out || []).forEach((id) => { const o = others.get(id); if (o) { setOtherOut(o, true); burst(o.a.x, 1.4, o.a.z, ['#b8c4c0', '#ffffff'], 8, 1.5, 2.5, 0.8); } });
    setTimeout(() => { if (you) you.lock = false; }, 1500);
  }
  function showEnd(d) {
    hideQ(); $('rev').classList.remove('on'); if (you) you.lock = false;
    const W = d.W || {};
    $('fTitle').textContent = (W.win && W.win.length) ? '끝까지 살아남은 선생님' : '오늘의 OX 퀴즈 끝!';
    $('fWin').innerHTML = (W.win && W.win.length) ? W.win.map((n) => `<b style="font-size:18px;color:#1d3b36">${esc(n)}</b>`).join(' · ') : '';
    const aw = (k, lab) => `<div><b>${W[k] ? esc(W[k][0]) : '-'}</b>${lab}${W[k] ? ` ${W[k][1]}` : ''}</div>`;
    $('fRes').innerHTML = aw('bug', '🦋 곤충 박사') + aw('pig', '🐾 동물 친구') + aw('crop', '🥕 관찰왕');
    const all = ['배추흰나비', '호랑나비', '칠성무당벌레', '고추잠자리', '방아깨비', '꿀벌', '비둘기', '강아지', '고양이', '토끼', '돼지', '조랑말', '무', '당근', '감자', '고구마'];
    $('fChips').innerHTML = all.map((n) => `<span class="${S.met.has(n) ? '' : 'no'}">${n}</span>`).join('');
    S.mode = 'final'; $('final').classList.add('on'); SFX.great();
  }
  $('fMore').onclick = () => { $('final').classList.remove('on'); S.mode = 'play'; };

  function updPlay(dt, t) {
    drivePlayer(dt, 7.2, 2.0);
    animKid(you.g, you.sp, t, dt);
    place(you);
    // 카메라
    const qOn = Q.ph === 'q' || Q.ph === 'lock';
    camD.tx = you.x; camD.ty = 1.2; camD.tz = you.z - 1.5; camD.D = cam.aspect > 1 ? (qOn ? 17 : 12) : (qOn ? 22 : 16); camD.pitch = qOn ? 0.82 : 0.7; camD.yaw = 0;
    // 버튼
    if (you.lock) setAct(null);
    else if (Bugs.closeBug()) setAct('잠자리채', true);
    else if (nearCritter()) setAct('잡기!', true);
    else if (Bugs.near()) setAct('잠자리채', false);
    else setAct(null);
    // 문제 중
    if (Q.ph === 'q') {
      const left = Q.end - now(); $('qTime').textContent = Math.max(0, Math.ceil(left)); $('qTime').classList.toggle('hurry', left < 5);
      if (left <= 0 && Q.lockSent !== Q.qid) lockNow();
    }
    if (Q.ph === 'lock' && now() - Q.lockAt > 7) { you.lock = false; }
    const zEl = $('zone');
    if ((Q.ph === 'q' || Q.ph === 'lock') && ME.alive) {
      const zn = zoneOf(you.x, you.z); zEl.classList.add('on'); zEl.classList.toggle('o', zn === 'O'); zEl.classList.toggle('x', zn === 'X');
      zEl.textContent = zn ? `지금 나는 ${zn} 쪽` : (Math.abs(you.x - CX) <= HW && Math.abs(you.z - CZ) <= HD ? '가운데 선 위예요! 한쪽으로' : '운동장 O·X 칸으로 가요!');
      if (!zn && Q.ph === 'q') { const a = Math.atan2(CX - you.x, CZ - you.z); arrow.visible = Math.hypot(CX - you.x, CZ - you.z) > 4; arrow.position.set(you.x + Math.sin(a) * 1.5, groundY(you.x, you.z) + 0.12, you.z + Math.cos(a) * 1.5); aimArrow(a); } else arrow.visible = false;
    } else { zEl.classList.remove('on'); arrow.visible = false; }
    // 연결 상태
    if ((netOk && now() - lastDn > 8) || (!netOk && now() - S.joinT > 6)) { $('aliveTag').textContent = `방 ${room} · 진행자 화면을 기다리는 중…`; }
  }

  // 보내기는 화면 그리기와 따로 (느린 폰에서도 제때 보내게). 사람 수가 많을수록 천천히.
  let sendLast = 0;
  setInterval(() => {
    if (S.mode !== 'play' && S.mode !== 'final') return;
    const t = now(); sendT -= sendLast ? t - sendLast : 0.25; sendLast = t;
    const iv = clamp(nPlayers / 18, 1, 3), moved = Math.hypot(you.x - lastSent.x, you.z - lastSent.z) > 0.25;
    if (sendT <= 0 && (moved || ME.dirty || t - lastSent.t > 5 || !ME.known)) { sendMe(); sendT = ME.known ? iv : 1.5; }
  }, 250);

  function joinRoom() {
    const r = $('inRoom').value.replace(/\D/g, ''), n = $('inName').value.trim().replace(/\s+/g, ' ').slice(0, 8);
    if (r.length < 3) { $('err').textContent = '방 번호를 넣어 주세요'; return; }
    if (!n) { $('err').textContent = '이름을 넣어 주세요'; $('inName').focus(); return; }
    room = r; ME.n = n; store.set('ieum-ox-me', { n, c: ME.c, r });
    audio(); $('start').classList.remove('on'); S.mode = 'play'; S.joinT = now(); document.body.classList.add('playing');
    scene.remove(you.g); const old = you; you = actor(kidFor(ME.id, ME.c), old.x, old.z); scene.remove(old.sh); you.face = PI;
    net = makeNet(room, 'dn', onDown, (st) => { if (st === 'err' || st === 'senderr') $('aliveTag').textContent = '연결이 끊겼어요. 새로고침해 주세요'; });
    sendMe(); updMe(); updChips();
    $('hint').textContent = touch ? '화면을 누른 채 밀면 움직여요 · 살짝 밀면 살금살금' : '방향키나 WASD로 움직여요 (Shift 살금살금)'; $('hint').style.opacity = 1; setTimeout(() => ($('hint').style.opacity = 0), 5000);
    SFX.good();
    addEventListener('pagehide', () => { try { net.send(myMsg('bye')); } catch (e) {} });
  }

  // ═════════ 진행자 ═════════
  const H = { room: '', players: new Map(), qs: [], qi: 0, ph: 'lobby', qid: 0, qn: 0, cur: null, qend: 0, lockAt: 0, last: null, W: null, snapT: 0, dirty: true, lobby: true };
  function hostSave() { store.set('ieum-ox-host', { room: H.room, qi: H.qi, qid: H.qid, qn: H.qn, ph: H.ph === 'q' || H.ph === 'lock' ? 'rev' : H.ph, last: H.last, W: H.W, players: [...H.players.values()].map((p) => ({ id: p.id, n: p.n, c: p.c, x: p.x, z: p.z, f: p.f, alive: p.alive, s: p.s, k: p.k, pk: p.pk })) }); }
  function newRoom() { return String(1000 + Math.floor(Math.random() * 9000)); }
  function joinUrl() { const base = location.origin + location.pathname.replace(/index\.html$/, ''); return base + '?r=' + H.room + (NETK === 'local' ? '&net=local' : ''); }
  function drawQR(cv, text) {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), x = cv.getContext('2d'), W = cv.width, m = 2, s = W / (n + m * 2);
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, W); x.fillStyle = '#16302b';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(Math.floor((c + m) * s), Math.floor((r + m) * s), Math.ceil(s), Math.ceil(s));
  }
  function hostOnMsg(m) {
    if (!m || !m.i || typeof m.i !== 'string') return;
    if (m.t === 'bye') { const p = H.players.get(m.i); if (p) p.seen = -99; H.dirty = true; return; }
    let p = H.players.get(m.i);
    const n = String(m.n || '선생님').slice(0, 8), c = clamp(m.c | 0, 0, 7);
    if (!p) { p = { id: m.i, n, c, x: +m.x || 0, z: +m.z || 0, f: +m.f || 0, alive: H.ph === 'lobby', s: 0, k: [0, 0, 0], fin: null }; H.players.set(m.i, p); H.dirty = true; }
    p.n = n; p.c = c; p.x = clamp(+m.x || 0, -80, 90); p.z = clamp(+m.z || 0, -40, 130); p.f = +m.f || 0; p.s = Math.max(0, m.s | 0); if (Array.isArray(m.k)) p.k = m.k.slice(0, 3).map((v) => Math.max(0, v | 0)); p.pk = clamp(m.pk ?? -1, -1, KLIST.length - 1); p.seen = now();
    if (m.t === 'fin' && m.q === H.qid) p.fin = { q: m.q, zn: m.zn === 'O' || m.zn === 'X' ? m.zn : null };
    const o = ensureOther(p.id, p.n, p.c); setOtherTarget(o, p.x, p.z, p.f); setOtherPet(o, p.pk);
  }
  const active = (p) => now() - (p.seen || -99) < 40;
  function snapshot() {
    const P = []; H.players.forEach((p) => { if (active(p)) P.push([p.id, p.n, p.c, p.x, p.z, p.f, p.alive ? 1 : 0, p.s, p.pk ?? -1]); });
    const d = { t: 's', ph: H.ph, qid: H.qid, qn: H.qn, P };
    if (H.ph === 'q' && H.cur) { d.q = H.cur.q; d.left = Math.max(0, Math.round((H.qend - now()) * 10) / 10); }
    if (H.ph === 'rev' && H.last) Object.assign(d, H.last);
    if (H.ph === 'end') d.W = H.W;
    return d;
  }
  function hostSend() { if (!net) return; net.send(snapshot()); H.snapT = 0.9; H.dirty = false; }
  function hostAskQ() {
    if (H.ph === 'q' || H.ph === 'lock') return;
    if (H.qi >= H.qs.length) { hostMsg('문제를 다 냈어요. 끝내기나 문제 고치기를 눌러요.'); return; }
    H.cur = H.qs[H.qi++]; H.qid++; H.qn++; H.ph = 'q'; H.qend = now() + (+$('hDur').value || 20);
    H.players.forEach((p) => (p.fin = null)); H.lobby = false; $('lobby').classList.remove('on');
    SFX.stamp(); hostSend(); hostSave(); hostUI();
  }
  function hostJudge() {
    const ans = H.cur.a, alive = [...H.players.values()].filter((p) => p.alive && active(p)), out = [];
    alive.forEach((p) => { const zn = p.fin && p.fin.q === H.qid ? p.fin.zn : zoneOf(p.x, p.z); if (zn !== ans) out.push(p); });
    const all = alive.length > 0 && out.length === alive.length;
    if (!all) out.forEach((p) => (p.alive = false));
    const left = alive.length - (all ? 0 : out.length);
    H.last = { ans, e: H.cur.e || '', out: all ? [] : out.map((p) => p.id), all, left, outN: all ? [] : out.map((p) => p.n) };
    H.ph = 'rev'; courtFx = { t: 6, ans };
    out.forEach((p) => { const o = others.get(p.id); if (o && !all) { setOtherOut(o, true); burst(o.a.x, 1.4, o.a.z, ['#b8c4c0', '#ffffff'], 8, 1.5, 2.5, 0.8); } });
    SFX.great(); hostSend(); hostSave(); hostUI();
  }
  function hostEnd() {
    if (H.ph === 'q' || H.ph === 'lock') return;
    const act = [...H.players.values()].filter(active);
    const best = (i) => { let b = null; act.forEach((p) => { if ((p.k[i] || 0) > 0 && (!b || p.k[i] > b.k[i])) b = p; }); return b ? [b.n, b.k[i]] : null; };
    H.W = { win: act.filter((p) => p.alive).map((p) => p.n), bug: best(0), pig: best(1), crop: best(2) };
    H.ph = 'end'; SFX.great(); hostSend(); hostSave(); hostUI();
  }
  let resetArm = 0, newArm = 0;
  function hostMsg(s) { $('hMsg').textContent = s; }
  function hostUI() {
    const act = [...H.players.values()].filter(active);
    $('hCnt').textContent = act.length; $('hAlive').textContent = act.filter((p) => p.alive).length; $('hQn').textContent = `${H.qi}/${H.qs.length}`;
    $('lbCount').textContent = act.length;
    const nx = H.qs[H.qi];
    $('hNext').innerHTML = nx ? `<small>다음 문제 ${H.qi + 1}번 · 정답 ${nx.a}</small>${esc(nx.q)}` : '<small>준비한 문제를 다 냈어요</small>끝내기를 누르면 우승자가 나와요';
    const busy = H.ph === 'q' || H.ph === 'lock';
    $('hGo').disabled = busy || !nx; $('hEnd').disabled = busy; $('hRevive').disabled = busy;
    $('hGo').textContent = H.ph === 'q' ? '문제 푸는 중' : H.ph === 'lock' ? '채점 중' : '문제 내기';
    $('hList').innerHTML = [...H.players.values()].sort((a, b) => (b.alive - a.alive) || a.n.localeCompare(b.n, 'ko')).map((p) => `<span class="${p.alive ? '' : 'out'} ${active(p) ? '' : 'away'}">${p.alive ? '' : '👻 '}${esc(p.n)}</span>`).join('');
    // 큰 화면
    const hq = $('hq');
    if (H.ph === 'q' || H.ph === 'lock') { hq.classList.add('on'); $('hqNum').textContent = `${H.qn}번 문제`; $('hqText').textContent = H.cur.q; $('hqRes').innerHTML = ''; }
    else if (H.ph === 'rev' && H.last && H.cur) {
      hq.classList.add('on'); $('hqNum').textContent = `${H.qn}번 정답`; $('hqText').textContent = H.cur.q; $('hqTime').textContent = '';
      const L = H.last;
      $('hqRes').innerHTML = `정답 <b class="${L.ans === 'O' ? 'o' : 'x'}">${L.ans}</b> ${L.all ? '모두 틀려서 다 같이 살아났어요' : `${L.out.length}명 탈락 · ${L.left}명 남음`}${L.e ? `<small>${esc(L.e)}</small>` : ''}${L.outN && L.outN.length ? `<small>👻 ${L.outN.map(esc).join(', ')}</small>` : ''}`;
    } else if (H.ph === 'end' && H.W) {
      hq.classList.add('on'); $('hqNum').textContent = '오늘의 OX 퀴즈 끝'; $('hqTime').textContent = '';
      $('hqText').textContent = H.W.win.length ? '🏆 ' + H.W.win.join(' · ') : '🏆 수고하셨어요!';
      const a = (k, l) => (H.W[k] ? `${l} ${esc(H.W[k][0])}(${H.W[k][1]})` : '');
      $('hqRes').innerHTML = `<small>${[a('bug', '🦋 곤충 박사'), a('pig', '🐾 동물 친구'), a('crop', '🥕 관찰왕')].filter(Boolean).join(' · ')}</small>`;
    } else hq.classList.remove('on');
  }
  function hostStart() {
    S.mode = 'host'; $('start').classList.remove('on');
    const sv = store.get('ieum-ox-host', null);
    H.qs = parseQs(store.get('ieum-ox-qs', DEF_QS)).out; if (!H.qs.length) H.qs = parseQs(DEF_QS).out;
    if (sv && sv.room && !QS.has('new')) {
      Object.assign(H, { room: sv.room, qi: Math.min(sv.qi || 0, H.qs.length), qid: sv.qid || 0, qn: sv.qn || 0, ph: sv.ph || 'lobby', last: sv.last, W: sv.W });
      H.cur = H.qs[H.qi - 1] || null; if (H.ph === 'rev' && !H.cur) H.ph = 'lobby';
      (sv.players || []).forEach((p) => H.players.set(p.id, Object.assign(p, { seen: -99, fin: null, k: p.k || [0, 0, 0], s: p.s || 0 })));
    } else H.room = newRoom();
    if (QS.get('room')) H.room = QS.get('room').replace(/\D/g, '').slice(0, 6) || H.room;
    hostRoomUI(); hostConnect(); hostUI();
    H.lobby = H.ph === 'lobby'; $('lobby').classList.toggle('on', H.lobby);
  }
  function hostRoomUI() { const u = joinUrl(); $('hRoom').textContent = H.room; $('lbRoom').textContent = H.room; $('hUrl').href = u; drawQR($('qr'), u); drawQR($('qrBig'), u); }
  function hostConnect() {
    if (net) net.close();
    net = makeNet(H.room, 'up', hostOnMsg, (st) => { const el = $('hNet'); el.classList.toggle('bad', st !== 'ok'); el.textContent = st === 'ok' ? '연결됨 · 휴대폰으로 QR을 찍어 들어와요' : st === 'senderr' ? '보내기가 안 돼요. 인터넷을 확인해 주세요' : st === 'err' ? '연결이 안 돼요. 새로고침해 주세요' : '연결하는 중…'; });
    H.dirty = true;
  }
  // 시간·보내기는 화면 그리기와 따로 (진행자 창이 뒤로 가도 멈추지 않게)
  let hostLast = 0, uiT = 0;
  function hostTick() {
    if (S.mode !== 'host') return;
    const t = now(), dt = hostLast ? t - hostLast : 0.25; hostLast = t;
    if (H.ph === 'q') { const left = H.qend - t; $('hqTime').textContent = Math.max(0, Math.ceil(left)); if (left <= 0) { H.ph = 'lock'; H.lockAt = t; hostSend(); hostUI(); $('hqTime').textContent = '그대로 멈춰요!'; SFX.thud(); } }
    if (H.ph === 'lock' && t - H.lockAt > 2.8) hostJudge();
    H.snapT -= dt; if (H.snapT <= 0 || (H.dirty && H.snapT < 0.6)) hostSend();
    uiT -= dt; if (uiT <= 0) { uiT = 0.5; hostUI(); H.players.forEach((p) => { if (!active(p)) dropOther(p.id); else { const o = others.get(p.id); if (o) setOtherOut(o, !p.alive); } }); }
  }
  setInterval(hostTick, 200);
  function updHost(dt, t) {
    // 카메라: 운동장 + 주변
    const wide = cam.aspect > 1.2, far = H.far;
    camD.tx = far ? 2 : CX + (wide ? 7 : 0); camD.tz = far ? 50 : CZ + (wide ? 1 : 6); camD.ty = 0; camD.yaw = 0; camD.pitch = far ? 0.95 : 0.9;
    camD.D = far ? camFit(150, 140, 0.95) * 0.8 : camFit(wide ? 44 : 30, 30, 0.9);
  }
  $('hGo').onclick = () => { audio(); hostAskQ(); };
  $('hEnd').onclick = () => { audio(); hostEnd(); };
  $('hRevive').onclick = () => { H.players.forEach((p) => (p.alive = true)); others.forEach((o) => setOtherOut(o, false)); if (H.ph === 'end') H.ph = 'lobby'; hostMsg('모두 다시 살아났어요!'); SFX.good(); hostSend(); hostSave(); hostUI(); };
  $('hLobby').onclick = () => { H.lobby = !H.lobby; $('lobby').classList.toggle('on', H.lobby); };
  $('hReset').onclick = () => {
    if (now() - resetArm > 3) { resetArm = now(); hostMsg('한 번 더 누르면 1번 문제부터 다시 해요 (모두 살아나요)'); return; }
    resetArm = 0; H.qi = 0; H.qn = 0; H.ph = 'lobby'; H.last = null; H.W = null; H.cur = null; H.players.forEach((p) => (p.alive = true)); others.forEach((o) => setOtherOut(o, false)); H.lobby = true; $('lobby').classList.add('on'); hostMsg('처음부터 다시 시작해요'); hostSend(); hostSave(); hostUI();
  };
  $('hNew').onclick = () => {
    if (now() - newArm > 3) { newArm = now(); hostMsg('한 번 더 누르면 새 방 번호를 만들어요. 들어온 사람들은 새 QR로 다시 들어와야 해요'); return; }
    newArm = 0; H.room = newRoom(); H.players.clear(); [...others.keys()].forEach(dropOther); H.qi = 0; H.qn = 0; H.ph = 'lobby'; H.last = null; H.W = null; H.cur = null; H.lobby = true; $('lobby').classList.add('on');
    hostRoomUI(); hostConnect(); hostSave(); hostUI(); hostMsg('새 방을 만들었어요');
  };
  $('hEdit').onclick = () => { $('edText').value = store.get('ieum-ox-qs', DEF_QS); $('edErr').textContent = ''; $('editor').classList.add('on'); };
  $('edNo').onclick = () => $('editor').classList.remove('on');
  $('edDef').onclick = () => { $('edText').value = DEF_QS; };
  $('edOk').onclick = () => {
    const r = parseQs($('edText').value);
    if (r.bad.length) { $('edErr').textContent = `${r.bad.join(', ')}번째 줄에 정답(O 또는 X)이 없어요`; return; }
    if (!r.out.length) { $('edErr').textContent = '문제가 한 개도 없어요'; return; }
    store.set('ieum-ox-qs', $('edText').value); H.qs = r.out; H.qi = Math.min(H.qi, H.qs.length); $('editor').classList.remove('on'); hostMsg(`문제 ${H.qs.length}개를 저장했어요`); hostSave(); hostUI();
  };
  addEventListener('keydown', (e) => { if (!HOST || $('editor').classList.contains('on')) return; if (e.key === 'v' || e.key === 'V') H.far = !H.far; });

  // ── 메인 루프 ──
  let last = performance.now(), tAll = 0;
  function frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs; tAll += dt;
    if (S.mode !== 'load') {
      if (S.mode === 'play' || S.mode === 'final') updPlay(dt, tAll);
      else if (S.mode === 'host') updHost(dt, tAll);
      else if (S.mode === 'title') { camD.yaw += dt * 0.07; if (you) { animKid(you.g, 0, tAll, dt); place(you); } }
      updOthers(dt, tAll); updCritters(dt, tAll); Bugs.update(dt, tAll); Crops.update(dt, tAll); updCourt(dt, tAll);
      signs.forEach((s, i) => (s.position.y = s.base + Math.sin(tAll * 2.2 + i) * 0.15));
      const meOn = S.mode === 'play' && you;
      if (you) { meMark.position.set(you.x, groundY(you.x, you.z) + 2.05 + Math.sin(tAll * 4) * 0.08, you.z); meMark.rotation.y = tAll * 2; meRing.position.set(you.x, groundY(you.x, you.z) + 0.05, you.z); }
      meMark.visible = meRing.visible = !!meOn;
      if (meOn) SEE.uP.value.set(you.x, groundY(you.x, you.z) + 1, you.z); else SEE.uP.value.set(0, -999, 0);
      SEE.uC.value.copy(cam.position);
    } else camD.yaw += dt * 0.07;
    updCam(dt); updFloats(dt); updParts(dt);
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
    if (bigT > 0) { bigT -= dt; if (bigT <= 0) $('big').classList.remove('on'); }
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  }
  arrow.visible = false; meMark.visible = meRing.visible = false;
  requestAnimationFrame(frame);

  // ── 시작 ──
  $('snd').textContent = A.on ? '🔊' : '🔈';
  $('snd').onclick = () => { audio(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.8 : 0; $('snd').textContent = A.on ? '🔊' : '🔈'; try { localStorage.setItem('ieum-ox-sound', A.on ? '1' : '0'); } catch (e) {} };
  // 내 정보
  ME.id = store.get('ieum-ox-id', '') || ('t' + Math.random().toString(36).slice(2, 10)); store.set('ieum-ox-id', ME.id);
  if (QS.get('as')) ME.id = 't' + QS.get('as').replace(/[^\w]/g, '').slice(0, 10); // 시험: 같은 브라우저에서 여러 명
  { const sv = store.get('ieum-ox-me', {}); ME.c = clamp(sv.c ?? hashN(ME.id) % 8, 0, 7); if (sv.n && !QS.get('as')) $('inName').value = sv.n;
    const r = (QS.get('r') || '').replace(/\D/g, '').slice(0, 6); $('inRoom').value = r || (sv.r || ''); if (r) $('roomField').style.display = 'none'; }
  $('sw').innerHTML = SHIRTS.map((c, i) => `<button type="button" style="background:${c}" data-i="${i}" aria-label="옷 색 ${i + 1}"></button>`).join('');
  const swUp = () => $('sw').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.i === ME.c));
  $('sw').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; ME.c = +b.dataset.i; swUp(); if (you) { const o = you; you = actor(kidFor(ME.id, ME.c), o.x, o.z); you.face = o.face; scene.remove(o.g, o.sh); } };
  swUp();
  $('go').onclick = joinRoom;
  $('inName').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
  (async () => {
    try {
      if (typeof DecompressionStream === 'undefined') throw Error('nostream');
      await loadSchool((p) => { $('loadBar').firstChild.style.width = Math.round(p * 100) + '%'; });
      try { await document.fonts.ready; } catch (e) {}
      Bugs.build(); Crops.build(); makeCritters(); makeSigns();
      if (HOST) { hostStart(); return; }
      you = actor(kidFor(ME.id, ME.c), CX + rnd(-6, 6), CZ + HD + 4 + rnd(0, 3)); you.face = PI;
      Object.assign(camD, { tx: CX, ty: 0, tz: CZ, D: 60, pitch: 0.85, yaw: camS.yaw });
      $('load').textContent = '학교 문이 열렸어요!'; $('go').disabled = false; S.mode = 'title';
      if (QS.get('auto')) { if (!$('inName').value) $('inName').value = QS.get('auto'); joinRoom(); }
    } catch (e) {
      console.error(e); $('load').textContent = '이 브라우저에서는 3D 학교를 열 수 없어요. 최신 크롬이나 사파리로 열어 주세요.';
    }
  })();

  window.__ox = { hostOnMsg, S, Q, H, ME, get you() { return you; }, others, critters, Bugs, Crops, zoneOf, input, camD, doAction, hostAskQ, hostEnd, snapshot, nearCritter, C: { CX, CZ, HW, HD } };
})();
