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
