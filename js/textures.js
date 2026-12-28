/* GitHub Pages 3D 운전면허 기능시험 — 절차적 캔버스 텍스처 */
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
    t.anisotropy = 4;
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

  TX.asphalt = function () {
    if (cache.asphalt) return cache.asphalt;
    const c = cv(512, 512), g = c.getContext('2d');
    const img = g.createImageData(512, 512), d = img.data, r = U.rng(12345);
    for (let i = 0; i < 512 * 512; i++) {
      const n = 98 + (r() - 0.5) * 44 + (r() > 0.985 ? 55 : 0);
      d[i * 4] = n; d[i * 4 + 1] = n + 2; d[i * 4 + 2] = n + 5; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // small aggregate stones
    for (let k = 0; k < 900; k++) {
      const x = r() * 512, y = r() * 512, s = 0.6 + r() * 1.6;
      g.fillStyle = r() > 0.5 ? 'rgba(215,215,215,.20)' : 'rgba(40,42,46,.28)';
      g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
    }
    // faint tar seams
    g.strokeStyle = 'rgba(50,52,56,.25)'; g.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y);
      for (let q = 0; q < 5; q++) { x += (r() - 0.5) * 120; y += 60 + r() * 40; g.lineTo(x, y); }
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
      d[i * 4] = 86 + n * 40; d[i * 4 + 1] = 150 + n * 46; d[i * 4 + 2] = 38 + n * 24; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 2600; k++) {
      const x = r() * 512, y = r() * 512;
      g.strokeStyle = r() > 0.5 ? 'rgba(150,205,70,.35)' : 'rgba(42,105,30,.35)';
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
    g.font = '900 ' + Math.floor(H * 0.5) + 'px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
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
    g.font = (weight || '900') + ' ' + Math.floor(H * (opts.scale || 0.72)) + 'px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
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
})(window);
