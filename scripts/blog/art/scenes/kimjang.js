/* 2026-12-09 블로그: 김장하는 작은학교 — 학교 마당 텃밭에서 배추를 거두고, 큰 고무대야 곁 탁자에서 아이들이 김장 */
window.SCENE = function (A, scene, cam) {
  const { T, C, add, box, sph, cyl, grp } = A;
  scene.background = new T.Color('#dcecff'); scene.fog = new T.Fog('#dcecff', 32, 72);
  const ground = add(new T.PlaneGeometry(140, 140), A.M('#cfe6c2'), 0, 0, 0, scene, false); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  const soilM = A.M('#b98a62'), soil2 = A.M('#a5774f');
  const cabW = A.M('#f4f6dc'), cabG = A.M('#7cc46a'), cabG2 = A.M('#5fae55');
  const redM = A.M('#e2553f'), redIn = A.M('#b83a2a'), sauce = A.M('#e8664a');
  // 배추 한 포기(밭에 선 것)
  function cabbage(x, z, s = 1, p = scene) {
    const g = grp(p); g.position.set(x, 0, z); g.scale.setScalar(s);
    add(cyl(0.16, 0.2, 0.34, 8), cabW, 0, 0.17, 0, g);
    add(cyl(0.24, 0.17, 0.32, 8), cabG, 0, 0.46, 0, g);
    [0, 1, 2, 3].forEach((i) => { const l = add(box(0.2, 0.34, 0.05), cabG2, Math.cos(i * 1.57) * 0.2, 0.36, Math.sin(i * 1.57) * 0.2, g); l.rotation.y = -i * 1.57; l.rotation.z = 0.35; });
    return g;
  }
  // 반 가른 배추(소 넣는 중)
  function halfCab(x, y, z, ry, p, red) {
    const g = grp(p); g.position.set(x, y, z); g.rotation.y = ry;
    add(box(0.42, 0.1, 0.2), red ? sauce : cabW, 0, 0.05, 0, g);
    add(box(0.22, 0.12, 0.22), cabG, 0.24, 0.06, 0, g);
    return g;
  }
  // 텃밭 고랑과 배추(뒤쪽)
  for (let r = 0; r < 3; r++) {
    const z = -4.2 - r * 1.3;
    add(box(8, 0.18, 0.8), r % 2 ? soilM : soil2, -3.2, 0.09, z);
    for (let i = 0; i < 8; i++) if (!(r === 0 && (i === 5 || i === 6))) cabbage(-6.7 + i * 1, z, 1.0 + ((i * 7 + r) % 3) * 0.08);
  }
  // 학교(오른쪽 뒤)와 통학버스
  const s = A.school(); s.position.set(3.6, 0, -6.2); s.rotation.y = -0.25; s.scale.setScalar(1);
  const b = A.bus(); b.position.set(6.3, 0, -3.2); b.rotation.y = -0.6; b.scale.setScalar(1.35);
  A.tree(-6.4, -3.0, 1.3, C.orange); A.tree(0.6, -8.4, 1.4, C.orange); A.tree(-7.4, -9, 1.6, C.tree); A.tree(7.2, -7.5, 1.6, C.tree2); A.tree(-2.4, -9.6, 1.3, C.tree2);
  // 김장 탁자(가운데 앞)
  const tb = grp(); tb.position.set(-0.6, 0, 1.2); tb.scale.setScalar(1);
  add(box(3.4, 0.08, 1.5), C.white, 0, 0.7, 0, tb);
  [[-1.55, -0.65], [1.55, -0.65], [-1.55, 0.65], [1.55, 0.65]].forEach(([x, z]) => add(box(0.08, 0.7, 0.08), C.dark, x, 0.35, z, tb));
  add(box(3.2, 0.02, 1.3), A.M('#cfe0ff'), 0, 0.75, 0, tb); // 비닐 깔개
  halfCab(-1.0, 0.76, -0.25, 0.2, tb, true); halfCab(-0.3, 0.76, 0.3, -0.3, tb, true); halfCab(0.5, 0.76, -0.3, 0.4, tb, false); halfCab(1.15, 0.76, 0.25, -0.1, tb, true);
  // 양념 그릇
  add(cyl(0.34, 0.26, 0.16, 14), C.white, 0.1, 0.84, -0.05, tb); add(cyl(0.3, 0.3, 0.02, 14), sauce, 0.1, 0.92, -0.05, tb);
  // 빨간 고무대야(소금물에 절인 배추)
  const tub = grp(); tub.position.set(1.85, 0, 2.6); tub.scale.setScalar(0.85);
  add(cyl(0.95, 0.8, 0.55, 18), redM, 0, 0.28, 0, tub); add(cyl(0.86, 0.86, 0.02, 18), redIn, 0, 0.56, 0, tub);
  [[-0.3, 0.1, 0.4], [0.3, -0.2, -0.6], [0.05, 0.35, 1.2]].forEach(([x, z, ry]) => halfCab(x, 0.52, z, ry, tub, false));
  // 김치통
  [[-2.85, 2.5], [-2.85, 3.15]].forEach(([x, z], i) => { add(box(0.7, 0.42, 0.5), A.M('#ffffff'), x, 0.21, z); add(box(0.74, 0.08, 0.54), i ? C.sky : C.yellow, x, 0.46, z); });
  // 아이들(앞치마 대신 셔츠색, 팔을 탁자로 뻗음)
  function worker(x, z, shirt, girl, hat, reach = 1.15) {
    const k = A.kid(shirt, C.navy, girl, { noBag: true, scarf: hat ? null : C.yellow, hat });
    k.k.position.set(x, 0, z);
    const dx = -0.6 - x, dz = 1.2 - z; k.k.rotation.y = Math.atan2(-dz, dx);
    k.arms.forEach((a) => { a.rotation.z = reach; }); k.k.scale.setScalar(2.4); return k;
  }
  worker(-1.4, 2.75, C.coral, false, C.navy);
  worker(0.3, 2.8, C.pink, true, null);
  worker(-2.95, 1.1, C.sky, false, null);
  worker(-0.9, -0.35, C.purple, true, C.coral);
  worker(0.9, -0.3, C.yellow, false, null);
  // 밭에서 배추를 안고 오는 아이
  const c = A.kid(C.red, C.navy, true, { noBag: true, hat: C.yellow }); c.k.position.set(1.0, 0, -2.6); c.k.rotation.y = -Math.PI / 2 + 0.5; c.k.scale.setScalar(2.4);
  c.arms.forEach((a) => { a.rotation.z = 1.2; }); c.legs[0].rotation.z = 0.4; c.legs[1].rotation.z = -0.4;
  const hc = cabbage(0.2, 0, 0.42, c.body); hc.position.y = 0.26; hc.rotation.z = -1.1;
  // 대야 곁 아이
  const t = A.kid(A.M('#7fd6c0'), C.navy, false, { noBag: true, scarf: C.coral }); t.k.position.set(2.75, 0, 3.35); t.k.rotation.y = Math.atan2(-(2.6 - 3.35), 1.85 - 2.75); t.k.scale.setScalar(2.4); t.arms.forEach((a) => { a.rotation.z = 1.0; });
  // 강아지
  const d = A.dog(); d.g.position.set(-1.2, 0, 3.7); d.g.rotation.y = 0.5; d.g.scale.setScalar(1.6); d.tail.rotation.z = -1.1;
  A.cloud(-9, 12, -20, 2.2); A.cloud(8, 13, -24, 2.6); A.cloud(0, 15, -34, 2);
  return { cam: { pos: [1.4, 5.2, 9.0], look: [0.2, 0.7, 0.0], fov: 50 }, wideCam: { pos: [1.3, 4.1, 8.5], look: [0.4, 1.0, 0.2], fov: 44 }, tallCam: { pos: [1.4, 5.0, 8.8], look: [0.3, 0.5, 0.4], fov: 56 } };
};
