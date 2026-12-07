/* 작은학교 통학버스 — 60초 게임 (2026-12-07, 사용자 승인 후 사이트 반영). 원본 /mnt/project-files/game-bus/. three.js r170(window.THREE), schools.js(window.SCHOOLS) 필요.
   그림·소리는 모두 코드로 직접 만든 것(외부 파일 없음). 순위 화면은 예시. */
(() => {
  const T = window.THREE, $ = (id) => document.getElementById(id);
  const SCH = window.SCHOOLS || [];
  const ITEM = {
    horse: { name: '승마', verb: '승마 타임' }, swim: { name: '수영', verb: '수영 타임' }, golf: { name: '골프', verb: '골프 타임' },
    violin: { name: '오케스트라', verb: '오케스트라 타임' }, drum: { name: '국악', verb: '국악 타임' }, robot: { name: '로봇', verb: '로봇 타임' },
    carrot: { name: '텃밭', verb: '텃밭 타임' }, tree: { name: '숲', verb: '숲 타임' }, bike: { name: '자전거', verb: '자전거 타임' },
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

  // ── 섬 ─────────────────────────────────────────────────────────
  const R = 13.6, PR = 12.7; // 섬 반지름, 버스가 다닐 수 있는 반지름
  const sea = add(new T.CircleGeometry(120, 48), C.sea, 0, -0.35, 0, scene, false); sea.rotation.x = -Math.PI / 2;
  add(cyl(R + 1, R + 1.5, 0.5, 64), C.sand, 0, -0.35, 0);
  add(cyl(R, R + 0.4, 0.7, 64), C.grass, 0, -0.3, 0);
  const waves = [];
  for (let i = 0; i < 3; i++) { const w = add(new T.RingGeometry(R + 1.6, R + 1.75, 72), M('#ffffff'), 0, -0.3, 0, scene, false); w.rotation.x = -Math.PI / 2; w.material = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5 }); waves.push(w); }
  const road = add(new T.RingGeometry(6.6, 7.8, 80), C.road, 0, 0.06, 0, scene, false); road.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; const d = add(box(0.06, 0.02, 0.4), C.white, Math.cos(a) * 7.2, 0.08, Math.sin(a) * 7.2, scene, false); d.rotation.y = -a; }
  // 운동장
  const field = add(new T.CircleGeometry(2.6, 32), C.grass2, 0, 0.055, -3.6, scene, false); field.rotation.x = -Math.PI / 2;

  const colliders = []; // {x,z,r}
  function tree(x, z, s = 1, m = C.tree) { const g = grp(); g.position.set(x, 0, z); g.scale.setScalar(s); add(cyl(0.08, 0.11, 0.6, 6), C.trunk, 0, 0.3, 0, g); add(new T.IcosahedronGeometry(0.55, 0), m, 0, 0.95, 0, g); colliders.push({ x, z, r: 0.42 * s }); return g; }
  function house(a, r, roofMat) { const g = grp(); const x = Math.cos(a) * r, z = Math.sin(a) * r; g.position.set(x, 0, z); g.rotation.y = -a + Math.PI / 2;
    add(box(1.3, 0.9, 1.1), C.white, 0, 0.45, 0, g); const s = new T.Shape(); s.moveTo(-0.8, 0); s.lineTo(0, 0.6); s.lineTo(0.8, 0); s.lineTo(-0.8, 0);
    const rg = new T.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false }); rg.translate(0, 0, -0.65); add(rg, roofMat, 0, 0.9, 0, g); add(box(0.3, 0.3, 0.05), C.yellow, 0.3, 0.5, 0.56, g); colliders.push({ x, z, r: 0.85 }); return g; }
  house(3.75, 10.6, C.navy); house(4.25, 10.9, C.coral); house(0.4, 10.7, C.navy); house(5.6, 10.4, C.coral); house(2.2, 10.8, C.navy);
  [[4.6, -5.2, 1], [-4.8, -5.4, 1.1, C.tree2], [9.4, 3.6, 1.2], [-9.8, 2.4, 1.1, C.tree2], [3.8, 10.8, 1], [-4.6, 10.6, 1.2], [11.2, -2.6, 1, C.tree2], [-11.4, -3.8, 0.9],
    [7.4, -9.0, 1.1, C.tree2], [-8.0, -9.4, 1.2], [0.6, -11.6, 1], [11, 6.2, 0.9, C.tree2], [-10.6, 6.6, 1]].forEach((t) => tree(...t));

  // ── 학교 (교실 창문 6개 = 1~6학년) ─────────────────────────────────
  const SCHOOL_Z = -0.8, DROP = { x: 0, z: 2.5, r: 1.55 };
  const schoolG = grp(); schoolG.position.set(0, 0, SCHOOL_Z);
  add(box(4.4, 2.6, 2.4), C.white, 0, 1.3, 0, schoolG);
  { const s = new T.Shape(); s.moveTo(-2.6, 0); s.lineTo(0, 1.25); s.lineTo(2.6, 0); s.lineTo(-2.6, 0); const rg = new T.ExtrudeGeometry(s, { depth: 2.9, bevelEnabled: false }); rg.translate(0, 0, -1.45); add(rg, C.navy, 0, 2.6, 0, schoolG); }
  add(box(0.8, 1.05, 0.06), C.yellow, 0, 0.52, 1.21, schoolG);
  const winMats = [], winMeshes = [];
  for (let g = 0; g < 6; g++) { const mat = new T.MeshLambertMaterial({ color: '#5b6f9e', emissive: '#ffb800', emissiveIntensity: 0 }); winMats[g] = mat; winMeshes[g] = add(box(0.72, 0.5, 0.06), mat, 0, 0, 1.21, schoolG); }
  // 아래층 창 위치를 깔끔하게: 1학년 왼쪽, 2학년 문 위, 3학년 오른쪽
  winMeshes[0].position.set(-1.5, 0.75, 1.21); winMeshes[1].position.set(0, 1.42, 1.215); winMeshes[1].scale.set(0.8, 0.55, 1); winMeshes[2].position.set(1.5, 0.75, 1.21);
  winMeshes[3].position.set(-1.5, 1.95, 1.21); winMeshes[4].position.set(0, 2.08, 1.21); winMeshes[4].scale.set(1, 0.7, 1); winMeshes[5].position.set(1.5, 1.95, 1.21);
  let namePlate = null;
  function setNamePlate() {
    if (namePlate) { schoolG.remove(namePlate); namePlate.material.map.dispose(); namePlate.material.dispose(); }
    namePlate = new T.Mesh(new T.PlaneGeometry(1.5, 0.34), label(school.short, 1.5, 0.34, '#1b3a8c', '#ffffff', 0.62)); namePlate.position.set(0, 2.98, 1.0); namePlate.rotation.x = -0.45; schoolG.add(namePlate);
  }
  add(cyl(0.035, 0.035, 1.5, 6), C.dark, 1.9, 3.3, 0.6, schoolG);
  const flagPivot = grp(schoolG); flagPivot.position.set(1.9, 3.85, 0.6); add(box(0.7, 0.4, 0.03), C.yellow, 0.35, 0, 0, flagPivot);
  colliders.push({ x: -1.2, z: SCHOOL_Z, r: 1.45 }, { x: 1.2, z: SCHOOL_Z, r: 1.45 });
  // 정류장 (노란 원 + 표지판)
  const dropDisk = add(new T.CircleGeometry(DROP.r, 40), new T.MeshLambertMaterial({ color: '#ffd45c', transparent: true, opacity: 0.55 }), DROP.x, 0.07, DROP.z, scene, false); dropDisk.rotation.x = -Math.PI / 2;
  const dropRing = add(new T.RingGeometry(DROP.r - 0.12, DROP.r, 48), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }), DROP.x, 0.08, DROP.z, scene, false); dropRing.rotation.x = -Math.PI / 2;
  const stopSign = grp(); stopSign.position.set(DROP.x + 1.9, 0, DROP.z - 0.2);
  add(cyl(0.04, 0.04, 1.3, 6), C.dark, 0, 0.65, 0, stopSign);
  { const p = new T.Mesh(new T.PlaneGeometry(0.8, 0.36), label('정류장', 0.8, 0.36, '#ffd45c', '#1b3a8c', 0.6)); p.position.set(0, 1.3, 0.03); stopSign.add(p); }
  colliders.push({ x: DROP.x + 1.9, z: DROP.z - 0.2, r: 0.18 });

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

  // 학교 옆 특색 소품 (오늘의 학교에 따라 바뀜)
  let propG = null;
  const PROP = { x: -4.3, z: 0.6 };
  function setProp() {
    if (propG) scene.remove(propG);
    propG = grp(); propG.position.set(PROP.x, 0, PROP.z);
    add(cyl(0.95, 1.05, 0.14, 20), C.sand, 0, 0.07, 0, propG);
    if (school.item === 'horse') { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add(box(0.06, 0.36, 0.06), C.white, Math.cos(a) * 0.95, 0.25, Math.sin(a) * 0.95, propG); } }
    const m = featModel(school.item); m.scale.setScalar(1.05); m.position.y = 0.12; m.rotation.y = 0.6; propG.add(m); propG.userData.m = m;
  }
  colliders.push({ x: PROP.x, z: PROP.z, r: 1.0 });

  // ── 버스 ───────────────────────────────────────────────────────
  const bus = grp();
  add(box(1.5, 0.72, 0.74), C.yellow, 0, 0.56, 0, bus);
  add(box(1.22, 0.24, 0.76), C.navy, -0.05, 0.72, 0, bus);
  add(box(0.04, 0.24, 0.6), C.navy, 0.76, 0.72, 0, bus);
  [1, -1].forEach((sd) => { const m = new T.Mesh(new T.PlaneGeometry(1.12, 0.2), label('작은학교 이음', 1.12, 0.2, '#1b3a8c', '#ffffff', 0.62)); m.position.set(-0.04, 0.47, 0.372 * sd); if (sd < 0) m.rotation.y = Math.PI; bus.add(m); });
  [[0.77, 0.4, 0.26], [0.77, 0.4, -0.26]].forEach(([x, y, z]) => add(box(0.03, 0.1, 0.12), M('#fff6c2', '#ffe58a'), x, y, z, bus, false));
  const busWheels = [[-0.48, 0.38], [0.48, 0.38], [-0.48, -0.38], [0.48, -0.38]].map(([x, z]) => { const w = add(cyl(0.17, 0.17, 0.1, 10), C.dark, x, 0.19, z, bus); w.rotation.x = Math.PI / 2; return w; });
  const busBody = bus.children.slice();
  const feverGlow = add(new T.RingGeometry(0.9, 1.15, 32), new T.MeshBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0 }), 0, 0.09, 0, bus, false); feverGlow.rotation.x = -Math.PI / 2;

  function makeCar() {
    const g = grp(); const b = grp(g);
    add(box(0.8, 0.3, 0.64), C.yellow, 0, 0.36, 0, b);
    add(box(0.82, 0.07, 0.66), C.navy, 0, 0.53, 0, b);
    [[-0.26, 0.3], [0.26, 0.3], [-0.26, -0.3], [0.26, -0.3]].forEach(([x, z]) => { const w = add(cyl(0.12, 0.12, 0.08, 8), C.dark, x, 0.13, z, b); w.rotation.x = Math.PI / 2; });
    const slot = grp(b); slot.position.y = 0.42;
    g.userData = { b, slot };
    return g;
  }

  // ── 상태 ───────────────────────────────────────────────────────
  const st = {
    mode: 'title', t: 0, left: GAME_LEN, score: 0, best: 0, h: -Math.PI / 2, x: 0, z: 6, v: 4.4,
    cars: [], waiting: [], flyers: [], yard: [], path: { x: [], z: [], d: [], total: 0 },
    delivered: 0, gradeDel: [0, 0, 0, 0, 0, 0], kidsTotal: 0, maxLen: 0, fever: 0, feverMult: 1, item: null, itemNext: 6, itemTimes: 0,
    unload: null, combo: 0, comboT: 0, shake: 0, fovKick: 0, bumpCd: 0, allDone: false, held: false, sx: 0, sy: 0, keys: 0, steered: 0, crashT: 0, slow: 1,
  };

  // ── 소리 (Web Audio 직접 합성) ──────────────────────────────────
  const A = { ctx: null, out: null, sfx: null, mus: null, on: true, timer: null, eng: null };
  try { A.on = localStorage.getItem('ieum-bus-sound') !== 'off'; } catch (e) {}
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
  const SFX = {
    pick(combo) { const t = now(), f = pent(7 + Math.min(combo, 12)); tone('square', t, 0.09, f, 0.16, { type: 'lowpass', f: 3000, q: 1 }); tone('sine', t + 0.04, 0.14, f * 2, 0.14); },
    dog() { const t = now(); [0, 0.16].forEach((d) => { tone('square', t + d, 0.12, (f, s) => { f.setValueAtTime(380, s); f.exponentialRampToValueAtTime(190, s + 0.11); }, 0.22, { f: 900, q: 2 }); noise(t + d, 0.06, 1400, 0.15); }); },
    cat() { tone('sawtooth', now(), 0.5, (f, t) => { f.setValueAtTime(460, t); f.linearRampToValueAtTime(760, t + 0.18); f.linearRampToValueAtTime(420, t + 0.5); }, 0.18, { f: (q, t) => { q.setValueAtTime(900, t); q.linearRampToValueAtTime(1700, t + 0.2); q.linearRampToValueAtTime(900, t + 0.5); }, q: 5 }); },
    duck() { const t = now(); [0, 0.15].forEach((d) => tone('sawtooth', t + d, 0.12, (f, s) => { f.setValueAtTime(280, s); f.linearRampToValueAtTime(220, s + 0.12); }, 0.22, { f: 1150, q: 7 })); },
    rabbit() { const t = now(); [0, 0.07, 0.14].forEach((d, i) => tone('sine', t + d, 0.06, 1200 + i * 300, 0.12)); },
    unload(i) { const t = now(); tone('triangle', t, 0.16, pent(10 + (i % 10)), 0.16); tone('sine', t, 0.25, pent(15 + (i % 10)), 0.07); },
    light() { const t = now(); [0, 0.08, 0.16, 0.24].forEach((d, i) => { tone('sine', t + d, 0.6, pent(12 + i * 2), 0.14); tone('triangle', t + d, 0.3, pent(17 + i * 2), 0.05); }); },
    bump() { const t = now(); tone('sine', t, 0.18, (f, s) => { f.setValueAtTime(160, s); f.exponentialRampToValueAtTime(60, s + 0.16); }, 0.35); noise(t, 0.08, 500, 0.2); },
    splash() { const t = now(); noise(t, 0.5, (f, s) => { f.setValueAtTime(2500, s); f.exponentialRampToValueAtTime(400, s + 0.5); }, 0.3, 0.8); tone('sine', t, 0.2, (f, s) => { f.setValueAtTime(900, s); f.exponentialRampToValueAtTime(300, s + 0.2); }, 0.12); },
    crash() { const t = now(); noise(t, 0.7, (f, s) => { f.setValueAtTime(1800, s); f.exponentialRampToValueAtTime(120, s + 0.7); }, 0.5, 0.7, 'lowpass'); tone('square', t, 0.6, (f, s) => { f.setValueAtTime(440, s); f.exponentialRampToValueAtTime(70, s + 0.6); }, 0.18, { type: 'lowpass', f: 1200, q: 1 }); [0.1, 0.22, 0.34].forEach((d, i) => tone('sine', t + d, 0.25, 1600 - i * 300, 0.06)); },
    item() { const t = now(); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone('square', t + i * 0.055, 0.14, note(n + 12), 0.1, { type: 'lowpass', f: 4000, q: 1 })); [0, 0.1, 0.2, 0.3].forEach((d) => tone('sine', t + 0.35 + d, 0.08, 2600 + Math.random() * 1500, 0.05)); },
    tick(hi) { tone('square', now(), 0.05, hi ? 1320 : 990, 0.08, { type: 'lowpass', f: 3000, q: 1 }); },
    count(go) { const t = now(); tone('square', t, go ? 0.5 : 0.16, go ? 1046 : 523, 0.14, { type: 'lowpass', f: 3000, q: 1 }); if (go) tone('square', t, 0.5, 1568, 0.08, { type: 'lowpass', f: 3000, q: 1 }); },
    bell() { const t = now(); [7, 4, 5, 0, 0, 5, 7, 4].forEach((n, i) => { const tt = t + i * 0.32; tone('sine', tt, 1.1, note(n + 12), 0.14); tone('sine', tt, 0.6, note(n + 24), 0.04); }); },
    fanfare() { const t = now(); [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [7, 0.52], [12, 0.62]].forEach(([n, d]) => { tone('square', t + d, 0.3, note(n + 12), 0.1, { type: 'lowpass', f: 3500, q: 1 }); tone('sawtooth', t + d, 0.3, note(n), 0.05, { type: 'lowpass', f: 1500, q: 1 }); }); },
  };
  function sfx(name, ...a) { if (A.ctx && A.on && A.ctx.state === 'running') SFX[name](...a); }
  // 배경 음악: 직접 작곡한 4마디 반복 (빠른 템포, 판이 진행될수록 조금씩 빨라짐)
  const SONG = { lead: [12, -1, 9, 12, 14, -1, 12, 9, 7, -1, 9, -1, 4, 7, -1, -1, 9, -1, 7, 9, 12, -1, 14, 16, 14, -1, 12, -1, 9, 12, -1, -1, 12, -1, 9, 12, 14, -1, 16, 19, 16, -1, 14, -1, 12, 14, -1, -1, 16, 14, 12, -1, 9, -1, 7, 9, 12, -1, -1, -1, -1, -1, -1, -1],
    bass: [0, -3, 5, 7], chord: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]] };
  function musicStart() {
    if (!A.ctx || A.timer) return;
    let step = 0, next = A.ctx.currentTime + 0.1;
    A.timer = setInterval(() => {
      if (!A.ctx || A.ctx.state !== 'running') return;
      const bpm = 138 + (st.mode === 'play' ? (GAME_LEN - st.left) * 0.35 : 0) + (st.fever > 0 ? 10 : 0), s16 = 60 / bpm / 4;
      while (next < A.ctx.currentTime + 0.25) {
        const bar = Math.floor(step / 16) % 4, i = step % 16, li = step % 64;
        if (A.on && st.mode !== 'end') {
          if (i % 4 === 0) { tone('sine', next, 0.16, (f, t) => { f.setValueAtTime(150, t); f.exponentialRampToValueAtTime(45, t + 0.14); }, 0.4, null, A.mus); }
          if (i % 4 === 2) noise(next, 0.04, 8000, 0.08, 1, 'highpass', A.mus);
          if (i === 4 || i === 12) noise(next, 0.12, 1800, 0.12, 0.8, 'bandpass', A.mus);
          if (i % 2 === 0) tone('square', next, s16 * 1.6, note(SONG.bass[bar] - 24 + (i % 4 === 2 ? 12 : 0)), 0.09, { type: 'lowpass', f: 700, q: 2 }, A.mus);
          if (i === 0 || i === 8) SONG.chord[bar].forEach((n) => tone('triangle', next, s16 * 6, note(n), 0.035, null, A.mus));
          const ln = SONG.lead[li]; if (ln >= 0) tone('square', next, s16 * 1.8, note(ln + 12), 0.05, { type: 'lowpass', f: 2800, q: 1 }, A.mus);
          if (st.fever > 0) { const c = SONG.chord[bar]; tone('square', next, s16 * 0.9, note(c[i % 3] + 24), 0.035, { type: 'lowpass', f: 5000, q: 1 }, A.mus); }
        }
        next += s16; step++;
      }
    }, 60);
  }
  function engineSet(on) {
    if (!A.ctx) return;
    if (on && !A.eng) { const c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = 0.0001; o.connect(f); o2.connect(f); f.connect(g); g.connect(A.sfx); o.start(); o2.start(); g.gain.setTargetAtTime(0.05, c.currentTime, 0.2); A.eng = { o, o2, g, f }; }
    if (!on && A.eng) { const e = A.eng; e.g.gain.setTargetAtTime(0.0001, A.ctx.currentTime, 0.1); setTimeout(() => { try { e.o.stop(); e.o2.stop(); } catch (x) {} }, 500); A.eng = null; }
  }
  const SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function sndUI() { $('snd2').innerHTML = A.on ? SND_ON : SND_OFF; }
  $('snd2').addEventListener('click', (e) => { e.stopPropagation(); audioInit(); A.on = !A.on; if (A.out) A.out.gain.value = A.on ? 0.8 : 0; try { localStorage.setItem('ieum-bus-sound', A.on ? 'on' : 'off'); } catch (x) {} sndUI(); });
  sndUI();
  const vib = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  // ── 화면 효과: 떠오르는 글자, 조각 ───────────────────────────────
  const fxEl = $('fx'), floats = [];
  function floatText(text, x, y, z, cls, life = 0.9) { const el = document.createElement('div'); el.className = 'ft ' + (cls || ''); el.textContent = text; fxEl.appendChild(el); floats.push({ el, p: new T.Vector3(x, y, z), t: 0, life }); }
  const parts = [], partGeo = box(0.12, 0.12, 0.12);
  for (let i = 0; i < 120; i++) { const m = new T.Mesh(partGeo, C.yellow); m.visible = false; scene.add(m); parts.push({ m, v: new T.Vector3(), t: 0, life: 0 }); }
  let partI = 0;
  function burst(x, y, z, colors, n = 10, sp = 3, up = 3) { for (let k = 0; k < n; k++) { const p = parts[partI++ % parts.length]; p.m.material = M(colors[k % colors.length]); p.m.position.set(x, y, z); p.m.visible = true; p.m.scale.setScalar(0.6 + Math.random() * 0.8);
    const a = Math.random() * Math.PI * 2, s = sp * (0.4 + Math.random()); p.v.set(Math.cos(a) * s, up * (0.6 + Math.random()), Math.sin(a) * s); p.t = 0; p.life = 0.6 + Math.random() * 0.5; } }
  const flash = $('flash');
  function flashScreen(op = 0.5) { flash.style.transition = 'none'; flash.style.opacity = op; requestAnimationFrame(() => { flash.style.transition = 'opacity .35s'; flash.style.opacity = 0; }); }
  let toastTimer = 0;
  function toast(title, sub, secs = 3.2) { const el = $('toast'); el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub || ''; el.querySelector('span').style.display = sub ? 'block' : 'none'; el.classList.add('on'); toastTimer = secs; }

  // ── 경로(버스가 지나간 길) — 칸들이 이 길을 따라옴 ─────────────────
  function pathReset() { const p = st.path; p.x = [st.x]; p.z = [st.z]; p.d = [0]; p.total = 0;
    // 버스 뒤로 곧은 길을 미리 깔아 둠
    for (let i = 1; i <= 80; i++) { p.x.unshift(st.x - Math.cos(st.h) * i * 0.2); p.z.unshift(st.z - Math.sin(st.h) * i * 0.2); }
    p.d = p.x.map((_, i) => i * 0.2); p.total = p.d[p.d.length - 1]; }
  function pathPush() { const p = st.path, n = p.x.length - 1, dx = st.x - p.x[n], dz = st.z - p.z[n], dd = Math.hypot(dx, dz); if (dd < 0.04) return;
    p.total += dd; p.x.push(st.x); p.z.push(st.z); p.d.push(p.total);
    const need = (st.cars.length + 4) * 1.0 + 4; if (p.x.length > 3000) { let cut = 0; while (cut < p.x.length - 10 && p.total - p.d[cut] > need) cut++; cut = Math.max(0, cut - 5); if (cut > 500) { p.x.splice(0, cut); p.z.splice(0, cut); p.d.splice(0, cut); } } }
  const tmp = { x: 0, z: 0 };
  function pathAt(back) { const p = st.path, target = p.total - back; let lo = 0, hi = p.d.length - 1; if (target <= p.d[0]) { tmp.x = p.x[0]; tmp.z = p.z[0]; return tmp; }
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p.d[mid] < target) lo = mid; else hi = mid; }
    const seg = p.d[hi] - p.d[lo] || 1, k = (target - p.d[lo]) / seg; tmp.x = p.x[lo] + (p.x[hi] - p.x[lo]) * k; tmp.z = p.z[lo] + (p.z[hi] - p.z[lo]) * k; return tmp; }
  const GAP0 = 1.12, GAP = 0.9;

  // ── 태우기 ─────────────────────────────────────────────────────
  function needWeights() { const g = school.grades; const onBoard = [0, 0, 0, 0, 0, 0]; st.cars.forEach((c) => { if (c.grade >= 0) onBoard[c.grade]++; }); st.waiting.forEach((w) => { if (w.grade >= 0) onBoard[w.grade]++; });
    return g.map((n, i) => Math.max(0, n - st.gradeDel[i] - onBoard[i])); }
  function pickGrade() { let w = needWeights(); let sum = w.reduce((a, b) => a + b, 0); if (!sum) { w = school.grades.slice(); sum = w.reduce((a, b) => a + b, 0); }
    let r = Math.random() * sum; for (let i = 0; i < 6; i++) { r -= w[i]; if (r <= 0) return i; } return 5; }
  function freeSpot(minBus = 3.2) {
    for (let tries = 0; tries < 60; tries++) {
      const a = Math.random() * Math.PI * 2, r = 3.2 + Math.random() * (PR - 4.2), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - st.x, z - st.z) < minBus) continue;
      if (Math.hypot(x - DROP.x, z - DROP.z) < 2.6) continue;
      if (colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.6)) continue;
      if (st.waiting.some((w) => Math.hypot(x - w.x, z - w.z) < 1.0)) continue;
      return { x, z };
    } return null;
  }
  function spawnRider(x, z, forceAnimal) {
    const animal = forceAnimal || Math.random() < 0.2;
    let type, grade = -1, g;
    if (animal) { type = ANIMALS[(Math.random() * 4) | 0]; g = ANIMAL_MAKE[type](); }
    else { type = 'kid'; grade = pickGrade(); g = kid(SHIRTS[(Math.random() * SHIRTS.length) | 0], Math.random() < 0.5 ? C.yellow : C.navy, Math.random() < 0.5); }
    g.position.set(x, 0, z); g.rotation.y = Math.random() * 6.28; scene.add(g); g.scale.setScalar(0.01);
    const ring = add(new T.RingGeometry(0.36, 0.48, 24), new T.MeshBasicMaterial({ color: animal ? '#ffffff' : '#ffd45c', transparent: true, opacity: 0.9 }), x, 0.09, z, scene, false); ring.rotation.x = -Math.PI / 2;
    st.waiting.push({ g, ring, type, grade, x, z, t: 0, ph: Math.random() * 6 });
  }
  function spawnGroup() {
    const s = freeSpot(); if (!s) return;
    const n = Math.random() < 0.45 ? 1 : Math.random() < 0.7 ? 2 : 3, a = Math.random() * Math.PI;
    for (let i = 0; i < n; i++) { const x = s.x + Math.cos(a) * (i - (n - 1) / 2) * 0.95, z = s.z + Math.sin(a) * (i - (n - 1) / 2) * 0.95;
      if (Math.hypot(x, z) > PR - 0.8 || colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.4)) continue; spawnRider(x, z); }
  }
  function removeWaiting(w) { scene.remove(w.g); scene.remove(w.ring); w.ring.geometry.dispose(); w.ring.material.dispose(); }
  function addCar(rider, type, grade) {
    const g = makeCar(); const slot = g.userData.slot; rider.position.set(0, 0, 0); rider.rotation.set(0, Math.PI / 2, 0); rider.scale.setScalar(1.35); slot.add(rider);
    const back = GAP0 + st.cars.length * GAP, p = pathAt(back); g.position.set(p.x, 0, p.z);
    st.cars.push({ g, rider, type, grade, born: 0 }); st.maxLen = Math.max(st.maxLen, st.cars.length + 1);
  }
  function pickUp(w) {
    removeWaiting(w); scene.remove(w.g);
    st.combo = st.comboT > 0 ? st.combo + 1 : 0; st.comboT = 2.2;
    addCar(w.g, w.type, w.grade);
    const pts = 5 * st.feverMult; st.score += pts;
    burst(w.x, 0.6, w.z, w.type === 'kid' ? ['#ffd45c', '#ffffff', '#1b3a8c'] : ['#ffffff', '#ffd45c', '#ff8a65'], 10, 2.6, 3);
    floatText(st.combo >= 2 ? `+${pts}  ${st.combo + 1}연속!` : `+${pts}`, w.x, 1.2, w.z, st.feverMult > 1 ? 'gold' : '');
    sfx('pick', st.combo); if (w.type !== 'kid') setTimeout(() => sfx(w.type), 60);
    st.fovKick = Math.min(st.fovKick + 2.2, 6); vib(12);
  }

  // ── 내려 주기 ──────────────────────────────────────────────────
  const DOOR = new T.Vector3(0, 0.3, SCHOOL_Z + 1.3);
  function startUnload() {
    const n = st.cars.length; if (!n) return;
    const bonus = 10 * n * (n + 1) / 2 * st.feverMult; st.score += bonus;
    st.unload = { left: n, t: 0, i: 0 };
    floatText(`+${bonus}`, DROP.x, 2.2, DROP.z, 'big', 1.3);
    floatText(n >= 2 ? `${n}명 한꺼번에 등교!` : '등교 완료!', DROP.x, 3.0, DROP.z, '', 1.3);
    st.shake = Math.max(st.shake, 0.15); vib([20, 30, 20]);
  }
  function unloadOne() {
    const c = st.cars.pop(); if (!c) return;
    const wp = new T.Vector3(); c.rider.getWorldPosition(wp);
    c.g.userData.slot.remove(c.rider); scene.remove(c.g);
    c.rider.position.copy(wp); c.rider.scale.setScalar(1.1); scene.add(c.rider);
    let to;
    if (c.type === 'kid') to = DOOR.clone().add(new T.Vector3((Math.random() - 0.5) * 0.4, 0, 0));
    else { const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 1.6; to = new T.Vector3(Math.cos(a) * r, 0, -3.6 + Math.sin(a) * r * 0.9); }
    st.flyers.push({ o: c.rider, from: wp, to, t: 0, dur: 0.45, type: c.type, grade: c.grade });
    burst(wp.x, 0.5, wp.z, ['#ffd45c', '#1b3a8c'], 4, 1.5, 2);
    sfx('unload', st.unload ? st.unload.i : 0);
  }
  function landed(f) {
    if (f.type === 'kid') {
      scene.remove(f.o); st.delivered++; st.kidsTotal++;
      const gi = f.grade; st.gradeDel[gi]++;
      const tgt = school.grades[gi];
      if (st.gradeDel[gi] === tgt) { sfx('light'); floatText(`${gi + 1}학년 교실 불 켜짐!`, winMeshes[gi].getWorldPosition(new T.Vector3()).x, 3.4, SCHOOL_Z + 1.3, 'gold', 1.4); const wp = winMeshes[gi].getWorldPosition(new T.Vector3()); burst(wp.x, wp.y, wp.z + 0.2, ['#ffd45c', '#ffffff', '#ffc933'], 14, 2, 3); }
      if (!st.allDone && st.delivered >= school.students) { st.allDone = true; const b = 500 * st.feverMult; st.score += b; sfx('fanfare'); flashScreen(0.6); toast('전교생 등교 완료!', `${school.short} 전교생 ${school.students}명이 모두 왔어요. 보너스 +${b}`); for (let i = 0; i < 6; i++) setTimeout(() => burst((Math.random() - 0.5) * 4, 3.5, SCHOOL_Z + 1.4, ['#ffd45c', '#ff8a65', '#7fb2ff', '#ffffff', '#6cc28c'], 16, 3, 5), i * 120); }
      updWindows(); updHud();
    } else {
      f.o.position.copy(f.to); f.o.rotation.y = Math.random() * 6.28; st.yard.push({ o: f.o, ph: Math.random() * 6 });
      if (st.yard.length > 14) { const old = st.yard.shift(); scene.remove(old.o); }
    }
  }
  function updWindows() {
    for (let i = 0; i < 6; i++) { const tgt = school.grades[i], m = winMats[i];
      if (!tgt) { m.color.set('#8e9bbd'); m.emissiveIntensity = 0; continue; }
      const k = Math.min(1, st.gradeDel[i] / tgt); m.color.set('#5b6f9e').lerp(new T.Color('#ffd45c'), k); m.emissiveIntensity = k >= 1 ? 1.1 : k * 0.35; }
  }

  // ── 특색 아이템 ────────────────────────────────────────────────
  function spawnItem() {
    const s = freeSpot(4); if (!s) return;
    const g = grp(); g.position.set(s.x, 0, s.z);
    const m = featModel(school.item); m.scale.setScalar(0.85); g.add(m);
    const ring = add(new T.RingGeometry(0.6, 0.85, 32), new T.MeshBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0.85 }), 0, 0.1, 0, g, false); ring.rotation.x = -Math.PI / 2;
    const beam = add(cyl(0.5, 0.7, 4, 16, 1), new T.MeshBasicMaterial({ color: '#ffd45c', transparent: true, opacity: 0.18, depthWrite: false }), 0, 2, 0, g, false);
    st.item = { g, m, ring, beam, x: s.x, z: s.z, t: 0 };
  }
  function eatItem() {
    const it = st.item; scene.remove(it.g); st.item = null; st.itemNext = 12; st.itemTimes++;
    st.fever = 7; st.feverMult = 2;
    burst(it.x, 0.8, it.z, ['#ffc933', '#ffffff', '#ff8a65'], 24, 4, 5); flashScreen(0.45);
    sfx('item'); vib([30, 40, 30]); st.fovKick = 7; st.shake = Math.max(st.shake, 0.18);
    const f = $('fever'); f.textContent = `${ITEM[school.item].verb}! 점수 2배`; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    toast(school.fact, st.itemTimes === 1 ? school.evidence : `특색 아이템 ${st.itemTimes}번째! 7초 동안 점수 2배`, st.itemTimes === 1 ? 5 : 2.6);
  }

  // ── 부딪힘 ─────────────────────────────────────────────────────
  function bounceFrom(nx, nz) { const dx = Math.cos(st.h), dz = Math.sin(st.h), dot = dx * nx + dz * nz; if (dot >= 0) return; const rx = dx - 2 * dot * nx, rz = dz - 2 * dot * nz; st.h = Math.atan2(rz, rx); }
  function dropTail(splash) {
    const c = st.cars.pop(); if (!c) return;
    const wp = new T.Vector3(); c.g.getWorldPosition(wp); scene.remove(c.g);
    if (c.grade >= 0) { /* 다시 길가로 */ }
    c.rider.position.copy(wp); c.rider.scale.setScalar(1.1); scene.add(c.rider);
    const out = new T.Vector3(wp.x, 0, wp.z).normalize().multiplyScalar(R + 2.2);
    st.flyers.push({ o: c.rider, from: wp.clone(), to: splash ? out : wp.clone().add(new T.Vector3(1, 0, 1)), t: 0, dur: 0.6, type: 'lost', grade: -1 });
  }
  function collide(dt) {
    st.bumpCd -= dt;
    const d = Math.hypot(st.x, st.z);
    if (d > PR) { const nx = -st.x / d, nz = -st.z / d; st.x = -nx * (PR - 0.05); st.z = -nz * (PR - 0.05); bounceFrom(nx, nz);
      if (st.bumpCd <= 0 && st.mode === 'play') { st.bumpCd = 0.5; st.shake = 0.3; sfx('bump'); vib(40);
        if (st.cars.length) { dropTail(true); setTimeout(() => sfx('splash'), 250); floatText('풍덩! 한 칸 떨어졌어요', st.x, 1.6, st.z, 'bad', 1.1); } else floatText('쿵!', st.x, 1.4, st.z, 'bad'); } }
    for (const c of colliders) { const dx = st.x - c.x, dz = st.z - c.z, dd = Math.hypot(dx, dz), r = c.r + 0.55; if (dd < r && dd > 0.0001) { const nx = dx / dd, nz = dz / dd; st.x = c.x + nx * r; st.z = c.z + nz * r; bounceFrom(nx, nz);
      if (st.bumpCd <= 0 && st.mode === 'play') { st.bumpCd = 0.35; st.shake = Math.max(st.shake, 0.14); sfx('bump'); vib(20); } } }
    if (st.mode !== 'play') return;
    // 꼬리 충돌
    const hx = st.x + Math.cos(st.h) * 0.72, hz = st.z + Math.sin(st.h) * 0.72;
    if (!st.promo) for (let i = 4; i < st.cars.length; i++) { const c = st.cars[i].g.position; if (Math.hypot(hx - c.x, hz - c.z) < 0.6) { crash(i); return; } }
  }
  function crash(i) {
    st.mode = 'crash'; st.crashT = 0; st.slow = 0.25; engineSet(false);
    sfx('crash'); vib([60, 40, 120]); st.shake = 0.6; flashScreen(0.7);
    burst(st.x, 0.8, st.z, ['#ffd45c', '#ffffff', '#e5484d', '#1b3a8c'], 30, 5, 6);
    floatText('꼬리에 쾅!', st.x, 2, st.z, 'big', 1.4);
    st.cars.forEach((c, k) => { const wp = new T.Vector3(); c.g.getWorldPosition(wp); c.vy = 3 + Math.random() * 3; c.vx = (Math.random() - 0.5) * 4; c.vz = (Math.random() - 0.5) * 4; c.spin = (Math.random() - 0.5) * 10; });
    st.endReason = 'crash';
  }

  // ── 조작 ───────────────────────────────────────────────────────
  const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), ndc = new T.Vector2(), hit = new T.Vector3();
  canvas.addEventListener('pointerdown', (e) => { st.held = true; st.sx = e.clientX; st.sy = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
  canvas.addEventListener('pointermove', (e) => { if (st.held) { st.sx = e.clientX; st.sy = e.clientY; } });
  const up = () => { st.held = false; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  window.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'a') st.keys = -1; if (e.key === 'ArrowRight' || e.key === 'd') st.keys = 1; if ((e.key === ' ' || e.key === 'Enter') && $('start').classList.contains('on')) $('go').click(); });
  window.addEventListener('keyup', (e) => { if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) st.keys = 0; });

  function steer(dt) {
    const rate = 3.9 * (st.fever > 0 ? 1.1 : 1);
    if (st.keys) { st.h += st.keys * rate * dt; st.steered += dt; return; }
    if (!st.held) return;
    const r = canvas.getBoundingClientRect(); ndc.set(((st.sx - r.left) / r.width) * 2 - 1, -((st.sy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam); if (!ray.ray.intersectPlane(ground, hit)) return;
    const dx = hit.x - st.x, dz = hit.z - st.z; if (Math.hypot(dx, dz) < 0.4) return;
    let diff = Math.atan2(dz, dx) - st.h; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    st.h += Math.max(-rate * dt, Math.min(rate * dt, diff)); st.steered += dt;
  }
  function autoSteer(dt, t) { // 첫 화면에서 혼자 도는 버스
    const tx = Math.cos(t * 0.35) * 9.5, tz = Math.sin(t * 0.35) * 9.5; let diff = Math.atan2(tz - st.z, tx - st.x) - st.h; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); st.h += Math.max(-2 * dt, Math.min(2 * dt, diff)); }

  // ── HUD ───────────────────────────────────────────────────────
  const gradesEl = $('grades');
  function buildGrades() { gradesEl.innerHTML = school.grades.map((n, i) => `<span class="${n ? '' : 'none'}" title="${i + 1}학년 ${n}명"><i></i><em>${i + 1}</em></span>`).join(''); }
  function updHud() {
    $('score').textContent = st.score.toLocaleString('ko-KR');
    $('att').innerHTML = `등교 <b>${Math.min(st.delivered, school.students)}</b>/${school.students}명`;
    $('train').textContent = `버스 ${st.cars.length + 1}칸`;
    [...gradesEl.children].forEach((el, i) => { const n = school.grades[i]; if (!n) return; const k = Math.min(1, st.gradeDel[i] / n); el.firstChild.style.height = (k * 100) + '%'; el.classList.toggle('full', k >= 1); });
  }
  let lastSec = -1;
  function updTime() { const s = Math.ceil(st.left); $('tfill').style.transform = `scaleX(${Math.max(0, st.left / GAME_LEN)})`; $('time').textContent = s; const hurry = st.left <= 10; $('time').classList.toggle('hurry', hurry); $('tbar').classList.toggle('hurry', hurry);
    if (hurry && s !== lastSec && st.mode === 'play' && s > 0) sfx('tick', s <= 3); lastSec = s; }

  // ── 판 시작·끝 ──────────────────────────────────────────────────
  function clearWorld() {
    st.cars.forEach((c) => scene.remove(c.g)); st.cars = [];
    st.waiting.forEach((w) => { removeWaiting(w); }); st.waiting = [];
    st.flyers.forEach((f) => scene.remove(f.o)); st.flyers = [];
    st.yard.forEach((y) => scene.remove(y.o)); st.yard = [];
    if (st.item) { scene.remove(st.item.g); st.item = null; }
  }
  function loadSchool(s) {
    school = s; setNamePlate(); setProp(); buildGrades();
    st.gradeDel = [0, 0, 0, 0, 0, 0]; st.delivered = 0; updWindows();
    try { st.best = +(localStorage.getItem('ieum-bus-best-' + school.slug) || 0); } catch (e) { st.best = 0; }
    const it = ITEM[school.item];
    $('sKicker').textContent = s === SCH[todayIdx] ? '오늘의 무대' : '다른 학교';
    $('sName').textContent = school.name;
    $('sMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · ${school.classes}학급`;
    $('sDot').textContent = it.name.slice(0, 2);
    $('sFeat').innerHTML = ''; $('sFeat').append(document.createTextNode(`특색 아이템: ${it.name}`), Object.assign(document.createElement('div'), { textContent: `먹으면 7초 동안 점수 2배. 전교생 ${school.students}명을 모두 태워 오면 보너스!`, style: 'font-weight:500;color:#4a5578;font-size:13px' }));
  }
  function titleMode() {
    clearWorld(); st.mode = 'title'; st.x = 0; st.z = 9; st.h = 0; st.v = 3.4; pathReset(); st.fever = 0; st.feverMult = 1;
    for (let i = 0; i < 4; i++) { const k = i === 1 ? dog() : kid(SHIRTS[i * 2], C.yellow, i % 2); addCar(k, i === 1 ? 'dog' : 'kid', -1); }
    $('hud').classList.remove('on'); $('end').classList.remove('on'); $('start').classList.add('on'); $('fever').classList.remove('on');
  }
  function startGame() {
    audioInit(); musicStart();
    clearWorld(); $('start').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on');
    Object.assign(st, { mode: 'count', t: 0, left: GAME_LEN, score: 0, x: 0, z: 5.6, h: 0, v: 4.4, delivered: 0, gradeDel: [0, 0, 0, 0, 0, 0], kidsTotal: 0, maxLen: 1, fever: 0, feverMult: 1, itemNext: 5, itemTimes: 0, unload: null, combo: 0, comboT: 0, allDone: false, steered: 0, slow: 1, endReason: null });
    pathReset(); updWindows(); updHud(); updTime(); $('best').textContent = `최고 ${st.best.toLocaleString('ko-KR')}`;
    $('hint').style.opacity = 1; $('toast').classList.remove('on');
    for (let i = 0; i < 4; i++) spawnGroup(); spawnRider(3.2, 5.6); spawnRider(4.6, 4.9);
    let n = 3; const cEl = $('count'); cEl.classList.add('on');
    const tickC = () => { cEl.innerHTML = `<span>${n > 0 ? n : '출발!'}</span>`; sfx('count', n <= 0); if (n <= 0) { st.mode = 'play'; engineSet(true); setTimeout(() => cEl.classList.remove('on'), 600); return; } n--; setTimeout(tickC, 650); };
    tickC();
  }
  function endGame() {
    st.mode = 'end'; engineSet(false); $('hud').classList.remove('on'); $('toast').classList.remove('on'); toastTimer = 0; $('fever').classList.remove('on');
    const newBest = st.score > st.best; if (newBest) { st.best = st.score; try { localStorage.setItem('ieum-bus-best-' + school.slug, st.score); } catch (e) {} }
    const r = $('eReason');
    if (st.endReason === 'crash') { r.textContent = '꼬리에 쾅! 다음엔 크게 돌아 봐요'; r.className = 'reason'; }
    else { r.textContent = st.allDone ? '딩동댕! 전교생 등교 완료' : '딩동댕! 수업 종이 울렸어요'; r.className = 'reason ok'; }
    $('eScore').textContent = st.score.toLocaleString('ko-KR') + '점';
    $('eBest').textContent = newBest && st.score > 0 ? '새 최고 기록이에요!' : `이 학교 최고 기록 ${st.best.toLocaleString('ko-KR')}점`;
    $('eKids').textContent = `${st.delivered}명`; $('eLen').textContent = `${st.maxLen}칸`;
    $('eClass').textContent = `${school.grades.filter((n, i) => n && st.gradeDel[i] >= n).length}/${school.grades.filter((n) => n).length}`;
    $('cName').textContent = school.name; $('cMeta').textContent = `${school.sido} ${school.sg} · 전교생 ${school.students}명 · ${school.classes}학급 · 선생님 ${school.teachers}명`;
    $('cTitle').textContent = school.title; $('cFirst').textContent = school.first;
    $('cEv').textContent = school.evidence;
    $('cTags').innerHTML = ''; school.tags.forEach((t) => $('cTags').append(Object.assign(document.createElement('span'), { textContent: t })));
    $('cPol').innerHTML = ''; school.pols.forEach((t) => $('cPol').append(Object.assign(document.createElement('span'), { textContent: t })));
    $('cPolL').style.display = school.pols.length ? '' : 'none'; $('cPol').style.display = school.pols.length ? '' : 'none';
    $('cLink').href = SITE + encodeURIComponent(school.slug);
    $('copied').textContent = '';
    showBoard();
    $('end').classList.add('on'); $('end').scrollTop = 0;
    if (st.endReason !== 'crash') sfx('bell');
  }
  // ── 이번 주 순위 (서버: /api/game, 합계만 저장) ─────────────────
  const SIDOS = ['서울', '전남광주', '부산', '대구', '인천', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '경북', '경남', '제주'];
  const B = { list: null, byLabel: new Map(), data: null, tab: 'r', gave: false };
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const schoolLabel = (r) => `${r[1]} · ${r[2]} ${r[3]}`;
  $('gSido').innerHTML = '<option value="">고르기</option>' + SIDOS.map((s) => `<option>${s}</option>`).join('');
  async function loadList() {
    if (B.list) return; try { B.list = await (await fetch('/api/game/schools')).json(); } catch (e) { B.list = []; }
    B.list.forEach((r) => B.byLabel.set(schoolLabel(r), r[0]));
    $('gList').innerHTML = B.list.map((r) => `<option value="${esc(schoolLabel(r))}"></option>`).join('');
  }
  function pickedSchool() { const v = $('gSchool').value.trim(); if (!v) return null; if (B.byLabel.has(v)) return B.byLabel.get(v); const hit = (B.list || []).filter((r) => r[1] === v || r[1].replace(/등학교$/, '') === v.replace(/등학교$/, '')); return hit.length === 1 ? hit[0][0] : undefined; }
  async function loadBoard() {
    const sd = $('gSido').value, sc = pickedSchool() || '';
    try { B.data = await (await fetch(`/api/game?sido=${encodeURIComponent(sd)}&school=${encodeURIComponent(sc)}`, { cache: 'no-store' })).json(); } catch (e) { B.data = { ready: false }; }
    renderBoard();
  }
  function renderBoard() {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === B.tab));
    const d = B.data, el = $('rank');
    if (!d) { el.innerHTML = '<li><span>순위를 불러오는 중…</span></li>'; return; }
    if (!d.ready) { el.innerHTML = '<li><span>순위 서버를 준비하고 있어요. 곧 열려요.</span></li>'; $('give').disabled = true; $('give').style.opacity = 0.5; return; }
    const n = (v) => Number(v).toLocaleString('ko-KR');
    let rows, mine;
    if (B.tab === 'r') { const my = $('gSido').value; rows = d.sido.map((r, i) => `<li class="${r.key === my ? 'me' : ''}"><b>${i + 1}</b><span>${esc(r.key)}</span><small>${n(r.plays)}판</small><em>${n(r.score)}</em></li>`);
      mine = d.mySido && !d.sido.some((r) => r.key === d.mySido.key) ? `<li class="me"><b>${d.mySido.rank}</b><span>${esc(d.mySido.key)}</span><small>${n(d.mySido.plays)}판</small><em>${n(d.mySido.score)}</em></li>` : ''; }
    else { const link = (r) => `<a href="/schools/${encodeURIComponent(r.key)}">${esc(r.name)}</a><small>${esc(r.sg)}</small>`; const my = pickedSchool();
      rows = d.school.map((r, i) => `<li class="${r.key === my ? 'me' : ''}"><b>${i + 1}</b>${link(r)}<em>${n(r.score)}</em></li>`);
      mine = d.mySchool && !d.school.some((r) => r.key === d.mySchool.key) ? `<li class="me"><b>${d.mySchool.rank}</b>${link(d.mySchool)}<em>${n(d.mySchool.score)}</em></li>` : ''; }
    el.innerHTML = rows.length ? rows.join('') + mine : '<li><span>이번 주 첫 점수를 보태 보세요!</span></li>';
  }
  function showBoard() {
    B.gave = false; $('gMsg').textContent = ''; $('give').disabled = false; $('give').style.opacity = 1; $('give').textContent = `내 점수 ${st.score.toLocaleString('ko-KR')}점 보태기`;
    const saved = ls('ieum-bus-sido'); if (saved && SIDOS.includes(saved)) $('gSido').value = saved;
    $('gSchool').value = `${school.name} · ${school.sido === '광주' || school.sido === '전남' ? '전남광주' : school.sido} ${school.sg}`;
    loadList().then(loadBoard);
  }
  $('give').addEventListener('click', async () => {
    if (B.gave) return; const sido = $('gSido').value; if (!sido) { $('gMsg').textContent = '우리 지역을 먼저 골라 주세요.'; return; }
    const sc = pickedSchool(); if (sc === undefined) { $('gMsg').textContent = '목록에서 학교를 골라 주세요. (비워 두면 지역에만 보태요)'; return; }
    if (st.score <= 0) { $('gMsg').textContent = '0점은 보탤 수 없어요. 한 판 더 해 봐요!'; return; }
    ls('ieum-bus-sido', sido); $('give').disabled = true;
    try { const r = await fetch('/api/game', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ score: st.score, sido, school: sc }) }); const j = await r.json();
      if (j.ok) { B.gave = true; $('give').textContent = '보탰어요!'; $('gMsg').textContent = sc ? `${sido}와 응원한 학교에 ${st.score.toLocaleString('ko-KR')}점을 보탰어요.` : `${sido}에 ${st.score.toLocaleString('ko-KR')}점을 보탰어요.`; sfx('light'); loadBoard(); }
      else { $('give').disabled = false; $('gMsg').textContent = j.why === 'fast' ? '조금 있다가 다시 눌러 주세요.' : '지금은 보탤 수 없어요. 잠시 뒤 다시 해 주세요.'; } }
    catch (e) { $('give').disabled = false; $('gMsg').textContent = '연결이 안 돼요. 잠시 뒤 다시 해 주세요.'; }
  });
  $('gSido').addEventListener('change', loadBoard);
  $('gSchool').addEventListener('change', loadBoard);
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { B.tab = b.dataset.t; renderBoard(); }));

  $('go').addEventListener('click', startGame);
  $('again').addEventListener('click', startGame);
  $('share').addEventListener('click', async () => {
    const text = `오늘의 작은학교는 ${school.name}(${school.sido} ${school.sg})!\n통학버스로 친구 ${st.delivered}명 등교시키고 ${st.score.toLocaleString('ko-KR')}점.\n${school.fact}`;
    const url = 'https://www.작은학교.kr/game';
    if (navigator.share) { try { await navigator.share({ title: '작은학교 통학버스', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + url); $('copied').textContent = '복사했어요. 카톡에 붙여 넣어 보세요.'; }
    catch (e) { $('copied').textContent = '복사가 안 되는 브라우저예요.'; }
  });
  { const sel = $('pickSchool'); sel.innerHTML = SCH.map((s, i) => `<option value="${i}"${i === todayIdx ? ' selected' : ''}>${i === todayIdx ? '오늘: ' : ''}${s.short} (${s.sg}, ${ITEM[s.item].name})</option>`).join('');
    sel.addEventListener('change', () => { loadSchool(SCH[+sel.value]); }); }
  $('resume').addEventListener('click', () => { $('pause').classList.remove('on'); paused = false; last = performance.now(); audioInit(); if (st.mode === 'play') engineSet(true); });
  let paused = false;
  document.addEventListener('visibilitychange', () => { if (document.hidden && (st.mode === 'play' || st.mode === 'count')) { paused = true; $('pause').classList.add('on'); engineSet(false); } });

  // ── 매 프레임 ──────────────────────────────────────────────────
  const camPos = new T.Vector3(0, 18, 24), camLook = new T.Vector3(0, 0, 0), vTmp = new T.Vector3();
  let clock = 0;
  function update(dt) {
    clock += dt;
    const playing = st.mode === 'play';
    if (playing) {
      st.t += dt; st.left -= dt; if (st.left <= 0) { st.left = 0; updTime(); st.endReason = 'time'; endGame(); return; }
      updTime();
      if (st.steered > 2.5) $('hint').style.opacity = 0;
      st.comboT -= dt;
      if (st.fever > 0) { st.fever -= dt; if (st.fever <= 0) { st.fever = 0; st.feverMult = 1; $('fever').classList.remove('on'); } }
      // 손님 채우기
      const want = 7 + Math.min(3, Math.floor(st.t / 15));
      if (st.waiting.length < want && Math.random() < dt * 3) spawnGroup();
      st.itemNext -= dt; if (!st.item && st.itemNext <= 0) spawnItem();
      if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('on'); }
    }
    if (st.mode === 'title') autoSteer(dt, clock);
    if (playing || st.mode === 'title') {
      if (playing) steer(dt);
      st.v = st.mode === 'title' ? 3.4 : (4.5 + 2.3 * Math.min(1, st.t / GAME_LEN)) * (st.fever > 0 ? 1.18 : 1);
      st.x += Math.cos(st.h) * st.v * dt; st.z += Math.sin(st.h) * st.v * dt;
      collide(dt); pathPush();
      if (A.eng) { const f = 55 + st.v * 9; A.eng.o.frequency.setTargetAtTime(f, A.ctx.currentTime, 0.1); A.eng.o2.frequency.setTargetAtTime(f * 0.5, A.ctx.currentTime, 0.1); }
    }
    if (st.mode === 'count') { /* 버스 대기 */ }
    // 버스 모형
    bus.position.set(st.x, 0, st.z); bus.rotation.y = -st.h;
    busWheels.forEach((w) => { w.rotation.y += st.v * dt * 4; });
    bus.position.y = Math.abs(Math.sin(clock * 18)) * 0.02 * (st.mode === 'play' ? 1 : 0.5);
    feverGlow.material.opacity = st.fever > 0 ? 0.55 + Math.sin(clock * 20) * 0.25 : 0;
    if (st.fever > 0 && Math.random() < 0.6) burst(st.x - Math.cos(st.h) * 0.8, 0.4, st.z - Math.sin(st.h) * 0.8, ['#ffc933', '#ffffff'], 1, 0.6, 1.5);
    // 칸들
    if (st.mode !== 'crash' && st.mode !== 'end') {
      st.cars.forEach((c, i) => { const back = GAP0 + i * GAP, p = pathAt(back); const x = p.x, z = p.z; const q = pathAt(back - 0.25); const h = Math.atan2(q.z - z, q.x - x);
        c.g.position.set(x, 0, z); c.g.rotation.y = -h; c.born += dt; const s = c.born < 0.3 ? 0.4 + 0.6 * Math.sin(c.born / 0.3 * Math.PI / 2) * 1.12 : 1; c.g.scale.setScalar(Math.min(1.12, s));
        c.rider.position.y = Math.abs(Math.sin(clock * 9 + i * 0.7)) * 0.06; const ud = c.rider.userData; if (ud.arms) { ud.arms[0].rotation.x = -2.6 + Math.sin(clock * 10 + i) * 0.4; } if (ud.tail) ud.tail.rotation.x = Math.sin(clock * 20) * 0.5; });
    } else if (st.mode === 'crash') {
      st.cars.forEach((c) => { c.g.position.x += c.vx * dt; c.g.position.z += c.vz * dt; c.g.position.y = Math.max(0, c.g.position.y + c.vy * dt); c.vy -= 14 * dt; c.g.rotation.x += c.spin * dt; c.g.rotation.z += c.spin * 0.7 * dt; });
      st.crashT += dt / st.slow; if (st.crashT > 0.5) st.slow = Math.min(1, st.slow + dt * 2); if (st.crashT > 1.7) endGame();
    }
    // 태우기·내리기
    if (playing) {
      const hx = st.x + Math.cos(st.h) * 0.6, hz = st.z + Math.sin(st.h) * 0.6, pr = st.fever > 0 ? 1.7 : 0.9;
      for (let i = st.waiting.length - 1; i >= 0; i--) { const w = st.waiting[i]; if (Math.hypot(hx - w.x, hz - w.z) < pr) { st.waiting.splice(i, 1); pickUp(w); } }
      if (st.item && Math.hypot(hx - st.item.x, hz - st.item.z) < 1.1) eatItem();
      if (!st.unload && st.cars.length && Math.hypot(st.x - DROP.x, st.z - DROP.z) < DROP.r) startUnload();
      updHud();
    }
    if (st.unload) { st.unload.t -= dt; while (st.unload && st.unload.t <= 0) { unloadOne(); st.unload.i++; st.unload.t += 0.06; if (!st.cars.length) st.unload = null; } }
    // 기다리는 친구들
    st.waiting.forEach((w) => { w.t += dt; const s = w.t < 0.35 ? Math.sin(w.t / 0.35 * Math.PI / 2) * 1.45 : 1.45; w.g.scale.setScalar(s); w.g.position.y = Math.abs(Math.sin(clock * 5 + w.ph)) * 0.12;
      const ud = w.g.userData; if (ud.arms) { ud.arms[0].rotation.x = -2.8 + Math.sin(clock * 9 + w.ph) * 0.5; } if (ud.tail) ud.tail.rotation.x = Math.sin(clock * 16 + w.ph) * 0.6;
      w.g.rotation.y = Math.atan2(-(st.z - w.z), st.x - w.x); w.ring.scale.setScalar(1 + Math.sin(clock * 6 + w.ph) * 0.12); });
    st.yard.forEach((y) => { y.o.position.y = Math.abs(Math.sin(clock * 4 + y.ph)) * 0.08; y.o.rotation.y += dt * 0.4 * Math.sin(y.ph); });
    // 날아가는 친구들
    for (let i = st.flyers.length - 1; i >= 0; i--) { const f = st.flyers[i]; f.t += dt / f.dur; const k = Math.min(1, f.t);
      f.o.position.lerpVectors(f.from, f.to, k); f.o.position.y = f.from.y * (1 - k) + f.to.y * k + Math.sin(k * Math.PI) * (f.type === 'lost' ? 2.2 : 1.6);
      if (f.type === 'lost') f.o.rotation.z += dt * 8;
      if (k >= 1) { st.flyers.splice(i, 1); if (f.type === 'lost') { scene.remove(f.o); burst(f.to.x, 0, f.to.z, ['#ffffff', '#9fc0ef'], 10, 1.5, 3); } else landed(f); } }
    // 아이템
    if (st.item) { const it = st.item; it.t += dt; it.m.rotation.y += dt * 2.2; it.m.position.y = 0.3 + Math.sin(clock * 4) * 0.15; it.ring.scale.setScalar(1 + Math.sin(clock * 8) * 0.15); it.beam.material.opacity = 0.14 + Math.sin(clock * 6) * 0.06;
      if (it.t > 0.05 && Math.random() < dt * 8) burst(it.x + (Math.random() - 0.5), 0.3, it.z + (Math.random() - 0.5), ['#ffc933', '#ffffff'], 1, 0.3, 2);
      if (it.t > 11) { scene.remove(it.g); st.item = null; st.itemNext = 4; } }
    if (propG && propG.userData.m) propG.userData.m.rotation.y = 0.6 + Math.sin(clock * 0.8) * 0.4;
    // 정류장 깜빡임
    const pulse = 0.5 + Math.sin(clock * 6) * 0.5;
    dropDisk.material.opacity = st.cars.length && playing ? 0.45 + pulse * 0.4 : 0.4; dropRing.scale.setScalar(1 + (st.cars.length && playing ? pulse * 0.08 : 0));
    flagPivot.rotation.y = Math.sin(clock * 2.4) * 0.25;
    waves.forEach((w, i) => { const k = ((clock * 0.25 + i / 3) % 1); w.scale.setScalar(1 + k * 0.08); w.material.opacity = 0.5 * (1 - k); });
    // 조각
    parts.forEach((p) => { if (!p.m.visible) return; p.t += dt; if (p.t > p.life) { p.m.visible = false; return; } p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); if (p.m.position.y < 0.05) { p.m.position.y = 0.05; p.v.multiplyScalar(0.6); p.v.y = Math.abs(p.v.y) * 0.4; } p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5; p.m.scale.multiplyScalar(1 - dt * 1.2); });
    // 카메라
    const aspect = cam.aspect, portrait = aspect < 0.9;
    if (st.promo && st.mode === 'play') {
      const fx = Math.cos(st.h), fz = Math.sin(st.h);
      const lx = st.x * 0.5, lz = st.z * 0.5 + 0.6; vTmp.set(lx + 2.5, 10.5, lz + 12.5); camPos.lerp(vTmp, 1 - Math.exp(-dt * 1.5)); camLook.lerp(vTmp.set(lx, 0.5, lz), 1 - Math.exp(-dt * 1.5)); void fx; void fz;
    } else if (st.mode === 'title' || st.mode === 'end') {
      const a = clock * 0.12; const rr = portrait ? 25 : 21; vTmp.set(Math.sin(a) * rr * 0.55, portrait ? 26 : 18, Math.cos(a) * rr * 0.4 + rr * 0.75); camPos.lerp(vTmp, 1 - Math.exp(-dt * 1.5)); camLook.lerp(vTmp.set(0, 0, portrait ? (st.mode === 'title' ? 8.5 : 6) : 2), 1 - Math.exp(-dt * 2));
    } else {
      const ahead = 1.4, tx = st.x + Math.cos(st.h) * ahead, tz = st.z + Math.sin(st.h) * ahead, lim = 6.5, lx = Math.max(-lim, Math.min(lim, tx)), lz = Math.max(-lim, Math.min(lim + 1, tz));
      const off = portrait ? [0, 21, 12.5] : [0, 15, 10.5];
      vTmp.set(lx + off[0], off[1], lz + off[2]); camPos.lerp(vTmp, 1 - Math.exp(-dt * 4)); camLook.lerp(vTmp.set(lx, 0, lz), 1 - Math.exp(-dt * 5));
    }
    st.shake = Math.max(0, st.shake - dt * 1.2); st.fovKick = Math.max(0, st.fovKick - dt * 10);
    cam.position.copy(camPos); if (st.shake > 0) cam.position.add(vTmp.set((Math.random() - 0.5) * st.shake * 2, (Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake * 2));
    cam.lookAt(camLook); const fov = (st.promo ? 40 : portrait ? 52 : 46) + st.fovKick + (st.fever > 0 ? 3 : 0); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix(); }
    sun.position.set(camLook.x + 9, 18, camLook.z + 8); sun.target.position.copy(camLook);
    // 떠오르는 글자
    const w = canvas.clientWidth, hgt = canvas.clientHeight;
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > f.life) { f.el.remove(); floats.splice(i, 1); continue; }
      vTmp.copy(f.p); vTmp.y += f.t * 1.4; vTmp.project(cam); const k = f.t / f.life;
      f.el.style.transform = `translate(${(vTmp.x * 0.5 + 0.5) * w}px,${(-vTmp.y * 0.5 + 0.5) * hgt}px) translate(-50%,-50%) scale(${k < 0.15 ? 0.6 + k / 0.15 * 0.5 : 1.1 - (k - 0.15) * 0.15})`; f.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1; }
  }

  function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();
  // 홍보 영상 찍기용(주소에 ?capture 가 있을 때만): 한 장씩 넘기며 렌더
  const CAP = /[?&]capture/.test(location.search);
  if (CAP) { document.body.classList.add('cap'); st.promo = true;
    window.__cap = { st, step(dt) { update(dt); renderer.render(scene, cam); }, play(i) { if (i != null) loadSchool(SCH[i]); startGame(); st.mode = 'play'; $('count').classList.remove('on'); }, resize: (w, h) => { renderer.setPixelRatio(1); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } }; }
  let last = performance.now();
  function frame(t) { const raw = Math.min(0.05, (t - last) / 1000); last = t; if (!paused) update(raw * (st.mode === 'crash' ? st.slow : 1)); renderer.render(scene, cam); requestAnimationFrame(frame); }
  loadSchool(school); titleMode(); if (!CAP) requestAnimationFrame(frame);
  })();
