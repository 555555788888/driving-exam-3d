/* GitHub Pages 3D 운전면허 기능시험 — 절차적 캔버스 텍스처 (v14: 노면 마모·그라운드 스텐실·위험 표시·휀스·반사·표지 추가) */
(function (W) {
  'use strict';
  const EX = W.EX = W.EX || {};
  const U = EX.U;
  const TX = EX.TX = {};
  const cache = {};

  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, opt) {
    opt = opt || {};
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = opt.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (opt.repeat) t.repeat.set(opt.repeat[0], opt.repeat[1]);
    t.anisotropy = opt.aniso || 8;
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  TX.canvasTex = tex;

  TX.hub = function () {
    if (cache.hub) return cache.hub;
    const c = cv(128, 128), g = c.getContext('2d');
    g.fillStyle = '#1a1c1f'; g.fillRect(0, 0, 128, 128);
    g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fillStyle = '#c9ced4'; g.fill();
    g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.fillStyle = '#aeb5bc'; g.fill();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      g.save(); g.translate(64, 64); g.rotate(a);
      g.fillStyle = '#7d858d'; g.beginPath(); g.ellipse(0, -32, 7, 13, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.beginPath(); g.arc(64, 64, 15, 0, Math.PI * 2); g.fillStyle = '#6d747c'; g.fill();
    g.beginPath(); g.arc(64, 64, 8, 0, Math.PI * 2); g.fillStyle = '#d7dce0'; g.fill();
    return cache.hub = tex(c, { clamp: true });
  };

  /* 아스팔트 — 골재·공극·타이어 자국(차로 2줄)·보수 패치·미세 균열 (v14 고품질) */
  TX.asphalt = function () {
    if (cache.asphalt) return cache.asphalt;
    const S = 512, c = cv(S, S), g = c.getContext('2d');
    const img = g.createImageData(S, S), d = img.data, r = U.rng(12345);
    // u(가로)는 도로 폭 방향, v(세로)는 진행 방향. 차로 중앙(0.28/0.72)에 바퀴 마모 자국
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S;
        const wear = Math.exp(-((u - 0.29) ** 2) / 0.004) * 16 + Math.exp(-((u - 0.71) ** 2) / 0.004) * 16;
        const streak = (Math.sin(y * 0.11 + u * 40) * 0.5 + 0.5) * 5 * (wear / 16);
        const i = (y * S + x) * 4;
        const n = 100 + (r() - 0.5) * 40 + (r() > 0.988 ? 52 : 0) - wear * 0.55 - streak;
        d[i] = n; d[i + 1] = n + 2; d[i + 2] = n + 6; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // 골재 입자
    for (let k = 0; k < 1100; k++) {
      const x = r() * S, y = r() * S, s = 0.6 + r() * 1.7;
      g.fillStyle = r() > 0.5 ? 'rgba(220,220,220,.22)' : 'rgba(36,38,42,.30)';
      g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
    }
    // 보수 패치(약간 어두운 사각형) 2개
    for (let k = 0; k < 2; k++) {
      const px = r() * S, py = r() * S, pw = 60 + r() * 90, ph = 40 + r() * 80;
      g.fillStyle = 'rgba(30,32,36,.16)'; g.fillRect(px, py, pw, ph);
      g.strokeStyle = 'rgba(20,22,25,.28)'; g.lineWidth = 2; g.strokeRect(px, py, pw, ph);
    }
    // 미세 균열
    g.strokeStyle = 'rgba(42,44,48,.32)'; g.lineWidth = 1.4;
    for (let k = 0; k < 6; k++) {
      g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y);
      for (let q = 0; q < 5; q++) { x += (r() - 0.5) * 80; y += 40 + r() * 50; g.lineTo(x, y); }
      g.stroke();
    }
    // 타르 이음매
    g.strokeStyle = 'rgba(45,47,52,.30)'; g.lineWidth = 2.4;
    for (let k = 0; k < 3; k++) {
      g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y);
      for (let q = 0; q < 4; q++) { x += (r() - 0.5) * 120; y += 70 + r() * 40; g.lineTo(x, y); }
      g.stroke();
    }
    return cache.asphalt = tex(c);
  };

  TX.grass = function () {
    if (cache.grass) return cache.grass;
    const c = cv(512, 512), g = c.getContext('2d');
    const img = g.createImageData(512, 512), d = img.data, r = U.rng(777);
    for (let i = 0; i < 512 * 512; i++) {
      const n = r();
      d[i * 4] = 78 + n * 30; d[i * 4 + 1] = 106 + n * 36; d[i * 4 + 2] = 64 + n * 24; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 2600; k++) {
      const x = r() * 512, y = r() * 512;
      g.strokeStyle = r() > 0.5 ? 'rgba(132,165,96,.30)' : 'rgba(56,84,46,.30)';
      g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - 4 - r() * 6); g.stroke();
    }
    return cache.grass = tex(c);
  };

  TX.concrete = function () {
    if (cache.concrete) return cache.concrete;
    const c = cv(256, 256), g = c.getContext('2d');
    g.fillStyle = '#c9c7c0'; g.fillRect(0, 0, 256, 256);
    const r = U.rng(4242);
    for (let k = 0; k < 2400; k++) {
      const x = r() * 256, y = r() * 256;
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(90,90,85,.12)';
      g.fillRect(x, y, 1 + r() * 3, 1 + r() * 3);
    }
    g.strokeStyle = 'rgba(120,118,110,.55)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.moveTo(128, 0); g.lineTo(128, 256); g.stroke();
    return cache.concrete = tex(c);
  };

  // 건물 외벽 (유리 커튼월 / 아파트)
  TX.facade = function (base, glass, cols, rows, seed) {
    const key = 'f_' + base + glass + cols + rows + seed;
    if (cache[key]) return cache[key];
    const W = 256, H = 256, c = cv(W, H), g = c.getContext('2d');
    const r = U.rng(seed || 11);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const cw = W / cols, ch = H / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const px = x * cw + cw * 0.12, py = y * ch + ch * 0.14, pw = cw * 0.76, ph = ch * 0.66;
        g.fillStyle = r() > 0.72 ? '#dff3ff' : glass;
        g.fillRect(px, py, pw, ph);
        g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(px, py, pw, ph * 0.28);
        g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(px, py + ph * 0.82, pw, ph * 0.18);
      }
    }
    return cache[key] = tex(c);
  };

  // 글자 간판 텍스처
  TX.sign = function (text, bg, fg, w, h) {
    const W = w || 256, H = h || 128, c = cv(W, H), g = c.getContext('2d');
    g.fillStyle = bg || '#ffffff'; g.fillRect(0, 0, W, H);
    g.fillStyle = fg || '#111111';
    g.font = '900 ' + Math.floor(H * 0.5) + 'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, W / 2, H / 2 + 2);
    return tex(c, { clamp: true });
  };

  // 투명 배경 글자 (차체 데칼용)
  TX.decal = function (text, color, W, H, weight, opts) {
    opts = opts || {};
    W = W || 512; H = H || 128;
    const c = cv(W, H), g = c.getContext('2d');
    if (opts.bg) { g.fillStyle = opts.bg; g.fillRect(0, 0, W, H); }
    g.fillStyle = color || '#1f6b3a';
    g.font = (weight || '900') + ' ' + Math.floor(H * (opts.scale || 0.72)) + 'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, W / 2, H / 2 + 2);
    const t = tex(c, { clamp: true });
    return t;
  };

  // 번호 원형 배지 (② 등)
  TX.badge = function (num, bg, fg) {
    const c = cv(128, 128), g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.fillStyle = bg || '#f2c21b'; g.fill();
    g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.15)'; g.stroke();
    g.fillStyle = fg || '#16223a'; g.font = '900 78px "Malgun Gothic",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), 64, 68);
    return tex(c, { clamp: true });
  };

  // 아파트/빌딩용 창문 그리드 (넓은 타일)
  TX.bldg = function (kind) {
    const key = 'bldg_' + kind;
    if (cache[key]) return cache[key];
    const W = 256, H = 512, c = cv(W, H), g = c.getContext('2d');
    const r = U.rng(kind === 'apt' ? 101 : 202);
    if (kind === 'apt') {
      g.fillStyle = '#e9e6df'; g.fillRect(0, 0, W, H);
      for (let fy = 0; fy < 16; fy++) {
        for (let fx = 0; fx < 5; fx++) {
          const x = fx * 51 + 8, y = fy * 32 + 6, w = 36, h = 20;
          g.fillStyle = r() > 0.8 ? '#cfe2ee' : '#5d7f99'; g.fillRect(x, y, w, h);
          g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x, y, w, 6);
        }
        g.fillStyle = 'rgba(160,158,150,.35)'; g.fillRect(0, fy * 32 + 30, W, 2);
      }
      for (let fx = 0; fx < 5; fx++) { g.fillStyle = 'rgba(170,165,155,.5)'; g.fillRect(fx * 51 + 49, 0, 3, H); }
    } else {
      g.fillStyle = '#dfe3e8'; g.fillRect(0, 0, W, H);
      for (let fy = 0; fy < 12; fy++) {
        for (let fx = 0; fx < 7; fx++) {
          const x = fx * 36 + 5, y = fy * 42 + 8, w = 27, h = 28;
          g.fillStyle = r() > 0.75 ? '#e6f5ff' : '#3f6d96'; g.fillRect(x, y, w, h);
          g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, w, 8);
        }
        g.fillStyle = 'rgba(120,130,140,.35)'; g.fillRect(0, fy * 42 + 40, W, 2);
      }
    }
    return cache[key] = tex(c);
  };

  // 목재/흙 등 단순 노이즈
  TX.noise = function (baseCss, amp, seed) {
    const c = cv(128, 128), g = c.getContext('2d'), img = g.createImageData(128, 128), d = img.data, r = U.rng(seed || 5);
    const m = baseCss.match(/^#(..)(..)(..)$/);
    const br = parseInt(m[1], 16), bgc = parseInt(m[2], 16), bb = parseInt(m[3], 16);
    for (let i = 0; i < 128 * 128; i++) {
      const n = (r() - 0.5) * amp;
      d[i * 4] = U.clamp(br + n, 0, 255); d[i * 4 + 1] = U.clamp(bgc + n, 0, 255); d[i * 4 + 2] = U.clamp(bb + n, 0, 255); d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return tex(c);
  };

  /* ═══════════ v14 추가 텍스처 ═══════════ */

  // 노면 스텐실 글자 (투명 배경 + 페인트 마모) — 위쪽(+v)이 진행 방향
  TX.stencil = function (text, color, opts) {
    opts = opts || {};
    const key = 'st_' + text + (color || '') + (opts.w || 512) + (opts.h || 256);
    if (cache[key]) return cache[key];
    const W = opts.w || 512, H = opts.h || 256, c = cv(W, H), g = c.getContext('2d');
    const col = color || '#f2f4f0';
    g.clearRect(0, 0, W, H);
    // 글자 수에 맞춰 폰트 크기 자동
    let fs = H * 0.74;
    g.font = '900 ' + fs + 'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    const tw = g.measureText(text).width;
    if (tw > W * 0.92) { fs = fs * (W * 0.92) / tw; g.font = '900 ' + fs + 'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif'; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.fillStyle = col; g.fillText(text, W / 2, H / 2 + 4);
    // 페인트 마모 (작은 구멍)
    g.globalCompositeOperation = 'destination-out';
    const r = U.rng(text.length * 131 + 7);
    for (let k = 0; k < 150; k++) {
      const x = r() * W, y = r() * H, s = 0.6 + r() * 2.4;
      g.fillStyle = 'rgba(0,0,0,' + (0.35 + r() * 0.55) + ')';
      g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
    }
    for (let k = 0; k < 5; k++) {
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1 + r() * 1.5;
      g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y);
      for (let q = 0; q < 4; q++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 50; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    const t = tex(c, { clamp: true });
    cache[key] = t;
    return t;
  };

  // 흰색 직진 화살표 (위쪽이 진행 방향)
  TX.arrow = function () {
    if (cache.arrow) return cache.arrow;
    const W = 128, H = 256, c = cv(W, H), g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#f4f6f2';
    // 꼬리
    g.beginPath();
    g.moveTo(52, 250); g.lineTo(76, 250); g.lineTo(76, 128); g.lineTo(52, 128); g.closePath(); g.fill();
    // 머리
    g.beginPath();
    g.moveTo(64, 8); g.lineTo(112, 136); g.lineTo(82, 136); g.lineTo(82, 122); g.lineTo(46, 122); g.lineTo(46, 136); g.lineTo(16, 136); g.closePath(); g.fill();
    // 마모
    g.globalCompositeOperation = 'destination-out';
    const r = U.rng(77);
    for (let k = 0; k < 70; k++) { g.fillStyle = 'rgba(0,0,0,' + (0.25 + r() * 0.4) + ')'; g.beginPath(); g.arc(r() * W, r() * H, 0.6 + r() * 1.8, 0, Math.PI * 2); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    return cache.arrow = tex(c, { clamp: true });
  };

  // 노랑·검정 위험 표시 (검지선 센서 블록 / 방호벽 띠)
  TX.hazard = function () {
    if (cache.hazard) return cache.hazard;
    const S = 128, c = cv(S, S), g = c.getContext('2d');
    g.fillStyle = '#f4c400'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#181a1c';
    for (let k = -S; k < S * 2; k += 44) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 20, 0); g.lineTo(k + 20 - S, S); g.lineTo(k - S, S); g.closePath(); g.fill();
    }
    // 마모/음영
    g.fillStyle = 'rgba(0,0,0,.07)';
    for (let k = 0; k < 5; k++) g.fillRect(0, k * 26, S, 3);
    return cache.hazard = tex(c);
  };

  // 휀스 철망 (투명 배경)
  TX.chainlink = function () {
    if (cache.chainlink) return cache.chainlink;
    const S = 128, c = cv(S, S), g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    g.strokeStyle = 'rgba(150,165,180,.92)'; g.lineWidth = 2.2;
    for (let k = -S; k < S * 2; k += 20) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + S, S); g.stroke();
      g.beginPath(); g.moveTo(k + S, 0); g.lineTo(k, S); g.stroke();
    }
    g.strokeStyle = 'rgba(70,84,98,.85)'; g.lineWidth = 3;
    g.strokeRect(0, 0, S, S);
    return cache.chainlink = tex(c);
  };

  // 앞유리 반사 (대각선 밝은 빛줄기)
  TX.glassRefl = function () {
    if (cache.glassRefl) return cache.glassRefl;
    const W = 128, H = 64, c = cv(W, H), g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    const gr = g.createLinearGradient(0, H, W, 0);
    gr.addColorStop(0.00, 'rgba(255,255,255,0)'); gr.addColorStop(0.22, 'rgba(255,255,255,0)');
    gr.addColorStop(0.30, 'rgba(225,242,255,.55)'); gr.addColorStop(0.40, 'rgba(255,255,255,.08)');
    gr.addColorStop(0.55, 'rgba(210,235,255,.30)'); gr.addColorStop(0.64, 'rgba(255,255,255,0)');
    gr.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    return cache.glassRefl = tex(c, { clamp: true });
  };

  // 부드러운 원형 글로우 (라이트 발광)
  TX.glow = function () {
    if (cache.glow) return cache.glow;
    const S = 64, c = cv(S, S), g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.75)');
    gr.addColorStop(0.6, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    return cache.glow = tex(c, { clamp: true });
  };

  // 교통 표지판 보드 (원형/삼각/사각) — kind: limit20, min20, slow, slopeUp, slopeDown, parking, crossroad, crosswalk, pause, rail
  TX.roadSign = function (kind) {
    const key = 'rs_' + kind;
    if (cache[key]) return cache[key];
    const S = 256, c = cv(S, S), g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    const cx = S / 2, cy = S / 2;
    function label(t, col, y, fs) {
      g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 ' + (fs || 40) + 'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
      g.fillText(t, cx, y);
    }
    if (kind === 'limit20' || kind === 'min20') {
      g.beginPath(); g.arc(cx, cy, 118, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
      g.lineWidth = 22; g.strokeStyle = kind === 'limit20' ? '#d8261f' : '#1f5fc4'; g.stroke();
      label('20', '#141414', 132, 118);
      if (kind === 'min20') { label('최저', '#ffffff', 24, 34); g.fillStyle = '#1f5fc4'; g.fillRect(0, 0, 0, 0); }
    } else if (kind === 'slow') {
      g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4);
      g.fillStyle = '#f6c81b'; g.fillRect(-86, -86, 172, 172);
      g.lineWidth = 10; g.strokeStyle = '#161616'; g.strokeRect(-86, -86, 172, 172);
      g.restore();
      label('서행', '#161616', 128, 66);
    } else if (kind === 'slopeUp' || kind === 'slopeDown') {
      g.beginPath(); g.moveTo(cx, 24); g.lineTo(238, 220); g.lineTo(18, 220); g.closePath();
      g.fillStyle = '#f6c81b'; g.fill(); g.lineWidth = 16; g.strokeStyle = '#d8261f'; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = '#161616';
      if (kind === 'slopeUp') { g.beginPath(); g.moveTo(52, 196); g.lineTo(198, 104); g.lineTo(198, 122); g.lineTo(52, 214); g.closePath(); g.fill(); }
      else { g.beginPath(); g.moveTo(52, 104); g.lineTo(198, 196); g.lineTo(198, 214); g.lineTo(52, 122); g.closePath(); g.fill(); }
      label(kind === 'slopeUp' ? '오르막' : '내리막', '#161616', 186, 34);
    } else if (kind === 'parking') {
      g.fillStyle = '#1f5fc4'; g.fillRect(10, 10, 236, 236);
      g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(18, 18, 220, 220);
      label('P', '#ffffff', 120, 150);
      label('주차장', '#ffffff', 216, 34);
    } else if (kind === 'crossroad') {
      g.fillStyle = '#f6f7f8'; g.fillRect(10, 10, 236, 236);
      g.strokeStyle = '#1b56b0'; g.lineWidth = 14; g.strokeRect(17, 17, 222, 222);
      g.fillStyle = '#1b56b0'; g.fillRect(112, 28, 32, 200); g.fillRect(28, 112, 200, 32);
      g.fillStyle = '#f6f7f8'; g.fillRect(120, 28, 16, 200); g.fillRect(28, 120, 200, 16);
      label('+자', '#161616', 222, 30);
    } else if (kind === 'crosswalk') {
      g.beginPath(); g.moveTo(cx, 16); g.lineTo(240, 226); g.lineTo(16, 226); g.closePath();
      g.fillStyle = '#f6c81b'; g.fill(); g.lineWidth = 14; g.strokeStyle = '#1f5fc4'; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = '#161616';
      for (let k = 0; k < 5; k++) g.fillRect(62 + k * 28, 172, 16, 36);
      label('횡단보도', '#161616', 152, 30);
    } else if (kind === 'pause') {
      g.save(); g.translate(cx, cy); g.rotate(Math.PI / 8);
      g.fillStyle = '#d8261f'; g.beginPath();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.lineTo(Math.cos(a) * 112, Math.sin(a) * 112); }
      g.closePath(); g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke();
      g.restore();
      label('일시', '#ffffff', 112, 56); label('정지', '#ffffff', 164, 56);
    } else if (kind === 'rail') {
      g.fillStyle = '#f6c81b'; g.fillRect(10, 10, 236, 236);
      g.strokeStyle = '#161616'; g.lineWidth = 12; g.strokeRect(16, 16, 224, 224);
      g.strokeStyle = '#161616'; g.lineWidth = 18;
      g.beginPath(); g.moveTo(28, 200); g.lineTo(228, 72); g.moveTo(28, 72); g.lineTo(228, 200); g.stroke();
      label('철길', '#161616', 224, 34);
    } else if (kind === 'speedmax') {
      g.beginPath(); g.arc(cx, cy, 118, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
      g.lineWidth = 22; g.strokeStyle = '#d8261f'; g.stroke();
      label('30', '#141414', 132, 118);
    }
    return cache[key] = tex(c, { clamp: true });
  };

  // 지붕 없는 시험장 통제탑 간판
  TX.towerSign = function () {
    if (cache.towerSign) return cache.towerSign;
    const c = cv(512, 128), g = c.getContext('2d');
    g.fillStyle = '#153a78'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#f2c21b'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 62px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g.fillText('시험장 통제탑', 256, 68);
    return cache.towerSign = tex(c, { clamp: true });
  };

  // 목재 받침목
  TX.sleeper = function () {
    if (cache.sleeper) return cache.sleeper;
    const W = 128, H = 64, c = cv(W, H), g = c.getContext('2d');
    g.fillStyle = '#5d4630'; g.fillRect(0, 0, W, H);
    const r = U.rng(31);
    for (let k = 0; k < 60; k++) { g.strokeStyle = r() > 0.5 ? 'rgba(40,28,18,.5)' : 'rgba(130,100,70,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(r() * W, 0); g.lineTo(r() * W, H); g.stroke(); }
    return cache.sleeper = tex(c);
  };
})(window);
