/* GitHub Pages 3D 운전면허 기능시험 — 3D 시험장 환경 생성 */
(function (W) {
  'use strict';
  const EX = W.EX = W.EX || {};
  const U = EX.U, TX = EX.TX;

  function lambert(color, extra) { return new THREE.MeshLambertMaterial(Object.assign({ color }, extra || {})); }
  function std(color, rough, metal, extra) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough == null ? 0.8 : rough, metalness: metal || 0.02 }, extra || {})); }

  /* 경로 리본 (아스팔트·선·연석 등) */
  function ribbon(P, s0, s1, latA, latB, yOff, material, opts) {
    opts = opts || {};
    const step = opts.step || 0.5;
    const n = Math.max(2, Math.ceil((s1 - s0) / step) + 1);
    const pos = [], uv = [], idx = [];
    for (let i = 0; i < n; i++) {
      const s = s0 + (s1 - s0) * i / (n - 1);
      const a = P.at(s), y = P.y(s) + yOff;
      const la = typeof latA === 'function' ? latA(s) : latA;
      const lb = typeof latB === 'function' ? latB(s) : latB;
      pos.push(a.x - Math.sin(a.h) * la, y, a.z + Math.cos(a.h) * la);
      pos.push(a.x - Math.sin(a.h) * lb, y, a.z + Math.cos(a.h) * lb);
      const v = s / (opts.vScale || 4);
      uv.push(0, v, opts.uScale || 1, v);
    }
    for (let i = 0; i < n - 1; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  }
  /* s0~s1 사이 중 일부 구간을 잘라 여러 리본으로 (노란선 끊김용) */
  function ribbonEx(P, s0, s1, latA, latB, yOff, material, gaps, opts) {
    let cur = s0;
    const list = (gaps || []).filter(g => g[1] > s0 && g[0] < s1).map(g => [Math.max(s0, g[0]), Math.min(s1, g[1])]).sort((a, b) => a[0] - b[0]);
    for (const g of list) {
      if (g[0] > cur + 0.05) ribbonExAdd(P, cur, g[0], latA, latB, yOff, material, opts);
      cur = Math.max(cur, g[1]);
    }
    if (cur < s1 - 0.05) ribbonExAdd(P, cur, s1, latA, latB, yOff, material, opts);
  }
  function ribbonExAdd(P, a, b, latA, latB, yOff, material, opts) {
    const m = ribbon(P, a, b, latA, latB, yOff, material, opts);
    P.__extra = P.__extra || [];
    P.__extra.push(m);
  }

  /* ───────────── 하늘 · 조명 ───────────── */
  function buildSkyAndLights(scene) {
    // 하늘 그라데이션 돔
    const c = document.createElement('canvas'); c.width = 16; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#2f7fe0'); gr.addColorStop(0.45, '#7fc0f5'); gr.addColorStop(0.72, '#cfeaff'); gr.addColorStop(1, '#e9f6ff');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
    const skyTex = new THREE.CanvasTexture(c); skyTex.encoding = THREE.sRGBEncoding;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(620, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.position.y = -20;
    scene.add(sky);

    scene.fog = new THREE.Fog(0xcfe6ff, 190, 520);

    const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x6e9a48, 0.86);
    scene.add(hemi);
    const amb = new THREE.AmbientLight(0xffffff, 0.18);
    scene.add(amb);
    const sun = new THREE.DirectionalLight(0xfff3dc, 1.25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -62; sun.shadow.camera.right = 62;
    sun.shadow.camera.top = 62; sun.shadow.camera.bottom = -62;
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 260;
    sun.shadow.bias = -0.0009;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);
    scene.add(sun.target);
    return { sky, sun, hemi, amb };
  }

  /* ───────────── 건물 ───────────── */
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const roofMat = std(0x8b939c, 0.85, 0.05);
  function makeBuilding(w, d, h, style, rnd) {
    const g = new THREE.Group();
    let facadeTex, base;
    if (style === 'apt') { facadeTex = TX.bldg('apt'); base = '#e9e6df'; }
    else if (style === 'office') { facadeTex = TX.bldg('office'); base = '#dfe3e8'; }
    else if (style === 'glass') { facadeTex = TX.facade('#7f97ab', '#39698f', 6, 8, 7); base = '#8aa2b5'; }
    else { facadeTex = TX.facade('#e8dcc8', '#4c7ba0', 4, 3, 3); base = '#efe4d2'; }
    const t = facadeTex.clone(); t.needsUpdate = true;
    t.repeat.set(Math.max(1, Math.round(w / 9)), Math.max(1, Math.round(h / 10)));
    const mat = std(0xffffff, 0.82, 0.04, { map: t });
    const body = new THREE.Mesh(unitBox, mat);
    body.scale.set(w, h, d); body.position.y = h / 2;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(unitBox, roofMat);
    roof.scale.set(w + 0.6, 0.5, d + 0.6); roof.position.y = h + 0.25;
    g.add(roof);
    // 옥탑
    if (h > 18) {
      const ph = new THREE.Mesh(unitBox, std(0xd6d9dc, 0.85));
      ph.scale.set(w * 0.32, 2.4, d * 0.36); ph.position.set(w * 0.12, h + 1.7, 0);
      g.add(ph);
    }
    return g;
  }
  function makeShop(w, d, h, colorHex, signText, signBg, rnd) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(unitBox, std(colorHex, 0.8));
    body.scale.set(w, h, d); body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(unitBox, std(0x9c4a32, 0.8));
    roof.scale.set(w + 0.5, 0.35, d + 0.5); roof.position.y = h + 0.18; g.add(roof);
    // 간판
    const sw = Math.min(w * 0.72, 7.5), sh = 1.15;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.18), new THREE.MeshBasicMaterial({ map: TX.sign(signText, signBg, '#ffffff', 512, 128) }));
    sign.position.set(0, h - 0.75, d / 2 + 0.12);
    g.add(sign);
    // 진열창
    const win = new THREE.Mesh(unitBox, std(0x2e4e68, 0.2, 0.5));
    win.scale.set(w * 0.68, h * 0.42, 0.1); win.position.set(0, h * 0.34, d / 2 + 0.04); g.add(win);
    // 차양
    const awn = new THREE.Mesh(unitBox, std(signBg === '#e8eef4' ? 0x2f7fd0 : 0xc23b2e, 0.7));
    awn.scale.set(w * 0.8, 0.16, 1.1); awn.position.set(0, h * 0.6, d / 2 + 0.55); awn.rotation.x = 0.28; g.add(awn);
    return g;
  }
  function makeHouse(w, d, h, wallHex, roofHex, rnd) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(unitBox, std(wallHex, 0.85));
    body.scale.set(w, h, d); body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.7, 4), std(roofHex, 0.8));
    roof.rotation.y = Math.PI / 4; roof.position.y = h + h * 0.35; roof.castShadow = true; g.add(roof);
    const win = new THREE.Mesh(unitBox, std(0x31546e, 0.2, 0.4));
    win.scale.set(w * 0.28, h * 0.36, 0.1); win.position.set(0, h * 0.52, d / 2 + 0.04); g.add(win);
    const door = new THREE.Mesh(unitBox, std(0x7a5234, 0.8));
    door.scale.set(w * 0.18, h * 0.5, 0.1); door.position.set(-w * 0.28, h * 0.25, d / 2 + 0.04); g.add(door);
    return g;
  }

  /* 나무 · 가로등 · 표지판 등 소품 */
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.6, 7);
  const leafGeo = new THREE.SphereGeometry(1, 10, 8);
  const coneGeo = new THREE.ConeGeometry(1, 2.2, 9);
  const trunkMat = std(0x6a4a2c, 0.9);
  const leafMats = [lambert(0x4f9a2f), lambert(0x5fae38), lambert(0x3f8628), lambert(0x76b545)];
  function makeTree(x, z, scale, kind, rnd) {
    const g = new THREE.Group();
    const tr = new THREE.Mesh(trunkGeo, trunkMat); tr.position.y = 1.3 * scale; tr.scale.setScalar(scale); tr.castShadow = true; g.add(tr);
    const lm = leafMats[Math.floor(rnd() * leafMats.length)];
    if (kind === 'cone') {
      const c1 = new THREE.Mesh(coneGeo, lm); c1.position.y = 3.6 * scale; c1.scale.set(1.5 * scale, 1.7 * scale, 1.5 * scale); c1.castShadow = true; g.add(c1);
      const c2 = new THREE.Mesh(coneGeo, lm); c2.position.y = 5.0 * scale; c2.scale.set(1.05 * scale, 1.3 * scale, 1.05 * scale); c2.castShadow = true; g.add(c2);
    } else {
      const s1 = new THREE.Mesh(leafGeo, lm); s1.position.y = 3.5 * scale; s1.scale.set(1.7 * scale, 1.5 * scale, 1.7 * scale); s1.castShadow = true; g.add(s1);
      const s2 = new THREE.Mesh(leafGeo, lm); s2.position.set(0.5 * scale, 4.4 * scale, 0.3 * scale); s2.scale.set(1.05 * scale, 1.0 * scale, 1.05 * scale); s2.castShadow = true; g.add(s2);
    }
    g.position.set(x, 0, z);
    return g;
  }
  const poleMat = std(0x6b747d, 0.5, 0.5);
  function makeLamp(x, z, towardYaw) {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6.8, 8), poleMat); p.position.y = 3.4; p.castShadow = true; g.add(p);
    const arm = new THREE.Mesh(unitBox, poleMat); arm.scale.set(0.07, 0.07, 1.5); arm.position.set(0, 6.7, 0.75); g.add(arm);
    const head = new THREE.Mesh(unitBox, std(0xe8edf0, 0.4, 0.3, { emissive: 0x555555 }));
    head.scale.set(0.32, 0.12, 0.62); head.position.set(0, 6.64, 1.42); g.add(head);
    g.rotation.y = towardYaw; g.position.set(x, 0, z);
    return g;
  }
  function makeSignPost(text, bg, fg, x, z, yaw, widthM) {
    const g = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.6, 6), poleMat); p1.position.set(-0.85, 1.3, 0); g.add(p1);
    const p2 = p1.clone(); p2.position.x = 0.85; g.add(p2);
    const wM = widthM || 3.2, hM = wM * 0.3;
    const board = new THREE.Mesh(new THREE.BoxGeometry(wM, hM, 0.08), [poleMat, poleMat, poleMat, poleMat,
      new THREE.MeshBasicMaterial({ map: TX.sign(text, bg || '#1f55a3', fg || '#ffffff', 512, 160) }),
      new THREE.MeshBasicMaterial({ map: TX.sign(text, bg || '#1f55a3', fg || '#ffffff', 512, 160) })]);
    board.position.y = 2.62; board.castShadow = true; g.add(board);
    g.position.set(x, 0, z); g.rotation.y = yaw;
    return g;
  }
  function makeTrafficLight(x, z, yaw) {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.2, 8), poleMat); p.position.y = 2.6; p.castShadow = true; g.add(p);
    const arm = new THREE.Mesh(unitBox, poleMat); arm.scale.set(0.1, 0.1, 4.6); arm.position.set(0, 5.0, 2.3); g.add(arm);
    const head = new THREE.Mesh(unitBox, std(0x23272b, 0.6)); head.scale.set(0.42, 1.24, 0.34); head.position.set(0, 4.4, 4.2); g.add(head);
    const cols = [0xd02020, 0xe8b020, 0x24c04a], lit = [0x551111, 0x554411, 0x2ee85c];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: lit[i] }));
      l.position.set(0.22, 4.8 - i * 0.38, 4.2); g.add(l);
    }
    g.position.set(x, 0, z); g.rotation.y = yaw;
    return g;
  }
  function makeCrossbuck(x, z, yaw) {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8), std(0xe9e9e9, 0.6)); p.position.y = 1.8; g.add(p);
    for (const a of [0.65, -0.65]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.24, 0.06), new THREE.MeshBasicMaterial({ map: TX.sign('철길건널목', '#ffffff', '#c01818', 512, 72) }));
      b.position.y = 3.15; b.rotation.z = a; g.add(b);
    }
    // 차단기 (올려진 상태)
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 4.4), std(0xd83a2e, 0.6));
    gate.position.set(0, 2.9, 1.9); gate.rotation.x = -1.15; g.add(gate);
    const base = new THREE.Mesh(unitBox, std(0xd8d8d8, 0.6)); base.scale.set(0.4, 1.3, 0.4); base.position.set(0, 0.65, -0.2); g.add(base);
    g.position.set(x, 0, z); g.rotation.y = yaw;
    return g;
  }
  function makeGantry(P, s, halfW, text, bg) {
    const a = P.at(s), y = P.y(s);
    const g = new THREE.Group();
    const h = 6.2, w = halfW + 1.4;
    for (const sd of [1, -1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.28), std(0x3a4450, 0.5, 0.4));
      post.position.set(0, h / 2, sd * w); post.castShadow = true; g.add(post);
    }
    const sTex = TX.sign(text, bg || '#1f55a3', '#ffffff', 512, 128);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.5, w * 2 + 0.3), std(0x3a4450, 0.5, 0.4));
    beam.position.set(0, h - 0.6, 0); g.add(beam);
    // 양면 간판 (박스 면 UV 반전을 피하려고 평면 2장으로)
    for (const sd of [-1, 1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 1.32), new THREE.MeshBasicMaterial({ map: TX.sign(text, bg || '#1f55a3', '#ffffff', 512, 128) }));
      pl.position.set(sd * 0.17, h - 0.6, 0);
      pl.rotation.y = sd * Math.PI / 2;
      g.add(pl);
    }
    g.position.set(a.x, y, a.z); g.rotation.y = -a.h;
    return g;
  }

  /* ───────────── 월드 빌드 ───────────── */
  EX.buildWorld = function (course) {
    const P = course.P;
    const scene = new THREE.Scene();
    const lights = buildSkyAndLights(scene);
    const b = P.bounds();
    const halfW = course.halfW;
    const bw = Math.max(b.w, b.d, 120) + 150;
    const cx = b.cx, cz = b.cz;

    // 잔디
    const grassTex = TX.grass().clone(); grassTex.needsUpdate = true; grassTex.repeat.set(bw / 7, bw / 7);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(bw, bw), std(0xffffff, 0.95, 0.0, { map: grassTex }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(cx, 0, cz); ground.receiveShadow = true;
    scene.add(ground);
    // 시험장 바깥 도로 느낌의 콘크리트 바닥 패드
    const mats = {
      asphalt: std(0xffffff, 0.92, 0.02, { map: TX.asphalt() }),
      shoulder: std(0xd4d0c6, 0.9, 0.0, { map: TX.concrete() }),
      kerb: lambert(0xe4e1d8),
      yellow: new THREE.MeshStandardMaterial({ color: 0xf4c400, roughness: 0.55, metalness: 0.05, emissive: 0x3a2e00, emissiveIntensity: 0.35 }),
      blue: new THREE.MeshStandardMaterial({ color: 0x2a7fe6, roughness: 0.5, metalness: 0.05, emissive: 0x06203f, emissiveIntensity: 0.6 }),
      orange: new THREE.MeshStandardMaterial({ color: 0xf58a1c, roughness: 0.55, metalness: 0.05, emissive: 0x3a1c00, emissiveIntensity: 0.4 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.6 })
    };

    const roadG = new THREE.Group(); scene.add(roadG);
    const guideG = new THREE.Group(); scene.add(guideG);
    const sEnd = P.L;
    // 도로 본체 (아스팔트)
    roadG.add(ribbon(P, 0, sEnd, -halfW, halfW, 0.02, mats.asphalt));
    // 갓길 (콘크리트)
    roadG.add(ribbon(P, 0, sEnd, -halfW - 1.0, -halfW, 0.012, mats.shoulder));
    roadG.add(ribbon(P, 0, sEnd, halfW, halfW + 1.0, 0.012, mats.shoulder));
    // 연석
    roadG.add(ribbon(P, 0, sEnd, -halfW - 1.16, -halfW - 1.0, 0.12, mats.kerb));
    roadG.add(ribbon(P, 0, sEnd, halfW + 1.0, halfW + 1.16, 0.12, mats.kerb));

    // 주차 구획(베이) 노면 + 선
    const bays = course.bays || [];
    const gapsR = [], gapsL = [];
    for (const bay of bays) {
      roadG.add(ribbon(P, bay.s0, bay.s1, Math.min(halfW, bay.lat0 - 0.3), bay.lat1, 0.023, mats.asphalt));
      // 구획 외곽선 (흰색)
      roadG.add(ribbon(P, bay.s0, bay.s1, bay.lat1 - 0.14, bay.lat1, 0.034, mats.white));
      roadG.add(ribbon(P, bay.s0, bay.s0 + 0.18, halfW - 0.25, bay.lat1, 0.034, mats.white));
      roadG.add(ribbon(P, bay.s1 - 0.18, bay.s1, halfW - 0.25, bay.lat1, 0.034, mats.white));
      if (bay.lat > 0) gapsR.push([bay.s0 - 0.1, bay.s1 + 0.1]); else gapsL.push([bay.s0 - 0.1, bay.s1 + 0.1]);
    }
    // 검지선(노란선) — 바깥 끝이 halfW
    ribbonEx(P, 0, sEnd, halfW - 0.22, halfW, 0.035, mats.yellow, gapsR, { step: 0.4 });
    ribbonEx(P, 0, sEnd, -halfW, -halfW + 0.22, 0.035, mats.yellow, gapsL, { step: 0.4 });
    // 권장 경로(파란선)
    const bw2 = Math.max(0.16, Math.min(0.24, halfW * 0.13));
    const guide = ribbon(P, 0, sEnd, s => P.guideLat(s) - bw2, s => P.guideLat(s) + bw2, 0.045, mats.blue, { step: 0.4 });
    guide.name = 'guidePath';
    guideG.add(guide);
    // 단계 경계 주황 가이드라인
    for (const st of course.steps) {
      if (st.s0 > 1) guideG.add(ribbon(P, st.s0 - 0.07, st.s0 + 0.07, -halfW, halfW, 0.04, mats.orange, { step: 0.3 }));
    }
    // 주차 베이 정지 확인선 (주황)
    if (course.bayStop != null) {
      guideG.add(ribbon(P, course.bayStop - 2.4, course.bayStop - 2.26, halfW - 0.2, bays[0].lat1 - 0.2, 0.04, mats.orange));
      guideG.add(ribbon(P, course.bayStop + 2.26, course.bayStop + 2.4, halfW - 0.2, bays[0].lat1 - 0.2, 0.04, mats.orange));
    }
    // (P.__extra 로 모인 리본들) 씬에 추가
    if (P.__extra) { for (const m of P.__extra) roadG.add(m); P.__extra = null; }

    // +형 교차로
    if (course.crosswalk) {
      const cw = course.crosswalk;
      roadG.add(ribbon(P, cw.j0, cw.j1, -halfW - 22, halfW + 22, 0.018, mats.asphalt));
      roadG.add(ribbon(P, cw.j0, cw.j1, -halfW - 22.2, -halfW - 22, 0.03, mats.yellow));
      roadG.add(ribbon(P, cw.j0, cw.j1, halfW + 22, halfW + 22.2, 0.03, mats.yellow));
      // 정지선
      roadG.add(ribbon(P, cw.line - 0.18, cw.line + 0.18, -halfW, halfW, 0.042, mats.white, { step: 0.3 }));
      // 횡단보도 줄무늬
      for (let s = cw.x0; s < cw.x1 - 0.05; s += 0.9) roadG.add(ribbon(P, s, Math.min(s + 0.5, cw.x1), -halfW + 0.2, halfW - 0.2, 0.041, mats.white, { step: 0.3 }));
      // 교차로 안내 화살표
      for (const la of [-halfW / 2, halfW / 2]) {
        roadG.add(ribbon(P, cw.j0 + 1.2, cw.j0 + 4.2, la - 0.1, la + 0.1, 0.04, mats.white));
      }
      // 신호등 (교차로 앞 모서리 2개)
      for (const sd of [1, -1]) {
        const pt = P.pt(cw.j0 - 0.4, sd * (halfW + 1.7));
        const tl = makeTrafficLight(pt.x, pt.z, -P.at(cw.j0).h + (sd > 0 ? 0 : Math.PI));
        scene.add(tl);
      }
      // 진행방향 반대편 신호등
      const pt2 = P.pt(cw.j0 - 0.5, -(halfW + 1.7));
      scene.add(makeTrafficLight(pt2.x, pt2.z, -P.at(cw.j0).h + Math.PI));
    }

    // 철길건널목
    if (course.rail) {
      const rl = course.rail;
      roadG.add(ribbon(P, rl.r0, rl.r1, -halfW - 2.6, halfW + 2.6, 0.025, std(0x5c5a55, 0.95, 0.0, { map: TX.concrete() })));
      // 침목
      for (let k = 0; k < 5; k++) {
        const ss = rl.r0 + 0.25 + k * ((rl.r1 - rl.r0 - 0.5) / 4);
        roadG.add(ribbon(P, ss - 0.1, ss + 0.1, -halfW - 2.4, halfW + 2.4, 0.04, std(0x4a3a2c, 0.95)));
      }
      // 레일
      for (const ss of [rl.r0 + 0.28, rl.r1 - 0.42]) {
        roadG.add(ribbon(P, ss, ss + 0.14, -halfW - 2.6, halfW + 2.6, 0.06, std(0x9aa3ab, 0.35, 0.8)));
      }
      roadG.add(ribbon(P, rl.line - 0.18, rl.line + 0.18, -halfW, halfW, 0.045, mats.white, { step: 0.3 }));
      // 차단기 · 철길 표지
      for (const sd of [1, -1]) {
        const a = P.at(rl.r0 - 0.8); const pt = P.pt(rl.r0 - 0.8, sd * (halfW + 1.5));
        const cb = makeCrossbuck(pt.x, pt.z, -a.h + (sd > 0 ? Math.PI / 2 : -Math.PI / 2));
        scene.add(cb);
      }
    }

    // 경사로 측벽 · 난간
    if (course.ramp) {
      const rp = course.ramp;
      for (const sd of [1, -1]) {
        // 경사로 옆 흰 난간
        const railM = std(0xeef0f2, 0.6);
        for (const la of [sd * (halfW + 0.42)]) {
          roadG.add(ribbon(P, rp.s0, rp.s3, la - 0.05, la + 0.05, 0.85, railM, { step: 0.5 }));
          roadG.add(ribbon(P, rp.s0, rp.s3, la - 0.05, la + 0.05, 0.5, railM, { step: 0.5 }));
        }
        // 경사로 측면 콘크리트 벽
        roadG.add(ribbon(P, rp.s0, rp.s3, sd * (halfW + 0.22), sd * (halfW + 0.42), 0.03, std(0xc8c4b8, 0.9)));
      }
      // 정지구간 노란 박스 표시
      roadG.add(ribbon(P, rp.s1, rp.s2, -halfW + 0.3, -halfW + 0.48, 0.045, mats.orange));
      roadG.add(ribbon(P, rp.s1, rp.s2, halfW - 0.48, halfW - 0.3, 0.045, mats.orange));
      roadG.add(ribbon(P, rp.s1, rp.s1 + 0.2, -halfW + 0.3, halfW - 0.3, 0.045, mats.orange, { step: 0.4 }));
      roadG.add(ribbon(P, rp.s2 - 0.2, rp.s2, -halfW + 0.3, halfW - 0.3, 0.045, mats.orange, { step: 0.4 }));
    }

    // 종료/출발 게이트
    scene.add(makeGantry(P, 3.4, halfW, '출발', '#1f7a3e'));
    if (course.finishLine != null) scene.add(makeGantry(P, Math.min(course.finishLine + 0.6, sEnd - 0.3), halfW, '종료', '#c53a2e'));
    // 결승 체커선
    if (course.finishLine != null) {
      for (let k = 0; k < 8; k++) {
        roadG.add(ribbon(P, course.finishLine - 0.4, course.finishLine + 0.4, -halfW + k * (2 * halfW / 8), -halfW + (k + 1) * (2 * halfW / 8), 0.046, k % 2 ? mats.white : mats.orange, { step: 0.4 }));
      }
    }

    // ── 표지판 & 가로등 & 나무 (경로를 따라) ──
    const rnd = U.rng(20261228 + course.id.length * 977);
    const placed = [];
    function tooClose(x, z, min) { for (const p of placed) { if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < (min + p[2]) ** 2) return true; } return false; }
    // (단계 안내는 상단 배너가 담당 — 도로변 표지판은 생략)
    // 가로등 (양측 교차)
    const lampGap = 30;
    for (let s = 21, k = 0; s < sEnd - 4; s += lampGap, k++) {
      const sd = k % 2 ? 1 : -1;
      const a = P.at(s), pt = P.pt(s, sd * (halfW + 2.9));
      if (tooClose(pt.x, pt.z, 1.3)) continue;
      if (P.dist(pt.x, pt.z) < halfW + 2.8) continue;
      const yaw = Math.atan2(sd * Math.sin(a.h), -sd * Math.cos(a.h));
      scene.add(makeLamp(pt.x, pt.z, yaw));
      placed.push([pt.x, pt.z, 0.8]);
    }
    // 나무 (도로변 + 여유 공간)
    for (let s = 5; s < sEnd; s += 9 + rnd() * 7) {
      for (const sd of [1, -1]) {
        if (rnd() < 0.35) continue;
        const la = sd * (halfW + (sd > 0 ? 8.5 : 14.5) + rnd() * 4.5);
        const pt = P.pt(s + rnd() * 4, la);
        if (P.dist(pt.x, pt.z) < halfW + 5.0) continue;
        if (tooClose(pt.x, pt.z, 1.6)) continue;
        const kind = rnd() > 0.62 ? 'cone' : 'round';
        const tree = makeTree(pt.x, pt.z, 0.58 + rnd() * 0.3, kind, rnd);
        tree.rotation.y = rnd() * 6.28;
        scene.add(tree);
        placed.push([pt.x, pt.z, 1.3]);
      }
    }

    // ── 시험장 본관 건물 (출발선 왼쪽) ──
    {
      const s0 = Math.min(8, sEnd / 3), a = P.at(s0), pt = P.pt(s0, -(halfW + 31));
      const w = 24, d = 10, h = 9.5;
      const g = new THREE.Group();
      const t = TX.bldg('office').clone(); t.needsUpdate = true; t.repeat.set(3, 1);
      const main = new THREE.Mesh(unitBox, std(0xf2f1ec, 0.85, 0.03, { map: t })); main.scale.set(w, h, d); main.position.y = h / 2; main.castShadow = true; main.receiveShadow = true; g.add(main);
      const top = new THREE.Mesh(unitBox, std(0x2b6fc2, 0.7)); top.scale.set(w * 0.5, 2.0, d * 0.5); top.position.set(0, h + 1.0, 0); g.add(top);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 1.5, 0.2), new THREE.MeshBasicMaterial({ map: TX.sign('운전면허시험장', '#1f55a3', '#ffffff', 512, 128) }));
      sign.position.set(0, h - 1.6, d / 2 + 0.12); g.add(sign);
      // 입구 캐노피
      const can = new THREE.Mesh(unitBox, std(0x3b4652, 0.7)); can.scale.set(7, 0.3, 3); can.position.set(0, 3.3, d / 2 + 1.5); g.add(can);
      for (const px of [-3.1, 3.1]) { const col = new THREE.Mesh(unitBox, std(0xcfd3d8, 0.7)); col.scale.set(0.4, 3.3, 0.4); col.position.set(px, 1.65, d / 2 + 2.7); g.add(col); }
      g.position.set(pt.x, 0, pt.z);
      g.rotation.y = Math.atan2(-Math.cos(a.h - Math.PI / 2), Math.sin(a.h - Math.PI / 2));
      // 정면(+Z)이 도로 방향(오른쪽)을 보게
      g.rotation.y = Math.atan2(-Math.sin(a.h + Math.PI / 2) * -1, Math.cos(a.h)) + 0;
      g.lookAt(P.at(s0).x, 0, P.at(s0).z); g.rotation.x = 0; g.rotation.z = 0;
      scene.add(g);
      placed.push([pt.x, pt.z, 15]);
    }

    // ── 주변 건물들: 경로에서 충분히 떨어진 곳에 절차적 배치 ──
    const margin = 16;
    const tries = 260, wantB = Math.min(56, Math.round((b.w + b.d) / 8));
    let built = 0;
    for (let k = 0; k < tries && built < wantB; k++) {
      let x, z;
      const side = Math.floor(rnd() * 4);
      if (side === 0) { x = b.x0 - margin - rnd() * 42; z = b.z0 - 20 + rnd() * (b.d + 40); }
      else if (side === 1) { x = b.x1 + margin + rnd() * 42; z = b.z0 - 20 + rnd() * (b.d + 40); }
      else if (side === 2) { x = b.x0 - 20 + rnd() * (b.w + 40); z = b.z0 - margin - rnd() * 42; }
      else { x = b.x0 - 20 + rnd() * (b.w + 40); z = b.z1 + margin + rnd() * 42; }
      const pick = rnd();
      let style, w, d, h;
      if (pick < 0.34) { style = 'apt'; w = 15 + rnd() * 7; d = 11 + rnd() * 3; h = 32 + rnd() * 26; }
      else if (pick < 0.58) { style = 'office'; w = 14 + rnd() * 12; d = 11 + rnd() * 6; h = 12 + rnd() * 16; }
      else if (pick < 0.74) { style = 'glass'; w = 12 + rnd() * 8; d = 10 + rnd() * 5; h = 14 + rnd() * 18; }
      else { style = 'shop'; w = 8 + rnd() * 4; d = 6.5 + rnd() * 3; h = 4.4 + rnd() * 2.6; }
      // 경로와의 거리 확인 (건물 네 모서리)
      const rad = Math.hypot(w, d) / 2;
      const pd = P.dist(x, z);
      if (pd < halfW + rad + 8) continue;
      if (pd < halfW + rad + 26) { if (style === 'apt') h = Math.min(h, 15); else h = Math.min(h, 12); }
      if (tooClose(x, z, rad + 2)) continue;
      let g;
      if (style === 'shop') {
        const shops = [['COFFEE', '#6b4a2f'], ['편의점', '#2f8f4e'], ['빵집', '#c9862e'], ['세탁', '#2c6fb8'], ['약국', '#d83a3a'], ['문구', '#7a4fb5']];
        const sp = shops[Math.floor(rnd() * shops.length)];
        const cols = [0xf0e6d6, 0xe6edf2, 0xf2d9c9, 0xdfe8d8];
        g = makeShop(w, d, h, cols[Math.floor(rnd() * cols.length)], sp[0], sp[1], rnd);
      } else if (style === 'house') {
        g = makeHouse(w, d, h, 0xf2e9d8, 0xc4552e, rnd);
      } else {
        g = makeBuilding(w, d, h, style, rnd);
      }
      g.position.set(x, 0, z);
      g.rotation.y = Math.atan2(cx - x, cz - z) + (rnd() > 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.3;
      scene.add(g);
      placed.push([x, z, rad]);
      built++;
    }
    // 작은 집들 (오렌지 지붕) 몇 채 더
    for (let k = 0; k < 40; k++) {
      const ang = rnd() * 6.28, rr = 30 + rnd() * 62;
      const x = cx + Math.cos(ang) * (b.w / 2 + rr * 0.75), z = cz + Math.sin(ang) * (b.d / 2 + rr * 0.75);
      if (P.dist(x, z) < halfW + 11) continue;
      if (tooClose(x, z, 5)) continue;
      const w = 6 + rnd() * 2.5, d = 6 + rnd() * 2.5, h = 3.0 + rnd() * 1.2;
      const roofCols = [0xc4552e, 0xd0703a, 0xb24a2c, 0xcc6a36];
      const g = makeHouse(w, d, h, [0xf2e9d8, 0xf6f0e2, 0xe9e2d2][Math.floor(rnd() * 3)], roofCols[Math.floor(rnd() * 4)], rnd);
      g.position.set(x, 0, z); g.rotation.y = rnd() * 6.28;
      scene.add(g); placed.push([x, z, Math.hypot(w, d) / 2]);
    }

    // ── 먼 배경 아파트 스카이라인 ──
    const skyN = 22;
    for (let k = 0; k < skyN; k++) {
      const ang = (k / skyN) * Math.PI * 2 + rnd() * 0.08;
      const rr = 225 + rnd() * 140;
      const x = cx + Math.cos(ang) * (rr + b.w * 0.5), z = cz + Math.sin(ang) * (rr + b.d * 0.55);
      const w = 16 + rnd() * 12, d = 12 + rnd() * 6, h = 30 + rnd() * 42;
      const t = TX.bldg('apt').clone(); t.needsUpdate = true; t.repeat.set(Math.round(w / 8), Math.round(h / 9));
      const mat = new THREE.MeshLambertMaterial({ map: t, color: 0xf4f4f4 });
      const m = new THREE.Mesh(unitBox, mat); m.scale.set(w, h, d); m.position.set(x, h / 2, z);
      m.rotation.y = Math.atan2(cx - x, cz - z);
      scene.add(m);
    }

    // 구름
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false });
    const cloudGeo = new THREE.SphereGeometry(1, 8, 6);
    for (let k = 0; k < 14; k++) {
      const g = new THREE.Group();
      const n = 3 + Math.floor(rnd() * 3);
      for (let q = 0; q < n; q++) {
        const s = new THREE.Mesh(cloudGeo, cloudMat);
        s.scale.set(10 + rnd() * 9, 3.4 + rnd() * 2.2, 6 + rnd() * 4);
        s.position.set((q - n / 2) * 11 + rnd() * 4, rnd() * 2, rnd() * 5);
        g.add(s);
      }
      const ang = rnd() * 6.28, rr = 90 + rnd() * 240;
      g.position.set(cx + Math.cos(ang) * rr, 95 + rnd() * 45, cz + Math.sin(ang) * rr);
      g.rotation.y = rnd() * 3;
      scene.add(g);
    }

    return {
      scene, sun: lights.sun, sunTarget: lights.sun.target, sky: lights.sky, hemi: lights.hemi, amb: lights.amb,
      roadGroup: roadG, guideGroup: guideG, guidePath: guide, bounds: b, groundY: 0,
      updateSun(x, z) {
        lights.sun.position.set(x + 55, 95, z + 42);
        lights.sun.target.position.set(x, 0, z);
        lights.sun.target.updateMatrixWorld();
      }
    };
  };
})(window);
