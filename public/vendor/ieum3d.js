/* 작은학교 이음 3D 첫 화면 장면 (2026-12-06). window.THREE(vendor-three.js) 필요. 원본: /mnt/project-files/brand/3d/scene.js */
function startIeum3D(canvas, THREE) {
  const T = THREE;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true }); } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color('#dcebff'); scene.fog = new T.Fog('#dcebff', 34, 80);
  const cam = new T.PerspectiveCamera(42, 1, 0.1, 200);
  scene.add(new T.HemisphereLight('#ffffff', '#8fbf9f', 1.9));
  const sun = new T.DirectionalLight('#fff1d6', 2.4); sun.position.set(9, 16, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 45 }); sun.shadow.bias = -0.0006;
  scene.add(sun);
  const M = (c) => new T.MeshLambertMaterial({ color: c });
  const C = { navy: M('#1b3a8c'), white: M('#ffffff'), yellow: M('#ffd45c'), grass: M('#a6dbb5'), sand: M('#f3e3bf'), road: M('#f7edd6'), sea: M('#9fc0ef'), tree: M('#4fae74'), tree2: M('#6cc28c'), trunk: M('#8a5a3b'), orange: M('#f6a35a'), brown: M('#c98b5a'), brown2: M('#8a5a3b'), dark: M('#17213f'), beak: M('#ff9a3c'), coral: M('#ff8a65'), win: new T.MeshLambertMaterial({ color: '#ffd45c', emissive: '#ffb800', emissiveIntensity: 0 }) };
  const add = (g, m, x = 0, y = 0, z = 0, p = scene, shadow = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; p.add(o); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const sph = (r, s = 10) => new T.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0));
  const grp = (p = scene) => { const g = new T.Group(); p.add(g); return g; };

  // 바다·섬·길
  const sea = add(new T.CircleGeometry(90, 48), C.sea, 0, -0.35, 0, scene, false); sea.rotation.x = -Math.PI / 2;
  add(new T.CylinderGeometry(10.9, 11.4, 0.5, 48), C.sand, 0, -0.35, 0);
  add(new T.CylinderGeometry(10, 10.4, 0.7, 48), C.grass, 0, -0.3, 0);
  const road = add(new T.RingGeometry(5.3, 6.5, 72), C.road, 0, 0.06, 0, scene, false); road.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; const d = add(box(0.06, 0.02, 0.38), C.white, Math.cos(a) * 5.9, 0.08, Math.sin(a) * 5.9, scene, false); d.rotation.y = -a; }
  const islet = add(new T.CylinderGeometry(2.2, 2.6, 0.6, 20), C.grass, 17, -0.3, -9);
  add(new T.CylinderGeometry(2.7, 3, 0.4, 20), C.sand, 17, -0.4, -9);

  // 학교
  const school = grp();
  add(box(3.4, 1.9, 2.3), C.white, 0, 0.95, 0, school);
  const roofShape = new T.Shape(); roofShape.moveTo(-2.05, 0); roofShape.lineTo(0, 1.2); roofShape.lineTo(2.05, 0); roofShape.lineTo(-2.05, 0);
  const roofGeo = new T.ExtrudeGeometry(roofShape, { depth: 2.8, bevelEnabled: false }); roofGeo.translate(0, 0, -1.4);
  add(roofGeo, C.navy, 0, 1.9, 0, school);
  add(box(0.66, 1.0, 0.06), C.yellow, 0, 0.5, 1.16, school);
  const wins = [-1.05, 1.05].map((x) => add(box(0.6, 0.48, 0.06), C.win, x, 1.15, 1.16, school));
  add(new T.CylinderGeometry(0.035, 0.035, 1.3, 6), C.dark, 0, 3.75, 0, school);
  const flagPivot = grp(school); flagPivot.position.set(0, 4.25, 0);
  const flag = add(box(0.7, 0.4, 0.03), C.yellow, 0.35, 0, 0, flagPivot);

  // 집·나무
  function house(a, r, roofMat) { const g = grp(); g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.rotation.y = -a + Math.PI / 2;
    add(box(1.3, 0.9, 1.1), C.white, 0, 0.45, 0, g); const s = new T.Shape(); s.moveTo(-0.8, 0); s.lineTo(0, 0.6); s.lineTo(0.8, 0); s.lineTo(-0.8, 0);
    const rg = new T.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false }); rg.translate(0, 0, -0.65); add(rg, roofMat, 0, 0.9, 0, g); add(box(0.3, 0.3, 0.05), C.yellow, 0.3, 0.5, 0.56, g); return g; }
  house(2.4, 8.2, C.navy); house(3.3, 8.4, C.coral); house(0.9, 8.3, C.navy);
  function tree(x, z, s = 1, m = C.tree) { const g = grp(); g.position.set(x, 0, z); g.scale.setScalar(s); add(new T.CylinderGeometry(0.08, 0.11, 0.6, 6), C.trunk, 0, 0.3, 0, g); add(new T.IcosahedronGeometry(0.55, 0), m, 0, 0.95, 0, g); return g; }
  const trees = [[4.2, -1.8, 1], [3.4, 2.6, 0.9, C.tree2], [-3.8, -2.6, 1.1], [-3.7, -0.3, 0.8, C.tree2], [7.6, 4.3, 1.2], [-7.9, -3.4, 1.1, C.tree2], [6.8, -5.4, 1], [-1.5, -8.4, 1.2], [9.1, -1.2, 1, C.tree2], [-8.6, 2.6, 0.9], [16.6, -9.2, 1.3]].map((t) => tree(...t));

  // 통학버스
  const bus = grp();
  add(box(1.5, 0.72, 0.74), C.yellow, 0, 0.56, 0, bus);
  add(box(1.22, 0.24, 0.76), C.navy, -0.05, 0.72, 0, bus);
  add(box(0.04, 0.24, 0.6), C.navy, 0.76, 0.72, 0, bus);
  const wheels = [[-0.48, 0.38], [0.48, 0.38], [-0.48, -0.38], [0.48, -0.38]].map(([x, z]) => { const w = add(new T.CylinderGeometry(0.17, 0.17, 0.1, 10), C.dark, x, 0.19, z, bus); w.rotation.x = Math.PI / 2; return w; });

  // 강아지 (버스를 따라 달림)
  const dog = grp(); const dogBody = grp(dog);
  add(box(0.52, 0.26, 0.26), C.brown, 0, 0.36, 0, dogBody);
  add(box(0.26, 0.24, 0.24), C.brown, 0.34, 0.5, 0, dogBody);
  add(box(0.1, 0.08, 0.14), C.brown2, 0.5, 0.45, 0, dogBody);
  [-0.13, 0.13].forEach((z) => add(box(0.08, 0.16, 0.05), C.brown2, 0.3, 0.52, z, dogBody));
  const dogTail = grp(dogBody); dogTail.position.set(-0.26, 0.45, 0); add(box(0.05, 0.22, 0.05), C.brown, 0, 0.1, 0, dogTail);
  const dogLegs = [[-0.18, 0.09], [0.18, 0.09], [-0.18, -0.09], [0.18, -0.09]].map(([x, z]) => { const p = grp(dogBody); p.position.set(x, 0.26, z); add(box(0.07, 0.24, 0.07), C.brown2, 0, -0.12, 0, p); return p; });

  // 지붕 위 고양이
  const cat = grp(school); cat.position.set(0, 3.05, 0.95);
  add(sph(0.24), C.orange, 0, 0.22, 0, cat).scale.set(1, 1.15, 1);
  const catHead = grp(cat); catHead.position.set(0, 0.55, 0.04);
  add(sph(0.19), C.orange, 0, 0, 0, catHead);
  [-0.1, 0.1].forEach((x) => { const e = add(new T.ConeGeometry(0.07, 0.15, 4), C.orange, x, 0.18, 0, catHead); e.rotation.z = -x * 2; });
  [-0.07, 0.07].forEach((x) => add(sph(0.025, 6), C.dark, x, 0.03, 0.17, catHead, false));
  const catTail = grp(cat); catTail.position.set(0, 0.1, -0.2); add(box(0.06, 0.06, 0.45), C.orange, 0, 0.12, -0.18, catTail).rotation.x = -0.6;

  // 오리 가족 (바다)
  function duck(s, m) { const g = grp(); add(sph(0.3 * s), m, 0, 0, 0, g).scale.set(1.35, 0.8, 1); add(sph(0.19 * s), m, 0.28 * s, 0.26 * s, 0, g); add(box(0.16 * s, 0.05 * s, 0.1 * s), C.beak, 0.5 * s, 0.24 * s, 0, g); return g; }
  const ducks = [duck(1, C.white), duck(0.6, C.yellow), duck(0.6, C.yellow), duck(0.6, C.yellow)];

  // 토끼
  const rabbit = grp(); add(sph(0.2), C.white, 0, 0.2, 0, rabbit).scale.set(1.25, 1, 1);
  add(sph(0.14), C.white, 0.22, 0.36, 0, rabbit);
  [-0.05, 0.05].forEach((z) => add(box(0.05, 0.28, 0.04), C.white, 0.2, 0.6, z, rabbit));
  add(sph(0.07, 6), C.white, -0.25, 0.24, 0, rabbit);

  // 새
  const birds = [0, 1, 2].map((i) => { const g = grp(); add(box(0.24, 0.1, 0.1), C.navy, 0, 0, 0, g, false);
    const wl = grp(g), wr = grp(g); add(box(0.14, 0.02, 0.4), C.navy, 0, 0, 0.2, wl, false); add(box(0.14, 0.02, 0.4), C.navy, 0, 0, -0.2, wr, false); g.userData = { wl, wr, i }; return g; });

  // 구름
  const clouds = [0, 1, 2, 3].map((i) => { const g = grp(); [[0, 0, 0, 0.9], [0.8, -0.1, 0.2, 0.65], [-0.8, -0.15, -0.1, 0.6]].forEach(([x, y, z, r]) => add(sph(r, 8), C.white, x, y, z, g, false)); g.userData.a = i * 1.6; g.userData.h = 8 + (i % 2) * 1.5; return g; });


  // 3D 글자: 캔버스에 그린 글자를 여러 장 겹쳐 두께를 냄 (한글 글꼴 파일 없이 가볍게)
  function text3d(parts, height, depth) {
    const fs = 150, pad = 24, cv = document.createElement('canvas'), cx = cv.getContext('2d');
    const font = '800 ' + fs + 'px "Gothic A1", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    cx.font = font; const w = Math.ceil(parts.reduce((m, p) => m + cx.measureText(p[0]).width, 0)) + pad * 2, h = fs + pad * 2;
    cv.width = w; cv.height = h; cx.font = font; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
    let x = pad; parts.forEach(([str, col]) => { cx.lineWidth = 16; cx.strokeStyle = '#ffffff'; cx.strokeText(str, x, h / 2 + 6); cx.fillStyle = col; cx.fillText(str, x, h / 2 + 6); x += cx.measureText(str).width; });
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const g = new T.Group(), H = height, W = H * (w / h), geo = new T.PlaneGeometry(W, H), N = 9;
    const side = new T.MeshLambertMaterial({ map: tex, alphaTest: 0.5, color: '#6f7899', side: T.DoubleSide });
    const front = new T.MeshLambertMaterial({ map: tex, alphaTest: 0.5 });
    for (let i = 0; i < N; i++) { const m = new T.Mesh(geo, i === N - 1 ? front : side); m.position.z = (i / (N - 1)) * depth; if (i === N - 1) { m.castShadow = true; m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: tex, alphaTest: 0.5 }); } m.receiveShadow = true; g.add(m); }
    return g;
  }
  const words = { title: null, slogan: null };
  function placeWords() {
    const title = text3d([['작은학교 ', '#1b3a8c'], ['이음', '#f2b400']], 1.8, 0.36);
    const tg = grp(); tg.position.set(0, 0.02, 8.25); title.position.y = 0.85; title.rotation.x = -0.75; title.position.z = 0.35; tg.add(title); words.title = tg;
    const slogan = text3d([['작아도 ', '#1b3a8c'], ['오지게', '#f2b400'], [' 크는 학교', '#1b3a8c']], 1.2, 0.24);
    const sg = grp(); sg.position.set(0, -0.3, 13.9); slogan.rotation.x = -Math.PI / 2; sg.add(slogan); words.slogan = sg;
  }
  (document.fonts && document.fonts.load ? document.fonts.load('800 150px "Gothic A1"', '작은학교이음오지게').catch(() => {}) : Promise.resolve()).then(placeWords);

  // 카메라 구도
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const st = { busA: 0, busP: V(0, 0, 0), busDir: V(1, 0, 0), duckP: V(12, 0, 0) };
  const shots = [
    (t) => { const a = 0.7 + t * 0.09; return [V(Math.cos(a) * 19, 11, Math.sin(a) * 19), V(0, 1, 0)]; },               // 마을 한 바퀴
    () => { const side = V(-st.busDir.z, 0, st.busDir.x); return [st.busP.clone().addScaledVector(st.busDir, -4.2).addScaledVector(side, 2.6).add(V(0, 2.1, 0)), st.busP.clone().addScaledVector(st.busDir, 2).add(V(0, 0.5, 0))]; }, // 버스 따라가기
    (t) => [V(2.6 + Math.sin(t * 0.3) * 0.6, 4.7, 4.6), V(0, 3.4, 0.9)],                                                // 지붕 위 고양이
    () => { const out = st.duckP.clone().setY(0).normalize(); return [st.duckP.clone().addScaledVector(out, 3.2).add(V(0, 0.8, 0)), st.duckP.clone().addScaledVector(out, -1.5).add(V(0, 0.6, 0))]; }, // 바다 오리
    (t) => [V(Math.sin(t * 0.1) * 1.2, 23, 7.6), V(Math.sin(t * 0.1) * 1.2, 0, 7.5)],                                   // 하늘에서 (글자가 읽히게 북쪽이 위)
    (t) => [V(Math.sin(t * 0.25) * 2, 7.4, 22), V(0, 0.4, 9.6)],                                                    // 이름 보기 (마지막)
  ];
  const SHOT = 5.5, BLEND = 1.6;
  const ease = (x) => x * x * (3 - 2 * x);
  const cp = V(0, 0, 0), ct = V(0, 0, 0);

  function update(t) {
    // 버스·강아지
    st.busA = t * 0.32; const a = st.busA, r = 5.75;
    st.busP.set(Math.cos(a) * r, 0, Math.sin(a) * r); st.busDir.set(-Math.sin(a), 0, Math.cos(a));
    bus.position.copy(st.busP); bus.rotation.y = Math.atan2(-st.busDir.z, st.busDir.x); bus.position.y = Math.abs(Math.sin(t * 9)) * 0.02;
    wheels.forEach((w) => { w.rotation.y = -t * 6; });
    const da = a - 0.32, dr = 6.15; dog.position.set(Math.cos(da) * dr, Math.abs(Math.sin(t * 11)) * 0.12, Math.sin(da) * dr); dog.rotation.y = Math.atan2(-Math.cos(da), -Math.sin(da));
    dogLegs.forEach((l, i) => { l.rotation.z = Math.sin(t * 22 + (i % 2) * Math.PI) * 0.7; }); dogTail.rotation.z = Math.sin(t * 16) * 0.6;
    // 창문 불: 버스가 학교 앞(남쪽)을 지날 때
    const near = Math.cos(a - Math.PI / 2); C.win.emissiveIntensity = near > 0.6 ? 0.7 : 0.05;
    flagPivot.rotation.y = Math.sin(t * 2.6) * 0.35; flag.scale.x = 1 - Math.abs(Math.sin(t * 2.6)) * 0.15;
    catHead.rotation.y = Math.sin(t * 0.7) * 0.6; catTail.rotation.y = Math.sin(t * 2) * 0.5;
    // 오리: 섬 둘레를 줄지어 헤엄
    ducks.forEach((d, i) => { const q = -t * 0.06 + i * 0.065, R = 12.4; d.position.set(Math.cos(q) * R, -0.22 + Math.sin(t * 2 + i) * 0.04, Math.sin(q) * R); d.rotation.y = Math.atan2(Math.cos(q), Math.sin(q)); d.rotation.z = Math.sin(t * 2 + i) * 0.06; if (i === 0) st.duckP.copy(d.position); });
    // 토끼: 풀밭에서 깡충
    const ra = t * 0.5; rabbit.position.set(-2.2 + Math.cos(ra) * 0.9, Math.abs(Math.sin(t * 5)) * 0.4, 3.3 + Math.sin(ra) * 0.5); rabbit.rotation.y = Math.atan2(-0.5 * Math.cos(ra), -0.9 * Math.sin(ra));
    birds.forEach((b) => { const i = b.userData.i, q = t * 0.25 + i * 0.5; b.position.set(Math.cos(q) * (7 + i * 0.8), 6 + Math.sin(t + i) * 0.4, Math.sin(q) * (7 + i * 0.8)); b.rotation.y = -q; const f = Math.sin(t * 10 + i) * 0.7; b.userData.wl.rotation.x = f; b.userData.wr.rotation.x = -f; });
    clouds.forEach((c) => { const q = c.userData.a + t * 0.02; c.position.set(Math.cos(q) * 15, c.userData.h, Math.sin(q) * 15); });
    if (words.slogan) { words.slogan.position.y = -0.3 + Math.sin(t * 1.4) * 0.05; words.slogan.rotation.z = Math.sin(t * 0.9) * 0.02; }
    trees.forEach((tr, i) => { tr.rotation.z = Math.sin(t * 1.3 + i) * 0.03; });
    // 카메라
    const n = shots.length, k = Math.floor(t / SHOT), local = t - k * SHOT;
    const [p1, t1] = shots[k % n](t);
    if (local > SHOT - BLEND) { const [p2, t2] = shots[(k + 1) % n](t); const w = ease((local - (SHOT - BLEND)) / BLEND); p1.lerp(p2, w); t1.lerp(t2, w); }
    canvas.dataset.shot = String((local > SHOT - BLEND / 2 ? k + 1 : k) % n);
    cp.copy(p1); ct.copy(t1); cam.position.copy(cp); cam.lookAt(ct);
  }

  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
  const slow = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; // 사용자 요청: 움직임 줄이기에서도 천천히 움직임
  const speed = slow ? 0.6 : 1;
  let visible = true, last = performance.now(), time = 0.5, raf = 0, stopped = false;
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; }); io.observe(canvas);
  function frame(now) { if (stopped) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; if (visible && !document.hidden) { time += dt * speed; update(time); renderer.render(scene, cam); } raf = requestAnimationFrame(frame); }
  update(time); renderer.render(scene, cam); raf = requestAnimationFrame(frame);
  return { setTime: (s) => { time = s; update(time); renderer.render(scene, cam); }, stop: () => { stopped = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); renderer.dispose(); } };
}

window.startIeum3D = startIeum3D;
