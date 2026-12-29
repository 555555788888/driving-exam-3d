/* GitHub Pages 3D 운전면허 기능시험 — 3D 시험장 환경 생성 (v14: 고품질 노면·표지·검지선 센서블록·방호벽·신호등·통제탑·철망휀스) */
(function (W) {
  'use strict';
  const EX = W.EX = W.EX || {};
  const U = EX.U, TX = EX.TX;

  function lambert(color, extra) { return new THREE.MeshLambertMaterial(Object.assign({ color }, extra || {})); }
  function std(color, rough, metal, extra) {
    return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough == null ? 0.8 : rough, metalness: metal || 0.02 }, extra || {}));
  }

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
  /* 경로 위 수직 서페이스 (방호벽·경사로 옆면) — y0Fn/y1Fn 은 세계 y 좌표 */
  function verticalStrip(P, s0, s1, lat, y0Fn, y1Fn, material, step) {
    step = step || 0.5;
    const n = Math.max(2, Math.ceil((s1 - s0) / step) + 1);
    const pos = [], idx = [];
    for (let i = 0; i < n; i++) {
      const s = s0 + (s1 - s0) * i / (n - 1);
      const a = P.at(s);
      const lt = typeof lat === 'function' ? lat(s) : lat;
      const px = a.x - Math.sin(a.h) * lt, pz = a.z + Math.cos(a.h) * lt;
      const yA = typeof y0Fn === 'function' ? y0Fn(s) : y0Fn;
      const yB = typeof y1Fn === 'function' ? y1Fn(s) : y1Fn;
      pos.push(px, yA, pz, px, yB, pz);
    }
    for (let i = 0; i < n - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true; m.castShadow = true;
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
    // 따뜻하고 맑은 낮 하늘 그라데이션 돔
    const c = document.createElement('canvas'); c.width = 16; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#1c6ad4'); gr.addColorStop(0.38, '#5fa8ee'); gr.addColorStop(0.68, '#bfe1fb'); gr.addColorStop(1, '#f1f7ff');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
    const skyTex = new THREE.CanvasTexture(c); skyTex.encoding = THREE.sRGBEncoding;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(640, 28, 18), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.position.y = -20;
    scene.add(sky);

    scene.fog = new THREE.Fog(0xd2e5fa, 210, 580);

    const hemi = new THREE.HemisphereLight(0xd6ebff, 0x6e994c, 0.94);
    scene.add(hemi);
    const amb = new THREE.AmbientLight(0xffffff, 0.16);
    scene.add(amb);
    const sun = new THREE.DirectionalLight(0xfff0d6, 1.32);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -66; sun.shadow.camera.right = 66;
    sun.shadow.camera.top = 66; sun.shadow.camera.bottom = -66;
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 270;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 2.5;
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
    // 입면 띠 (층 구분)
    if (h > 14) {
      const band = new THREE.Mesh(unitBox, std(0xcfd5da, 0.8));
      band.scale.set(w + 0.15, 0.5, d + 0.15); band.position.y = h * 0.62; g.add(band);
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
    const sw = Math.min(w * 0.72, 7.5), sh = 1.15;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.18), new THREE.MeshBasicMaterial({ map: TX.sign(signText, signBg, '#ffffff', 512, 128) }));
    sign.position.set(0, h - 0.75, d / 2 + 0.12);
    g.add(sign);
    const win = new THREE.Mesh(unitBox, std(0x2e4e68, 0.2, 0.5));
    win.scale.set(w * 0.68, h * 0.42, 0.1); win.position.set(0, h * 0.34, d / 2 + 0.04); g.add(win);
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
  /* 도로변 교통 표지판 (별표 23 지정 표지) */
  function makeRoadSign(kind) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 3.1, 8), poleMat);
    pole.position.y = 1.55; pole.castShadow = true; g.add(pole);
    const boardMat = new THREE.MeshStandardMaterial({ map: TX.roadSign(kind), roughness: 0.45, metalness: 0.05, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), boardMat);
    board.position.set(0, 2.72, 0.06); g.add(board);
    return g;
  }
  /* 4색(빨강·노랑·좌회전화살표·초록) 가로형 신호등 — 지름 300mm·기둥 160mm·높이 4m, 캔틸레버 암 */
  function makeTrafficLight(opts) {
    opts = opts || {};
    const armLen = opts.armLen == null ? 5.4 : opts.armLen;
    const green = opts.green !== false;
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 5.4, 10), std(0x4c5560, 0.45, 0.55));
    p.position.y = 2.7; p.castShadow = true; g.add(p);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.3, 10), std(0x7e8790, 0.8)); base.position.y = 0.15; g.add(base);
    const arm = new THREE.Mesh(unitBox, std(0x4c5560, 0.45, 0.55));
    arm.scale.set(0.09, 0.09, armLen + 0.6); arm.position.set(0, 4.78, (armLen + 0.6) / 2 - 0.15); arm.castShadow = true; g.add(arm);
    and: {
      const hx = 0, hy = 4.05, hz = armLen;
      const housing = new THREE.Mesh(unitBox, std(0x1c2024, 0.7, 0.15));
      housing.scale.set(0.30, 0.5, 1.7); housing.position.set(hx, hy, hz); housing.castShadow = true; g.add(housing);
      // 후드 (4개)
      for (let i = 0; i < 4; i++) {
        const hood = new THREE.Mesh(unitBox, std(0x14181c, 0.7));
        hood.scale.set(0.2, 0.06, 0.38); hood.position.set(hx + 0.22, hy + 0.27, hz - 0.57 + i * 0.38); g.add(hood);
      }
      // 등화: [빨강, 노랑, 좌회전 화살표, 초록] — 초록(직진) 또는 빨강 점등
      const colsLit = [green ? 0x5c1616 : 0xff3b30, 0x5a4a12, green ? 0x144a26 : 0x1f8f4a, green ? 0x2fe26a : 0x144a26];
      for (let i = 0; i < 4; i++) {
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), new THREE.MeshBasicMaterial({ color: colsLit[i] }));
        lamp.position.set(hx + 0.157, hy, hz - 0.57 + i * 0.38);
        lamp.rotation.y = Math.PI / 2;
        g.add(lamp);
        if (i === 2) { // 좌회전 화살표
          const ar = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.12, 3), new THREE.MeshBasicMaterial({ color: green ? 0x6f95c9 : 0x9bf0b5 }));
          ar.position.set(hx + 0.165, hy, hz - 0.57 + i * 0.38); ar.rotation.z = -Math.PI / 2; ar.rotation.y = Math.PI / 2; g.add(ar);
        }
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.19, 20), new THREE.MeshBasicMaterial({ color: 0x0b0e11 }));
        ring.position.set(hx + 0.158, hy, hz - 0.57 + i * 0.38); ring.rotation.y = Math.PI / 2; g.add(ring);
      }
      // 등화 밝은 발광 (초록/빨강)
      const glowMat = new THREE.SpriteMaterial({ map: TX.glow(), color: green ? 0x45ff8c : 0xff4030, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
      const gl = new THREE.Sprite(glowMat);
      gl.scale.set(0.75, 0.75, 1);
      gl.position.set(hx + 0.26, hy, hz - 0.57 + (green ? 3 : 0) * 0.38);
      g.add(gl);
    }
    return g;
  }
  function makeCrossbuck(x, z, yaw) {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8), std(0xe9e9e9, 0.6)); p.position.y = 1.8; g.add(p);
    for (const a of [0.65, -0.65]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.24, 0.06), new THREE.MeshBasicMaterial({ map: TX.sign('철길건널목', '#ffffff', '#c01818', 512, 72) }));
      b.position.y = 3.15; b.rotation.z = a; g.add(b);
    }
    // 경광등 2개 (적색 점멸)
    const lamps = [];
    for (const sx of [-0.36, 0.36]) {
      const lm = new THREE.MeshStandardMaterial({ color: 0xd8241c, roughness: 0.35, emissive: 0xd8241c, emissiveIntensity: 0.25 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), lm);
      lamp.position.set(sx, 2.55, 0.1); g.add(lamp); lamps.push(lm);
      const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow(), color: 0xff3020, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
      gs.scale.set(0.6, 0.6, 1); gs.position.set(sx, 2.55, 0.14); g.add(gs); lamps.push(gs.material);
    }
    g.userData.lamps = lamps;
    // 차단기 (올려진 상태)
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 4.4), std(0xe03a2e, 0.6));
    gate.position.set(0, 2.9, 1.9); gate.rotation.x = -1.15; g.add(gate);
    const gate2 = gate.clone(); gate2.position.x = 0; gate2.rotation.x = -1.15; g.add(gate2);
    for (let k = 0; k < 5; k++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.4), new THREE.MeshBasicMaterial({ color: 0xf6f6f2 }));
      band.position.set(0, 2.9 + Math.sin(1.15) * (-1.9 + k * 0.8), 1.9 - Math.cos(1.15) * (-1.9 + k * 0.8)); band.rotation.x = -1.15; g.add(band);
    }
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
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.5, w * 2 + 0.3), std(0x3a4450, 0.5, 0.4));
    beam.position.set(0, h - 0.6, 0); g.add(beam);
    for (const sd of [-1, 1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 1.32), new THREE.MeshBasicMaterial({ map: TX.sign(text, bg || '#1f55a3', '#ffffff', 512, 128) }));
      pl.position.set(sd * 0.17, h - 0.6, 0);
      pl.rotation.y = sd * Math.PI / 2;
      g.add(pl);
    }
    g.position.set(a.x, y, a.z); g.rotation.y = -a.h;
    return g;
  }
  /* 노면 스텐실 (글자·화살표 등) — 위쪽(+v)이 진행 방향 */
  function groundDecal(P, s, lat, w, len, texture, yOff, opacity) {
    const a = P.at(s), pt = P.pt(s, lat);
    const geo = new THREE.PlaneGeometry(w, len);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: opacity == null ? 0.93 : opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pt.x, P.y(s) + yOff, pt.z);
    m.rotation.y = -a.h - Math.PI / 2;
    m.renderOrder = 3;
    return m;
  }
  /* 교통콘 (높이 55cm ≥ 50cm, 반사띠) — 여러 곳에서 공유 */
  const coneGeoCache = {};
  function makeCone() {
    if (!coneGeoCache.base) {
      coneGeoCache.base = new THREE.BoxGeometry(0.38, 0.045, 0.38);
      coneGeoCache.cone = new THREE.ConeGeometry(0.16, 0.58, 14);
      coneGeoCache.band = new THREE.CylinderGeometry(0.085, 0.115, 0.11, 14);
      coneGeoCache.matO = std(0xff6a1a, 0.55, 0.05);
      coneGeoCache.matW = std(0xf6f6f2, 0.5, 0.05, { emissive: 0x303030 });
    }
    const g = new THREE.Group();
    const base = new THREE.Mesh(coneGeoCache.base, coneGeoCache.matO); base.position.y = 0.022; g.add(base);
    const cone = new THREE.Mesh(coneGeoCache.cone, coneGeoCache.matO); cone.position.y = 0.325; cone.castShadow = true; g.add(cone);
    const band = new THREE.Mesh(coneGeoCache.band, coneGeoCache.matW); band.position.y = 0.35; g.add(band);
    return g;
  }
  /* 노랑·검정 안전 볼라드 */
  let bollardGeo = null;
  function makeBollard() {
    if (!bollardGeo) {
      bollardGeo = {
        post: new THREE.CylinderGeometry(0.10, 0.12, 0.9, 10),
        ring: new THREE.CylinderGeometry(0.108, 0.115, 0.11, 10),
        cap: new THREE.SphereGeometry(0.10, 10, 8),
        yel: std(0xf2c21b, 0.45, 0.1, { emissive: 0x3a2c00, emissiveIntensity: 0.25 }),
        blk: std(0x1b1e21, 0.6, 0.1)
      };
    }
    const g = new THREE.Group();
    const p = new THREE.Mesh(bollardGeo.post, bollardGeo.yel); p.position.y = 0.45; p.castShadow = true; g.add(p);
    for (const y of [0.62, 0.36]) { const r = new THREE.Mesh(bollardGeo.ring, bollardGeo.blk); r.position.y = y; g.add(r); }
    const cap = new THREE.Mesh(bollardGeo.cap, bollardGeo.blk); cap.position.y = 0.9; g.add(cap);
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
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(padX1 - padX0, padZ1 - padZ0), std(0xbfc4c8, 0.95, 0.0, { map: padTex }));
    pad.rotation.x = -Math.PI / 2; pad.position.set((padX0 + padX1) / 2, 0.006, (padZ0 + padZ1) / 2); pad.receiveShadow = true;
    scene.add(pad);

    // ── 외곽 안전 펜스: 콘크리트 기초벽 + 철망(chain-link) + 기둥 (v14) ──
    const fenceMat = std(0xc7ccd0, 0.9), fenceTop = std(0xf2c21a, 0.6), fencePost = std(0x7c8792, 0.5, 0.5);
    const chainMat = new THREE.MeshBasicMaterial({ map: TX.chainlink(), transparent: true, alphaTest: 0.15, side: THREE.DoubleSide, opacity: 0.9 });
    const fenceG = new THREE.Group(); scene.add(fenceG);
    function fenceRun(xa, za, xb, zb) {
      const len = Math.hypot(xb - xa, zb - za), yaw = Math.atan2(zb - za, xb - xa);
      const mx = (xa + xb) / 2, mz = (za + zb) / 2;
      const m = new THREE.Mesh(unitBox, fenceMat); m.scale.set(len, 0.7, 0.35); m.position.set(mx, 0.35, mz); m.rotation.y = -yaw; m.castShadow = true; fenceG.add(m);
      const t = new THREE.Mesh(unitBox, fenceTop); t.scale.set(len, 0.1, 0.39); t.position.set(mx, 0.75, mz); t.rotation.y = -yaw; fenceG.add(t);
      // 철망 패널 (높이 1.9m)
      const panelGeo = new THREE.PlaneGeometry(len, 1.9);
      const ct = chainMat.map.clone(); ct.needsUpdate = true; ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(len / 2.2, 1.9 / 2.2);
      const pm = new THREE.MeshBasicMaterial({ map: ct, transparent: true, alphaTest: 0.12, side: THREE.DoubleSide, opacity: 0.92 });
      const panel = new THREE.Mesh(panelGeo, pm);
      panel.position.set(mx, 0.8 + 0.95, mz); panel.rotation.y = -yaw; fenceG.add(panel);
      const railTop = new THREE.Mesh(unitBox, fencePost); railTop.scale.set(len, 0.06, 0.06); railTop.position.set(mx, 2.72, mz); railTop.rotation.y = -yaw; fenceG.add(railTop);
      // 기둥 6m 간격
      const np = Math.max(2, Math.round(len / 6) + 1);
      for (let i = 0; i < np; i++) {
        const tt = i / (np - 1);
        const post = new THREE.Mesh(unitBox, fencePost);
        post.scale.set(0.11, 2.0, 0.11); post.position.set(xa + (xb - xa) * tt, 0.8 + 1.0, za + (zb - za) * tt);
        fenceG.add(post);
      }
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
      white: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    };

    const roadG = new THREE.Group(); scene.add(roadG);
    const guideG = new THREE.Group(); scene.add(guideG);
    const propG = new THREE.Group(); scene.add(propG);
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
    ribbonIf(0, sEnd, sv => HW(sv) >= 3.3, -0.075, 0.075, 0.034, mats.yellow, { step: 0.5 });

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
    const placed = [];
    function tooClose(x, z, min) { for (const p of placed) { if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < (min + p[2]) ** 2) return true; } return false; }

    // ── 십자형 교차로 모퉁이 필렛(R6/R4) — 메인 검지선·변 가장자리선을 끊고 원호로 연결 ──
    if (course.cross && course.cross.cornerR) {
      const cr = course.cross.cornerR, cw = course.cross;
      gapsR.push([cw.j0 - cr, cw.j1 + cr]);
      gapsL.push([cw.j0 - cr, cw.j1 + cr]);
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

    // ── 십자형 교차로 (v14: 모퉁이 필렛 R6/R4 + 4색 가로 신호등 4방향 + 모퉁이 원호 검지선) ──
    if (course.cross) {
      const cw = course.cross;
      const cr = cw.cornerR || 0;
      const EXT = 18;
      roadG.add(ribbon(P, cw.j0, cw.j1, sv => -HW(sv) - EXT, sv => HW(sv) + EXT, 0.018, mats.asphalt));
      roadG.add(ribbon(P, cw.j0, cw.j1, sv => -HW(sv) - EXT - 0.2, sv => -HW(sv) - EXT, 0.03, mats.yellow));
      roadG.add(ribbon(P, cw.j0, cw.j1, sv => HW(sv) + EXT, sv => HW(sv) + EXT + 0.2, 0.03, mats.yellow));
      // 모퉁이 필렛 채움 + 원호 노란선 + 측면 가장자리선
      for (const sEdge of [cw.j0, cw.j1]) {
        const dirS = sEdge === cw.j0 ? -1 : 1;
        for (const sd of [1, -1]) {
          if (cr > 0) {
            const hwE = HW(sEdge);
            // 부채꼴 채움 (중심 = (sEdge, sd*(hw+R))) — 리본과 같은 아스팔트 스케일의 UV 부여
            const pos = [], uv = [], idx = [];
            const anc = P.pt(sEdge, sd * (hwE + cr));
            pos.push(anc.x, P.y(sEdge) + 0.0205, anc.z); uv.push(anc.x / 4, anc.z / 4);
            const N = 16;
            for (let i = 0; i <= N; i++) {
              const ph = (i / N) * Math.PI / 2;
              const ss = sEdge + dirS * cr * Math.sin(ph), ll = sd * (hwE + cr * Math.cos(ph));
              const pp = P.pt(ss, ll);
              pos.push(pp.x, P.y(ss) + 0.0205, pp.z); uv.push(pp.x / 4, pp.z / 4);
            }
            for (let i = 1; i <= N; i++) idx.push(0, i, i + 1);
            const gft = new THREE.BufferGeometry();
            gft.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            gft.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            gft.setIndex(idx); gft.computeVertexNormals();
            const fm = new THREE.Mesh(gft, mats.asphalt); fm.receiveShadow = true; roadG.add(fm);
            // 원호 노란선 (바깥쪽 0.22 폭 띠)
            const apos = [], aidx = [];
            for (let i = 0; i <= N; i++) {
              const ph = (i / N) * Math.PI / 2;
              const ss = sEdge + dirS * cr * Math.sin(ph);
              const lIn = sd * (hwE + cr * Math.cos(ph));
              const lOut = lIn + sd * 0.22;
              const p1 = P.pt(ss, lIn), p2 = P.pt(ss, lOut);
              const y = P.y(ss) + 0.025;
              apos.push(p1.x, y, p1.z, p2.x, y, p2.z);
            }
            for (let i = 0; i < N; i++) { const k = i * 2; aidx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
            const ag = new THREE.BufferGeometry();
            ag.setAttribute('position', new THREE.Float32BufferAttribute(apos, 3));
            ag.setIndex(aidx); ag.computeVertexNormals();
            roadG.add(new THREE.Mesh(ag, mats.yellow));
          }
          // 측면 가장자리선 (모퉁이 필렛 끝 → EXT)
          const latA = sd * (HW(cw.j0) + (cr || 1.2)), latB = sd * (HW(cw.j0) + EXT);
          const l0 = Math.min(latA, latB), l1 = Math.max(latA, latB);
          const sOff = sEdge === cw.j0 ? -0.07 : 0.07;
          // s 방향 선 = lat 방향으로 길게 → ribbon 대신 경로 리본의 lat 범위를 쓴다 (아스팔트가 덮으므로 위로)
          if (sEdge === cw.j0) roadG.add(ribbon(P, cw.j0 - 0.14, cw.j0, l0, l1, 0.032, mats.yellow));
          else roadG.add(ribbon(P, cw.j1, cw.j1 + 0.14, l0, l1, 0.032, mats.yellow));
        }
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
          roadG.add(ribbon(P, cw.j0, cw.j1, Math.min(l0, l1), Math.max(l0, l1), 0.041, mats.white, { step: 0.5 }));
        }
      }
      // 4색 가로 신호등 4방향 (기둥 Ø160mm·높이 4m·등화 Ø300mm, 모퉁이 반경 R에서 암 길이 결정)
      {
        const h0 = P.at(cw.j0).h, hwC = HW(cw.j0);
        const armMain = hwC + 1.7 + 0.6;
        const midS = (cw.j0 + cw.j1) / 2;
        // 메인 도로 -s 방향에서 진입하는 차량용 (정지선 1m 전 우측)
        let pt = P.pt(cw.j0 - 1.2, hwC + 1.6);
        let tl = makeTrafficLight({ armLen: armMain, green: true });
        tl.position.set(pt.x, 0, pt.z); tl.rotation.y = Math.PI - h0; scene.add(tl);
        // 메인 도로 +s 방향에서 진입
        pt = P.pt(cw.j1 + 1.2, -(hwC + 1.6));
        tl = makeTrafficLight({ armLen: armMain, green: true });
        tl.position.set(pt.x, 0, pt.z); tl.rotation.y = -h0; scene.add(tl);
        // 측면 도로 (-lat → +lat 방향 진입)
        const armSide = (cw.j1 - cw.j0) / 2 + 1.9;
        pt = P.pt(cw.j0 - 1.6, -(hwC + EXT / 2));
        tl = makeTrafficLight({ armLen: armSide, green: false });
        tl.position.set(pt.x, 0, pt.z); tl.rotation.y = Math.PI / 2 - h0; scene.add(tl);
        pt = P.pt(cw.j1 + 1.6, hwC + EXT / 2);
        tl = makeTrafficLight({ armLen: armSide, green: false });
        tl.position.set(pt.x, 0, pt.z); tl.rotation.y = 1.5 * Math.PI - h0; scene.add(tl);
      }
    }

    // ── 횡단보도 코스 (너비 4m) - 횡단보도 표지·일시정지 표지는 course.signs에서 배치 ──
    if (course.ped) {
      const pd = course.ped;
      roadG.add(ribbon(P, pd.line - 0.15, pd.line + 0.15, sv => -HW(sv), sv => HW(sv), 0.042, mats.white, { step: 0.3 }));
      for (let s = pd.x0; s < pd.x1 - 0.02; s += 0.8) roadG.add(ribbon(P, s, Math.min(s + 0.45, pd.x1), sv => -HW(sv) + 0.2, sv => HW(sv) - 0.2, 0.041, mats.white, { step: 0.5 }));
    }

    // ── 철길건널목 (v14: 받침목 230cm 세로·35cm 간격·레일 2개 40cm 끝 간격 3D) ──
    const railLamps = [];
    if (course.rail) {
      const rl = course.rail;
      const mid = (rl.r0 + rl.r1) / 2;
      // 콘크리트/아스팔트 포장면
      roadG.add(ribbon(P, rl.r0, rl.r1, sv => -HW(sv) - 2.2, sv => HW(sv) + 2.2, 0.024, std(0x9b9992, 0.95, 0.0, { map: TX.concrete() })));
      // 받침목: 길이 2.3m(진행방향) × 폭 0.24m × 높이 0.14m, 레일 방향(lat)으로 35cm 간격
      const slMat = std(0xffffff, 0.9, 0.02, { map: TX.sleeper() });
      const slGeo = new THREE.BoxGeometry(0.24, 0.13, 2.3); // x=lat 0.24, y=0.13, z=s 2.3 → 회전으로 정렬
      const nSl = Math.floor((2 * HW(mid) + 1.2) / 0.35) + 1;
      const slIM = new THREE.InstancedMesh(slGeo, slMat, nSl);
      const so = new THREE.Object3D();
      const hM = P.at(mid).h;
      for (let i = 0; i < nSl; i++) {
        const lat = -(HW(mid) + 0.6) + i * 0.35;
        const pp = P.pt(mid, lat);
        so.position.set(pp.x, P.y(mid) + 0.065, pp.z);
        so.rotation.set(0, -hM - Math.PI / 2, 0);
        so.updateMatrix();
        slIM.setMatrixAt(i, so.matrix);
      }
      slIM.receiveShadow = true; roadG.add(slIM);
      // 레일 2개: 받침목 양끝에서 40cm 위치(간격 1.5m), 경로 진행방향과 수직(lat 방향)으로 설치
      const railMat = std(0xb7c0c8, 0.28, 0.85);
      for (const off of [-0.75, 0.75]) {
        const sR = mid + off;
        const a = P.at(sR);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2 * HW(sR) + 1.5, 0.14, 0.12), railMat);
        rail.position.set(a.x, P.y(sR) + 0.20, a.z);
        rail.rotation.y = -a.h - Math.PI / 2;
        rail.castShadow = true; roadG.add(rail);
      }
      // 정지선 30cm (건널목 2m 전)
      roadG.add(ribbon(P, rl.line - 0.15, rl.line + 0.15, sv => -HW(sv), sv => HW(sv), 0.045, mats.white, { step: 0.3 }));
      for (const sd of [1, -1]) {
        const a = P.at(rl.r0 - 0.8); const pt = P.pt(rl.r0 - 0.8, sd * (HW(rl.r0) + 1.8));
        const cb = makeCrossbuck(pt.x, pt.z, -a.h + (sd > 0 ? Math.PI / 2 : -Math.PI / 2));
        if (cb.userData.lamps) for (const l of cb.userData.lamps) railLamps.push(l);
        scene.add(cb); placed.push([pt.x, pt.z, 0.45, 'prop']);
      }
    }

    // ── 경사로: 콘크리트 방호벽(높이 58cm ≥ 50cm) + 강철 난간 + 지면까지 옆면 스커트 + 경사구획선 ──
    if (course.ramp) {
      const rp = course.ramp;
      const cwM = std(0xd8d5cc, 0.9, 0.02); cwM.side = THREE.DoubleSide;
      const capM = std(0xece9e1, 0.85, 0.02); capM.side = THREE.DoubleSide;
      const stripeM = std(0xf2c21b, 0.55, 0.05, { emissive: 0x2a2100, emissiveIntensity: 0.35 }); stripeM.side = THREE.DoubleSide;
      const steelM = std(0xd9dee3, 0.35, 0.7); steelM.side = THREE.DoubleSide;
      for (const sd of [1, -1]) {
        const latIn = s => sd * (HW(s) + 0.20);
        const latOut = s => sd * (HW(s) + 0.45);
        const latMid = s => sd * (HW(s) + 0.325);
        // 옆면(지면~방호벽 상단) — 높이 0.58m, 경사로는 지면부터 솟은 입체 감지
        roadG.add(verticalStrip(P, rp.s0, rp.s3, latIn, s => 0, s => P.y(s) + 0.58, cwM, 0.4));
        roadG.add(verticalStrip(P, rp.s0, rp.s3, latOut, s => 0, s => P.y(s) + 0.58, cwM, 0.4));
        // 방호벽 상단 캡 + 노랑 위험 띠 (외면 상단)
        const lo = s => Math.min(sd * (HW(s) + 0.19), sd * (HW(s) + 0.46));
        const hi = s => Math.max(sd * (HW(s) + 0.19), sd * (HW(s) + 0.46));
        roadG.add(ribbon(P, rp.s0, rp.s3, lo, hi, 0.585, capM, { step: 0.4 }));
        roadG.add(verticalStrip(P, rp.s0, rp.s3, s => sd * (HW(s) + 0.465), s => P.y(s) + 0.50, s => P.y(s) + 0.60, stripeM, 0.4));
        // 강철 난간: 기둥 2.6m 간격 + 상·중 레일 (총 높이 약 1.2m)
        for (let s = rp.s0; s <= rp.s3 + 0.01; s += 2.6) {
          const pt = P.pt(s, latMid(s)); const y = P.y(s) + 0.58;
          const post = new THREE.Mesh(unitBox, steelM);
          post.scale.set(0.085, 0.64, 0.085); post.position.set(pt.x, y + 0.32, pt.z); post.rotation.y = -P.at(s).h; post.castShadow = true; roadG.add(post);
        }
        for (const hh of [1.19, 0.9]) {
          roadG.add(verticalStrip(P, rp.s0, rp.s3, latMid, s => P.y(s) + hh - 0.045, s => P.y(s) + hh + 0.045, steelM, 0.4));
        }
      }
      // 경사구획선 (30cm) : 오르막 시작 1m 지점 / 상부곡선부 시작 1m 못미친 지점
      const zA = rp.s0 + 1.0, zB = rp.s1 - 1.0;
      for (const zz of [zA, zB]) {
        roadG.add(ribbon(P, zz - 0.15, zz + 0.15, sv => -HW(sv) + 0.3, sv => HW(sv) - 0.3, 0.045, mats.orange, { step: 0.3 }));
      }
      for (const sd of [1, -1]) {
        roadG.add(ribbon(P, zA, zB, sv => Math.min(sd * (HW(sv) - 0.5), sd * (HW(sv) - 0.32)), sv => Math.max(sd * (HW(sv) - 0.5), sd * (HW(sv) - 0.32)), 0.045, mats.orange, { step: 0.4 }));
      }
    }

    // ── 교통콘 (2종 소형 연속진로전환: 콘 5개, 별표 23 ㄴ=1.5·ㄷ=4.5) ──
    if (course.cones) {
      for (const cn of course.cones) {
        const pt = P.pt(cn.s, cn.lat), y = P.y(cn.s);
        const g = makeCone();
        g.position.set(pt.x, y, pt.z);
        scene.add(g);
      }
    }
    // 연속진로전환 양 끝 10cm 황색 실선 (별표 23 ②)
    if (course.id === 'moto') {
      const M0 = course.marks;
      for (const ss of [M0.sl0, M0.sl1]) roadG.add(ribbon(P, ss - 0.05, ss + 0.05, sv => -HW(sv) + 0.02, sv => HW(sv) - 0.02, 0.045, mats.yellow, { step: 0.3 }));
    }

    // ── 노면 스텐실 (출발·정지·경사로·돌발·굴절·곡선·방향전환·평행주차·직각주차·기어변속·교차로·횡단보도·철길건널목·종료) ──
    for (const st of (course.stencils || [])) {
      const tex = TX.stencil(st.t, st.col || '#eef1ea', { w: 512, h: st.len < 1.2 ? 160 : 256 });
      const isBay = !!(EX.zoneAt && EX.zoneAt(course, st.s, st.lat)) && st.lat !== 0;
      const yOff = isBay ? 0.034 : 0.056;
      roadG.add(groundDecal(P, st.s, st.lat, st.w, st.len, tex, yOff, isBay ? 0.9 : 0.94));
    }

    // ── 흰색 직진 화살표 (InstancedMesh) — 2차로 도로 직선 구간의 차로 중앙 ──
    {
      const arrows = [];
      const skipArr = sv => {
        if (course.cross && sv > course.cross.j0 - 2 && sv < course.cross.j1 + 2) return true;
        if (course.ramp && sv > course.ramp.s0 - 1 && sv < course.ramp.s3 + 1) return true;
        if (course.rail && sv > course.rail.r0 - 2 && sv < course.rail.r1 + 1) return true;
        if (course.ped && sv > course.ped.x0 - 3 && sv < course.ped.x1 + 1) return true;
        for (const z of zones) { if (z.kind === 'flare' || z.invisible) continue; if (sv > z.s0 - 1 && sv < z.s1 + 1) return true; }
        return false;
      };
      for (let s = 9; s < sEnd - 6; s += 13) {
        if (HW(s) < 3.1) continue;
        if (skipArr(s)) continue;
        for (const sd of [1, -1]) {
          const sa = s + (sd > 0 ? 0 : 6.5);
          if (sa > sEnd - 2) continue;
          arrows.push([sa, sd * HW(sa) * 0.5]);
        }
      }
      if (arrows.length) {
        const geo = new THREE.PlaneGeometry(0.95, 2.8); geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ map: TX.arrow(), transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
        const im = new THREE.InstancedMesh(geo, mat, arrows.length);
        const o = new THREE.Object3D();
        arrows.forEach(([s, lat], i) => {
          const a = P.at(s), pt = P.pt(s, lat);
          o.position.set(pt.x, P.y(s) + 0.054, pt.z);
          o.rotation.set(0, -a.h - Math.PI / 2, 0);
          o.updateMatrix(); im.setMatrixAt(i, o.matrix);
        });
        im.renderOrder = 2; roadG.add(im);
      }
    }

    // ── 검지선 3D 센서 커브 블록 (노랑·검정 위험 무늬, 접촉 시 적색 점멸) ──
    let sensorMat = null, sensorHitT = 0, sensorHitInfo = null;
    {
      const list = [];
      const skipS = sv => {
        if (HW(sv) < 1.15) return true;
        if (course.cross && sv > course.cross.j0 - (course.cross.cornerR || 0) - 1 && sv < course.cross.j1 + (course.cross.cornerR || 0) + 1) return true;
        if (course.ramp && sv > course.ramp.s0 - 1 && sv < course.ramp.s3 + 1) return true;
        if (course.rail && sv > course.rail.r0 - 1 && sv < course.rail.r1 + 1) return true;
        if (course.ped && sv > course.ped.x0 - 0.5 && sv < course.ped.x1 + 0.5) return true;
        if (course.narrow && sv > course.narrow.s0 - 3 && sv < course.narrow.s3 + 3) return true;
        for (const z of zones) {
          if (z.kind === 'flare' || z.invisible) continue;
          if (sv > z.s0 - 1.2 && sv < z.s1 + 1.2) return true;
        }
        return false;
      };
      for (let s = 2.5; s < sEnd - 1.0; s += 1.55) {
        if (skipS(s)) continue;
        for (const sd of [1, -1]) {
          const hw = HW(s), lat = sd * (hw + 0.17);
          let bad = false;
          for (const z of zones) {
            if (z.kind === 'flare' || z.invisible) continue;
            if (s > z.s0 - 0.8 && s < z.s1 + 0.8 && lat > Math.min(z.lat0, z.lat1) - 0.8 && lat < Math.max(z.lat0, z.lat1) + 0.8) { bad = true; break; }
          }
          if (bad) continue;
          list.push([s, lat]);
        }
      }
      if (list.length) {
        const geo = new THREE.BoxGeometry(0.30, 0.13, 1.12);
        const hz = TX.hazard().clone(); hz.needsUpdate = true; hz.wrapS = hz.wrapT = THREE.RepeatWrapping; hz.repeat.set(1.2, 1.0);
        sensorMat = new THREE.MeshStandardMaterial({ map: hz, roughness: 0.55, metalness: 0.06, emissive: 0x000000, emissiveIntensity: 0 });
        const im = new THREE.InstancedMesh(geo, sensorMat, list.length);
        const o = new THREE.Object3D();
        list.forEach(([s, lat], i) => {
          const a = P.at(s), pt = P.pt(s, lat);
          o.position.set(pt.x, P.y(s) + 0.066, pt.z);
          o.rotation.set(0, -a.h - Math.PI / 2, 0);
          o.updateMatrix(); im.setMatrixAt(i, o.matrix);
        });
        im.receiveShadow = true; im.renderOrder = 1;
        roadG.add(im);
      }
    }
    const flashSensors = info => { if (sensorMat) { sensorHitT = 1.1; sensorHitInfo = info || null; } };

    // ── 도로변 교통 표지판 (별표 23 지정 표지) ──
    for (const sg of (course.signs || [])) {
      const hwS = HW(sg.s);
      let lat = sg.side * (hwS + 2.35), ok = false, pt = null;
      for (let k = 0; k < 4; k++) {
        const tryLat = lat + sg.side * k * 1.2;
        pt = P.pt(sg.s, tryLat);
        if (inAnyZone(sg.s, tryLat, 0.7)) continue;
        if (tooClose(pt.x, pt.z, 0.8)) continue;
        if (pt.x < padX0 + 1.5 || pt.x > padX1 - 1.5 || pt.z < padZ0 + 1.5 || pt.z > padZ1 - 1.5) continue;
        lat = tryLat; ok = true; break;
      }
      if (!ok) continue;
      const g = makeRoadSign(sg.k);
      const a = P.at(sg.s);
      g.position.set(pt.x, P.y(sg.s), pt.z);
      g.rotation.y = -a.h - Math.PI / 2;   // 앞면이 다가오는 운전자를 향하도록
      propG.add(g);
      placed.push([pt.x, pt.z, 0.45]);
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

    // ── 노랑·검정 볼라드 & 장식용 주황 콘 (도로 밖 갓길 밖) ──
    function placeSideProp(sv, side, off, maker, radius) {
      const hwS = HW(sv);
      for (let k = 0; k < 3; k++) {
        const lat = side * (hwS + off + k * 1.0);
        if (inAnyZone(sv, lat, 0.9)) continue;
        const pt = P.pt(sv, lat);
        if (tooClose(pt.x, pt.z, radius + 0.5)) continue;
        if (P.dist(pt.x, pt.z) < hwS + off + k * 1.0 - 0.05) continue;
        if (pt.x < padX0 + 1.2 || pt.x > padX1 - 1.2 || pt.z < padZ0 + 1.2 || pt.z > padZ1 - 1.2) continue;
        const g = maker();
        g.position.set(pt.x, P.y(sv), pt.z);
        propG.add(g); placed.push([pt.x, pt.z, radius]);
        return true;
      }
      return false;
    }
    // 출발·종료 게이트 양옆 볼라드
    for (const sB of [2.6, course.finishLine != null ? Math.min(course.finishLine + 0.6, sEnd - 0.3) : -1]) {
      if (sB < 0) continue;
      for (const sd of [1, -1]) placeSideProp(sB, sd, 1.95, makeBollard, 0.22);
    }
    // 교차로·횡단보도·철길 앞뒤 볼라드 + 콘
    if (course.cross) {
      for (const sB of [course.cross.j0 - 3.0, course.cross.j1 + 3.0]) for (const sd of [1, -1]) { if (sB > 0 && sB < sEnd) placeSideProp(sB, sd, 1.95, makeBollard, 0.22); }
    }
    if (course.ped) { for (const sd of [1, -1]) placeSideProp(course.ped.line - 1.5, sd, 1.95, makeBollard, 0.22); }
    if (course.rail) { for (const sd of [1, -1]) placeSideProp(course.rail.line - 1.2, sd, 1.95, makeBollard, 0.22); }
    // 장식용 콘 (게이트 옆 · 베이 입구 · 경사로 시작)
    if (course.finishLine != null) for (const sd of [1, -1]) placeSideProp(course.finishLine - 1.2, sd, 1.95, makeCone, 0.24);
    for (const z of zones) {
      if (z.kind !== 'bay') continue;
      const sideZ = (z.lat0 + z.lat1) / 2 < 0 ? -1 : 1;
      if (z.shape === 'rect') {
        placeSideProp(z.s0 - 1.3, sideZ, 1.95, makeCone, 0.24);
        placeSideProp(z.s1 + 1.3, sideZ, 1.95, makeCone, 0.24);
      } else if (z.shape === 'parallel') {
        placeSideProp(z.s0 - 0.8, sideZ, 1.95, makeCone, 0.24);
        placeSideProp(z.s1 + 0.8, sideZ, 1.95, makeCone, 0.24);
      }
    }
    if (course.ramp) { for (const sd of [1, -1]) placeSideProp(course.ramp.s0 - 1.0, sd, 1.95, makeCone, 0.24); }

    // ── 시험장 통제탑 (고가 캐빈 + 안테나) — 출발 구간 옆 도로 밖 ──
    {
      const sv = Math.min(10.5, sEnd * 0.2);
      for (const side of [-1, 1]) {
        const hwS = HW(sv);
        for (let off = 6.0; off < 16; off += 1.5) {
          const lat = side * (hwS + off);
          if (inAnyZone(sv, lat, 4.6)) continue;
          const pt = P.pt(sv, lat);
          if (tooClose(pt.x, pt.z, 5.0)) continue;
          if (pt.x < padX0 + 5 || pt.x > padX1 - 5 || pt.z < padZ0 + 5 || pt.z > padZ1 - 5) continue;
          if (P.dist(pt.x, pt.z) < hwS + 5.5) continue;
          // 통제탑 모델
          const g = new THREE.Group();
          const baseM = std(0xd8dbe0, 0.85, 0.03), frameM = std(0x2f5f9c, 0.55, 0.3), glassM = new THREE.MeshStandardMaterial({ color: 0x2b4c66, roughness: 0.12, metalness: 0.55, transparent: true, opacity: 0.82 });
          const b1 = new THREE.Mesh(unitBox, baseM); b1.scale.set(4.6, 3.4, 4.6); b1.position.y = 1.7; b1.castShadow = true; b1.receiveShadow = true; g.add(b1);
          const band = new THREE.Mesh(unitBox, frameM); band.scale.set(4.7, 0.45, 4.7); band.position.y = 3.35; g.add(band);
          const b2 = new THREE.Mesh(unitBox, glassM); b2.scale.set(3.6, 2.6, 3.6); b2.position.y = 4.9; b2.castShadow = true; g.add(b2);
          for (let k = 0; k < 4; k++) {
            const mull = new THREE.Mesh(unitBox, frameM); mull.scale.set(k % 2 ? 0.14 : 3.72, 2.62, k % 2 ? 3.72 : 0.14); mull.position.set(0, 4.9, 0); g.add(mull);
          }
          const roof = new THREE.Mesh(unitBox, std(0x3b4652, 0.7)); roof.scale.set(4.3, 0.35, 4.3); roof.position.y = 6.4; roof.castShadow = true; g.add(roof);
          const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 8), std(0xb9c0c6, 0.4, 0.6)); ant.position.y = 8.1; g.add(ant);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 })); beacon.position.y = 9.75; g.add(beacon);
          const sign = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.86, 0.14), new THREE.MeshBasicMaterial({ map: TX.towerSign() }));
          sign.position.set(0, 3.0, 2.38); g.add(sign);
          g.position.set(pt.x, 0, pt.z);
          g.rotation.y = Math.atan2(P.at(sv).x - pt.x, P.at(sv).z - pt.z) + Math.PI;
          scene.add(g); placed.push([pt.x, pt.z, 4.2, 'tower']);
          break;
        }
        if (placed.length && placed[placed.length - 1][2] === 4.2) break;
      }
    }

    // ── 가로등 & 가로수 (경로 주변 — 도로·차고 회피) ──
    const rnd = U.rng(20261228 + course.id.length * 977);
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
      g.position.set(bx, 0, bz); g.rotation.y = Math.PI;
      scene.add(g); placed.push([bx, bz, 16]);
      // 관람석/대기동 (캐노피 + 벤치 + 대기실 표지)
      const gx = bx - 27, gz = padZ1 + 12;
      const cyg = new THREE.Group();
      const roof = new THREE.Mesh(unitBox, std(0x3b6ea5, 0.7)); roof.scale.set(16, 0.3, 6); roof.position.y = 3.4; roof.castShadow = true; cyg.add(roof);
      const roofStripe = new THREE.Mesh(unitBox, std(0xf2c21b, 0.6)); roofStripe.scale.set(16, 0.08, 0.5); roofStripe.position.set(0, 3.58, 2.6); cyg.add(roofStripe);
      for (const ccx of [-7.4, 0, 7.4]) for (const ccz of [-2.6, 2.6]) {
        const col = new THREE.Mesh(unitBox, std(0xcfd3d8, 0.7)); col.scale.set(0.3, 3.4, 0.3); col.position.set(ccx, 1.7, ccz); cyg.add(col);
      }
      const bench = new THREE.Mesh(unitBox, std(0x9aa1a8, 0.8)); bench.scale.set(15, 0.45, 0.6); bench.position.set(0, 0.5, 0.8); cyg.add(bench);
      const back = new THREE.Mesh(unitBox, std(0xb3bac2, 0.8)); back.scale.set(15, 1.3, 0.25); back.position.set(0, 1.15, 2.85); cyg.add(back);
      const shedSign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.95, 0.14), new THREE.MeshBasicMaterial({ map: TX.sign('대기실 · 수험생 대기', '#2b6fc2', '#ffffff', 512, 96) }));
      shedSign.position.set(0, 2.9, 2.95); cyg.add(shedSign);
      cyg.position.set(gx, 0, gz); scene.add(cyg); placed.push([gx, gz, 9]);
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

    // ── 먼 배경 아파트 스카이라인 (뚜렷한 원경) ──
    const skyN = 26;
    for (let k = 0; k < skyN; k++) {
      const ang = (k / skyN) * Math.PI * 2 + rnd() * 0.08;
      const rr = 230 + rnd() * 150;
      const x = cx + Math.cos(ang) * (rr + b.w * 0.5), z = cz + Math.sin(ang) * (rr + b.d * 0.55);
      const w = 16 + rnd() * 12, d = 12 + rnd() * 6, h = 30 + rnd() * 46;
      const t = TX.bldg('apt').clone(); t.needsUpdate = true; t.repeat.set(Math.round(w / 8), Math.round(h / 9));
      const mat = new THREE.MeshLambertMaterial({ map: t, color: 0xf4f4f4 });
      const m = new THREE.Mesh(unitBox, mat); m.scale.set(w, h, d); m.position.set(x, h / 2, z);
      m.rotation.y = Math.atan2(cx - x, cz - z);
      scene.add(m);
      const cap = new THREE.Mesh(unitBox, roofMat); cap.scale.set(w + 0.8, 1.4, d + 0.8); cap.position.set(x, h + 0.7, z); cap.rotation.y = m.rotation.y; scene.add(cap);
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
    }

    return {
      scene, sun: lights.sun, sunTarget: lights.sun.target, sky: lights.sky, hemi: lights.hemi, amb: lights.amb,
      roadGroup: roadG, guideGroup: guideG, guidePath: guide, bounds: b, groundY: 0,
      clouds: cloudG, site: { x0: padX0, x1: padX1, z0: padZ0, z1: padZ1 }, placed: placed, P,
      etc: { sensorMat },
      flashSensors,
      updateSun(x, z) {
        lights.sun.position.set(x + 55, 95, z + 42);
        lights.sun.target.position.set(x, 0, z);
        lights.sun.target.updateMatrixWorld();
      },
      tick(dt) {
        // 검지선 접촉 → 센서 블록 적색 점멸
        if (sensorMat) {
          if (sensorHitT > 0) {
            sensorHitT -= dt;
            const k = Math.max(0, sensorHitT / 1.1);
            const pulse = 0.55 + 0.45 * Math.sin(sensorHitT * 42);
            sensorMat.emissive.setRGB(1, 0.12, 0.08);
            sensorMat.emissiveIntensity = (0.5 + 3.2 * k) * pulse;
            sensorMat.color.setRGB(1, 0.35 + 0.65 * (1 - k * 0.5), 0.3 + 0.7 * (1 - k * 0.5));
          } else if (sensorMat.emissiveIntensity !== 0) {
            sensorMat.emissive.setRGB(0, 0, 0); sensorMat.emissiveIntensity = 0; sensorMat.color.setRGB(1, 1, 1);
          }
        }
        // 철길건널목 경광등 점멸 (1Hz)
        if (railLamps.length) {
          const ph = Math.sin(this._t = (this._t || 0) + dt * 7.5) > 0;
          for (const m of railLamps) {
            if (m.emissiveIntensity != null) m.emissiveIntensity = ph ? 2.2 : 0.15;
            else if (m.opacity != null) m.opacity = ph ? 0.7 : 0.12;
          }
        }
      }
    };
  };
})(window);
