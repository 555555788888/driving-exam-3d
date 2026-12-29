/* GitHub Pages 3D 운전면허 기능시험 — 6종 차량 3D 모델 (절차적 생성) */
(function (W) {
  'use strict';
  const EX = W.EX = W.EX || {};
  const TX = EX.TX;

  function M(color, rough, metal, emissive, extra) {
    return new THREE.MeshStandardMaterial(Object.assign({
      color: color, roughness: rough == null ? 0.62 : rough, metalness: metal || 0.05,
      emissive: emissive == null ? 0x000000 : emissive, emissiveIntensity: emissive ? 0.9 : 0
    }, extra || {}));
  }
  const GLASS = () => new THREE.MeshStandardMaterial({ color: 0x15242f, roughness: 0.12, metalness: 0.45, transparent: true, opacity: 0.66 });
  const DARK = () => M(0x1b1e22, 0.85, 0.05);
  const SILVER = () => M(0xb9c0c6, 0.35, 0.65);

  function box(parent, len, h, wid, m, x, y, z, rot) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, h, wid), m);
    mesh.position.set(x, y, z);
    if (rot) mesh.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function cyl(parent, rTop, rBot, h, m, x, y, z, rot, seg) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg || 14), m);
    mesh.position.set(x, y, z);
    if (rot) mesh.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function decal(parent, texture, w, h, x, y, z, rotateY, opacity) {
    const m = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: opacity == null ? 0.96 : opacity, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z);
    if (rotateY) mesh.rotation.y = rotateY;
    parent.add(mesh);
    return mesh;
  }
  function well(parent, x, y, z, r) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 22), new THREE.MeshBasicMaterial({ color: 0x121519 }));
    m.position.set(x, y, z);
    if (z < 0) m.rotation.y = Math.PI;
    parent.add(m);
    return m;
  }
  function arch(parent, x, y, z, r) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r + 0.09, 0.075, 6, 16, Math.PI), DARK());
    t.position.set(x, y, z);
    parent.add(t);
    return t;
  }
  function addWheel(V, lx, z, r, tw, front, opt) {
    opt = opt || {};
    const pivot = new THREE.Group(); pivot.position.set(lx, r, z);
    const spin = new THREE.Group();
    const tread = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.95, metalness: 0.0 });
    const hubM = new THREE.MeshStandardMaterial({ map: TX.hub(), roughness: 0.45, metalness: 0.35 });
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, tw, 24, 1, false), [tread, hubM, hubM]);
    tire.rotation.x = Math.PI / 2; tire.castShadow = true;
    spin.add(tire);
    const side = z === 0 ? 0 : Math.sign(z);
    if (z === 0) { // 이륜: 얇은 휠 + 포크 느낌
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, tw + 0.02, 16), SILVER());
      rim.rotation.x = Math.PI / 2; spin.add(rim);
    }
    pivot.add(spin);
    V.root.add(pivot);
    const w = { pivot, spin, lx, z, r, tw, front: !!front, side, dual: !!opt.dual };
    V.wheels.push(w);
    return w;
  }

  function newVehicle(specKey) {
    const spec = EX.SPECS[specKey];
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    const V = {
      specKey, spec, root, wheels: [], steerWheels: [], brakeMats: [], hazardMats: [], indicators: [],
      steerWheel: null, headPivot: null, interior: new THREE.Group(), reflMats: []
    };
    root.add(V.interior);
    return V;
  }
  /* 앞유리 반사 글레어 (v14) — 투명한 대각선 빛줄기 평면 */
  function addReflection(V, parent, w, h, x, y, z, rot) {
    const geo = new THREE.PlaneGeometry(w, h);
    if (rot && rot.geoRotX != null) geo.rotateX(rot.geoRotX);
    if (rot && rot.geoRotY != null) geo.rotateY(rot.geoRotY);
    if (rot && rot.geoRotZ != null) geo.rotateZ(rot.geoRotZ);
    const mat = new THREE.MeshBasicMaterial({ map: TX.glassRefl(), transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rot && rot.y) m.rotation.y = rot.y;
    if (rot && rot.z) m.rotation.z = rot.z;
    if (rot && rot.x) m.rotation.x = rot.x;
    parent.add(m); V.reflMats.push(mat);
    return m;
  }
  /* 발광 스프라이트 (글로우) */
  function addGlowSprite(parent, x, y, z, colorHex, scale, opacity) {
    const mat = new THREE.SpriteMaterial({ map: TX.glow(), color: colorHex, transparent: true, opacity: opacity == null ? 0.5 : opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z); sp.scale.set(scale, scale, 1);
    parent.add(sp);
    return { sprite: sp, mat };
  }
  function finishLights(V) {
    V.brakeGlows = []; V.sigGlowsL = []; V.sigGlowsR = []; V.headGlows = [];
    V.root.updateMatrixWorld(true);
    const tmp = new THREE.Vector3();
    // 브레이크·후미등 글로우 + 방향지시등 글로우 + 전조등 글로우
    V.root.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const m = o.material;
      o.getWorldPosition(tmp);
      if (V.brakeMats.includes(m)) {
        const gl = addGlowSprite(V.root, tmp.x, tmp.y, tmp.z, 0xff2a1c, 0.78, 0.22);
        V.brakeGlows.push(gl.mat);
        return;
      }
      if (V.hazardMats.includes(m)) {
        const l = o.position.z < -0.05 || Math.abs(o.position.z) <= 0.05;
        const r = o.position.z > 0.05 || Math.abs(o.position.z) <= 0.05;
        if (l) V.sigGlowsL.push(addGlowSprite(V.root, tmp.x, tmp.y, tmp.z, 0xff9a1f, 0.55, 0.07).mat);
        if (r) V.sigGlowsR.push(addGlowSprite(V.root, tmp.x, tmp.y, tmp.z, 0xff9a1f, 0.55, 0.07).mat);
        return;
      }
      if (m.emissive && m.emissiveIntensity > 0.3) {
        const c = m.emissive;
        if (c.r > 0.85 && c.g > 0.55 && c.b > 0.45 && c.b < 0.95) { // 전조등(백색-노란 발광)
          const gl = addGlowSprite(V.root, tmp.x, tmp.y, tmp.z, 0xfff0c8, 0.85, 0.42);
          V.headGlows.push(gl.mat);
        }
      }
    });
    V.setBrake = on => {
      for (const m of V.brakeMats) m.emissiveIntensity = on ? 2.4 : 0.55;
      for (const m of V.brakeGlows) m.opacity = on ? 0.95 : 0.22;
    };
    V.setHazard = (on, blink) => {
      for (const m of V.hazardMats) m.emissiveIntensity = on ? (blink ? 2.6 : 0.2) : 0.25;
    };
    // 좌·우 방향지시등 재질 분리 (차체 로컬 z<0 이 왼쪽, z>0 이 오른쪽)
    const indL = new Set(), indR = new Set();
    V.root.traverse(o => {
      if (!o.isMesh || !o.material || !V.hazardMats.includes(o.material)) return;
      if (o.position.z < -0.05) indL.add(o.material);
      else if (o.position.z > 0.05) indR.add(o.material);
      else { indL.add(o.material); indR.add(o.material); }
    });
    V.indL = Array.from(indL); V.indR = Array.from(indR);
    V.setSignal = (left, right, hazard, phase) => {
      for (const m of V.hazardMats) m.emissiveIntensity = 0.22;
      for (const m of V.sigGlowsL) m.opacity = 0.07;
      for (const m of V.sigGlowsR) m.opacity = 0.07;
      if (hazard) {
        for (const m of V.hazardMats) m.emissiveIntensity = phase ? 2.6 : 0.22;
        for (const m of V.sigGlowsL) m.opacity = phase ? 0.85 : 0.07;
        for (const m of V.sigGlowsR) m.opacity = phase ? 0.85 : 0.07;
        return;
      }
      if (left) {
        for (const m of V.indL) m.emissiveIntensity = phase ? 2.6 : 0.22;
        for (const m of V.sigGlowsL) m.opacity = phase ? 0.85 : 0.07;
      }
      if (right) {
        for (const m of V.indR) m.emissiveIntensity = phase ? 2.6 : 0.22;
        for (const m of V.sigGlowsR) m.opacity = phase ? 0.85 : 0.07;
      }
    };
    // 후진등 (후면 범퍼 바깥쪽 흰색 램프 — R 기어에서 점등)
    V.revMats = [];
    try {
      V.root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(V.root);
      const rx = bb.min.x - 0.025, ry = Math.min(1.15, Math.max(0.5, V.spec.wr + 0.45));
      const zs = V.spec.track === 0 ? [0] : [-(V.spec.W / 2 - 0.42), (V.spec.W / 2 - 0.42)];
      for (const z of zs) {
        const rm = new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.3, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.04 });
        V.revMats.push(rm);
        box(V.root, 0.06, 0.13, V.spec.track === 0 ? 0.16 : 0.24, rm, rx, ry, z);
      }
    } catch (e) { }
    V.setReverse = on => { for (const m of V.revMats) m.emissiveIntensity = on ? 2.2 : 0.04; };
    V.setSteer = a => {
      for (const w of V.steerWheels) w.pivot.rotation.y = -a;
      if (V.headPivot) V.headPivot.rotation.y = -a * 0.8;
      if (V.steerWheel) V.steerWheel.rotation.x = a * 4.2;
    };
    V.setRoll = dist => { for (const w of V.wheels) w.spin.rotation.z = -dist / w.r; };
    V.setBrake(false); V.setHazard(false, false);
    // 유리 재질 목록 (운전석 시점에서 투명하게)
    V.glassMats = [];
    V.root.traverse(o => {
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) if (m.transparent && m.color && m.color.getHex() === 0x15242f && !V.glassMats.includes(m)) V.glassMats.push(m);
      }
    });
    V.setGlassOpacity = o => {
      for (const m of V.glassMats) m.opacity = o;
      for (const m of (V.reflMats || [])) m.opacity = o <= 0.25 ? 0.05 : 0.5;
    };
    return V;
  }

  /* ══════════════ 1) 1종 대형 — 시험용 버스 ══════════════ */
  function buildBus() {
    const V = newVehicle('bus');
    const root = V.root;
    const W = 2.5, xF = 5.05, xR = -5.85, cX = (xF + xR) / 2; // -0.40
    const L = xF - xR;
    const yellow = M(0xf2c21b, 0.55, 0.08);
    const yellowD = M(0xe0a90f, 0.6, 0.08);
    const white = M(0xf4f2e8, 0.5, 0.06);
    const roofW = M(0xfaf9f3, 0.62, 0.04);
    const green = M(0x1e6b3a, 0.55, 0.08);
    const greenD = M(0x15502b, 0.6, 0.08);
    const glass = GLASS();
    const dark = DARK();
    const chrome = SILVER();

    // 차대 & 하부
    box(root, L - 0.7, 0.22, 2.08, dark, cX, 0.36, 0);
    // 노란 하단 스커트
    box(root, L, 0.74, W - 0.04, yellow, cX, 0.82, 0);
    // 흰색 상단 바디
    box(root, L - 0.04, 1.28, W - 0.08, white, cX, 1.82, 0);
    // 지붕
    box(root, L - 0.08, 0.16, W - 0.04, roofW, cX, 2.52, 0);
    // 지붕 에어컨 유닛
    box(root, 4.6, 0.34, 1.76, roofW, 0.7, 2.78, 0);
    const acDark = M(0x9da3a8, 0.7, 0.1);
    box(root, 4.2, 0.05, 0.5, acDark, 0.7, 2.97, 0.42);
    box(root, 4.2, 0.05, 0.5, acDark, 0.7, 2.97, -0.42);
    box(root, 1.05, 0.12, 1.0, roofW, -2.5, 2.66, 0);
    box(root, 0.8, 0.09, 0.8, acDark, 3.2, 2.62, 0.1);
    // 측면 창유리 밴드
    const glassL = 9.55, glassX = -0.62, glassY = 2.10, glassH = 0.64;
    box(root, glassL, glassH, 0.03, glass, glassX, glassY, (W - 0.08) / 2 + 0.012, null);
    box(root, glassL, glassH, 0.03, glass, glassX, glassY, -(W - 0.08) / 2 - 0.012, null);
    // 창 기둥
    for (const px of [-5.38, -3.72, -2.06, -0.4, 1.26, 2.62]) {
      box(root, 0.13, glassH + 0.06, 0.045, white, px, glassY, (W - 0.08) / 2 + 0.02);
      box(root, 0.13, glassH + 0.06, 0.045, white, px, glassY, -(W - 0.08) / 2 - 0.02);
    }
    // 창 아래 초록 스트라이프
    box(root, L - 0.1, 0.16, W + 0.02, green, cX, 1.26, 0);
    // 앞문 (우측) / 운전석 문 (좌측)
    box(root, 1.05, 1.66, 0.03, glass, 3.78, 1.52, (W - 0.08) / 2 + 0.03);
    box(root, 0.05, 1.70, 0.04, dark, 3.24, 1.52, (W - 0.08) / 2 + 0.035);
    box(root, 0.05, 1.70, 0.04, dark, 4.32, 1.52, (W - 0.08) / 2 + 0.035);
    box(root, 1.1, 0.06, 0.06, chrome, 3.78, 0.68, (W - 0.08) / 2 + 0.04);
    box(root, 0.86, 0.5, 0.03, glass, 3.86, 2.08, -(W - 0.08) / 2 - 0.03);
    // 측면 데칼 "기능시험" + ②
    const T1 = TX.decal('기능시험', '#1b6a39', 512, 128, '900', { scale: 0.8 });
    const T2 = TX.badge(2, '#f2c21b', '#1a2333');
    for (const s of [1, -1]) {
      const zz = s * ((W - 0.08) / 2 + 0.03);
      decal(root, T1, 2.55, 0.42, 0.42, 1.57, zz, s > 0 ? 0 : Math.PI);
      decal(root, T2, 0.42, 0.42, 2.05, 1.57, zz, s > 0 ? 0 : Math.PI);
    }
    // 뒷면 패널 (노랑)
    box(root, 0.08, 1.28, W - 0.1, yellow, xR + 0.02, 1.82, 0);
    box(root, 0.05, 0.72, 1.92, glass, xR - 0.015, 2.08, 0);
    decal(root, TX.decal('기능시험', '#1a2333', 512, 128, '900', { scale: 0.82 }), 1.5, 0.4, xR - 0.05, 1.52, 0, -Math.PI / 2);
    decal(root, TX.sign('기능시험 2', '#f7f4e8', '#1a2333', 256, 96), 0.62, 0.24, xR - 0.055, 0.86, 0, -Math.PI / 2);
    // 뒷범퍼 (초록)
    box(root, 0.28, 0.3, W - 0.04, green, xR + 0.02, 0.5, 0);
    // 테일램프 / 브레이크등
    for (const s of [1, -1]) {
      const tl = M(0xb3121b, 0.4, 0.1, 0xb3121b);
      V.brakeMats.push(tl);
      box(root, 0.06, 0.44, 0.2, tl, xR - 0.045, 1.08, s * 1.02);
      box(root, 0.05, 0.16, 0.2, M(0x2a2d31, 0.5, 0.1), xR - 0.045, 1.42, s * 1.02);
      // 방향지시등 (호박색)
      const hz = M(0xff9a1f, 0.4, 0.05, 0xff9a1f);
      V.hazardMats.push(hz);
      box(root, 0.06, 0.16, 0.16, hz, xR - 0.05, 1.36, s * 0.84);
      // 적백 줄무늬
      for (let k = 0; k < 3; k++) box(root, 0.05, 0.14, 0.1, k % 2 ? M(0xe9e9e9, 0.5, 0.1) : M(0xcf2027, 0.5, 0.1), xR - 0.05, 0.78, s * (0.7 + k * 0.16));
    }
    // 앞면
    box(root, 0.08, 1.06, W - 0.1, yellow, xF - 0.02, 1.0, 0);
    box(root, 0.05, 0.96, 2.18, glass, xF + 0.015, 2.0, 0);
    addReflection(V, root, 2.08, 0.86, xF + 0.052, 2.02, 0, { y: Math.PI / 2 });
    box(root, 0.05, 0.16, 2.05, glass, xF - 0.1, 2.56, 0, [0, 0, 0.18]); // 전면 선바이저/행선판
    decal(root, TX.sign('기능시험 2', '#16241c', '#ffe14a', 256, 96), 1.3, 0.2, xF - 0.02, 2.55, 0, Math.PI / 2);
    // 앞 헤드라이트 · 그릴 · 범퍼
    for (const s of [1, -1]) {
      box(root, 0.06, 0.24, 0.44, M(0xfff7dd, 0.3, 0.2, 0xfff4c4), xF + 0.05, 0.98, s * 0.84);
      const hz = M(0xff9a1f, 0.4, 0.05, 0xff9a1f);
      V.hazardMats.push(hz);
      box(root, 0.06, 0.15, 0.18, hz, xF + 0.05, 0.74, s * 0.98);
    }
    box(root, 0.08, 0.26, 1.1, dark, xF + 0.05, 1.03, 0);
    box(root, 0.26, 0.3, W - 0.02, M(0x3a4046, 0.6, 0.2), xF + 0.02, 0.5, 0);
    decal(root, TX.sign('기능시험 2', '#f7f4e8', '#1a2333', 256, 96), 0.6, 0.23, xF + 0.16, 0.55, 0, Math.PI / 2);
    // 사이드 미러 (암 + 헤드)
    for (const s of [1, -1]) {
      cyl(root, 0.035, 0.035, 0.62, dark, 4.86, 2.42, s * 1.48, [Math.PI / 2, 0, 0], 8);
      box(root, 0.08, 0.44, 0.24, dark, 4.9, 2.2, s * 1.72);
      box(root, 0.02, 0.36, 0.18, M(0xa9c8dd, 0.1, 0.8), 4.85, 2.2, s * 1.72);
    }
    // 휠 아치 · 먼지막이
    for (const s of [1, -1]) {
      well(root, 2.7, 0.56, s * (W / 2 - 0.008), 0.62);
      well(root, -2.7, 0.56, s * (W / 2 - 0.008), 0.62);
      box(root, 0.5, 0.5, 0.05, dark, -2.7 - 0.62, 0.62, s * 1.25);
    }
    // 발판
    box(root, 1.1, 0.1, 0.22, dark, 3.78, 0.44, (W / 2) + 0.06);
    // 바퀴 (앞 2, 뒤 듀얼 4)
    addWheel(V, 2.7, 1.16, 0.52, 0.42, true);
    addWheel(V, 2.7, -1.16, 0.52, 0.42, true);
    addWheel(V, -2.7, 1.16, 0.52, 0.42, false);
    addWheel(V, -2.7, -1.16, 0.52, 0.42, false);
    addWheel(V, -2.7, 0.76, 0.52, 0.34, false, { dual: true });
    addWheel(V, -2.7, -0.76, 0.52, 0.34, false, { dual: true });
    V.steerWheels = V.wheels.filter(w => w.front);

    // 운전석 내부 (운전석 시점용)
    const I = V.interior;
    box(I, 0.42, 0.34, 2.2, M(0x2b3036, 0.8, 0.05), 4.5, 1.58, 0);
    box(I, 0.5, 0.08, 0.5, M(0x3a3f45, 0.8), 4.3, 1.78, -0.55);
    const sw = new THREE.Group(); sw.position.set(4.12, 1.86, -0.6); sw.rotation.z = -0.38;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.026, 8, 20), DARK());
    ring.rotation.y = Math.PI / 2; sw.add(ring);
    box(sw, 0.03, 0.04, 0.4, DARK(), 0, 0, 0); box(sw, 0.03, 0.4, 0.04, DARK(), 0, 0, 0);
    I.add(sw); V.steerWheel = sw;
    box(I, 0.62, 0.14, 0.64, M(0x3c3f45, 0.8), 2.78, 1.22, -0.55);
    box(I, 0.14, 0.72, 0.6, M(0x3c3f45, 0.8), 2.44, 1.58, -0.55);
    box(I, 0.04, 0.04, 0.2, dark, 4.66, 1.45, -0.55);
    // 실내 거울
    box(I, 0.04, 0.16, 0.5, dark, 4.72, 2.32, 0);

    return finishLights(V);
  }

  /* ══════════════ 2) 1종 보통 — 포터급 1t 트럭 ══════════════ */
  function buildTruck() {
    const V = newVehicle('truck');
    const root = V.root;
    const W = 1.74, xF = 2.59, xR = -2.59;
    const white = M(0xf1f3f5, 0.55, 0.06);
    const blue = M(0x2f6fc0, 0.55, 0.1);
    const blueD = M(0x1f4f95, 0.6, 0.1);
    const glass = GLASS(), dark = DARK();
    // 프레임
    box(root, 4.75, 0.18, 1.05, dark, -0.05, 0.58, 0);
    // 캡
    box(root, 1.48, 0.82, W - 0.02, white, 1.85, 1.03, 0);
    box(root, 1.36, 0.62, W - 0.1, white, 1.83, 1.72, 0);
    box(root, 1.46, 0.2, W - 0.08, white, 1.84, 2.08, 0);
    // 앞유리 · 옆유리
    box(root, 0.05, 0.58, 1.5, glass, 2.53, 1.74, 0, [0, 0, -0.1]);
    addReflection(V, root, 1.42, 0.54, 2.565, 1.76, 0, { y: Math.PI / 2, z: -0.1 });
    for (const s of [1, -1]) {
      box(root, 0.86, 0.48, 0.03, glass, 2.0, 1.74, s * (W / 2 - 0.045));
      box(root, 0.03, 0.92, 0.03, M(0xd5d9dd, 0.5), 1.52, 1.36, s * (W / 2 - 0.035));
    }
    // 앞 그릴 · 범퍼 · 헤드라이트
    box(root, 0.12, 0.22, 1.2, dark, 2.56, 1.0, 0);
    box(root, 0.16, 0.26, W, M(0x3b4046, 0.65, 0.15), 2.56, 0.63, 0);
    for (const s of [1, -1]) {
      box(root, 0.07, 0.2, 0.34, M(0xfff6d8, 0.3, 0.2, 0xfff2c0), 2.56, 0.92, s * 0.6);
      const hz = M(0xff9a1f, 0.4, 0.05, 0xff9a1f); V.hazardMats.push(hz);
      box(root, 0.07, 0.12, 0.14, hz, 2.57, 0.76, s * 0.78);
    }
    // 미러
    for (const s of [1, -1]) {
      box(root, 0.04, 0.04, 0.26, dark, 2.32, 1.86, s * (W / 2 + 0.1));
      box(root, 0.06, 0.3, 0.14, dark, 2.32, 1.72, s * (W / 2 + 0.22));
    }
    // 화물 적재함 (파란색)
    box(root, 3.55, 0.12, W, blueD, -0.82, 0.86, 0);
    for (const s of [1, -1]) {
      box(root, 3.55, 0.4, 0.06, blue, -0.82, 1.1, s * (W / 2 - 0.03));
      for (let k = 0; k < 5; k++) box(root, 0.05, 0.36, 0.05, blueD, -2.35 + k * 0.75, 1.12, s * (W / 2));
      // 휠 아치
      well(root, 1.32, 0.37, s * (W / 2 - 0.005), 0.42);
      well(root, -1.32, 0.37, s * (W / 2 - 0.005), 0.42);
      box(root, 0.42, 0.42, 0.04, dark, -1.95, 0.6, s * 0.86);
    }
    box(root, 0.06, 0.42, W, blue, 0.95, 1.12, 0);
    box(root, 0.06, 0.42, W - 0.1, blue, -2.56, 1.12, 0);
    // 테일램프
    for (const s of [1, -1]) {
      const tl = M(0xb3121b, 0.4, 0.1, 0xb3121b); V.brakeMats.push(tl);
      box(root, 0.05, 0.26, 0.2, tl, -2.6, 0.72, s * 0.66);
    }
    box(root, 0.1, 0.16, W, dark, -2.56, 0.55, 0);
    // 문구
    const T = TX.decal('기능시험', '#1a4f9a', 512, 128, '900', { scale: 0.74 });
    for (const s of [1, -1]) decal(root, T, 1.12, 0.3, 1.83, 1.12, s * (W / 2 - 0.032), s > 0 ? 0 : Math.PI);
    decal(root, TX.sign('기능시험', '#2f6fc0', '#f5f7fa', 256, 96), 1.1, 0.34, 0.96, 1.14, 0, Math.PI / 2);
    // 바퀴
    addWheel(V, 1.32, 0.89, 0.33, 0.28, true);
    addWheel(V, 1.32, -0.89, 0.33, 0.28, true);
    addWheel(V, -1.32, 0.89, 0.33, 0.28, false);
    addWheel(V, -1.32, -0.89, 0.33, 0.28, false);
    V.steerWheels = V.wheels.filter(w => w.front);
    // 내부
    const I = V.interior;
    box(I, 0.4, 0.3, 1.5, M(0x2b3036, 0.8), 2.24, 1.32, 0);
    const sw = new THREE.Group(); sw.position.set(1.98, 1.7, -0.38); sw.rotation.z = -0.45;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 8, 18), DARK()); ring.rotation.y = Math.PI / 2; sw.add(ring);
    box(sw, 0.035, 0.04, 0.36, DARK(), 0, 0, 0); I.add(sw); V.steerWheel = sw;
    return finishLights(V);
  }

  /* ══════════════ 3) 2종 보통 오토 — 승용차 ══════════════ */
  function extrudeProfile(pts, width, mat, bevel) {
    const sh = new THREE.Shape();
    sh.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
    sh.closePath();
    const bw = width - (bevel || 0.07) * 2;
    const g = new THREE.ExtrudeGeometry(sh, { depth: bw, bevelEnabled: true, bevelSize: bevel || 0.07, bevelThickness: bevel || 0.07, bevelSegments: 2, steps: 1 });
    g.translate(0, 0, -bw / 2);
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function buildSedanLike(specKey, colorHex) {
    const V = newVehicle(specKey);
    const root = V.root, sp = V.spec;
    const sc = specKey === 'sedan' ? 1 : sp.L / 4.64;
    const W = sp.W;
    const body = M(colorHex, 0.38, 0.35);
    const glass = GLASS(), dark = DARK();
    const y0 = 0.3;
    const profile = [
      [-2.32, 0.26], [2.32, 0.26], [2.32, 0.62], [2.18, 0.78], [1.3, 0.86], [0.72, 1.32], [-0.42, 1.36], [-1.38, 0.9], [-2.18, 0.84], [-2.32, 0.68]
    ].map(p => [p[0] * sc, p[1] * Math.sqrt(sc)]);
    const bodyMesh = extrudeProfile(profile, W - 0.1, body, 0.07);
    root.add(bodyMesh);
    const yS = Math.sqrt(sc);
    // 유리
    const ws = box(root, 0.9 * sc, 0.05, W - 0.42, glass, 1.0 * sc, 1.12 * yS, 0, [0, 0, -0.66]);
    addReflection(V, root, 0.9 * sc, W - 0.44, 1.0 * sc, 1.152 * yS, 0, { geoRotX: -Math.PI / 2, z: -0.66 });
    const rw = box(root, 0.9 * sc, 0.05, W - 0.44, glass, -0.9 * sc, 1.12 * yS, 0, [0, 0, 0.56]);
    if (specKey === 'sedan') {
      for (const s of [1, -1]) {
        box(root, 0.78, 0.36, 0.035, glass, 0.24, 1.13, s * (W / 2 - 0.04));
        box(root, 0.84, 0.33, 0.035, glass, -0.56, 1.13, s * (W / 2 - 0.04));
        box(root, 0.06, 0.4, 0.05, body, -0.2, 1.13, s * (W / 2 - 0.03));
      }
      // 사이드 미러
      for (const s of [1, -1]) box(root, 0.16, 0.1, 0.18, body, 0.72, 0.98, s * (W / 2 + 0.05));
      // 범퍼 · 그릴 · 라이트
      box(root, 0.12, 0.22, W - 0.3, dark, 2.34, 0.42, 0);
      box(root, 0.1, 0.14, 0.9, dark, 2.34, 0.62, 0);
      for (const s of [1, -1]) {
        box(root, 0.08, 0.12, 0.38, M(0xfff7de, 0.25, 0.2, 0xfff0b8), 2.3, 0.64, s * 0.6);
        const tl = M(0xb3121b, 0.4, 0.1, 0xb3121b); V.brakeMats.push(tl);
        box(root, 0.08, 0.13, 0.4, tl, -2.3, 0.68, s * 0.6);
        // 방향지시등 (전·후, 좌·우 별도 재질 — v14)
        const hzS = M(0xff9a1f, 0.4, 0.05, 0xff9a1f); V.hazardMats.push(hzS);
        box(root, 0.08, 0.09, 0.16, hzS, 2.31, 0.64, s * 0.84);
        box(root, 0.08, 0.09, 0.16, hzS, -2.31, 0.68, s * 0.84);
        box(root, 0.03, 0.1, 0.16, dark, 0.5, 0.98, s * (W / 2 + 0.02));
        // 휠 아치
        arch(root, 1.35, 0.32, s * (W / 2 - 0.02), 0.33);
        arch(root, -1.35, 0.32, s * (W / 2 - 0.02), 0.33);
      }
      decal(root, TX.sign('기능시험', '#f5f7fa', '#22406e', 256, 80), 1.2, 0.22, 0.1, 0.52, W / 2 - 0.02, 0, 0.92);
      const I = V.interior;
      box(I, 0.36, 0.26, 1.46, M(0x2b3036, 0.8), 0.86, 0.98, 0);
      const sw = new THREE.Group(); sw.position.set(0.42, 1.12, -0.38); sw.rotation.z = -0.4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.026, 8, 18), DARK()); ring.rotation.y = Math.PI / 2; sw.add(ring);
      I.add(sw); V.steerWheel = sw;
    }
    // 바퀴 (승용 · 피견인차 공통)
    const wz = specKey === 'sedan' ? 0.82 : W / 2 - 0.03;
    addWheel(V, sp.wb / 2, wz, sp.wr, specKey === 'sedan' ? 0.22 : 0.2, true);
    addWheel(V, sp.wb / 2, -wz, sp.wr, specKey === 'sedan' ? 0.22 : 0.2, true);
    addWheel(V, -sp.wb / 2, wz, sp.wr, specKey === 'sedan' ? 0.22 : 0.2, false);
    addWheel(V, -sp.wb / 2, -wz, sp.wr, specKey === 'sedan' ? 0.22 : 0.2, false);
    if (specKey !== 'sedan') {
      for (const s of [1, -1]) {
        const tl = M(0xb3121b, 0.4, 0.1, 0xb3121b); V.brakeMats.push(tl);
        box(root, 0.06, 0.12, 0.34, tl, -sp.L / 2 + 0.02, 0.68, s * (W / 2 - 0.3));
      }
      decal(root, TX.decal('견인차', '#22406e', 512, 128, '900', { scale: 0.78 }), 1.5, 0.34, 0.1, 0.55, W / 2 - 0.035, 0, 0.95);
      decal(root, TX.decal('견인차', '#22406e', 512, 128, '900', { scale: 0.78 }), 1.5, 0.34, 0.1, 0.55, -(W / 2 - 0.035), Math.PI, 0.95);
    }
    V.steerWheels = V.wheels.filter(w => w.front);
    return finishLights(V);
  }
  function buildSedan() { return buildSedanLike('sedan', 0xeef1f4); }

  /* ══════════════ 4) 특수 구난차 — 렉카 (피견인차 별도) ══════════════ */
  function buildWrecker() {
    const V = newVehicle('wrecker');
    const root = V.root, sp = V.spec;
    const W = sp.W, xF = sp.L / 2, xR = -sp.L / 2;
    const org = M(0xf0a01e, 0.5, 0.12), orgD = M(0xd88210, 0.55, 0.12);
    const steel = M(0x8e969e, 0.45, 0.5), dark = DARK(), glass = GLASS();
    // 섀시
    box(root, sp.L - 0.5, 0.24, 1.5, dark, 0, 0.62, 0);
    // 캡
    box(root, 1.72, 1.0, W - 0.04, org, 1.62, 1.1, 0);
    box(root, 1.6, 0.74, W - 0.1, org, 1.6, 1.92, 0);
    box(root, 1.68, 0.16, W - 0.06, orgD, 1.62, 2.34, 0);
    box(root, 0.05, 0.66, 1.9, glass, 2.42, 1.95, 0, [0, 0, -0.08]);
    addReflection(V, root, 1.84, 0.62, 2.455, 1.97, 0, { geoRotY: Math.PI / 2, z: -0.08 });
    for (const s of [1, -1]) {
      box(root, 1.0, 0.52, 0.03, glass, 1.82, 1.96, s * (W / 2 - 0.055));
      box(root, 0.04, 1.0, 0.04, orgD, 1.38, 1.42, s * (W / 2 - 0.04));
      box(root, 0.04, 0.04, 0.3, dark, 2.2, 2.14, s * (W / 2 + 0.13));
      box(root, 0.07, 0.36, 0.18, dark, 2.2, 2.0, s * (W / 2 + 0.26));
      well(root, 1.47, 0.46, s * (W / 2 - 0.005), 0.52);
      well(root, -1.47, 0.46, s * (W / 2 - 0.005), 0.52);
      box(root, 0.55, 0.28, 0.04, dark, 1.0, 0.62, s * (W / 2 - 0.06));
    }
    // 앞 범퍼 · 그릴 · 라이트 · 견인고리
    box(root, 0.18, 0.34, W, M(0x3b4046, 0.6, 0.25), 2.44, 0.66, 0);
    box(root, 0.12, 0.3, 1.2, dark, 2.46, 1.16, 0);
    for (const s of [1, -1]) {
      box(root, 0.08, 0.22, 0.4, M(0xfff6d8, 0.3, 0.2, 0xfff2c0), 2.44, 1.0, s * 0.72);
      const hz = M(0xff9a1f, 0.4, 0.05, 0xff9a1f); V.hazardMats.push(hz);
      box(root, 0.08, 0.13, 0.16, hz, 2.45, 0.8, s * 0.95);
    }
    // 경광등
    for (const z of [-0.5, 0.5]) {
      const bcn = M(0xff8a00, 0.3, 0.1, 0xff8a00);
      V.hazardMats.push(bcn);
      box(root, 0.2, 0.14, 0.34, bcn, 1.5, 2.49, z);
    }
    // 적재함 (스틸 플랫폼)
    box(root, 3.1, 0.14, W, steel, -0.85, 1.02, 0);
    box(root, 3.1, 0.3, 0.06, steel, -0.85, 1.2, W / 2 - 0.03);
    box(root, 3.1, 0.3, 0.06, steel, -0.85, 1.2, -(W / 2 - 0.03));
    box(root, 0.08, 0.62, W - 0.1, orgD, 0.74, 1.36, 0);
    // 언더리프트 붐 (뒤로 뻗은 견인 암)
    for (const s of [1, -1]) {
      box(root, 1.35, 0.16, 0.18, M(0xd2541e, 0.5, 0.2), -2.75, 0.86, s * 0.5, [0, 0, 0.11]);
    }
    box(root, 0.16, 0.22, 1.3, M(0xd2541e, 0.5, 0.2), -3.32, 0.68, 0);
    box(root, 0.1, 0.5, 1.1, M(0x3b4046, 0.5, 0.4), -2.2, 1.25, 0);
    cyl(root, 0.07, 0.07, 1.0, SILVER(), -1.9, 1.3, 0, [0, 0, Math.PI / 2], 10);
    // 후미등 · 번호판
    for (const s of [1, -1]) {
      const tl = M(0xb3121b, 0.4, 0.1, 0xb3121b); V.brakeMats.push(tl);
      box(root, 0.06, 0.24, 0.26, tl, xR - 0.02, 0.98, s * 0.8);
      for (let k = 0; k < 3; k++) box(root, 0.05, 0.14, 0.1, k % 2 ? M(0xe9e9e9, 0.5, 0.1) : M(0xcf2027, 0.5, 0.1), xR - 0.02, 0.66, s * (0.82 + k * 0.0));
    }
    decal(root, TX.sign('긴급견인', '#f0a01e', '#1a2333', 256, 96), 1.1, 0.3, 0.25, 1.5, W / 2 - 0.0, 0, 0.9);
    decal(root, TX.decal('구난차', '#1a2333', 512, 128, '900', { scale: 0.8 }), 1.3, 0.36, 1.62, 1.36, W / 2 - 0.03, 0, 0.95);
    decal(root, TX.decal('구난차', '#1a2333', 512, 128, '900', { scale: 0.8 }), 1.3, 0.34, 1.62, 1.36, -(W / 2 - 0.03), Math.PI, 0.95);
    // 바퀴
    addWheel(V, 1.47, 1.06, 0.42, 0.3, true);
    addWheel(V, 1.47, -1.06, 0.42, 0.3, true);
    addWheel(V, -1.47, 1.06, 0.42, 0.3, false);
    addWheel(V, -1.47, -1.06, 0.42, 0.3, false);
    V.steerWheels = V.wheels.filter(w => w.front);
    // 내부
    const I = V.interior;
    box(I, 0.4, 0.32, 1.5, M(0x2b3036, 0.8), 2.16, 1.5, 0);
    const sw = new THREE.Group(); sw.position.set(1.86, 1.86, -0.5); sw.rotation.z = -0.45;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 18), DARK()); ring.rotation.y = Math.PI / 2; sw.add(ring);
    box(sw, 0.035, 0.04, 0.4, DARK(), 0, 0, 0); I.add(sw); V.steerWheel = sw;
    return finishLights(V);
  }
  function buildTowedCar() {
    const V = buildSedanLike('towedCar', 0xc8ced4);
    return V;
  }

  /* ══════════════ 5) 2종 소형 — 이륜 스쿠터 ══════════════ */
  function buildMoto() {
    const V = newVehicle('moto');
    const root = V.root, sp = V.spec;
    const red = M(0xd0322a, 0.42, 0.2), dark = DARK(), blk = M(0x24272b, 0.8), glass = GLASS();
    // 섀시 · 플로어보드
    box(root, 0.95, 0.1, 0.34, blk, 0.0, 0.38, 0);
    box(root, 0.34, 0.5, 0.36, red, 0.42, 0.72, 0, [0, 0, -0.25]); // 프런트 실드
    box(root, 0.09, 0.44, 0.5, glass, 0.56, 0.98, 0, [0, 0, -0.3]);
    addReflection(V, root, 0.46, 0.4, 0.592, 1.0, 0, { geoRotY: Math.PI / 2, z: -0.3 });
    // 리어 바디 · 시트 · 탑박스
    box(root, 0.88, 0.34, 0.38, red, -0.42, 0.66, 0);
    box(root, 0.78, 0.12, 0.34, M(0x1a1c1f, 0.9), -0.3, 0.86, 0);
    box(root, 0.46, 0.42, 0.44, M(0xf1f2f4, 0.6), -0.82, 1.1, 0);
    box(root, 0.5, 0.06, 0.48, M(0xca2027, 0.5), -0.82, 1.34, 0);
    decal(root, TX.decal('기능시험', '#ca2027', 256, 96, '900', { scale: 0.72 }), 0.4, 0.15, -0.82, 1.13, 0.225, 0);
    decal(root, TX.decal('기능시험', '#ca2027', 256, 96, '900', { scale: 0.72 }), 0.4, 0.15, -0.82, 1.13, -0.225, Math.PI);
    // 배기통 · 리어 펜더 · 테일램프
    cyl(root, 0.07, 0.08, 0.62, SILVER(), -0.58, 0.42, 0.2, [0, 0, Math.PI / 2], 12);
    box(root, 0.5, 0.06, 0.2, dark, -0.82, 0.68, 0);
    const tl = M(0xb3121b, 0.4, 0.1, 0xb3121b); V.brakeMats.push(tl);
    box(root, 0.05, 0.1, 0.24, tl, -1.06, 0.82, 0);
    // 방향지시등 (좌·우 별도 재질 — 조향 헤드·후미)
    for (const s of [1, -1]) {
      const hzM = M(0xff9a1f, 0.4, 0.05, 0xff9a1f); V.hazardMats.push(hzM);
      box(root, 0.05, 0.08, 0.1, hzM, -1.08, 0.74, s * 0.2);
    }
    // 프런트 포크 · 핸들 · 헤드라이트 (조향 그룹)
    const head = new THREE.Group(); head.position.set(0.67, 0.0, 0); root.add(head); V.headPivot = head;
    for (const s of [1, -1]) cyl(head, 0.03, 0.03, 0.86, SILVER(), -0.13, 0.66, s * 0.1, [0, 0, 0.32], 8);
    box(head, 0.07, 0.06, 0.68, dark, 0.02, 1.08, 0);
    for (const s of [1, -1]) box(head, 0.05, 0.03, 0.06, dark, 0.06, 1.14, s * 0.36);
    box(head, 0.12, 0.16, 0.3, M(0xfff6d8, 0.3, 0.2, 0xfff2c0), 0.26, 0.94, 0);
    box(head, 0.3, 0.05, 0.14, red, 0.2, 0.66, 0);
    for (const s of [1, -1]) {
      const hzH = M(0xff9a1f, 0.4, 0.05, 0xff9a1f); V.hazardMats.push(hzH);
      box(head, 0.05, 0.08, 0.1, hzH, 0.24, 0.86, s * 0.17);
    }
    // 바퀴
    addWheel(V, 0.67, 0, 0.28, 0.13, true);
    addWheel(V, -0.67, 0, 0.28, 0.13, false);
    V.steerWheels = V.wheels.filter(w => w.front);
    return finishLights(V);
  }

  /* ══════════════ 6) 1종 대형견인 — 트랙터 + 세미트레일러 ══════════════ */
  function buildTractor() {
    const V = newVehicle('tractor');
    const root = V.root, sp = V.spec;
    const W = sp.W, xF = sp.L / 2, xR = -sp.L / 2;
    const blue = M(0x2e6fc0, 0.5, 0.15), blueD = M(0x1c4a8a, 0.55, 0.15);
    const white = M(0xf1f3f5, 0.5, 0.1), dark = DARK(), glass = GLASS();
    // 섀시
    for (const s of [1, -1]) box(root, sp.L - 0.3, 0.24, 0.18, dark, 0, 0.7, s * 0.5);
    // 캡
    box(root, 2.2, 1.42, W - 0.04, blue, 1.62, 1.5, 0);
    box(root, 2.1, 0.86, W - 0.12, blue, 1.58, 2.6, 0);
    box(root, 2.2, 0.18, W - 0.06, white, 1.6, 3.12, 0);
    box(root, 0.05, 0.78, 2.0, glass, 2.64, 2.6, 0, [0, 0, -0.05]);
    addReflection(V, root, 1.94, 0.74, 2.672, 2.62, 0, { geoRotY: Math.PI / 2, z: -0.05 });
    // 후미등·브레이크등·후방 방향지시등 (v14)
    for (const s of [1, -1]) {
      const tlT = M(0xb3121b, 0.4, 0.1, 0xb3121b); V.brakeMats.push(tlT);
      box(root, 0.07, 0.24, 0.32, tlT, -2.78, 0.98, s * 0.82);
      const hzT = M(0xff9a1f, 0.4, 0.05, 0xff9a1f); V.hazardMats.push(hzT);
      box(root, 0.07, 0.14, 0.16, hzT, -2.79, 0.74, s * 1.04);
    }
    for (const s of [1, -1]) {
      box(root, 1.3, 0.6, 0.03, glass, 1.86, 2.6, s * (W / 2 - 0.065));
      box(root, 0.04, 1.4, 0.04, blueD, 1.24, 1.7, s * (W / 2 - 0.05));
      box(root, 0.04, 0.04, 0.34, dark, 2.4, 2.86, s * (W / 2 + 0.15));
      box(root, 0.08, 0.44, 0.2, dark, 2.4, 2.66, s * (W / 2 + 0.3));
      well(root, 1.65, 0.52, s * (W / 2 - 0.005), 0.58);
      well(root, -1.65, 0.52, s * (W / 2 - 0.005), 0.58);
    }
    box(root, 0.16, 0.42, W, M(0x343a40, 0.6, 0.25), 2.66, 0.78, 0);
    box(root, 0.12, 0.42, 1.4, dark, 2.68, 1.3, 0);
    for (const s of [1, -1]) {
      box(root, 0.08, 0.24, 0.44, M(0xfff6d8, 0.3, 0.2, 0xfff2c0), 2.66, 1.16, s * 0.78);
      const hz = M(0xff9a1f, 0.4, 0.05, 0xff9a1f); V.hazardMats.push(hz);
      box(root, 0.08, 0.14, 0.18, hz, 2.67, 0.94, s * 1.02);
      box(root, 0.34, 0.08, 0.5, blue, 1.6, 0.78, s * 0.98); // 사이드 펜더
    }
    for (let k = 0; k < 5; k++) box(root, 0.08, 0.1, 0.2, M(0xfff2c0, 0.3, 0.2, 0xffb400), 1.7 + k * 0.36, 3.26, 0);
    // 배기통
    cyl(root, 0.08, 0.08, 2.5, SILVER(), 0.5, 2.2, 1.0, null, 12);
    // 5륜 커플링
    box(root, 1.0, 0.14, 1.2, dark, -1.2, 1.0, 0);
    cyl(root, 0.28, 0.28, 0.08, SILVER(), -1.2, 1.1, 0, null, 16);
    // 문구
    for (const s of [1, -1]) decal(root, TX.decal('대형견인', '#123f80', 512, 128, '900', { scale: 0.78 }), 1.35, 0.34, 1.7, 1.56, s * (W / 2 - 0.015), s > 0 ? 0 : Math.PI);
    decal(root, TX.sign('기능시험', '#2e6fc0', '#ffffff', 256, 96), 1.3, 0.36, 2.66, 2.24, 0, Math.PI / 2, 0.95);
    // 바퀴
    addWheel(V, 1.65, 1.1, 0.48, 0.34, true);
    addWheel(V, 1.65, -1.1, 0.48, 0.34, true);
    addWheel(V, -1.1, 1.1, 0.48, 0.34, false);
    addWheel(V, -1.1, -1.1, 0.48, 0.34, false);
    addWheel(V, -2.05, 1.1, 0.48, 0.34, false);
    addWheel(V, -2.05, -1.1, 0.48, 0.34, false);
    V.steerWheels = V.wheels.filter(w => w.front);
    // 내부
    const I = V.interior;
    box(I, 0.42, 0.34, 1.76, M(0x2b3036, 0.8), 2.36, 1.86, 0);
    const sw = new THREE.Group(); sw.position.set(2.0, 2.24, -0.58); sw.rotation.z = -0.45;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 18), DARK()); ring.rotation.y = Math.PI / 2; sw.add(ring);
    box(sw, 0.035, 0.04, 0.44, DARK(), 0, 0, 0); I.add(sw); V.steerWheel = sw;
    return finishLights(V);
  }
  function buildTrailer() {
    const sp = EX.SPECS.trailer;
    const root = new THREE.Group();
    const T = { root, spec: sp, wheels: [], brakeMats: [] };
    const W = sp.W, L = sp.L;
    const white = M(0xeef1f4, 0.55, 0.08), whiteD = M(0xd9dee3, 0.6, 0.08);
    const dark = DARK(), steel = M(0x8e969e, 0.45, 0.5);
    // 적재함(컨테이너)
    box(root, L, 2.55, W, white, 0, 2.45, 0);
    // 골판지 측면 요철
    for (const s of [1, -1]) for (let k = 0; k < 22; k++) box(root, 0.06, 2.45, 0.03, whiteD, -L / 2 + 0.25 + k * 0.4, 2.45, s * (W / 2 + 0.015));
    // 하부 프레임 · 킹핀 · 랜딩기어
    box(root, L - 0.4, 0.26, 1.5, dark, 0, 1.05, 0);
    box(root, 1.5, 0.14, 1.7, steel, 3.2, 1.08, 0);
    cyl(root, 0.14, 0.14, 0.3, steel, 3.2, 0.86, 0, null, 12);
    for (const s of [1, -1]) {
      box(root, 0.12, 0.72, 0.12, steel, 2.7, 0.62, s * 0.72);
      box(root, 0.5, 0.1, 0.2, dark, 2.7, 0.26, s * 0.72);
      // 후방 도어 잠금봉 · 경첩
      box(root, 0.05, 2.3, 0.06, steel, -L / 2 - 0.02, 2.45, s * 0.55);
      box(root, 0.04, 2.45, 0.03, whiteD, -L / 2 - 0.01, 2.45, 0);
    }
    // 뒷문 라인
    box(root, 0.04, 2.5, 0.05, whiteD, -L / 2 - 0.015, 2.45, 0);
    // 사이드 데칼
    for (const s of [1, -1]) {
      decal(root, TX.decal('기능시험', '#1c4a8a', 512, 128, '900', { scale: 0.8 }), 3.2, 0.8, 0.6, 2.6, s * (W / 2 + 0.035), s > 0 ? 0 : Math.PI);
      decal(root, TX.badge(2, '#f2c21b', '#1a2333'), 0.8, 0.8, 2.7, 2.6, s * (W / 2 + 0.035), s > 0 ? 0 : Math.PI);
      // 트레일러 후미등 (정적) + 적색 반사띠
      const tlM = new THREE.MeshStandardMaterial({ color: 0xb3121b, roughness: 0.4, metalness: 0.1, emissive: 0xb3121b, emissiveIntensity: 0.8 });
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.34), tlM);
      tl.position.set(-L / 2 - 0.03, 0.98, s * 0.86); root.add(tl);
      const hzM = new THREE.MeshStandardMaterial({ color: 0xff9a1f, roughness: 0.4, metalness: 0.05, emissive: 0xff9a1f, emissiveIntensity: 0.25 });
      const hz = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.16), hzM);
      hz.position.set(-L / 2 - 0.03, 0.76, s * 1.04); root.add(hz);
    }
    decal(root, TX.sign('기능시험', '#eef1f4', '#1c4a8a', 256, 96), 1.9, 0.7, -L / 2 - 0.03, 3.0, 0, -Math.PI / 2);
    // 바퀴 (택배 축 2개 × 좌우)
    const mk = (lx, z) => {
      const pivot = new THREE.Group(); pivot.position.set(lx, sp.wr, z);
      const spin = new THREE.Group();
      const tread = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.95 });
      const hubM = new THREE.MeshStandardMaterial({ map: TX.hub(), roughness: 0.45, metalness: 0.35 });
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(sp.wr, sp.wr, sp.tw, 22), [tread, hubM, hubM]);
      tire.rotation.x = Math.PI / 2; tire.castShadow = true; spin.add(tire);
      pivot.add(spin); root.add(pivot);
      T.wheels.push({ pivot, spin, lx, z, r: sp.wr, tw: sp.tw });
    };
    mk(-3.2, 1.16); mk(-3.2, -1.16); mk(-4.05, 1.16); mk(-4.05, -1.16);
    T.setRoll = dist => { for (const w of T.wheels) w.spin.rotation.z = -dist / w.r; };
    return T;
  }

  EX.buildVehicle = function (key) {
    switch (key) {
      case 'bus': return buildBus();
      case 'truck': return buildTruck();
      case 'sedan': return buildSedan();
      case 'wrecker': return buildWrecker();
      case 'moto': return buildMoto();
      case 'tractor': return buildTractor();
    }
    return buildBus();
  };
  EX.buildTowedCar = buildTowedCar;
  EX.buildTrailer = buildTrailer;
})(window);
