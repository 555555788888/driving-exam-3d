/* GitHub Pages 3D 운전면허 기능시험 — 공통 유틸리티 */
(function (W) {
  'use strict';
  const EX = W.EX = W.EX || {};
  const U = EX.U = {};
  U.DEG = Math.PI / 180;
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  U.smooth = t => { t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  U.smoothstep = (a, b, x) => U.smooth((x - a) / (b - a));
  U.rng = seed => {
    let s = (seed >>> 0) || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  };
  U.fmtTime = s => {
    s = Math.max(0, Math.floor(s + 1e-6));
    const m = Math.floor(s / 60), r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  };
  U.fmtClock = s => {
    s = Math.max(0, Math.floor(s + 1e-6));
    return Math.floor(s / 60) + '분 ' + String(s % 60).padStart(2, '0') + '초';
  };
  U.kmh = v => Math.abs(v) * 3.6;
  U.$ = id => document.getElementById(id);
  U.el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
})(window);
