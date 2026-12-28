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
    // 지도(입체 지도) 화면이 베이·여유 공간까지 담도록 경계 확장
    if (course.zones) for (const z of course.zones) {
      if (z.kind === 'flare') continue;
      for (const ss of [z.s0, z.s1]) for (const ll of [z.lat0, z.lat1]) {
        const pp = P.pt(ss, ll);
        b.x0 = Math.min(b.x0, pp.x); b.x1 = Math.max(b.x1, pp.x); b.z0 = Math.min(b.z0, pp.z); b.z1 = Math.max(b.z1, pp.z);
      }
    }
    b.w = b.x1 - b.x0; b.d = b.z1 - b.z0; b.cx = (b.x0 + b.x1) / 2; b.cz = (b.z0 + b.z1) / 2;
    const bw = Math.max(b.w, b.d, 120) + 150;
    const cx = b.cx, cz = b.cz;

    // 잔디 (차분한 톤 #5d7d4d — 시험장 부지 바깥에만 보인다)
    const grassTex = TX.grass().clone(); grassTex.needsUpdate = true; grassTex.repeat.set(bw / 7, bw / 7);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(bw, bw), std(0xd9ddd2, 0.95, 0.0, { map: grassTex }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(cx, 0, cz); ground.receiveShadow = true;
    scene.add(ground);
    // 시험장 부지: 연회색 콘크리트 패드 (#b8bec4) — 도로·차고·교차로 확장을 모두 덮는다
    const PAD = 26;
    const padX0 = b.x0 - PAD, padX1 = b.x1 + PAD, padZ0 = b.z0 - PAD, padZ1 = b.z1 + PAD;
    const padTex = TX.concrete().clone(); padTex.needsUpdate = true; padTex.repeat.set((padX1 - padX0) / 8, (padZ1 - padZ0) / 8);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(padX1 - padX0, padZ1 - padZ0), std(0xb9bfc4, 0.95, 0.0, { map: padTex }));
    pad.rotation.x = -Math.PI / 2; pad.position.set((padX0 + padX1) / 2, 0.006, (padZ0 + padZ1) / 2); pad.receiveShadow = true;
    scene.add(pad);
    // 외곽 안전 펜스 (부지 둘레 낮은 콘크리트 방호벽 + 노란 띠)
    const fenceMat = std(0xc7ccd0, 0.9), fenceTop = std(0xf2c21a, 0.6);
    function fenceRun(xa, za, xb, zb) {
      const len = Math.hypot(xb - xa, zb - za), yaw = Math.atan2(zb - za, xb - xa);
      const m = new THREE.Mesh(unitBox, fenceMat); m.scale.set(len, 0.7, 0.35); m.position.set((xa + xb) / 2, 0.35, (za + zb) / 2); m.rotation.y = -yaw; m.castShadow = true; scene.add(m);
      const t = new THREE.Mesh(unitBox, fenceTop); t.scale.set(len, 0.1, 0.39); t.position.set((xa + xb) / 2, 0.75, (za + zb) / 2); t.rotation.y = -yaw; scene.add(t);
    }
    fenceRun(padX0, padZ0, padX1, padZ0); fenceRun(padX1, padZ0, padX1, padZ1);
    fenceRun(padX1, padZ1, padX0, padZ1); fenceRun(padX0, padZ1, padX0, padZ0);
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
    const HW = sv => course.halfWAt(sv);
    // 구간별 폭이 바뀌는 도로 본체 (아스팔트)
    roadG.add(ribbon(P, 0, sEnd, sv => -HW(sv), sv => HW(sv), 0.02, mats.asphalt, { step: 0.4 }));
    // 갓길 (콘크리트)
    roadG.add(ribbon(P, 0, sEnd, sv => -HW(sv) - 1.0, sv => -HW(sv), 0.012, mats.shoulder, { step: 0.5 }));
    roadG.add(ribbon(P, 0, sEnd, sv => HW(sv), sv => HW(sv) + 1.0, 0.012, mats.shoulder, { step: 0.5 }));
    // 연석
    roadG.add(ribbon(P, 0, sEnd, sv => -HW(sv) - 1.16, sv => -HW(sv) - 1.0, 0.12, mats.kerb, { step: 0.5 }));
    roadG.add(ribbon(P, 0, sEnd, sv => HW(sv) + 1.0, sv => HW(sv) + 1.16, 0.12, mats.kerb, { step: 0.5 }));
    // 조건을 만족하는 s 구간에만 리본 추가
    function ribbonIf(s0, s1, cond, latA, latB, yOff, material, opts) {
      let a = null; const stp = 0.25;
      for (let s = s0; s < s1; s += stp) {
        const ok = cond(s + stp / 2);
        if (ok && a === null) a = s;
        if ((!ok || s + stp >= s1) && a !== null) { const e2 = ok ? Math.min(s1, s + stp) : s; if (e2 - a > 0.05) roadG.add(ribbon(P, a, e2, latA, latB, yOff, material, opts)); a = null; }
      }
    }
    // 2차로(폭 7m) 도로 구간의 중앙선 (10~15cm 황색선)
    ribbonIf(0, sEnd, sv => HW(sv) >= 3.3, -0.06, 0.06, 0.034, mats.yellow, { step: 0.5 });

    // ── 베이 · 여유 공간 (확인선 · 황색 실선 · 연석 · 모퉁이 반경) ──
    const zones = course.zones || [];
    const gapsR = [], gapsL = [];
    for (const z of zones) {
      if (z.invisible) continue;
      const side = (z.lat0 + z.lat1) / 2 < 0 ? -1 : 1;
      if (z.kind === 'apron') {
        roadG.add(ribbon(P, z.s0, z.s1, z.lat0, z.lat1, 0.022, mats.asphalt, { step: 0.5 }));
        roadG.add(ribbon(P, z.s0, z.s1, z.lat0, z.lat0 + 0.14, 0.034, mats.yellow, { step: 0.5 }));
        roadG.add(ribbon(P, z.s0, z.s1, z.lat1 - 0.14, z.lat1, 0.0345, mats.yellow, { step: 0.5 }));
        roadG.add(ribbon(P, z.s0, z.s0 + 0.14, z.lat0, z.lat1, 0.034, mats.yellow, { step: 0.5 }));
        gapsL.push([z.s0, z.s1]);
        continue;
      }
      if (z.kind !== 'bay' && z.kind !== 'deco') continue;
      const r = z.corner || 0;
      const lat0 = side > 0 ? z.lat0 : z.lat1;   // 도로에 닿는 쪽
      const latF = side > 0 ? z.lat1 : z.lat0;   // 차고 후미
      const dir = side > 0 ? 1 : -1;
      // 아스팔트 채움
      roadG.add(ribbon(P, z.s0, z.s1, lat0, latF, 0.0235, mats.asphalt, { step: 0.4 }));
      if (z.shape === 'parallel') {
        roadG.add(ribbon(P, z.s0 - 0.07, z.s0 + 0.07, lat0, latF, 0.036, mats.yellow));
        roadG.add(ribbon(P, z.s1 - 0.07, z.s1 + 0.07, lat0, latF, 0.036, mats.yellow));
        roadG.add(ribbon(P, z.s0, z.s1, latF - dir * 0.14, latF, 0.036, mats.yellow));
        if (z.check) roadG.add(ribbon(P, z.s0 + 0.25, z.s1 - 0.25, z.check.lat - 0.1, z.check.lat + 0.1, 0.037, mats.white, { step: 0.3 }));
        if (z.curb != null) {
          roadG.add(ribbon(P, z.s0 - 0.6, z.s1 + 0.6, latF + dir * 0.02, z.curb, 0.02, mats.shoulder, { step: 0.5 }));
          roadG.add(ribbon(P, z.s0 - 0.6, z.s1 + 0.6, z.curb - 0.02, z.curb + 0.18, 0.14, mats.kerb, { step: 0.5 }));
        }
        if (side > 0) gapsR.push([z.s0, z.s1]); else gapsL.push([z.s0, z.s1]);
      } else {
        // 직각 차고(방향전환·직각주차) : 개구부 양 모퉁이 반경 r 원호 필렛 + 3면 황색 실선 + 확인선
        if (r > 0) {
          const latArc = sv => lat0 + dir * (r - Math.sqrt(Math.max(0, r * r - (sv - (z.s0 - r)) ** 2)));
          const latArcE = sv => lat0 + dir * (r - Math.sqrt(Math.max(0, r * r - (sv - z.s1) ** 2)));
          roadG.add(ribbon(P, z.s0 - r, z.s0, lat0, latArc, 0.0235, mats.asphalt, { step: 0.15 }));
          roadG.add(ribbon(P, z.s1, z.s1 + r, lat0, latArcE, 0.0235, mats.asphalt, { step: 0.15 }));
          const la = sv => latArc(sv), lb = sv => latArc(sv) + dir * 0.14;
          roadG.add(ribbon(P, z.s0 - r, z.s0, side > 0 ? la : lb, side > 0 ? lb : la, 0.037, mats.yellow, { step: 0.12 }));
          const le = sv => latArcE(sv), lf = sv => latArcE(sv) + dir * 0.14;
          roadG.add(ribbon(P, z.s1, z.s1 + r, side > 0 ? le : lf, side > 0 ? lf : le, 0.037, mats.yellow, { step: 0.12 }));
          if (side > 0) gapsR.push([z.s0 - r, z.s1 + r]); else gapsL.push([z.s0 - r, z.s1 + r]);
        } else if (side > 0) gapsR.push([z.s0, z.s1]); else gapsL.push([z.s0, z.s1]);
        roadG.add(ribbon(P, z.s0 - 0.07, z.s0 + 0.07, lat0 + dir * r, latF, 0.036, mats.yellow));
        roadG.add(ribbon(P, z.s1 - 0.07, z.s1 + 0.07, lat0 + dir * r, latF, 0.036, mats.yellow));
        roadG.add(ribbon(P, z.s0, z.s1, latF - dir * 0.14, latF, 0.036, mats.yellow));
        if (z.check) roadG.add(ribbon(P, z.s0 + 0.1, z.s1 - 0.1, z.check.lat - 0.1, z.check.lat + 0.1, 0.037, mats.white, { step: 0.25 }));
      }
    }
    // ── T자 막다른 차고 벽 (3면 벽 + 노란 검지선 상단) ──
    const wallMat = std(0x9aa1a8, 0.9), wallTop = std(0xf2c21a, 0.6);
    function wallAt(sA, latA, sB, latB, h, th) {
      const pA = P.pt(sA, latA), pB = P.pt(sB, latB);
      const len = Math.hypot(pB.x - pA.x, pB.z - pA.z); if (len < 0.05) return;
      const yaw = Math.atan2(pB.z - pA.z, pB.x - pA.x);
      const y = P.y((sA + sB) / 2);
      const m = new THREE.Mesh(unitBox, wallMat); m.scale.set(len, h, th); m.position.set((pA.x + pB.x) / 2, y + h / 2, (pA.z + pB.z) / 2); m.rotation.y = -yaw; m.castShadow = true; m.receiveShadow = true; roadG.add(m);
      const tp = new THREE.Mesh(unitBox, wallTop); tp.scale.set(len, 0.09, th + 0.05); tp.position.set((pA.x + pB.x) / 2, y + h + 0.045, (pA.z + pB.z) / 2); tp.rotation.y = -yaw; roadG.add(tp);
    }
    for (const z of zones) {
      if (z.kind !== 'bay' || z.shape !== 'rect') continue;
      const sd2 = (z.lat0 + z.lat1) / 2 < 0 ? -1 : 1;
      const roadE = sd2 > 0 ? z.lat0 : z.lat1, farE = sd2 > 0 ? z.lat1 : z.lat0;
      const r0 = (z.corner || 0) * (sd2 > 0 ? 1 : 0.5);
      wallAt(z.s0, farE, z.s1, farE, 0.85, 0.3);                    // 후미 벽
      wallAt(z.s0, roadE + sd2 * r0, z.s0, farE, 0.85, 0.3);        // 좌측 벽
      wallAt(z.s1, roadE + sd2 * r0, z.s1, farE, 0.85, 0.3);        // 우측 벽
    }
    function inAnyZone(sv, lat, m) {
      for (const z of zones) { if (z.kind === 'flare') continue;
        if (sv > z.s0 - m && sv < z.s1 + m && lat > Math.min(z.lat0, z.lat1) - m && lat < Math.max(z.lat0, z.lat1) + m) return true; }
      return false;
    }
    // 검지선(노란선) — 바깥 끝이 halfW(s)
    ribbonEx(P, 0, sEnd, sv => HW(sv) - 0.22, sv => HW(sv), 0.035, mats.yellow, gapsR, { step: 0.4 });
    ribbonEx(P, 0, sEnd, sv => -HW(sv), sv => -HW(sv) + 0.22, 0.035, mats.yellow, gapsL, { step: 0.4 });
    // 권장 경로(파란선)
    const bw2 = sv => Math.max(0.08, Math.min(0.24, HW(sv) * 0.13));
    const guide = ribbon(P, 0, sEnd, s => P.guideLat(s) - bw2(s), s => P.guideLat(s) + bw2(s), 0.045, mats.blue, { step: 0.4 });
    guide.name = 'guidePath';
    guideG.add(guide);
    // 단계 경계 주황 가이드라인
    for (const st of course.steps) {
      if (st.s0 > 1 && st.s0 < sEnd - 0.5) guideG.add(ribbon(P, st.s0 - 0.07, st.s0 + 0.07, sv => -HW(sv), sv => HW(sv), 0.04, mats.orange, { step: 0.3 }));
    }
    // (P.__extra 로 모인 리본들) 씬에 추가
    if (P.__extra) { for (const m of P.__extra) roadG.add(m); P.__extra = null; }

    // ── 출발선(50cm 백색선) ──
    roadG.add(ribbon(P, 0.75, 1.25, sv => -HW(sv), sv => HW(sv), 0.045, mats.white, { step: 0.3 }));

    // ── A 확인선 (대형견인) ──
    if (course.A != null) {
      roadG.add(ribbon(P, course.A - 0.1, course.A + 0.1, sv => -HW(sv), sv => HW(sv), 0.045, mats.white, { step: 0.3 }));
    }
    // ── 차고 확인선 라벨용 스트립 (대형견인 B선은 bay check 로 그림) ──

    // ── 십자형 교차로 ──
    if (course.cross) {
      const cw = course.cross;
      const EXT = 18;
      roadG.add(ribbon(P, cw.j0, cw.j1, sv => -HW(sv) - EXT, sv => HW(sv) + EXT, 0.018, mats.asphalt));
      roadG.add(ribbon(P, cw.j0, cw.j1, sv => -HW(sv) - EXT - 0.2, sv => -HW(sv) - EXT, 0.03, mats.yellow));
      roadG.add(ribbon(P, cw.j0, cw.j1, sv => HW(sv) + EXT, sv => HW(sv) + EXT + 0.2, 0.03, mats.yellow));
      // 교차로 모퉁이 (반경 6/4) 대신 도로 가장자리선 연장
      for (const sd of [1, -1]) {
        roadG.add(ribbon(P, cw.j0 - 0.07, cw.j0 + 0.07, sd * (HW(cw.j0) + 1.2), sd * (HW(cw.j0) + EXT), 0.03, mats.yellow));
        roadG.add(ribbon(P, cw.j1 - 0.07, cw.j1 + 0.07, sd * (HW(cw.j0) + 1.2), sd * (HW(cw.j0) + EXT), 0.03, mats.yellow));
      }
      // 정지선 (30cm)
      roadG.add(ribbon(P, cw.line - 0.15, cw.line + 0.15, sv => -HW(sv), sv => HW(sv), 0.042, mats.white, { step: 0.3 }));
      // 진입 방향 횡단보도 (2m)
      for (let s = cw.x0; s < cw.x1 - 0.02; s += 0.45) roadG.add(ribbon(P, s, Math.min(s + 0.25, cw.x1), sv => -HW(sv) + 0.2, sv => HW(sv) - 0.2, 0.041, mats.white, { step: 0.5 }));
      // 건너편 횡단보도 (2m)
      if (cw.far) for (let s = cw.far[0]; s < cw.far[1] - 0.02; s += 0.45) roadG.add(ribbon(P, s, Math.min(s + 0.25, cw.far[1]), sv => -HW(sv) + 0.2, sv => HW(sv) - 0.2, 0.041, mats.white, { step: 0.5 }));
      // 측면 방향 횡단보도 (2m 밴드)
      for (const sd of [1, -1]) {
        for (let k = 0; k < 4; k++) {
          const l0 = sd * (HW(cw.j0) + 1.6 + k * 0.9), l1 = l0 + sd * 0.45;
          roadG.add(ribbon(P, cw.j0, cw.j1, l0, l1, 0.041, mats.white, { step: 0.5 }));
        }
      }
      // 신호등
      for (const sd of [1, -1]) {
        const pt = P.pt(cw.j0 - 0.6, sd * (HW(cw.j0) + 1.7));
        scene.add(makeTrafficLight(pt.x, pt.z, -P.at(cw.j0).h + (sd > 0 ? 0 : Math.PI)));
      }
    }

    // ── 횡단보도 코스 (너비 4m) ──
    if (course.ped) {
      const pd = course.ped;
      roadG.add(ribbon(P, pd.line - 0.15, pd.line + 0.15, sv => -HW(sv), sv => HW(sv), 0.042, mats.white, { step: 0.3 }));
      for (let s = pd.x0; s < pd.x1 - 0.02; s += 0.8) roadG.add(ribbon(P, s, Math.min(s + 0.45, pd.x1), sv => -HW(sv) + 0.2, sv => HW(sv) - 0.2, 0.041, mats.white, { step: 0.5 }));
    }

    // ── 철길건널목 ──
    if (course.rail) {
      const rl = course.rail;
      roadG.add(ribbon(P, rl.r0, rl.r1, sv => -HW(sv) - 2.6, sv => HW(sv) + 2.6, 0.025, std(0x5c5a55, 0.95, 0.0, { map: TX.concrete() })));
      // 받침목 14×24×230cm, 35cm 간격
      for (let k = 0; k < 10; k++) {
        const ss = rl.r0 + 0.25 + k * 0.35 + 0.02 * k;
        if (ss > rl.r1 - 0.3) break;
        roadG.add(ribbon(P, ss - 0.07, ss + 0.07, sv => -HW(sv) - 2.3, sv => HW(sv) + 2.3, 0.04, std(0x4a3a2c, 0.95)));
      }
      // 레일 2개 (받침목 양끝에서 40cm)
      for (const ss of [rl.r0 + 1.2, rl.r1 - 1.32]) {
        roadG.add(ribbon(P, ss, ss + 0.14, sv => -HW(sv) - 2.4, sv => HW(sv) + 2.4, 0.06, std(0x9aa3ab, 0.35, 0.8)));
      }
      roadG.add(ribbon(P, rl.line - 0.15, rl.line + 0.15, sv => -HW(sv), sv => HW(sv), 0.045, mats.white, { step: 0.3 }));
      for (const sd of [1, -1]) {
        const a = P.at(rl.r0 - 0.8); const pt = P.pt(rl.r0 - 0.8, sd * (HW(rl.r0) + 1.5));
        scene.add(makeCrossbuck(pt.x, pt.z, -a.h + (sd > 0 ? Math.PI / 2 : -Math.PI / 2)));
      }
    }

    // ── 경사로 측벽 · 난간 · 경사구획선 ──
    if (course.ramp) {
      const rp = course.ramp;
      for (const sd of [1, -1]) {
        const railM = std(0xeef0f2, 0.6);
        const la = sv => sd * (HW(sv) + 0.42);
        roadG.add(ribbon(P, rp.s0, rp.s3, sv => la(sv) - 0.05, sv => la(sv) + 0.05, 0.85, railM, { step: 0.5 }));
        roadG.add(ribbon(P, rp.s0, rp.s3, sv => la(sv) - 0.05, sv => la(sv) + 0.05, 0.5, railM, { step: 0.5 }));
        roadG.add(ribbon(P, rp.s0, rp.s3, sv => sd * (HW(sv) + 0.22), sv => sd * (HW(sv) + 0.42), 0.03, std(0xc8c4b8, 0.9)));
      }
      // 경사구획선 (30cm) : 오르막 시작 1m 지점 / 상부곡선부 시작 1m 못미친 지점
      const zA = rp.s0 + 1.0, zB = rp.s1 - 1.0;
      for (const zz of [zA, zB]) {
        roadG.add(ribbon(P, zz - 0.15, zz + 0.15, sv => -HW(sv) + 0.3, sv => HW(sv) - 0.3, 0.045, mats.orange, { step: 0.3 }));
      }
      for (const sd of [1, -1]) {
        roadG.add(ribbon(P, zA, zB, sv => sd * (HW(sv) - 0.5), sv => sd * (HW(sv) - 0.32), 0.045, mats.orange, { step: 0.4 }));
      }
    }

    // ── 교통콘 (2종 소형 연속진로전환) ──
    if (course.cones) {
      const coneMat = std(0xff6a1a, 0.6), bandMat = std(0xf4f4f0, 0.6);
      for (const cn of course.cones) {
        const pt = P.pt(cn.s, cn.lat), y = P.y(cn.s);
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.36), coneMat); base.position.y = 0.02; g.add(base);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.55, 12), coneMat); cone.position.y = 0.31; cone.castShadow = true; g.add(cone);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.1, 12), bandMat); band.position.y = 0.33; g.add(band);
        g.position.set(pt.x, y, pt.z);
        scene.add(g);
      }
    }

    // 출발 / 종료 게이트
    scene.add(makeGantry(P, 2.6, HW(2.6), '출발', '#1f7a3e'));
    if (course.finishLine != null) scene.add(makeGantry(P, Math.min(course.finishLine + 0.6, sEnd - 0.3), HW(course.finishLine), '종료', '#c53a2e'));
    // 결승 체커선
    if (course.finishLine != null) {
      const fl = course.finishLine, fw = HW(fl);
      for (let k = 0; k < 8; k++) {
        roadG.add(ribbon(P, fl - 0.4, fl + 0.4, sv => -fw + k * (2 * fw / 8), sv => -fw + (k + 1) * (2 * fw / 8), 0.046, k % 2 ? mats.white : mats.orange, { step: 0.4 }));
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
      const a = P.at(s), pt = P.pt(s, sd * (HW(s) + 2.9));
      if (tooClose(pt.x, pt.z, 1.3)) continue;
      if (P.dist(pt.x, pt.z) < HW(s) + 2.8) continue;
      if (inAnyZone(s, sd * (HW(s) + 2.9), 0.9)) continue;
      const yaw = Math.atan2(sd * Math.sin(a.h), -sd * Math.cos(a.h));
      scene.add(makeLamp(pt.x, pt.z, yaw));
      placed.push([pt.x, pt.z, 0.8]);
    }
    // 가로수 (부지 바깥 둘레에만 — 도로·차고 위에 절대 서지 않는다)
    for (let q4 = 0; q4 < 4; q4++) {
      for (let t = -0.46; t <= 0.47; t += 0.085) {
        if (rnd() < 0.22) continue;
        let x, z;
        if (q4 === 0) { x = padX0 + t * (padX1 - padX0); z = padZ0 - 4.2; }
        else if (q4 === 1) { x = padX1 + 4.2; z = padZ0 + t * (padZ1 - padZ0); }
        else if (q4 === 2) { x = padX0 + t * (padX1 - padX0); z = padZ1 + 4.2; }
        else { x = padX0 - 4.2; z = padZ0 + t * (padZ1 - padZ0); }
        if (tooClose(x, z, 2.4)) continue;
        const tree = makeTree(x, z, 0.66 + rnd() * 0.32, rnd() > 0.6 ? 'cone' : 'round', rnd);
        tree.rotation.y = rnd() * 6.28;
        scene.add(tree); placed.push([x, z, 1.5]);
      }
    }

    // ── 시험장 본관 1동 + 관람석/대기동 (부지 바깥 남쪽) ──
    {
      const bx = b.cx + b.w * 0.2, bz = padZ1 + 18;
      const w = 26, d = 11, h = 9.5;
      const g = new THREE.Group();
      const t = TX.bldg('office').clone(); t.needsUpdate = true; t.repeat.set(3, 1);
      const main = new THREE.Mesh(unitBox, std(0xf2f1ec, 0.85, 0.03, { map: t })); main.scale.set(w, h, d); main.position.y = h / 2; main.castShadow = true; main.receiveShadow = true; g.add(main);
      const top = new THREE.Mesh(unitBox, std(0x2b6fc2, 0.7)); top.scale.set(w * 0.5, 2.0, d * 0.5); top.position.set(0, h + 1.0, 0); g.add(top);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 1.5, 0.2), new THREE.MeshBasicMaterial({ map: TX.sign('운전면허시험장', '#1f55a3', '#ffffff', 512, 128) }));
      sign.position.set(0, h - 1.6, d / 2 + 0.12); g.add(sign);
      const can = new THREE.Mesh(unitBox, std(0x3b4652, 0.7)); can.scale.set(7, 0.3, 3); can.position.set(0, 3.3, d / 2 + 1.5); g.add(can);
      for (const px of [-3.1, 3.1]) { const col = new THREE.Mesh(unitBox, std(0xcfd3d8, 0.7)); col.scale.set(0.4, 3.3, 0.4); col.position.set(px, 1.65, d / 2 + 2.7); g.add(col); }
      g.position.set(bx, 0, bz); g.rotation.y = Math.PI;      // 정면이 부지(북쪽)를 본다
      scene.add(g); placed.push([bx, bz, 16]);
      // 관람석/대기동 (캐노피 + 벤치)
      const gx = bx - 27, gz = padZ1 + 12;
      const cy = new THREE.Group();
      const roof = new THREE.Mesh(unitBox, std(0x3b6ea5, 0.7)); roof.scale.set(16, 0.3, 6); roof.position.y = 3.4; roof.castShadow = true; cy.add(roof);
      for (const ccx of [-7.4, 0, 7.4]) for (const ccz of [-2.6, 2.6]) {
        const col = new THREE.Mesh(unitBox, std(0xcfd3d8, 0.7)); col.scale.set(0.3, 3.4, 0.3); col.position.set(ccx, 1.7, ccz); cy.add(col);
      }
      const bench = new THREE.Mesh(unitBox, std(0x9aa1a8, 0.8)); bench.scale.set(15, 0.45, 0.6); bench.position.set(0, 0.5, 0.8); cy.add(bench);
      cy.position.set(gx, 0, gz); scene.add(cy); placed.push([gx, gz, 9]);
    }

    // ── 주변 건물들: 시험장 부지(패드) 밖에만 절차적 배치 (도로·차고 위 겹침 0) ──
    const HWM = 9;
    const tries = 260, wantB = Math.min(56, Math.round((b.w + b.d) / 8));
    let built = 0;
    for (let k = 0; k < tries && built < wantB; k++) {
      let x, z;
      const side = Math.floor(rnd() * 4);
      if (side === 0) { x = padX0 - 9 - rnd() * 46; z = padZ0 - 20 + rnd() * (padZ1 - padZ0 + 40); }
      else if (side === 1) { x = padX1 + 9 + rnd() * 46; z = padZ0 - 20 + rnd() * (padZ1 - padZ0 + 40); }
      else if (side === 2) { x = padX0 - 20 + rnd() * (padX1 - padX0 + 40); z = padZ0 - 9 - rnd() * 46; }
      else { x = padX0 - 20 + rnd() * (padX1 - padX0 + 40); z = padZ1 + 9 + rnd() * 46; }
      const pick = rnd();
      let style, w, d, h;
      if (pick < 0.34) { style = 'apt'; w = 15 + rnd() * 7; d = 11 + rnd() * 3; h = 32 + rnd() * 26; }
      else if (pick < 0.58) { style = 'office'; w = 14 + rnd() * 12; d = 11 + rnd() * 6; h = 12 + rnd() * 16; }
      else if (pick < 0.74) { style = 'glass'; w = 12 + rnd() * 8; d = 10 + rnd() * 5; h = 14 + rnd() * 18; }
      else { style = 'shop'; w = 8 + rnd() * 4; d = 6.5 + rnd() * 3; h = 4.4 + rnd() * 2.6; }
      const rad = Math.hypot(w, d) / 2;
      const outX = Math.max(padX0 - x, 0, x - padX1), outZ = Math.max(padZ0 - z, 0, z - padZ1);
      if (Math.hypot(outX, outZ) < rad + 5) continue;          // 건물 전체가 부지 밖에 있어야 한다
      if (P.dist(x, z) < HWM + rad + 8) continue;
      if (tooClose(x, z, rad + 2)) continue;
      let g;
      if (style === 'shop') {
        const shops = [['COFFEE', '#6b4a2f'], ['편의점', '#2f8f4e'], ['빵집', '#c9862e'], ['세탁', '#2c6fb8'], ['약국', '#d83a3a'], ['문구', '#7a4fb5']];
        const sp = shops[Math.floor(rnd() * shops.length)];
        const cols = [0xf0e6d6, 0xe6edf2, 0xf2d9c9, 0xdfe8d8];
        g = makeShop(w, d, h, cols[Math.floor(rnd() * cols.length)], sp[0], sp[1], rnd);
      } else {
        g = makeBuilding(w, d, h, style, rnd);
      }
      g.position.set(x, 0, z);
      g.rotation.y = Math.atan2(cx - x, cz - z) + (rnd() > 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.3;
      scene.add(g);
      placed.push([x, z, rad]);
      built++;
    }
    // 작은 집들 (오렌지 지붕) — 부지 밖에만
    for (let k = 0; k < 40; k++) {
      const ang = rnd() * 6.28, rr = 14 + rnd() * 56;
      const x = cx + Math.cos(ang) * ((padX1 - padX0) / 2 + rr), z = cz + Math.sin(ang) * ((padZ1 - padZ0) / 2 + rr);
      const outX = Math.max(padX0 - x, 0, x - padX1), outZ = Math.max(padZ0 - z, 0, z - padZ1);
      if (Math.hypot(outX, outZ) < 10) continue;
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

    // 구름 (입체 지도에서는 숨김)
    const cloudG = new THREE.Group(); scene.add(cloudG);
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false });
    const cloudGeo = new THREE.SphereGeometry(1, 8, 6);
    for (let k = 0; k < 14; k++) {
      const g = new THREE.Group(); cloudG.add(g);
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
      /* cloud in group */
    }

    return {
      scene, sun: lights.sun, sunTarget: lights.sun.target, sky: lights.sky, hemi: lights.hemi, amb: lights.amb,
      roadGroup: roadG, guideGroup: guideG, guidePath: guide, bounds: b, groundY: 0,
      clouds: cloudG, site: { x0: padX0, x1: padX1, z0: padZ0, z1: padZ1 }, placed: placed, P,
      updateSun(x, z) {
        lights.sun.position.set(x + 55, 95, z + 42);
        lights.sun.target.position.set(x, 0, z);
        lights.sun.target.updateMatrixWorld();
      }
    };
  };
})(window);
