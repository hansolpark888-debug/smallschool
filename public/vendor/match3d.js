/* 맞춤 학교 찾기(/match) 3D 장면 (2026-12-15). window.THREE(/vendor/three.min.js) 필요.
   캐릭터·소품은 블로그 그림 도구(/mnt/project-files/blog/art/lib.js)와 같음 = 첫 화면(ieum3d.js)·게임과 같은 치수·색. */
/* 블로그 그림용 캐릭터·소품 모음 (2026-12-08).
   메인 첫 화면(public/vendor/ieum3d.js)과 게임(public/games/*)의 아이·강아지·고양이·학교·버스를 같은 치수·색으로 옮긴 것.
   그림은 모두 코드로 만든 도형뿐(외부 이미지·사진 없음). window.ART = makeArt(THREE, scene) */
function makeArt(T, scene) {
  const cache = {};
  const M = (c, e) => { const k = c + (e || ''); if (!cache[k]) cache[k] = new T.MeshLambertMaterial(e ? { color: c, emissive: e, emissiveIntensity: 0.5 } : { color: c }); return cache[k]; };
  const C = { navy: M('#1b3a8c'), white: M('#ffffff'), yellow: M('#ffd45c'), grass: M('#a6dbb5'), sand: M('#f3e3bf'), road: M('#f7edd6'), sea: M('#9fc0ef'),
    tree: M('#4fae74'), tree2: M('#6cc28c'), pine: M('#3f9468'), trunk: M('#8a5a3b'), orange: M('#f6a35a'), brown: M('#c98b5a'), brown2: M('#8a5a3b'),
    dark: M('#17213f'), beak: M('#ff9a3c'), coral: M('#ff8a65'), pink: M('#f7a8c4'), sky: M('#7fb2ff'), purple: M('#c8a8f0'), red: M('#ef6a5b'),
    snow: M('#f6f9ff'), snow2: M('#e6eefb'), skin: M('#f6d2b0'), hair: M('#3a2a20'), win: M('#ffd45c', '#ffb800') };
  const add = (g, m, x = 0, y = 0, z = 0, p = scene, shadow = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; p.add(o); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const sph = (r, s = 10) => new T.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0));
  const cyl = (a, b, h, s = 10) => new T.CylinderGeometry(a, b, h, s);
  const grp = (p = scene) => { const g = new T.Group(); p.add(g); return g; };
  const mat = (c) => (typeof c === 'string' ? M(c) : c);

  // 아이: 메인 화면·게임과 같은 모양(앞 = +x, 가방은 등 쪽 -x). opts: { hat, scarf, pants, noBag }
  function kid(shirt, bag, girl, opts = {}) {
    const k = grp(), body = grp(k);
    add(box(0.2, 0.22, 0.14), mat(shirt), 0, 0.36, 0, body);
    add(box(0.17, 0.17, 0.17), C.skin, 0, 0.56, 0, body);
    add(box(0.18, 0.06, 0.18), C.hair, 0, 0.66, 0, body);
    if (girl) { add(box(0.07, 0.3, 0.19), C.hair, -0.09, 0.52, 0, body); [-0.095, 0.095].forEach((z) => add(box(0.12, 0.2, 0.03), C.hair, -0.02, 0.53, z, body)); }
    if (!opts.noBag) add(box(0.07, 0.15, 0.14), mat(bag), -0.13, 0.38, 0, body);
    if (opts.hat) { add(box(0.19, 0.08, 0.19), mat(opts.hat), 0, 0.68, 0, body); add(sph(0.045, 8), C.white, 0, 0.75, 0, body); }
    if (opts.scarf) add(box(0.21, 0.05, 0.16), mat(opts.scarf), 0, 0.48, 0, body);
    const pants = mat(opts.pants || C.navy);
    const legs = [-0.05, 0.05].map((z) => { const p = grp(body); p.position.set(0, 0.25, z); add(box(0.07, 0.2, 0.07), pants, 0, -0.1, 0, p); return p; });
    const arms = [-0.13, 0.13].map((z) => { const p = grp(body); p.position.set(0, 0.45, z); add(box(0.05, 0.18, 0.05), C.skin, 0, -0.09, 0, p); return p; });
    return { k, body, legs, arms };
  }
  function dog() { const g = grp(), b = grp(g);
    add(box(0.52, 0.26, 0.26), C.brown, 0, 0.36, 0, b); add(box(0.26, 0.24, 0.24), C.brown, 0.34, 0.5, 0, b); add(box(0.1, 0.08, 0.14), C.brown2, 0.5, 0.45, 0, b);
    [-0.13, 0.13].forEach((z) => add(box(0.08, 0.16, 0.05), C.brown2, 0.3, 0.52, z, b));
    const tail = grp(b); tail.position.set(-0.26, 0.45, 0); add(box(0.05, 0.22, 0.05), C.brown, 0, 0.1, 0, tail); tail.rotation.z = -0.5;
    const legs = [[-0.18, 0.09], [0.18, 0.09], [-0.18, -0.09], [0.18, -0.09]].map(([x, z]) => { const p = grp(b); p.position.set(x, 0.26, z); add(box(0.07, 0.24, 0.07), C.brown2, 0, -0.12, 0, p); return p; });
    return { g, body: b, legs, tail }; }
  function cat() { const g = grp(), b = grp(g);
    add(sph(0.22), C.orange, 0, 0.26, 0, b).scale.set(1.2, 1, 1); add(sph(0.16), C.orange, 0.26, 0.42, 0, b);
    [-0.08, 0.08].forEach((z) => { const e = add(new T.ConeGeometry(0.05, 0.1, 4), C.orange, 0.26, 0.57, z, b); });
    const tail = add(box(0.05, 0.3, 0.05), C.orange, -0.27, 0.42, 0, b); tail.rotation.z = 0.4;
    return { g, body: b }; }
  function flagMat() {
    const cv = document.createElement('canvas'); cv.width = 448; cv.height = 256;
    const g = cv.getContext('2d'), tex = new T.CanvasTexture(cv); if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    g.fillStyle = '#ffd45c'; g.fillRect(0, 0, cv.width, cv.height);
    const sc = cv.height * 0.8 / 56; g.translate(cv.width / 2 - 32 * sc, cv.height / 2 - 28 * sc); g.scale(sc, sc);
    g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#1b3a8c'; g.beginPath(); g.moveTo(6, 24); g.lineTo(32, 6); g.lineTo(58, 24); g.stroke();
    g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(24, 38, 11, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#1b3a8c'; g.beginPath(); g.arc(40, 38, 11, 0, Math.PI * 2); g.stroke();
    return new T.MeshLambertMaterial({ map: tex });
  }
  // 학교: 흰 건물 + 남색 지붕 + 노란 문 + 로고 깃발. opts.snow = 지붕 위 눈
  function school(opts = {}) { const s = grp();
    add(box(3.4, 1.9, 2.3), C.white, 0, 0.95, 0, s);
    const sh = new T.Shape(); sh.moveTo(-2.05, 0); sh.lineTo(0, 1.2); sh.lineTo(2.05, 0); sh.lineTo(-2.05, 0);
    const rg = new T.ExtrudeGeometry(sh, { depth: 2.8, bevelEnabled: false }); rg.translate(0, 0, -1.4); add(rg, C.navy, 0, 1.9, 0, s);
    if (opts.snow) { [-1, 1].forEach((sd) => { const p = add(box(1.3, 0.09, 2.86), C.snow, sd * 0.62, 2.83, 0, s); p.rotation.z = -sd * Math.atan2(1.2, 2.05); }); }
    add(box(0.66, 1.0, 0.06), C.yellow, 0, 0.5, 1.16, s);
    [-1.05, 1.05].forEach((x) => add(box(0.6, 0.48, 0.06), C.win, x, 1.15, 1.16, s));
    add(cyl(0.035, 0.035, 1.3, 6), C.dark, 0, 3.75, 0, s);
    const fp = grp(s); fp.position.set(0, 4.25, 0); const fm = flagMat();
    [1, -1].forEach((sd) => { const m = new T.Mesh(new T.PlaneGeometry(0.7, 0.4), fm); m.position.set(0.35, 0, 0.017 * sd); if (sd < 0) m.rotation.y = Math.PI; fp.add(m); });
    add(box(0.7, 0.4, 0.03), C.yellow, 0.35, 0, 0, fp);
    return s; }
  function bus() { const b = grp();
    add(box(1.5, 0.72, 0.74), C.yellow, 0, 0.56, 0, b); add(box(1.22, 0.24, 0.76), C.navy, -0.05, 0.72, 0, b); add(box(0.04, 0.24, 0.6), C.navy, 0.76, 0.72, 0, b);
    [[-0.48, 0.38], [0.48, 0.38], [-0.48, -0.38], [0.48, -0.38]].forEach(([x, z]) => { const w = add(cyl(0.17, 0.17, 0.1, 10), C.dark, x, 0.19, z, b); w.rotation.x = Math.PI / 2; });
    return b; }
  function tree(x, z, s = 1, m = C.tree) { const g = grp(); g.position.set(x, 0, z); g.scale.setScalar(s); add(cyl(0.08, 0.11, 0.6, 6), C.trunk, 0, 0.3, 0, g); add(new T.IcosahedronGeometry(0.55, 0), m, 0, 0.95, 0, g); return g; }
  // 눈 덮인 소나무(겨울)
  function pine(x, y, z, s = 1, snowy = true) { const g = grp(); g.position.set(x, y, z); g.scale.setScalar(s);
    add(cyl(0.07, 0.09, 0.4, 6), C.trunk, 0, 0.2, 0, g);
    [[0.55, 0.7, 0.55], [0.42, 0.6, 0.95], [0.28, 0.5, 1.3]].forEach(([r, h, y2]) => { add(new T.ConeGeometry(r, h, 7), C.pine, 0, y2, 0, g); if (snowy) add(new T.ConeGeometry(r * 0.55, h * 0.42, 7), C.snow, 0, y2 + h * 0.3, 0, g); });
    return g; }
  function snowman(x, y, z, s = 1) { const g = grp(); g.position.set(x, y, z); g.scale.setScalar(s);
    add(sph(0.3, 12), C.snow, 0, 0.28, 0, g); add(sph(0.21, 12), C.snow, 0, 0.7, 0, g);
    add(new T.ConeGeometry(0.04, 0.16, 6), C.beak, 0.22, 0.7, 0, g).rotation.z = -Math.PI / 2;
    [-0.07, 0.07].forEach((zz) => add(sph(0.025, 6), C.dark, 0.18, 0.78, zz, g));
    add(box(0.26, 0.05, 0.26), C.red, 0, 0.55, 0, g); add(cyl(0.12, 0.14, 0.14, 10), C.navy, 0, 0.94, 0, g);
    return g; }
  function cloud(x, y, z, s = 1) { const g = grp(); g.position.set(x, y, z); g.scale.setScalar(s);
    [[0, 0, 0, 0.6], [0.6, -0.1, 0.1, 0.45], [-0.6, -0.1, 0, 0.45], [0.2, 0.3, 0, 0.45]].forEach(([a, b, c, r]) => add(sph(r, 12), C.white, a, b, c, g, false));
    return g; }
  return { T, M, C, add, box, sph, cyl, grp, kid, dog, cat, school, bus, tree, pine, snowman, cloud };
}

/* 맞춤 학교 찾기 3D 장면: 사이트 첫 화면·블로그 그림과 같은 캐릭터(lib.js makeArt)를 씀.
   질문이 하나씩 넘어갈 때마다 아이가 길을 따라 학교에 가까워지고, 결과에서는 학교 앞 친구들이 반겨요. */
window.Quiz3D = function (canvas) {
  const T = THREE; let r;
  try { r = new T.WebGLRenderer({ canvas, antialias: true }); } catch (e) { return null; }
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.background = new T.Color('#dcebff'); scene.fog = new T.Fog('#dcebff', 30, 70);
  scene.add(new T.HemisphereLight('#ffffff', '#8fbf9f', 1.9));
  const sun = new T.DirectionalLight('#fff1d6', 2.4); sun.position.set(9, 16, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 }); sun.shadow.bias = -0.0006; scene.add(sun);
  const cam = new T.PerspectiveCamera(42, 2, 0.1, 200);
  const A = makeArt(T, scene), { C, add, box } = A;
  const ground = add(new T.PlaneGeometry(160, 160), C.grass, 0, 0, 0, scene, false); ground.rotation.x = -Math.PI / 2;
  // 길: 왼쪽 들판에서 학교 앞마당까지
  const road = add(box(15, 0.04, 1.3), C.road, -2.5, 0.02, 1.4, scene, false); road.castShadow = false;
  const yard = add(new T.CircleGeometry(3.2, 40), C.sand, 5.6, 0.03, 1.2, scene, false); yard.rotation.x = -Math.PI / 2;
  const busRoad = add(box(60, 0.03, 1.5), A.M('#e9dfc8'), 0, 0.015, 4.4, scene, false);
  const sch = A.school(); sch.position.set(5.6, 0, -1.6); sch.scale.setScalar(1.05);
  // 나무·꽃·구름
  [[-9, -3, 1.4, C.tree], [-6, -5, 1.1, C.orange], [-3, -3.4, 1.2, C.tree2], [0.6, -4.6, 1.3, C.tree], [10.4, -2, 1.3, C.tree2], [9.6, 2.2, 1.0, C.orange], [-11, 2.6, 1.2, C.tree2], [2.2, -2.4, 0.8, C.orange]]
    .forEach(([x, z, s, m]) => A.tree(x, z, s, m));
  const flowerC = [C.yellow, C.coral, C.pink, C.white];
  for (let i = 0; i < 26; i++) { const x = -10 + i * 0.75, z = (i % 2 ? 0.3 : 2.5) + Math.sin(i * 1.7) * 0.15; add(A.sph(0.08, 6), flowerC[i % 4], x, 0.1, z); }
  const clouds = [A.cloud(-8, 9, -18, 1.8), A.cloud(6, 10, -22, 2.2), A.cloud(16, 8.5, -16, 1.5)];
  // 주인공 아이(노란 옷, 남색 가방) + 강아지
  const hero = A.kid(C.yellow, C.navy, true); hero.k.scale.setScalar(2.4);
  const dog = A.dog(); dog.g.scale.setScalar(1.1);
  // 학교 앞에서 기다리는 친구들
  const friends = [[C.coral, C.navy, false, 4.3, 2.2, -1.1], [C.sky, C.coral, true, 6.9, 2.4, -2.2], [C.purple, C.navy, false, 5.7, 3.0, -1.6]].map(([sh, bg, g, x, z, ry]) => {
    const f = A.kid(sh, bg, g, { noBag: true }); f.k.position.set(x, 0, z); f.k.rotation.y = ry; f.k.scale.setScalar(2.3); return f; });
  const bus = A.bus(); bus.scale.setScalar(1.2); bus.position.set(-20, 0, 4.4);

  let mode = 'start', target = 0, cur = 0, raf = 0, t0 = performance.now(), last = t0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const X0 = -8.2, X1 = 3.6; // 길 처음과 학교 앞
  const lerp = (a, b, k) => a + (b - a) * k;
  function pose(t, walking) {
    const s = walking ? Math.sin(t * 9) : 0;
    hero.legs[0].rotation.z = s * 0.6; hero.legs[1].rotation.z = -s * 0.6; hero.arms[0].rotation.z = -s * 0.5; hero.arms[1].rotation.z = s * 0.5;
    hero.body.position.y = walking ? Math.abs(Math.cos(t * 9)) * 0.03 : 0;
    dog.legs.forEach((l, i) => (l.rotation.z = walking ? Math.sin(t * 12 + (i % 2) * Math.PI) * 0.5 : 0)); dog.tail.rotation.z = -0.5 + Math.sin(t * 14) * 0.35;
  }
  function frame(now) {
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    let x, walking;
    if (mode === 'start') { x = X0 + ((t * 1.1) % (X1 - X0 + 2)) - 1; walking = true; }
    else { const prev = cur; cur += (target - cur) * Math.min(1, dt * 2.2); walking = Math.abs(cur - prev) > 0.0015; x = lerp(X0, X1, cur); }
    if (still) walking = false;
    hero.k.position.set(x, 0, 1.4); hero.k.rotation.y = mode === 'result' && !walking ? -Math.PI / 2 : 0;
    dog.g.position.set(x - 1.1, 0, 1.9); dog.g.rotation.y = 0;
    pose(t, walking);
    const wave = mode === 'result' ? Math.sin(t * 6) : 0;
    friends.forEach((f, i) => { f.arms[1].rotation.x = mode === 'result' ? 2.6 + wave * 0.35 * (i % 2 ? 1 : -1) : 0; f.body.position.y = mode === 'result' ? Math.max(0, Math.sin(t * 5 + i)) * 0.05 : 0; });
    if (mode === 'result') { hero.arms.forEach((a) => (a.rotation.x = 2.5 + wave * 0.3)); } else hero.arms.forEach((a) => (a.rotation.x = 0));
    bus.position.x = ((t * 3) % 44) - 22;
    clouds.forEach((c, i) => (c.position.x += dt * (0.25 + i * 0.1)));
    // 카메라
    if (mode === 'start') { cam.fov = 44; cam.position.set(1.2, 6.2, 15.5); cam.lookAt(1.6, 1.4, 0); }
    else if (mode === 'quiz') { const cx = lerp(-3.4, 3.2, cur); cam.fov = 38; cam.position.set(cx, 3.4, 10); cam.lookAt(cx + 0.6, 1.3, 0); }
    else { cam.fov = 40; cam.position.set(4.2, 3.6, 10.5); cam.lookAt(5, 1.5, 0); }
    cam.updateProjectionMatrix();
    r.render(scene, cam);
    raf = still ? 0 : requestAnimationFrame(frame);
  }
  function size() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (still) frame(performance.now()); }
  const ro = new ResizeObserver(size); ro.observe(canvas);
  return {
    set(m, k) { mode = m; if (m === 'quiz') { target = k; } if (m === 'result') { target = 1; cur = 1; } if (m === 'start') { cur = 0; target = 0; }
      size(); if (still) frame(performance.now()); else if (!raf) raf = requestAnimationFrame(frame); },
    pause() { cancelAnimationFrame(raf); raf = 0; },
    stop() { cancelAnimationFrame(raf); raf = 0; ro.disconnect(); r.dispose(); }
  };
};
