/* 작은학교 이음 3D 첫 화면 장면 (2026-12-06). window.THREE(vendor-three.js) 필요. 원본: /mnt/project-files/brand/3d/scene.js */
function startIeum3D(canvas, THREE, opts) {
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
  // 글씨 판: 깃발 '작은학교', 버스 옆 광고판 '작은학교 이음' (사용자 요청 2026-12-06)
  function label(text, w, h, bg, fg, px) {
    const cv = document.createElement('canvas'), k = 256; cv.width = Math.round(w * k * 2); cv.height = Math.round(h * k * 2);
    const g = cv.getContext('2d'), tex = new T.CanvasTexture(cv);
    if ('colorSpace' in tex && T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    const draw = () => {
      g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 ' + Math.round(cv.height * px) + 'px "Gothic A1", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
      const m = g.measureText(text), maxW = cv.width * 0.88; if (m.width > maxW) g.font = g.font.replace(/\d+px/, Math.floor(Math.round(cv.height * px) * maxW / m.width) + 'px');
      g.fillText(text, cv.width / 2, cv.height * 0.54); tex.needsUpdate = true;
    };
    draw(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    return new T.MeshLambertMaterial({ map: tex });
  }
  function sign(mat, w, h, x, y, z, parent) {
    [1, -1].forEach((sd) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z * sd); if (sd < 0) m.rotation.y = Math.PI; parent.add(m); });
  }
  function logoMat(w, h) {
    const cv = document.createElement('canvas'); cv.width = 448; cv.height = Math.round(448 * h / w);
    const g = cv.getContext('2d'), tex = new T.CanvasTexture(cv);
    if ('colorSpace' in tex && T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    g.fillStyle = '#ffd45c'; g.fillRect(0, 0, cv.width, cv.height);
    const sc = cv.height * 0.8 / 56; g.translate(cv.width / 2 - 32 * sc, cv.height / 2 - 28 * sc); g.scale(sc, sc);
    g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#1b3a8c'; g.beginPath(); g.moveTo(6, 24); g.lineTo(32, 6); g.lineTo(58, 24); g.stroke();
    g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(24, 38, 11, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#1b3a8c'; g.beginPath(); g.arc(40, 38, 11, 0, Math.PI * 2); g.stroke();
    return new T.MeshLambertMaterial({ map: tex });
  }
  sign(logoMat(0.7, 0.4), 0.7, 0.4, 0.35, 0, 0.017, flagPivot);
  { // 학교 정면 이름판 (남색 판, 흰 글씨)
    const plate = new T.Mesh(new T.PlaneGeometry(1.15, 0.3), label('\uc791\uc740\ud559\uad50', 1.15, 0.3, '#1b3a8c', '#ffffff', 0.6)); plate.position.set(0, 1.64, 1.153); school.add(plate);
  }

  // 집·나무
  function house(a, r, roofMat) { const g = grp(); g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.rotation.y = -a + Math.PI / 2;
    add(box(1.3, 0.9, 1.1), C.white, 0, 0.45, 0, g); const s = new T.Shape(); s.moveTo(-0.8, 0); s.lineTo(0, 0.6); s.lineTo(0.8, 0); s.lineTo(-0.8, 0);
    const rg = new T.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false }); rg.translate(0, 0, -0.65); add(rg, roofMat, 0, 0.9, 0, g); add(box(0.3, 0.3, 0.05), C.yellow, 0.3, 0.5, 0.56, g); return g; }
  house(2.4, 8.2, C.navy); house(3.3, 8.4, C.coral); house(0.9, 8.3, C.navy);
  function tree(x, z, s = 1, m = C.tree) { const g = grp(); g.position.set(x, 0, z); g.scale.setScalar(s); add(new T.CylinderGeometry(0.08, 0.11, 0.6, 6), C.trunk, 0, 0.3, 0, g); add(new T.IcosahedronGeometry(0.55, 0), m, 0, 0.95, 0, g); return g; }
  const trees = [[4.2, -1.8, 1], [3.9, 3.4, 0.9, C.tree2], [-3.8, -2.6, 1.1], [-3.7, -0.3, 0.8, C.tree2], [7.6, 4.3, 1.2], [-7.9, -3.4, 1.1, C.tree2], [6.8, -5.4, 1], [-1.5, -8.4, 1.2], [9.1, -1.2, 1, C.tree2], [-8.6, 2.6, 0.9], [16.6, -9.2, 1.3]].map((t) => tree(...t));

  // 통학버스
  const bus = grp();
  add(box(1.5, 0.72, 0.74), C.yellow, 0, 0.56, 0, bus);
  add(box(1.22, 0.24, 0.76), C.navy, -0.05, 0.72, 0, bus);
  add(box(0.04, 0.24, 0.6), C.navy, 0.76, 0.72, 0, bus);
  sign(label('\uc791\uc740\ud559\uad50 \uc774\uc74c', 1.12, 0.2, '#1b3a8c', '#ffffff', 0.62), 1.12, 0.2, -0.04, 0.47, 0.372, bus);
  { const back = new T.Mesh(new T.PlaneGeometry(0.62, 0.2), label('\uc791\uc740\ud559\uad50 \uc774\uc74c', 0.62, 0.2, '#1b3a8c', '#ffffff', 0.5)); back.position.set(-0.752, 0.6, 0); back.rotation.y = -Math.PI / 2; bus.add(back); }
  const wheels = [[-0.48, 0.38], [0.48, 0.38], [-0.48, -0.38], [0.48, -0.38]].map(([x, z]) => { const w = add(new T.CylinderGeometry(0.17, 0.17, 0.1, 10), C.dark, x, 0.19, z, bus); w.rotation.x = Math.PI / 2; return w; });

  // 강아지 (버스를 따라 달림)
  const dog = grp(); const dogBody = grp(dog);
  add(box(0.52, 0.26, 0.26), C.brown, 0, 0.36, 0, dogBody);
  add(box(0.26, 0.24, 0.24), C.brown, 0.34, 0.5, 0, dogBody);
  add(box(0.1, 0.08, 0.14), C.brown2, 0.5, 0.45, 0, dogBody);
  [-0.13, 0.13].forEach((z) => add(box(0.08, 0.16, 0.05), C.brown2, 0.3, 0.52, z, dogBody));
  const dogTail = grp(dogBody); dogTail.position.set(-0.26, 0.45, 0); add(box(0.05, 0.22, 0.05), C.brown, 0, 0.1, 0, dogTail);
  const dogLegs = [[-0.18, 0.09], [0.18, 0.09], [-0.18, -0.09], [0.18, -0.09]].map(([x, z]) => { const p = grp(dogBody); p.position.set(x, 0.26, z); add(box(0.07, 0.24, 0.07), C.brown2, 0, -0.12, 0, p); return p; });
  // 아이들: 강아지 뒤로 버스를 따라 뛰는 3명, 학교에서 걸어 나오는 2명 (사용자 요청 2026-12-06)
  const skin = M('#f6d2b0'), hair = M('#3a2a20');
  function kid(shirt, bag, girl) {
    const k = grp(), body = grp(k);
    add(box(0.2, 0.22, 0.14), shirt, 0, 0.36, 0, body);
    add(box(0.17, 0.17, 0.17), skin, 0, 0.56, 0, body);
    add(box(0.18, 0.06, 0.18), hair, 0, 0.66, 0, body);
    if (girl) { add(box(0.07, 0.3, 0.19), hair, -0.09, 0.52, 0, body); [-0.095, 0.095].forEach((z) => add(box(0.12, 0.2, 0.03), hair, -0.02, 0.53, z, body)); }
    add(box(0.07, 0.15, 0.14), bag, -0.13, 0.38, 0, body);
    const legs = [-0.05, 0.05].map((z) => { const p = grp(body); p.position.set(0, 0.25, z); add(box(0.07, 0.2, 0.07), C.navy, 0, -0.1, 0, p); return p; });
    const arms = [-0.13, 0.13].map((z) => { const p = grp(body); p.position.set(0, 0.45, z); add(box(0.05, 0.18, 0.05), skin, 0, -0.09, 0, p); return p; });
    return { k, legs, arms };
  }
  const runners = [[M('#ff8a65'), C.yellow, 0], [M('#f7a8c4'), C.navy, 1], [C.tree2, C.yellow, 0]].map(([a, b, g]) => kid(a, b, g));
  const walkers = [[C.yellow, C.navy, 0], [M('#c8a8f0'), C.yellow, 1]].map(([a, b, g]) => kid(a, b, g));
  const shoreKids = [[M('#f7a8c4'), C.yellow, 1], [M('#7fb2ff'), C.navy, 0]].map(([a, b, g]) => { const k = kid(a, b, g); k.k.children[0].position.y = -0.25; k.legs.forEach((l) => { l.rotation.z = Math.PI / 2; }); return k; });
  let shoreCycle = -1, shoreQ = 0;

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


  // 3D 글자: Gothic A1 Black(SIL OFL 1.1) 글자 13개의 윤곽선만 담아 입체로 뽑아냄 (둥근 모서리)
  const GLYPHS = {"unitsPerEm":1024,"ascender":817,"glyphs":{"작":{"a":1044,"o":"m 724 123 l 183 123 l 183 256 l 885 256 l 885 -92 l 724 -92 l 724 123 z m 885 288 l 722 288 l 722 890 l 885 890 l 885 649 l 1001 649 l 1001 501 l 885 501 l 885 288 z m 138 294 l 42 397 q 277 514 287 666 l 287 666 l 288 706 l 102 706 l 102 842 l 648 842 l 648 706 l 465 706 l 465 667 q 472 587 542 520 q 611 452 692 412 l 692 412 l 604 311 q 549 334 483 384 q 416 434 378 484 l 378 484 q 338 427 269 372 q 200 316 138 294 l 138 294 z"},"은":{"a":1044,"o":"m 889 -70 l 184 -70 l 184 215 l 345 215 l 345 66 l 889 66 l 889 -70 z m 995 266 l 45 266 l 45 401 l 995 401 l 995 266 z m 146 676 l 146 676 q 146 743 200 791 q 254 839 338 861 q 421 883 523 883 l 523 883 q 624 883 708 861 q 792 839 846 791 q 900 743 900 676 l 900 676 q 900 609 846 561 q 791 512 708 490 q 624 468 523 468 l 523 468 q 420 468 337 490 q 253 512 200 561 q 146 609 146 676 z m 323 676 l 323 676 q 323 633 380 612 q 437 591 523 591 l 523 591 q 610 591 666 612 q 722 633 722 676 l 722 676 q 722 718 666 740 q 609 761 523 761 l 523 761 q 438 761 381 740 q 323 718 323 676 z"},"학":{"a":1044,"o":"m 728 69 l 191 69 l 191 193 l 889 193 l 889 -104 l 728 -104 l 728 69 z m 888 225 l 724 225 l 724 890 l 888 890 l 888 590 l 1006 590 l 1006 441 l 888 441 l 888 225 z m 568 748 l 190 748 l 190 869 l 568 869 l 568 748 z m 671 589 l 61 589 l 61 708 l 671 708 l 671 589 z m 95 407 l 95 407 q 95 484 177 525 q 258 565 378 565 l 378 565 q 498 565 580 524 q 661 482 661 406 l 661 406 q 661 330 580 289 q 499 248 378 248 l 378 248 q 258 248 177 289 q 95 330 95 407 z m 262 407 l 262 407 q 262 357 378 357 l 378 357 q 426 357 460 369 q 494 381 494 407 l 494 407 q 494 456 378 456 l 378 456 q 262 456 262 407 z"},"교":{"a":1044,"o":"m 995 8 l 45 8 l 45 150 l 228 150 l 228 481 l 389 481 l 389 150 l 485 150 l 485 481 l 646 481 l 646 150 l 995 150 l 995 8 z m 755 670 l 146 670 l 146 817 l 917 817 q 917 682 902 524 q 887 366 864 253 l 864 253 l 702 253 q 725 357 740 479 q 755 601 755 670 l 755 670 z"},"이":{"a":1044,"o":"m 922 -92 l 757 -92 l 757 890 l 922 890 l 922 -92 z m 102 455 l 102 455 q 102 629 171 736 q 240 843 363 843 l 363 843 q 486 843 555 736 q 624 629 624 455 l 624 455 q 624 278 555 172 q 486 66 363 66 l 363 66 q 240 66 171 173 q 102 279 102 455 z m 265 455 l 265 455 q 265 211 363 211 l 363 211 q 461 211 461 455 l 461 455 q 461 699 363 699 l 363 699 q 265 699 265 455 z"},"음":{"a":1044,"o":"m 871 -81 l 174 -81 l 174 267 l 871 267 l 871 -81 z m 334 140 l 334 46 l 711 46 l 711 140 l 334 140 z m 995 328 l 45 328 l 45 464 l 995 464 l 995 328 z m 145 700 l 145 700 q 145 761 200 804 q 254 847 337 866 q 420 885 522 885 l 522 885 q 623 885 706 866 q 789 847 844 804 q 898 761 898 700 l 898 700 q 898 639 844 596 q 789 553 706 534 q 623 514 522 514 l 522 514 q 420 514 337 533 q 253 552 199 596 q 145 639 145 700 z m 323 700 l 323 700 q 323 633 522 633 l 522 633 q 720 633 720 700 l 720 700 q 720 765 522 765 l 522 765 q 436 765 380 750 q 323 734 323 700 z"},"아":{"a":1044,"o":"m 873 -92 l 707 -92 l 707 890 l 873 890 l 873 517 l 1008 517 l 1008 359 l 873 359 l 873 -92 z m 80 454 l 80 454 q 80 628 148 736 q 215 843 336 843 l 336 843 q 457 843 525 736 q 592 628 592 454 l 592 454 q 592 277 525 171 q 457 65 336 65 l 336 65 q 215 65 148 171 q 80 277 80 454 z m 242 454 l 242 454 q 242 210 336 210 l 336 210 q 429 210 429 454 l 429 454 q 429 699 336 699 l 336 699 q 242 699 242 454 z"},"도":{"a":1044,"o":"m 995 1 l 45 1 l 45 145 l 437 145 l 437 393 l 606 393 l 606 145 l 995 145 l 995 1 z m 884 327 l 168 327 l 168 826 l 879 826 l 879 686 l 330 686 l 330 466 l 884 466 l 884 327 z"},"오":{"a":1044,"o":"m 995 1 l 45 1 l 45 144 l 438 144 l 438 339 l 606 339 l 606 144 l 995 144 l 995 1 z m 136 579 l 136 579 q 136 703 248 774 q 360 845 522 845 l 522 845 q 626 845 712 815 q 798 785 853 724 q 907 662 907 579 l 907 579 q 907 455 795 384 q 683 312 522 312 l 522 312 q 360 312 248 384 q 136 455 136 579 z m 314 579 l 314 579 q 314 515 373 479 q 431 442 522 442 l 522 442 q 613 442 671 479 q 729 515 729 579 l 729 579 q 729 643 671 679 q 612 715 522 715 l 522 715 q 432 715 373 679 q 314 642 314 579 z"},"지":{"a":1044,"o":"m 922 -92 l 757 -92 l 757 890 l 922 890 l 922 -92 z m 174 45 l 61 147 q 312 330 313 583 l 313 583 l 313 656 l 123 656 l 123 805 l 669 805 l 669 656 l 477 656 l 477 585 q 477 513 502 444 q 526 375 565 322 q 603 268 642 230 q 681 191 721 164 l 721 164 l 612 64 q 560 98 496 171 q 431 243 399 309 l 399 309 q 370 241 300 159 q 229 77 174 45 l 174 45 z"},"게":{"a":1044,"o":"m 941 -92 l 784 -92 l 784 890 l 941 890 l 941 -92 z m 569 363 l 453 363 l 453 520 l 569 520 l 569 864 l 718 864 l 718 -49 l 569 -49 l 569 363 z m 184 43 l 62 136 q 199 251 263 391 q 326 530 329 661 l 329 661 l 108 661 l 108 802 l 497 802 q 497 545 418 367 q 339 188 184 43 l 184 43 z"},"크":{"a":1044,"o":"m 995 21 l 45 21 l 45 162 l 995 162 l 995 21 z m 705 362 l 153 362 l 153 507 l 718 507 q 729 636 729 669 l 729 669 l 170 669 l 170 810 l 891 810 q 891 625 870 418 q 849 211 816 53 l 816 53 l 652 53 q 687 194 705 362 l 705 362 z"},"는":{"a":1044,"o":"m 895 -71 l 181 -71 l 181 248 l 342 248 l 342 69 l 895 69 l 895 -71 z m 995 299 l 45 299 l 45 435 l 995 435 l 995 299 z m 894 535 l 181 535 l 181 877 l 342 877 l 342 667 l 894 667 l 894 535 z"}}};
  // 글자 윤곽: 가장 큰 윤곽과 같은 방향이면 바깥, 반대면 구멍(ㅇ 속 등)으로 묶음
  function glyphShapes(sp) {
    const subs = sp.subPaths.map((p) => { const pts = p.getPoints(); return { p, pts, area: T.ShapeUtils.area(pts) }; });
    if (!subs.length) return [];
    const big = subs.reduce((m, q) => (Math.abs(q.area) > Math.abs(m.area) ? q : m));
    const outers = subs.filter((q) => Math.sign(q.area) === Math.sign(big.area)), holes = subs.filter((q) => Math.sign(q.area) !== Math.sign(big.area));
    const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
    const shapes = outers.map((q) => { const sh = new T.Shape(); sh.curves = q.p.curves; sh.currentPoint = q.p.currentPoint; return { sh, q }; });
    holes.forEach((h) => { const host = shapes.filter((o) => inside(h.pts[0], o.q.pts)).sort((m, n) => Math.abs(m.q.area) - Math.abs(n.q.area))[0]; if (host) { const hp = new T.Path(); hp.curves = h.p.curves; host.sh.holes.push(hp); } });
    return shapes.map((o) => o.sh);
  }
  // 글자 스타일 3가지: brand(흰 글자·노란 옆면), toy(크림·파스텔 말랑), sign(남색 간판 + 금빛 글자, 표어는 현수막)
  const STYLES = {
    brand: { n: ['#ffffff', '#f5b400'], e: ['#ffd23f', '#e06a00'], bevel: 0.022, bt: 0.14, seg: 3, rough: 0.3, emi: 0.12 },
    toy: { n: ['#fff6e3', '#1f3f97'], e: ['#fff6e3', '#1f3f97'], bevel: 0.05, bt: 0.3, seg: 6, rough: 0.8, emi: 0.08, bounce: true },
    sign: { n: ['#ffd96a', '#a8740a'], e: ['#ffffff', '#c9d6f5'], bevel: 0.02, bt: 0.18, seg: 3, rough: 0.28, emi: 0.22, metal: 0.35 },
  };
  function textMesh(parts, size, depth, st) {
    const k = size / GLYPHS.unitsPerEm, g = new T.Group(); let x = 0; const chars = [];
    parts.forEach(([str, emph]) => {
      const [front, side] = emph ? st.e : st.n;
      const mats = [new T.MeshStandardMaterial({ color: front, roughness: st.rough, metalness: st.metal || 0.04, emissive: front, emissiveIntensity: st.emi }), new T.MeshStandardMaterial({ color: side, roughness: Math.min(1, st.rough + 0.2), metalness: st.metal || 0 })];
      for (const ch of str) {
        if (ch === ' ') { x += 300 * k; continue; }
        const gl = GLYPHS.glyphs[ch]; if (!gl) continue;
        const sp = new T.ShapePath(), o = gl.o.split(' ');
        for (let i = 0; i < o.length;) { const c = o[i++], n = () => +o[i++];
          if (c === 'm') sp.moveTo(x + n() * k, n() * k);
          else if (c === 'l') sp.lineTo(x + n() * k, n() * k);
          else if (c === 'q') { const a1 = x + n() * k, b1 = n() * k, cx = x + n() * k, cy = n() * k; sp.quadraticCurveTo(a1, b1, cx, cy); }
          else if (c === 'b') { const a1 = x + n() * k, b1 = n() * k, c2 = x + n() * k, d = n() * k, e = x + n() * k, f = n() * k; sp.bezierCurveTo(a1, b1, c2, d, e, f); } }
        const geo = new T.ExtrudeGeometry(glyphShapes(sp), { depth, curveSegments: 6, bevelEnabled: true, bevelThickness: depth * st.bt, bevelSize: size * st.bevel, bevelSegments: st.seg });
        const m = new T.Mesh(geo, mats); m.castShadow = true; m.receiveShadow = true; g.add(m); chars.push(m); x += gl.a * k;
      }
    });
    chars.forEach((m) => { m.position.x = -x / 2; m.position.z = -depth / 2; });
    g.userData = { chars, width: x, bounce: st.bounce };
    return g;
  }
  function bannerTexture(parts, w, h, bg) {
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = Math.round(2048 * h / w); const cx = cv.getContext('2d');
    cx.fillStyle = bg; cx.fillRect(0, 0, cv.width, cv.height); cx.strokeStyle = '#ffd23f'; cx.lineWidth = 18; cx.strokeRect(24, 24, cv.width - 48, cv.height - 48);
    const fs = Math.round(cv.height * 0.56); cx.font = '900 ' + fs + 'px "Gothic A1", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; cx.textBaseline = 'middle';
    const tw = parts.reduce((m, p) => m + cx.measureText(p[0]).width, 0); let x = (cv.width - tw) / 2;
    parts.forEach(([str, col]) => { cx.fillStyle = col; cx.fillText(str, x, cv.height / 2 + fs * 0.06); x += cx.measureText(str).width; });
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const words = { title: null, slogan: null, style: '' };
  function clearWords() { ['title', 'slogan'].forEach((key) => { const g = words[key]; if (!g) return; scene.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); words[key] = null; }); }
  function buildWords(name) {
    const st = STYLES[name] || STYLES.brand; clearWords(); words.style = name;
    if (name === 'none') { words.cloth = null; return; }
    const TITLE = [['작은학교 ', false], ['이음', true]], SLOGAN = [['작아도 ', false], ['오지게', true], [' 키우는 학교', false]];
    if (name === 'sign') {
      const title = textMesh(TITLE, 1.05, 0.3, st), W = title.userData.width + 1.0, H = 1.65;
      const tg = grp(); tg.position.set(0, 0, 8.6); tg.rotation.x = -0.12;
      add(box(W + 0.16, H + 0.16, 0.22), C.white, 0, 0.55 + H / 2, -0.03, tg);
      add(box(W, H, 0.26), C.navy, 0, 0.55 + H / 2, 0, tg);
      [-W / 2 + 0.5, W / 2 - 0.5].forEach((px) => add(new T.CylinderGeometry(0.09, 0.11, 0.7, 8), C.trunk, px, 0.3, -0.05, tg));
      title.position.set(0, 0.55 + H / 2 - 0.42, 0.14); tg.add(title); words.title = tg;
      const bw = 6.0, bh = 0.95, sg = grp(); sg.position.set(0, 0, 2.6);
      [-bw / 2 - 0.08, bw / 2 + 0.08].forEach((px) => add(new T.CylinderGeometry(0.05, 0.06, 2.4, 8), C.dark, px, 1.2, 0, sg));
      const cloth = add(new T.PlaneGeometry(bw, bh, 24, 1), new T.MeshLambertMaterial({ map: bannerTexture([['작아도 ', '#ffffff'], ['오지게', '#ffd23f'], [' 키우는 학교', '#ffffff']], bw, bh, '#1b3a8c'), side: T.DoubleSide }), 0, 1.95, 0, sg);
      cloth.userData.base = cloth.geometry.attributes.position.array.slice(); words.slogan = sg; words.cloth = cloth;
      return;
    }
    words.cloth = null;
    // 한 덩어리 표지: 위 큰 '작은학교 이음', 아래 작은 표어. 가운데 맞춤, 같은 기울기
    const lock = grp(); lock.position.set(0, 0.05, 8.55); lock.rotation.x = -0.32;
    const title = textMesh(TITLE, 1.3, 0.46, st); title.position.y = 0.95; lock.add(title);
    const slogan = textMesh(SLOGAN, 0.6, 0.3, { ...st, bounce: false }); slogan.position.y = 0.12; lock.add(slogan);
    words.title = lock; words.slogan = null;
  }
  buildWords((typeof opts === 'object' && opts && opts.textStyle) || 'none');

  // 카메라 구도
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const st = { busA: 0, busP: V(0, 0, 0), busDir: V(1, 0, 0), duckP: V(12, 0, 0) };
  const shots = [
    (t) => { const a = 0.7 + t * 0.09; return [V(Math.cos(a) * 19, 11, Math.sin(a) * 19), V(0, 1, 0)]; },               // 마을 한 바퀴
    () => { const side = V(-st.busDir.z, 0, st.busDir.x); return [st.busP.clone().addScaledVector(st.busDir, -4.2).addScaledVector(side, 2.6).add(V(0, 2.1, 0)), st.busP.clone().addScaledVector(st.busDir, 2).add(V(0, 0.5, 0))]; }, // 버스 따라가기
    (t) => [V(2.6 + Math.sin(t * 0.3) * 0.6, 4.7, 4.6), V(0, 3.4, 0.9)],                                                // 지붕 위 고양이
    () => { const out = st.duckP.clone().setY(0).normalize(); return [st.duckP.clone().addScaledVector(out, 3.2).add(V(0, 0.8, 0)), st.duckP.clone().addScaledVector(out, -1.5).add(V(0, 0.6, 0))]; }, // 바다 오리
    (t) => [V(Math.sin(t * 0.1) * 2, 17, 20), V(0, 0, 1.5)],                                   // 하늘에서 (글자가 읽히게 북쪽이 위)
    (t) => [V(2.2 + Math.sin(t * 0.25) * 1.4, 2.0, 8.2), V(0, 1.5, 0)],                                                    // 학교 앞
  ];

  // 동물 소리 (2026-12-06): 모두 브라우저에서 직접 합성(녹음 파일 없음). 기본 꺼짐, 오른쪽 위 버튼으로 켜기.
  const snd = { ctx: null, out: null, on: false, btn: null };
  function sndEnv(g, t0, a, peak, dur) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); }
  function tone(type, t0, dur, f, peak, filt) { const c = snd.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; f(o.frequency, t0); let node = o;
    if (filt) { const b = c.createBiquadFilter(); b.type = filt.type || 'bandpass'; b.Q.value = filt.q || 4; filt.f(b.frequency, t0); o.connect(b); node = b; }
    node.connect(g); g.connect(snd.out); sndEnv(g, t0, Math.min(0.04, dur / 4), peak, dur); o.start(t0); o.stop(t0 + dur + 0.05); }
  function noise(t0, dur, freq, peak) { const c = snd.ctx, len = Math.ceil(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); src.buffer = buf; b.type = 'bandpass'; b.frequency.value = freq; b.Q.value = 1.2; src.connect(b); b.connect(g); g.connect(snd.out); sndEnv(g, t0, 0.005, peak, dur); src.start(t0); }
  const SOUNDS = {
    dog(t0) { [0, 0.28].forEach((d) => { tone('square', t0 + d, 0.16, (f, t) => { f.setValueAtTime(330, t); f.exponentialRampToValueAtTime(170, t + 0.14); }, 0.35, { f: (q, t) => { q.setValueAtTime(900, t); }, q: 2 }); noise(t0 + d, 0.09, 1400, 0.25); }); },
    cat(t0) { tone('sawtooth', t0, 0.8, (f, t) => { f.setValueAtTime(430, t); f.linearRampToValueAtTime(720, t + 0.28); f.linearRampToValueAtTime(390, t + 0.8); }, 0.3, { f: (q, t) => { q.setValueAtTime(800, t); q.linearRampToValueAtTime(1600, t + 0.3); q.linearRampToValueAtTime(900, t + 0.8); }, q: 5 }); },
    duck(t0) { [0, 0.34, 0.62].forEach((d) => tone('sawtooth', t0 + d, 0.17, (f, t) => { f.setValueAtTime(260, t); f.linearRampToValueAtTime(210, t + 0.17); }, 0.32, { f: (q, t) => { q.setValueAtTime(1150, t); }, q: 7 }));
      [1.0, 1.15, 1.32].forEach((d) => tone('sine', t0 + d, 0.09, (f, t) => { f.setValueAtTime(2700, t); f.linearRampToValueAtTime(3300, t + 0.09); }, 0.12)); },
    bird(t0) { [0, 0.16, 0.3].forEach((d) => tone('sine', t0 + d, 0.1, (f, t) => { f.setValueAtTime(3200, t); f.exponentialRampToValueAtTime(4400, t + 0.06); f.exponentialRampToValueAtTime(3600, t + 0.1); }, 0.07)); },
  };

  // 잔잔한 오르골 멜로디 (직접 작곡·합성, 3/4박자 8마디 반복). 소리를 켰을 때만, 아주 작게.
  const SONG = { bpm: 92, mel: [['E5', 1], ['G5', 1], ['C6', 1], ['B5', 1], ['G5', 1], ['E5', 1], ['F5', 1], ['A5', 1], ['D6', 1], ['C6', 3], ['A5', 1], ['F5', 1], ['D5', 1], ['G5', 1], ['E5', 1], ['C5', 1], ['D5', 1], ['G5', 1], ['B5', 1], ['C6', 2], [null, 1]],
    bass: ['C4', 'G3', 'F3', 'C4', 'F3', 'C4', 'G3', 'C4'] };
  const hz = (nm) => { const i = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[nm[0]]; return 440 * Math.pow(2, (i + (+nm[1] - 4) * 12) / 12); };
  function boxNote(t0, f, peak, dur) { const c = snd.ctx; [[1, 'sine', 1], [2, 'sine', 0.35], [1, 'triangle', 0.25]].forEach(([m, type, v]) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f * m; o.connect(g); g.connect(snd.music);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak * v, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.start(t0); o.stop(t0 + dur + 0.05); }); }
  function startMusic() {
    const c = snd.ctx; if (snd.music) return;
    snd.music = c.createGain(); snd.music.gain.value = 0.28; const d = c.createDelay(1), fb = c.createGain(); d.delayTime.value = 0.32; fb.gain.value = 0.25;
    snd.music.connect(snd.out); snd.music.connect(d); d.connect(fb); fb.connect(d); d.connect(snd.out);
    const beat = 60 / SONG.bpm; let next = c.currentTime + 0.3, mi = 0, bar = 0, beatInBar = 0;
    snd.timer = setInterval(() => { if (c.state !== 'running') return; while (next < c.currentTime + 0.6) {
      const [nm, len] = SONG.mel[mi]; if (beatInBar === 0) boxNote(next, hz(SONG.bass[bar % 8]), 0.16, beat * 3);
      if (nm) boxNote(next, hz(nm), 0.22, Math.max(1.1, len * beat * 1.4));
      next += len * beat; beatInBar += len; while (beatInBar >= 3) { beatInBar -= 3; bar++; } mi = (mi + 1) % SONG.mel.length; } }, 150);
  }
  const SHOT_SOUND = { 1: 'dog', 2: 'cat', 3: 'duck', 4: 'bird' };
  function playFor(shot) { if (!snd.on || !snd.ctx || !visible || document.hidden) return; const name = SHOT_SOUND[shot]; if (name) SOUNDS[name](snd.ctx.currentTime + 0.9); }
  function soundButton() {
    const host = canvas.parentNode; if (!host || host.querySelector('.ieum-snd')) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ieum-snd';
    b.style.cssText = 'position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.88);color:#1b3a8c;display:grid;place-items:center;cursor:pointer;z-index:2;box-shadow:0 2px 8px rgba(23,33,63,.18)';
    const icon = (on) => '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/>' + (on ? '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>') + '</svg>';
    const paint = () => { b.innerHTML = icon(snd.on); b.setAttribute('aria-pressed', String(snd.on)); b.setAttribute('aria-label', snd.on ? '소리 끄기' : '소리 켜기 (동물 소리·잔잔한 음악)'); };
    b.addEventListener('click', () => {
      snd.on = !snd.on;
      if (snd.on && !snd.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { snd.on = false; paint(); return; } snd.ctx = new AC(); snd.out = snd.ctx.createGain(); snd.out.gain.value = 0.18; snd.out.connect(snd.ctx.destination); }
      if (snd.ctx) { if (snd.on) { snd.ctx.resume(); startMusic(); } else snd.ctx.suspend(); }
      paint(); if (snd.on) playFor(lastShot);
    });
    paint(); host.appendChild(b); snd.btn = b;
  }
  let lastShot = -1, lockShot = null;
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
    runners.forEach((r, i) => {
      const ka = da - 0.09 - 0.085 * i, kr = 6.15 + (i % 2 ? 0.28 : -0.12);
      r.k.position.set(Math.cos(ka) * kr, Math.abs(Math.sin(t * 10 + i)) * 0.07, Math.sin(ka) * kr);
      r.k.rotation.y = Math.atan2(-Math.cos(ka), -Math.sin(ka));
      r.legs.forEach((l, j) => { l.rotation.z = Math.sin(t * 13 + i + j * Math.PI) * 0.8; });
      r.arms.forEach((l, j) => { l.rotation.z = Math.sin(t * 13 + i + (j + 1) * Math.PI) * 0.9; });
    });
    { // 물가에 앉아 오리를 보며 손 흔드는 아이 2명: 오리 구도(4번째, 33초 주기 16.5~22초)에 맞춰 자리를 잡음(버스·고양이 구도 때 옮김)
      const cyc = Math.floor(t / 33), local = t - cyc * 33;
      if (shoreCycle !== cyc && local > 6 && local < 16) { shoreCycle = cyc; shoreQ = -(cyc * 33 + 19.25) * 0.06 + 0.08; }
      if (shoreCycle < 0) { shoreCycle = cyc; shoreQ = -(cyc * 33 + 19.25) * 0.06 + 0.08; }
      shoreKids.forEach((k, i) => { const q = shoreQ + (i ? 0.05 : -0.05), r = 10.62;
        k.k.position.set(Math.cos(q) * r, -0.1, Math.sin(q) * r); k.k.rotation.y = Math.atan2(-Math.sin(q), Math.cos(q));
        k.arms[1].rotation.z = -2.5 + Math.sin(t * 8 + i * 1.7) * 0.45; k.arms[0].rotation.z = 0.3; });
    }
    { const per = 16, u = (t % per) / per, out = u < 0.5, q = out ? u * 2 : (1 - u) * 2, ease = q * q * (3 - 2 * q), zz = 1.3 + ease * 2.6;
      walkers.forEach((w, i) => {
        const x = i ? 0.2 : -0.2;
        w.k.position.set(x + Math.sin(t * 0.8 + i) * 0.05, Math.abs(Math.sin(t * 7 + i)) * 0.025, zz);
        w.k.rotation.y = out ? -Math.PI / 2 : Math.PI / 2;
        const sw = (q > 0.02 && q < 0.98) ? 0.5 : 0.05;
        w.legs.forEach((l, j) => { l.rotation.z = Math.sin(t * 7 + i + j * Math.PI) * sw; });
        w.arms.forEach((l, j) => { l.rotation.z = (i === 1 && j === 1 && q > 0.95) ? -2.6 + Math.sin(t * 9) * 0.4 : Math.sin(t * 7 + i + (j + 1) * Math.PI) * sw; });
      }); }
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
    if (words.cloth) { const pa = words.cloth.geometry.attributes.position, base = words.cloth.userData.base; for (let i = 0; i < pa.count; i++) pa.array[i * 3 + 2] = base[i * 3 + 2] + Math.sin(t * 2.2 + base[i * 3] * 1.3) * 0.05; pa.needsUpdate = true; }
    else if (words.slogan) { words.slogan.position.y = -0.2 + Math.sin(t * 1.4) * 0.06; words.slogan.rotation.z = Math.sin(t * 0.9) * 0.02; }
    [words.title, words.slogan].forEach((g) => { const tm = g && g.children.find((c) => c.userData && c.userData.bounce); if (tm) tm.userData.chars.forEach((m, i) => { m.position.y = Math.max(0, Math.sin(t * 2.4 - i * 0.45)) * 0.07; }); });
    trees.forEach((tr, i) => { tr.rotation.z = Math.sin(t * 1.3 + i) * 0.03; });
    // 카메라
    const n = shots.length; let k = Math.floor(t / SHOT), local = t - k * SHOT;
    if (lockShot !== null) { k = lockShot; local = 0; }
    const [p1, t1] = shots[k % n](t);
    if (local > SHOT - BLEND) { const [p2, t2] = shots[(k + 1) % n](t); const w = ease((local - (SHOT - BLEND)) / BLEND); p1.lerp(p2, w); t1.lerp(t2, w); }
    canvas.dataset.shot = String((local > SHOT - BLEND / 2 ? k + 1 : k) % n);
    const curShot = +canvas.dataset.shot; if (curShot !== lastShot) { lastShot = curShot; playFor(curShot); }
    // 세로로 긴 화면이면 카메라를 뒤로 물려 장면이 다 들어오게
    const fit = cam.aspect < 1.45 ? Math.pow(1.45 / cam.aspect, 0.85) : 1;
    cp.copy(p1).sub(t1).multiplyScalar(fit).add(t1); ct.copy(t1); cam.position.copy(cp); cam.lookAt(ct);
  }

  const lift = (opts && opts.lift) || 0; // 글자를 얹는 아래쪽을 비우려고 장면을 위로 올림 (0~0.5)
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h;
    if (lift) cam.setViewOffset(w, h * (1 + lift), 0, h * lift, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
  const slow = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; // 사용자 요청: 움직임 줄이기에서도 천천히 움직임
  const speed = slow ? 0.6 : 1;
  let visible = true, last = performance.now(), time = 0.5, raf = 0, stopped = false;
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; }); io.observe(canvas);
  function frame(now) { if (stopped) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; if (visible && !document.hidden) { time += dt * speed; update(time); renderer.render(scene, cam); } raf = requestAnimationFrame(frame); }
  update(time); renderer.render(scene, cam); raf = requestAnimationFrame(frame);
  soundButton();
  return { setTime: (s) => { time = s; update(time); renderer.render(scene, cam); }, setTextStyle: (nm) => { buildWords(nm); update(time); renderer.render(scene, cam); }, lockShot: (k) => { lockShot = k; }, stop: () => { stopped = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); renderer.dispose(); if (snd.btn) snd.btn.remove(); if (snd.timer) clearInterval(snd.timer); if (snd.ctx) snd.ctx.close(); } };
}

window.startIeum3D = startIeum3D;
