/* 2026-12-08 블로그: 스키캠프 가는 작은학교 — 눈 덮인 비탈을 아이들이 스키로 내려오고, 아래엔 작은학교와 통학버스 */
window.SCENE = function (A, scene, cam) {
  const { T, C, add, box, sph, cyl, grp } = A;
  scene.background = new T.Color('#d6e7ff'); scene.fog = new T.Fog('#d6e7ff', 30, 70);
  // 비탈: 뒤(-z)로 갈수록 높아짐
  const slopeAng = 0.28;
  const slope = add(new T.PlaneGeometry(140, 60, 1, 1), A.M('#eef4ff'), 0, 0, -24, scene, false); slope.rotation.x = -Math.PI / 2 + slopeAng; slope.receiveShadow = true;
  const flat = add(new T.PlaneGeometry(140, 40), C.snow, 0, 0, 20, scene, false); flat.rotation.x = -Math.PI / 2; flat.receiveShadow = true;
  const hY = (z) => (z < 0 ? -z * Math.tan(slopeAng) : 0);
  // 먼 산
  [[-24, -40, 12, 13], [-4, -44, 15, 16], [18, -40, 12, 14], [34, -44, 13, 12], [-38, -42, 12, 12]].forEach(([x, z, r, h]) => { h += 12; add(new T.ConeGeometry(r, h, 7), A.M('#bcd0ee'), x, hY(z) + h / 2 - 9, z, scene, false); add(new T.ConeGeometry(r * 0.38, h * 0.38, 7), C.white, x, hY(z) + h - 9 - h * 0.19, z, scene, false); });
  // 스키 자국
  [-1.2, 0.9].forEach((x0, i) => { for (let j = 0; j < 24; j++) { const z = -16 + j * 0.7, x = x0 + Math.sin(j * 0.45 + i) * 0.9; const m = add(box(0.05, 0.01, 0.62), C.snow2, x, hY(z) + 0.02, z, scene, false); m.rotation.x = z < 0 ? slopeAng : 0; m.rotation.y = Math.cos(j * 0.45 + i) * 0.35; } });
  // 소나무
  [[-6, -8, 1.5], [-7.5, -3, 1.3], [-5.2, -14, 1.6], [-9, -11, 1.8], [6.2, -9, 1.5], [7.8, -4, 1.4], [5.6, -15, 1.7], [9.5, -12, 1.8], [-4.4, 1.5, 1.1], [10, 2, 1.4], [-11, 3, 1.5], [3.6, -20, 1.6], [-3, -21, 1.6]].forEach(([x, z, s]) => A.pine(x, hY(z), z, s));
  // 기문 깃발(빨강·파랑)
  [[-1.6, -4], [1.4, -7], [-1.4, -10.5], [1.2, -14]].forEach(([x, z], i) => { add(cyl(0.03, 0.03, 0.9, 6), C.dark, x, hY(z) + 0.45, z); add(box(0.03, 0.28, 0.36), i % 2 ? A.M('#3d6fe0') : C.red, x, hY(z) + 0.75, z + 0.18); });
  // 아래쪽: 작은학교(지붕에 눈)와 통학버스
  const s = A.school({ snow: true }); s.position.set(-4.6, 0, 3.2); s.rotation.y = 0.45; s.scale.setScalar(0.9);
  const b = A.bus(); b.position.set(2.6, 0, 4.6); b.rotation.y = 0.35; b.scale.setScalar(1.3);
  [[-8.3, 3.5, 1.2], [-7.4, 6.5, 1], [6.2, 5.5, 1.1]].forEach(([x, z, sc]) => A.pine(x, 0, z, sc));
  A.snowman(-1.6, 0, 5.6, 1.1).rotation.y = 0.9;
  // 스키 타는 아이
  function skier(x, z, shirt, hat, girl, turn, lean) {
    const k = A.kid(shirt, C.navy, girl, { hat, scarf: C.yellow, noBag: true });
    k.k.position.set(x, hY(z) + 0.03, z); k.k.rotation.y = -Math.PI / 2 + turn; // 앞(+x)이 아래쪽(+z) 향함
    k.k.rotation.x = 0; k.body.rotation.x = lean; k.body.rotation.z = -0.15;
    k.legs.forEach((l) => { l.rotation.z = 0.35; }); k.body.position.y = -0.04;
    [-0.06, 0.06].forEach((zz) => { const sk = add(box(0.72, 0.025, 0.05), C.red, 0.06, 0.02, zz, k.k); add(box(0.08, 0.03, 0.05), C.red, 0.43, 0.04, zz, k.k).rotation.z = 0.5; });
    k.arms.forEach((a, i) => { a.rotation.z = 0.9; const pole = add(cyl(0.008, 0.008, 0.55, 4), C.dark, 0.03, -0.24, 0, a); pole.rotation.z = -0.35; });
    k.k.scale.setScalar(3); return k;
  }
  skier(-0.4, -2.2, C.coral, C.navy, false, 0.7, 0.1);
  skier(1.6, -5.4, C.pink, C.yellow, true, -0.6, 0.08);
  skier(-1.8, -8.6, A.M('#7fb2ff'), C.red, false, 0.6, 0.1);
  skier(0.9, -12, C.purple, C.navy, true, -0.5, 0.08);
  // 눈사람 옆에서 손 흔드는 아이 + 강아지
  const w = A.kid(C.yellow, C.navy, true, { hat: C.coral, scarf: C.navy }); w.k.position.set(-2.5, 0, 6.2); w.k.rotation.y = -0.9; w.k.scale.setScalar(2.3); w.arms[1].rotation.x = -2.6;
  const d = A.dog(); d.g.position.set(0.5, 0, 7.4); d.g.rotation.y = -0.6; d.g.scale.setScalar(1.7); d.legs[0].rotation.z = 0.5; d.legs[2].rotation.z = 0.5; d.legs[1].rotation.z = -0.5; d.legs[3].rotation.z = -0.5; d.body.position.y = 0.1;
  A.cloud(-10, 12, -20, 2.2); A.cloud(9, 13, -24, 2.6); A.cloud(1, 15, -34, 2);
  // 눈송이
  let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < 140; i++) add(sph(0.03 + rnd() * 0.03, 6), C.white, (rnd() - 0.5) * 30, 1 + rnd() * 12, 4 - rnd() * 26, scene, false);
  return { cam: { pos: [6.5, 7.2, 18.5], look: [-0.6, 1.4, -2], fov: 44 }, wideCam: { pos: [7, 7.6, 21], look: [-0.5, 2.4, -3.5], fov: 36 } };
};
