/* GitHub Pages 3D 운전면허 기능시험 — 경로 엔진 & 종목별 코스 정의
   코스 규격 출처: 도로교통법 시행규칙 [별표 23] <개정 2026. 2. 24.> 기능시험코스의 종류·형상 및 구조
   - 폭·길이·모퉁이 반경·확인선 간격은 모두 원문 수치(단위 m)를 그대로 사용한다. */
(function (W) {
  'use strict';
  const EX = W.EX = W.EX || {};
  const U = EX.U;
  const DEG = U.DEG;
  const segLen = EX.segLen = g => g[0] === 's' ? g[1] : Math.abs(g[2] * DEG * g[1]);

  /* ───────────── 경로(2D) 빌더 ─────────────
     segs: ['s', 길이] 직선 | ['a', 반지름, 각도도] 원호 (양수 = 우회전)
     좌표: forward=(cos h, sin h), right=(-sin h, cos h)  (h=0 → +X, h=90° → +Z) */
  EX.buildPath = function (segs) {
    const res = 0.25;
    const N = [{ x: 0, z: 0, h: 0, s: 0 }];
    let x = 0, z = 0, h = 0, s = 0;
    for (const g of segs) {
      if (g[0] === 's') {
        const len = g[1], n = Math.max(1, Math.round(len / res));
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          N.push({ x: x + Math.cos(h) * len * t, z: z + Math.sin(h) * len * t, h, s: s + len * t });
        }
        x += Math.cos(h) * len; z += Math.sin(h) * len; s += len;
      } else {
        const ang = g[2] * DEG;
        if (Math.abs(ang) < 1e-9) continue;
        const r = g[1] * Math.sign(ang);
        const len = Math.abs(ang) * Math.abs(r);
        const cx = x - Math.sin(h) * r, cz = z + Math.cos(h) * r;
        const n = Math.max(2, Math.ceil(len / res));
        for (let i = 1; i <= n; i++) {
          const hn = h + ang * i / n;
          N.push({ x: cx + Math.sin(hn) * r, z: cz - Math.cos(hn) * r, h: hn, s: s + len * i / n });
        }
        x = cx + Math.sin(h + ang) * r; z = cz - Math.cos(h + ang) * r; h += ang; s += len;
      }
    }
    const P = { N, L: s, step: res };
    P.at = function (sv) {
      sv = U.clamp(sv, 0, P.L);
      if (sv >= P.L) { const n = N[N.length - 1]; return { x: n.x, z: n.z, h: n.h, s: P.L }; }
      let lo = 0, hi = N.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (N[m].s <= sv) lo = m; else hi = m; }
      const a = N[lo], b = N[hi], t = (sv - a.s) / ((b.s - a.s) || 1);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: a.h + (b.h - a.h) * t, s: sv };
    };
    P.pt = function (sv, lat) {
      const a = P.at(sv);
      const p = a.x - Math.sin(a.h) * lat, q = a.z + Math.cos(a.h) * lat;
      return { x: p, z: q, h: a.h, s: a.s };
    };
    P.idxAt = function (sv) {
      let lo = 0, hi = N.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (N[m].s <= sv) lo = m; else hi = m; }
      return lo;
    };
    P.locate = function (px, pz, hint) {
      const n = N.length;
      let i0 = 0;
      if (hint == null) {
        let bd = Infinity;
        for (let i = 0; i < n; i += 10) { const d = (N[i].x - px) ** 2 + (N[i].z - pz) ** 2; if (d < bd) { bd = d; i0 = i; } }
        const a = i0, b = Math.min(n - 1, i0 + 10);
        for (let i = a; i <= b; i++) { const d = (N[i].x - px) ** 2 + (N[i].z - pz) ** 2; if (d < bd) { bd = d; i0 = i; } }
      } else {
        const c = P.idxAt(hint);
        let bd = Infinity;
        const a = Math.max(0, c - 80), b = Math.min(n - 1, c + 80);
        for (let i = a; i <= b; i++) { const d = (N[i].x - px) ** 2 + (N[i].z - pz) ** 2; if (d < bd) { bd = d; i0 = i; } }
        if (bd > 1600) return P.locate(px, pz, null);
      }
      let best = null;
      for (const k of [Math.max(0, i0 - 1), Math.min(n - 2, i0)]) {
        const a = N[k], b = N[k + 1];
        const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9;
        const t = U.clamp(((px - a.x) * dx + (pz - a.z) * dz) / L2, 0, 1);
        const qx = a.x + dx * t, qz = a.z + dz * t;
        const d = Math.hypot(px - qx, pz - qz);
        if (!best || d < best.d) {
          const hh = Math.atan2(dz, dx);
          const lat = -(px - qx) * Math.sin(hh) + (pz - qz) * Math.cos(hh);
          best = { s: a.s + (b.s - a.s) * t, lat, h: hh, d };
        }
      }
      return best;
    };
    P.dist = function (px, pz) {
      let bd = Infinity;
      for (let i = 0; i < N.length; i += 6) { const d = (N[i].x - px) ** 2 + (N[i].z - pz) ** 2; if (d < bd) bd = d; }
      return Math.sqrt(bd);
    };
    P.bounds = function () {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of N) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.z < z0) z0 = p.z; if (p.z > z1) z1 = p.z; }
      return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
    };
    P.elev = null;
    P.guideLat = () => 0;
    P.y = sv => P.elev ? P.elev(sv) : 0;
    return P;
  };

  /* ───────────── 도로 빌더 (가변 폭 · 표지점) ─────────────
     st(len, w[, tr])  : 직선. tr(>0)이면 이 구간 앞 tr미터 동안 이전 폭 → w 로 점진 확장·축소
     arc(r, deg, w)    : 원호 (중심선 반지름 r, 각도 deg, 폭 w)
     mk('m1')          : 현재 s 를 표지점으로 기록 */
  function RB() {
    const items = []; const marks = {}; let s = 0;
    const api = {
      st(len, w, tr) { items.push({ g: ['s', len], w, tr: tr || 0, s0: s, len }); s += len; return api; },
      arc(r, deg, w) { const len = Math.abs(deg * DEG) * r; items.push({ g: ['a', r, deg], w, tr: 0, s0: s, len }); s += len; return api; },
      mk(name) { marks[name] = s; return api; },
      out() {
        const widths = []; let prev = null;
        for (const it of items) {
          const hw = it.w / 2;
          widths.push({ s0: it.s0, s1: it.s0 + it.len, hw0: (it.tr > 0 && prev != null) ? prev : hw, hw, tr: it.tr });
          prev = hw;
        }
        return { segs: items.map(i => i.g), marks, widths, len: s };
      }
    };
    return api;
  }
  function hwFn(widths) {
    return sv => {
      if (sv <= widths[0].s0) return widths[0].hw;
      for (let i = 0; i < widths.length; i++) {
        const w = widths[i];
        if (sv <= w.s1) {
          if (w.tr > 0 && sv < w.s0 + w.tr) return w.hw0 + (w.hw - w.hw0) * U.clamp((sv - w.s0) / w.tr, 0, 1);
          return w.hw;
        }
      }
      return widths[widths.length - 1].hw;
    };
  }
  /* 허용 구역(베이·여유 공간) : 경로 좌표(s, lat) 직사각형 */
  function Z(s0, s1, lat0, lat1, o) { return Object.assign({ s0, s1, lat0: Math.min(lat0, lat1), lat1: Math.max(lat0, lat1), allow: true }, o || {}); }

  /* ───────────── 차량 제원 (단위 m, 라디안) ───────────── */
  EX.SPECS = {
    bus: {
      key: 'bus', label: '버스', L: 10.9, W: 2.5, H: 3.2, wb: 5.4, fo: 2.35, ro: 3.15, wr: 0.50, tw: 0.32, track: 2.04,
      maxSteer: 0.85, steerRate: 1.1, acc: 1.15, brk: 4.2, vmax: 16.5, drag: 1.15,
      trans: 'manual', eye: [3.32, 2.33, -0.55], door: [4.2, 2.0, -1.42], mirrorH: 2.55, mirrorOut: 1.75,
      camDist: 17.2, camH: 7.0, hoodL: 0.2, color: 0xf2c21b
    },
    truck: {
      key: 'truck', label: '1t 트럭', L: 5.175, W: 1.74, H: 2.1, wb: 2.64, fo: 1.19, ro: 1.345, wr: 0.33, tw: 0.22, track: 1.46,
      maxSteer: 0.66, steerRate: 1.4, acc: 1.45, brk: 4.6, vmax: 15.5, drag: 1.15,
      trans: 'manual', eye: [1.58, 1.62, -0.38], door: [1.75, 1.35, -0.96], mirrorH: 1.62, mirrorOut: 1.18,
      camDist: 12, camH: 5.2, color: 0x2f6fc0
    },
    sedan: {
      key: 'sedan', label: '승용차', L: 4.64, W: 1.80, H: 1.48, wb: 2.70, fo: 0.93, ro: 1.01, wr: 0.32, tw: 0.21, track: 1.56,
      maxSteer: 0.64, steerRate: 1.6, acc: 1.7, brk: 4.8, vmax: 16.5, drag: 1.15,
      trans: 'auto', eye: [0.35, 1.18, -0.36], door: [0.45, 1.02, -1.02], mirrorH: 1.12, mirrorOut: 1.04,
      camDist: 11, camH: 4.8, color: 0xe8ecf0
    },
    wrecker: {
      key: 'wrecker', label: '구난차 (렉카)', L: 5.0, W: 2.19, H: 2.35, wb: 2.94, fo: 0.98, ro: 1.08, wr: 0.42, tw: 0.28, track: 1.74,
      maxSteer: 0.82, steerRate: 1.2, acc: 1.15, brk: 4.2, vmax: 13, drag: 1.15,
      trans: 'manual', eye: [1.52, 1.9, -0.5], door: [1.7, 1.55, -1.24], mirrorH: 2.05, mirrorOut: 1.42,
      camDist: 14, camH: 5.8, color: 0xf0a01e, hitchBack: 1.5 + 1.08 + 0.55, towed: 'towedCar'
    },
    moto: {
      key: 'moto', label: '이륜차', L: 2.05, W: 0.78, H: 1.25, wb: 1.34, fo: 0.36, ro: 0.35, wr: 0.28, tw: 0.13, track: 0,
      maxSteer: 0.92, steerRate: 2.6, acc: 2.3, brk: 5.0, vmax: 14, drag: 1.2,
      trans: 'auto', eye: [-0.05, 1.28, 0], door: [0.2, 1.05, 0], mirrorH: 1.12, mirrorOut: 0.42,
      camDist: 7, camH: 3.2, color: 0xd0322a, ldK: 0.5
    },
    tractor: {
      key: 'tractor', label: '트랙터 + 세미트레일러', L: 5.6, W: 2.30, H: 2.95, wb: 3.30, fo: 1.05, ro: 1.25, wr: 0.48, tw: 0.30, track: 1.86,
      maxSteer: 0.66, steerRate: 1.1, acc: 1.15, brk: 4.2, vmax: 12, drag: 1.15,
      trans: 'manual', eye: [1.5, 2.42, -0.58], door: [1.95, 1.95, -1.34], mirrorH: 2.55, mirrorOut: 1.5,
      camDist: 24, camH: 9.5, color: 0x2e6fc0, trailer: true
    },
    towedCar: { key: 'towedCar', L: 3.95, W: 1.65, H: 1.45, wb: 2.45, fo: 0.82, ro: 0.68, wr: 0.29, tw: 0.2, track: 1.42, color: 0xc9d0d6 },
    trailer: { key: 'trailer', L: 8.8, W: 2.42, H: 2.75, wb: 6.65, fo: 1.2, ro: 0.95, wr: 0.50, tw: 0.3, track: 2.06, kingpin: 1.2, color: 0xe9edf0 }
  };

  const T = (n, name, extra) => Object.assign({ n, name }, extra);

  /* ═════════════ 1) 1종 대형 (버스) — 별표 23 「1. 제1종 대형면허」 가~카 11코스 ═════════════
     v13 배치: 실제 시험장처럼 사이트를 한 바퀴 도는 콤팩트한 순환형.
     출발(남쪽 도로 동진) → 굴절 → 곡선 → 방향전환 → 평행주차 → [우회전 북] 기어변속 →
     [우회전 서] 교차로·횡단보도·철길 → [우회전 남] 경사로 → 종료.
     굴절·곡선의 S자 편차가 그대로 좌표 이동이 되어 전체 부지가 156×140m 안에 들어온다. */
  function courseLarge() {
    const B = RB();
    B.st(14, 7.0); B.mk('m1');                                  // 가. 출발 (도로 폭 7.0 · 2차로 3.0~3.5)
    // 나. 굴절 : 폭 4.7 · 모퉁이 사이 15.0 · 출입구 쪽 6.0 · 모퉁이 반경 1.5 (중심선 R = 1.5+2.35 = 3.85)
    B.st(2, 4.7, 2);
    B.st(6.0, 4.7); B.arc(3.85, -90, 4.7); B.st(15.0, 4.7); B.arc(3.85, 90, 4.7); B.st(6.0, 4.7);
    B.mk('m2');
    B.st(8, 4.7); B.mk('m3');
    // 다. 곡선 : 폭 4.2 · 반경(외측원주) 10.0 · 외측원주 3/8(135°) × 2 S자 (중심선 R = 10-2.1 = 7.9)
    B.st(2, 4.2, 2);
    B.arc(7.9, -135, 4.2); B.arc(7.9, 135, 4.2);
    B.mk('m4');
    B.st(8, 4.2); B.mk('m5');
    // 라. 방향전환 : 폭 5.2 · 차고 길이 8.0 · 출입구 쪽 길이 8.0 · 모퉁이 반경 1.5 · 확인선 간격 1.0
    B.st(2.6, 5.2, 2.6); B.mk('turnS');
    B.st(8.0, 5.2); B.mk('turnOpen');                           // 개구부 8.0 (죽은 끝 차고)
    B.st(8.0, 5.2); B.mk('turnOpenE');
    B.st(5.0, 5.2); B.mk('m6');
    B.st(8, 5.2); B.mk('m7a');
    B.st(6, 7.0, 6); B.mk('m7');
    // 마. 평행주차 : 폭 3.5 · 길이 15.0 · 연석 간격 0.4 이상 · 주차코스 사이 3.0 · 확인선 0.3
    B.st(6, 7.0); B.mk('parS');
    B.st(15.0, 7.0); B.mk('parE');
    B.st(22, 7.0); B.mk('m8');
    // ── 동쪽 도로로 우회전(북) → 기어변속 70m (40m 코스) ──
    B.arc(10, -90, 7.0);
    B.st(14, 7.0); B.mk('gc0');
    B.st(40, 7.0); B.mk('gc1');
    B.st(16, 7.0); B.mk('m9');
    // ── 북쪽 도로로 우회전(서) → 십자형 교차로 → 횡단보도 → 철길건널목 ──
    B.arc(10, -90, 7.0);
    B.st(16, 7.0); B.mk('j0');
    B.st(7.0, 7.0); B.mk('j1');
    B.st(10, 7.0); B.mk('m10');
    B.st(8, 7.0); B.mk('ped0');
    B.st(4.0, 7.0); B.mk('ped1');
    B.st(8, 7.0); B.mk('m11');
    B.st(8, 7.0); B.mk('rail0');
    B.st(6.0, 7.0); B.mk('rail1');
    B.st(8, 7.0); B.mk('m12');
    B.st(16, 7.0);
    // ── 서쪽 도로로 우회전(남) → 경사로 → 종료 ──
    B.arc(10, -90, 7.0);
    B.st(6, 7.0); B.mk('ramp0');
    B.st(13.64, 7.0); B.mk('ramp1');
    B.st(4.0, 7.0); B.mk('ramp2');
    B.st(18.75, 7.0); B.mk('ramp3');
    B.st(10, 7.0); B.mk('m13');
    B.st(16, 7.0); B.mk('m14');
    const R = B.out(); const M = R.marks;
    const finishLine = M.m13 + 8;
    // 방향전환 차고 확인선 : 차고 후미(깊이 8.0)에서 1.0 안쪽
    const turnCheck = 2.6 + 8.0 - 1.0;                            // 9.6
    // 평행주차 확인선 : 바깥 황색선(3.5+3.5)에서 0.3 안쪽
    const parCheck = 3.5 + 3.5 - 0.14 - 0.30;                     // 6.56
    const hlB = EX.SPECS.bus.L / 2;                               // 5.45
    // 자동 시연 조종 스크립트 (v13 실측 치수로 재조정)
    const TURN = { start: 0, v: 1.3,
      rev: [{ d: -1, k: 1.0, len: 7.128 }, { d: -1, k: 0.772, len: 1.555 }, { d: -1, k: -0.241, len: 0.213 }, { d: -1, k: 0.247, len: 0.741 }],
      exit: [{ d: 1, k: 0.94, len: 7.873 }, { d: 1, k: 0.203, len: 6.269 }] };
    TURN.start = M.turnOpen + 9.06;
    const PAR = { start: M.parS + 24.66, v: 1.1,
      rev: [{ d: -1, k: 0.25, len: 12.8 }, { d: -1, k: -0.41, len: 7.44 }],
      exit: [{ d: 1, k: -0.7, len: 6.25 }, { d: 1, k: 0.7, len: 6.8 }] };
    const c = {
      id: 'large', name: '1종 대형', label: '1종 대형 (버스)', specKey: 'bus',
      desc: '버스 10.9×2.5m · 출발→굴절→곡선→방향전환→평행주차→[우회전] 기어변속→교차로→횡단보도→철길건널목→[우회전] 경사로→종료 (별표 23 · 순환형 배치)',
      pass: 80, totalTime: 600, segs: R.segs, len: R.len, marks: M, widths: R.widths,
      badges: [{ k: '굴절', l: '굴절' }, { k: '곡선', l: '곡선' }, { k: '직각', l: '방향전환' }, { k: '평행', l: '평행' }],
      zones: [
        Z(M.turnOpen, M.turnOpenE, 2.6, 2.6 + 8.0, { kind: 'bay', shape: 'rect', label: '방향전환 차고 8.0×8.0', check: { lat: turnCheck }, corner: 1.5 }),
        Z(M.parS, M.parE, 3.5, 3.5 + 3.5, { kind: 'bay', shape: 'parallel', label: '평행주차 15.0×3.5', check: { lat: parCheck }, curb: 3.5 + 3.5 + 0.4 }),
        Z(M.parE + 3.0, M.parE + 18.0, 3.5, 3.5 + 3.5, { kind: 'deco', shape: 'parallel', allow: false, curb: 3.5 + 3.5 + 0.4 })
      ],
      cross: { j0: M.j0, j1: M.j1, line: M.j0 - 4, x0: M.j0 - 2, x1: M.j0, far: [M.j1, M.j1 + 2], cornerR: 6 },
      ped: { line: M.ped0 - 2, x0: M.ped0, x1: M.ped1 },
      rail: { line: M.rail0 - 2, r0: M.rail0, r1: M.rail1 },
      ramp: { s0: M.ramp0, s1: M.ramp1, s2: M.ramp2, s3: M.ramp3, h: 1.5 },
      // v14: 별표 23 노면표시(출발·종료 1m 전)·코스 스텐실 + 도로변 표지(최고/최저 20·서행·경사·주차장·교차로·횡단보도·철길) 위치
      stencils: [
        { t: '출발', s: 3.6, lat: 0, w: 2.8, len: 2.3 },
        { t: '굴절', s: M.m1 + 4.4, lat: 0, w: 2.5, len: 1.5 },
        { t: '곡선', s: M.m3 + 1.5, lat: 0, w: 2.3, len: 1.5 },
        { t: '방향전환', s: M.m4 + 4.4, lat: 0, w: 3.3, len: 1.5 },
        { t: '평행주차', s: M.parS + 7.5, lat: 5.25, w: 3.0, len: 1.5 },
        { t: '기어변속', s: M.gc0 + 2.8, lat: 0, w: 3.2, len: 1.6 },
        { t: '교차로', s: M.j0 - 9.6, lat: 0, w: 2.7, len: 1.5 },
        { t: '정지', s: M.j0 - 6.3, lat: 0, w: 2.0, len: 1.2 },
        { t: '횡단보도', s: M.ped0 - 6.4, lat: 0, w: 3.1, len: 1.5 },
        { t: '정지', s: M.ped0 - 4.0, lat: 0, w: 2.0, len: 1.2 },
        { t: '철길건널목', s: M.rail0 - 8.0, lat: 0, w: 3.6, len: 1.5 },
        { t: '정지', s: M.rail0 - 4.0, lat: 0, w: 2.0, len: 1.2 },
        { t: '경사로', s: M.ramp0 - 3.5, lat: 0, w: 2.5, len: 1.5 },
        { t: '종료', s: finishLine - 2.7, lat: 0, w: 2.8, len: 2.2 }
      ],
      signs: [
        { k: 'limit20', s: 6.5, side: 1 },
        { k: 'min20', s: M.gc0 - 10, side: 1 },
        { k: 'limit20', s: M.gc1 + 10, side: 1 },
        { k: 'slow', s: finishLine - 7, side: 1 },
        { k: 'slopeUp', s: M.ramp0 - 4.2, side: 1 },
        { k: 'slopeDown', s: M.ramp0 - 2.7, side: 1 },
        { k: 'parking', s: M.parS - 1.2, side: 1 },
        { k: 'crossroad', s: M.j0 - 8.0, side: 1 },
        { k: 'crosswalk', s: M.j0 - 6.0, side: 1 },
        { k: 'crosswalk', s: M.ped0 - 6.2, side: 1 },
        { k: 'pause', s: M.ped0 - 4.8, side: 1 },
        { k: 'rail', s: M.rail0 - 8.0, side: 1 },
        { k: 'pause', s: M.rail0 - 6.4, side: 1 }
      ],
      finishLine, centerLine: true,
      steps: [
        T(1, '출발 코스', { s0: 0, s1: M.m1, tl: 0, pen: 5, rule: { startWithin: 20 }, text: '출발선(50cm 백색선)을 지나 차로 중앙으로 진입합니다. 출발 2~10m 앞 최고속도제한표지에 주의하세요.' }),
        T(2, '굴절 코스', { badge: '굴절', s0: M.m1, s1: M.m2, tl: 120, pen: 5, text: '폭 4.7m·모퉁이 사이 15.0m·출입구 쪽 6.0m·모퉁이 반경 1.5m 굴절 코스입니다. 전진으로 진입해 검지선 접촉 없이 통과하세요. (지정시간 2분)' }),
        T(3, '곡선 코스', { badge: '곡선', s0: M.m2, s1: M.m4, tl: 120, pen: 5, text: '폭 4.2m·외측원주 반경 10.0m·3/8(135°) 원호가 이어지는 S자 곡선입니다. 앞바퀴를 검지선 안쪽에 맞춰 천천히 통과하세요. (지정시간 2분)' }),
        T(4, '방향전환 코스', { badge: '직각', s0: M.m4, s1: M.m7, tl: 120, pen: 5, completeOnStop: true, rule: { stops: [{ centerFrom: M.turnOpen, centerTo: M.turnOpenE, rearLatFrom: turnCheck - 0.3, rearLatTo: turnCheck + 0.3, hold: 0.8, label: '방향전환 차고 확인선 접촉' }] }, text: '폭 5.2m·차고 길이 8.0m·출입구 쪽 길이 8.0m·모퉁이 반경 1.5m T자 코스입니다. 전진 진입 후 후진으로 차고 확인선(후미 1m 안쪽)에 뒷바퀴를 접촉시키고 전진으로 되돌아 나옵니다. (지정시간 2분)' }),
        T(5, '평행주차 코스', { badge: '평행', s0: M.m7, s1: M.m8, tl: 120, pen: 5, claim: 10, completeOnStop: true, rule: { stops: [{ centerFrom: M.parS + 1.0, centerTo: M.parE - 1.0, latFrom: parCheck - 1.02 - 0.22, latTo: parCheck - 1.02 + 0.22, hold: 0.8, label: '평행주차 확인선 접촉' }] }, text: '폭 3.5m·길이 15.0m 평행주차 구획입니다. 후진으로 진입해 바깥 황색선 0.3m 안쪽 확인선에 바퀴를 접촉시킨 뒤 전진으로 빠져나옵니다. (확인선 미접촉·전진 진입 −10, 지정시간 2분)' }),
        T(6, '기어변속 코스', { s0: M.m8, s1: M.m9, tl: 0, pen: 5, rule: { minSpeed: 20 }, text: '70m 직선 구간에 설치된 40m 기어변속 코스입니다. 시속 20km 이상을 유지하며 2단→3단으로 변속한 뒤 3단→2단으로 변속해 통과합니다.' }),
        T(7, '십자형 교차로', { s0: M.m9, s1: M.m10, tl: 0, pen: 5, claim: 5, rule: { sudden: { triggerS: M.j0 - 12.0, within: 2.0, hold: 1.6, label: '돌발 급정지' }, stops: [{ frontFrom: M.j0 - 4.9, frontTo: M.j0 - 3.8, hold: 0.8, label: '횡단보도 정지선 정지' }] }, text: '모퉁이 반경 6m의 십자형 교차로입니다. 횡단보도(2m) 2m 전 정지선(30cm) 1m 이내에 앞범퍼를 맞춰 정지하고, 돌발등이 켜지면 2초 이내 급정지 후 비상점멸등을 켜고 대기합니다.' }),
        T(8, '횡단보도 코스', { s0: M.m10, s1: M.m11, tl: 0, pen: 5, claim: 5, rule: { stops: [{ frontFrom: M.ped0 - 2.9, frontTo: M.ped0 - 1.8, hold: 0.8, label: '횡단보도 정지선 정지' }] }, text: '너비 4m 횡단보도 2m 전 정지선(30cm) 1m 이내에 정지한 뒤 좌우를 살피고 통과합니다.' }),
        T(9, '철길건널목 코스', { s0: M.m11, s1: M.m12, tl: 0, pen: 5, claim: 5, rule: { stops: [{ frontFrom: M.rail0 - 2.9, frontTo: M.rail0 - 1.8, hold: 0.8, label: '철길건널목 정지' }] }, text: '철길건널목 2m 전 정지선(30cm)에 일시정지해 좌우를 확인한 뒤 통과합니다.' }),
        T(10, '경사로 코스', { s0: M.m12, s1: M.m13, tl: 0, pen: 5, claim: 10, rule: { stops: [{ frontFrom: M.ramp0 + 1.0, frontTo: M.ramp1 - 1.0, hold: 1.2, label: '경사로 정지구간 정지' }] }, text: '높이 1.5m·오르막 11%·정상 4m·내리막 8% 경사로입니다. 경사구획선 사이 정지구간(오르막 1m 지점~상부곡선 1m 전)에 앞범퍼를 맞춰 3초 이상 정지한 뒤 50cm 이상 밀리지 않고 출발하세요.' }),
        T(11, '종료 코스', { s0: M.m13, s1: M.m14, tl: 0, pen: 5, claim: 5, completeOnStop: true, rule: { stops: [{ centerFrom: finishLine - 3.2, centerTo: finishLine + 3.2, hold: 0.8, label: '종료선 정지' }] }, text: '종료선(50cm 백색선) 5~10m 전 서행표지에 따라 감속해 도로 우측에 붙여 정지하고 시험을 마칩니다.' })
      ],
      plan: [
        { step: 0, to: M.m1, vmax: 6.5, wait: 1.0 },
        { step: 1, to: M.m2, vmax: 5.5, wait: 0.4 },                               // 굴절
        { step: 2, to: M.m4, vmax: 5.5, wait: 0.4 },                               // 곡선
        { step: 3, to: TURN.start, vmax: 5.2, wait: 0.8 },
        { step: 3, script: TURN.rev.map(o => Object.assign({ v: TURN.v }, o)), wait: 1.6 },
        { step: 3, script: TURN.exit.map(o => Object.assign({ v: TURN.v }, o)), wait: 0.4 },
        { step: 3, to: M.m7, vmax: 5.2, wait: 0.4 },
        { step: 4, to: PAR.start, vmax: 5.2, wait: 0.8 },
        { step: 4, script: PAR.rev.map(o => Object.assign({ v: PAR.v }, o)), wait: 1.6 },
        { step: 4, script: PAR.exit.map(o => Object.assign({ v: PAR.v }, o)), wait: 0.4 },
        { step: 4, to: M.m8, vmax: 5.2, wait: 0.4 },
        { step: 5, to: M.m9, vmax: 10.5, roll: true },                             // 기어변속 40m · 20km/h 이상
        { step: 6, to: M.j0 - 12.0 + 3.2 - hlB, vmax: 9, wait: 2.2 },              // 돌발 급정지 (트리거 전방 3.2m)
        { step: 6, to: (M.j0 - 4) - 0.3 - hlB, vmax: 7.5, wait: 1.4 },             // 교차로 정지선 (앞범퍼 j0-4.3)
        { step: 6, to: M.m10, vmax: 8, wait: 0.3 },
        { step: 7, to: (M.ped0 - 2) - 0.3 - hlB, vmax: 8, wait: 1.4 },             // 횡단보도 정지선 (앞범퍼 ped0-2.3)
        { step: 7, to: M.m11, vmax: 8, wait: 0.3 },
        { step: 8, to: (M.rail0 - 2) - 0.3 - hlB, vmax: 8, wait: 1.4 },            // 철길 정지선 (앞범퍼 rail0-2.3)
        { step: 8, to: M.m12, vmax: 7.5, wait: 0.3 },
        { step: 9, to: (M.ramp0 + 1.0) + 4.5 - hlB, vmax: 7, wait: 2.2 },          // 경사로 정지구간
        { step: 9, to: M.m13, vmax: 7.5, wait: 0.3 },
        { step: 10, to: finishLine, vmax: 7, wait: 2.0 }
      ]
    };
    return c;
  }

  /* ═════════════ 2·3) 1종 보통(트럭) / 2종 보통 오토(승용) — 별표 23 「1의2」 ═════════════
     v13 배치: 남쪽 도로(출발·경사로) → 우회전 북(신호교차로) → 우회전 서(직각주차·돌발) →
     우회전 남(가속·종료)으로 꺾이며 순환하는 C자형 콤팩트 시험장. */
  function courseCommon(id, name, label, specKey, pass) {
    const B = RB();
    B.st(14, 7.0); B.mk('m1');                                    // 가. 출발
    // 나. 경사로 : 높이 1.0 · 오르막 10%(10m) · 정상 4.0 · 내리막 8%(12.5m)
    B.st(6, 7.0); B.mk('ramp0');
    B.st(10.0, 7.0); B.mk('ramp1');
    B.st(4.0, 7.0); B.mk('ramp2');
    B.st(12.5, 7.0); B.mk('ramp3');
    B.st(8, 7.0); B.mk('m2');
    // ── 우회전(북) → 마. 신호교차로 : 모퉁이 반경 4 · 횡단보도 2m · 정지선 30cm(2m 전)
    B.arc(9, -90, 7.0);
    B.st(12, 7.0); B.mk('j0');
    B.st(7.0, 7.0); B.mk('j1');
    // ── 우회전(서) → 라. 직각주차 : 도로 폭 3.5 · 차고 폭 3.0 · 차고 길이 4.8 · 출입구 쪽 4.8 · 모퉁이 1.0 · 확인선 1.0
    B.arc(9, -90, 7.0);
    B.st(6, 7.0); B.mk('m3');
    B.st(2, 3.5, 2); B.mk('raS');
    B.st(4.8, 3.5); B.mk('raOpen');
    B.st(3.0, 3.5); B.mk('raOpenE');
    B.st(3.0, 3.5); B.mk('raEnd');
    B.st(2, 7.0, 2); B.mk('m4');
    // 돌발상황 (직선 도로)
    B.st(8, 7.0); B.mk('sud0');
    B.st(24, 7.0); B.mk('m5');
    // ── 우회전(남) → 다. 가속코스 : 직선 40m · 20km/h 이상
    B.st(10, 7.0);
    B.arc(9, -90, 7.0);
    B.st(10, 7.0); B.mk('acc0');
    B.st(40, 7.0); B.mk('acc1');
    B.st(10, 7.0); B.mk('m6');
    // 바. 종료
    B.st(24, 7.0); B.mk('m7');
    const R = B.out(); const M = R.marks;
    const finishLine = M.m6 + 13;
    const raCheck = 1.75 + 4.8 - 1.0;                             // 5.55
    const SP = EX.SPECS[specKey], hl = SP.L / 2;
    // 직각주차(차고 폭 3.0 · 깊이 4.8 · 모퉁이 1.0 · 확인선 1.0) 자동 시연 조종 스크립트
    // 국소 기하(폭 3.5→3.0 개구부→3.5, 깊이 4.8)는 v12와 동일하므로 시작점만 raOpen 기준으로 이동
    const RA = specKey === 'truck'
      ? { start: M.raOpen + 6.56, v: 1.5,
          rev: [{ d: -1, k: 0.548, len: 1.479 }, { d: -1, k: 0.175, len: 2.995 }, { d: 1, k: -0.349, len: 1.2 }, { d: -1, k: 0.934, len: 4.414 }],
          exit: [{ d: 1, k: 0.927, len: 4.074 }, { d: 1, k: 0.718, len: 2.061 }] }
      : { start: M.raOpen + 6.01, v: 1.6,
          rev: [{ d: -1, k: 0.567, len: 2.043 }, { d: -1, k: 0.943, len: 2.388 }, { d: 1, k: -0.266, len: 0.4 }, { d: -1, k: 0.923, len: 2.578 }],
          exit: [{ d: 1, k: 0.848, len: 7.6 }, { d: 1, k: -0.088, len: 6.151 }] };
    const c = {
      id, name, label, specKey,
      desc: (specKey === 'truck' ? '수동 1t 트럭 5.18×1.74m' : '오토 승용차 4.64×1.80m') + ' · 출발→경사로→[우회전] 신호교차로→직각주차→돌발→[우회전] 가속→종료 (별표 23 · 순환형 배치)',
      pass, totalTime: 300, segs: R.segs, len: R.len, marks: M, widths: R.widths,
      badges: [{ k: '경사로', l: '경사로' }, { k: '교차로', l: '교차로' }, { k: '직각', l: '직각' }, { k: '돌발', l: '돌발' }],
      zones: [Z(M.raOpen, M.raOpenE, 1.75, 1.75 + 4.8, { kind: 'bay', shape: 'rect', label: '직각주차 차고 3.0×4.8', check: { lat: raCheck }, corner: 1.0 })],
      cross: { j0: M.j0, j1: M.j1, line: M.j0 - 4, x0: M.j0 - 2, x1: M.j0, far: [M.j1, M.j1 + 2], cornerR: 4 },
      ramp: { s0: M.ramp0, s1: M.ramp1, s2: M.ramp2, s3: M.ramp3, h: 1.0 },
      stencils: [
        { t: '출발', s: 3.6, lat: 0, w: 2.8, len: 2.3 },
        { t: '경사로', s: M.ramp0 - 3.4, lat: 0, w: 2.4, len: 1.4 },
        { t: '교차로', s: M.j0 - 9.2, lat: 0, w: 2.6, len: 1.5 },
        { t: '정지', s: M.j0 - 6.2, lat: 0, w: 2.0, len: 1.2 },
        { t: '직각주차', s: M.raOpen + 1.5, lat: 1.75 + 2.45, w: 2.3, len: 1.4 },
        { t: '돌발', s: M.sud0 - 3.2, lat: 0, w: 2.2, len: 1.5 },
        { t: '가속', s: M.acc0 + 3.0, lat: 0, w: 2.2, len: 1.5 },
        { t: '종료', s: finishLine - 2.7, lat: 0, w: 2.8, len: 2.2 }
      ],
      signs: [
        { k: 'limit20', s: 6.5, side: 1 },
        { k: 'slopeUp', s: M.ramp0 - 4.0, side: 1 },
        { k: 'slopeDown', s: M.ramp0 - 2.6, side: 1 },
        { k: 'parking', s: M.raS - 1.4, side: 1 },
        { k: 'crossroad', s: M.j0 - 7.8, side: 1 },
        { k: 'crosswalk', s: M.j0 - 5.9, side: 1 },
        { k: 'min20', s: M.acc0 - 10, side: 1 },
        { k: 'limit20', s: M.acc1 + 10, side: 1 },
        { k: 'slow', s: finishLine - 7, side: 1 }
      ],
      finishLine, centerLine: true,
      steps: [
        T(1, '출발 코스', { s0: 0, s1: M.m1, tl: 0, pen: 5, rule: { startWithin: 20 }, text: '안전띠를 매고 좌측 방향지시등을 켜고 20초 이내에 출발해 차로 중앙으로 진입한 뒤 방향지시등을 끄세요.' }),
        T(2, '경사로 코스', { badge: '경사로', s0: M.m1, s1: M.m2, tl: 0, pen: 5, claim: 10, rule: { stops: [{ frontFrom: M.ramp0 + 1.0, frontTo: M.ramp1 - 1.0, hold: 1.2, label: '경사로 정지구간 정지' }] }, text: '높이 1.0m·오르막 10%·정상 4.0m·내리막 8% 경사구간입니다. 오르막 시작 1m ~ 상부곡선 1m 전 정지구간에 앞범퍼를 맞춰 3초 이상 정지한 뒤 50cm 이상 밀리지 않고 출발하세요.' }),
        T(3, '신호교차로', { badge: '교차로', s0: M.m2, s1: M.m3, tl: 0, pen: 5, claim: 5, rule: { stops: [{ frontFrom: M.j0 - 4.9, frontTo: M.j0 - 3.8, hold: 0.8, label: '횡단보도 정지선 정지' }] }, text: '모퉁이 반경 4m 신호교차로입니다. 횡단보도(2m) 2m 전 정지선(30cm) 1m 이내에 정지한 뒤 신호에 따라 통과합니다.' }),
        T(4, '직각주차 코스', { badge: '직각', s0: M.m3, s1: M.m4, tl: 120, pen: 10, claim: 10, completeOnStop: true, rule: { stops: [{ rearSFrom: M.raOpen - 0.4, rearSTo: M.raOpenE + 0.4, rearLatFrom: raCheck - 0.28, rearLatTo: raCheck + 0.28, hold: 0.8, label: '직각주차 확인선 접촉' }] }, text: '폭 3.5m 도로 오른쪽, 차고 폭 3.0m·길이 4.8m·모퉁이 반경 1.0m 직각주차 코스입니다. 후진으로 진입해 차고 후미 1m 안쪽 확인선에 뒷바퀴를 접촉시키고 주차브레이크를 조작한 뒤 전진으로 빠져나옵니다. (지정시간 2분)' }),
        T(5, '돌발상황', { badge: '돌발', s0: M.m4, s1: M.m5, tl: 0, pen: 5, claim: 10, rule: { sudden: { triggerS: M.sud0, within: 2.0, hold: 1.6, label: '돌발 급정지' } }, text: '돌발등이 켜지면 2초 이내에 급정지하고 3초 이내에 비상점멸등을 켜고 대기한 뒤 출발합니다.' }),
        T(6, '가속 코스', { s0: M.m5, s1: M.m6, tl: 0, pen: 5, rule: { minSpeed: 20 }, text: '길이 40m 가속코스입니다. 시작 지점 통과 후 시속 20km 이상을 유지하고 2·3단으로 변속한 뒤 종료 전 감속합니다.' }),
        T(7, '종료 코스', { s0: M.m6, s1: M.m7, tl: 0, pen: 5, claim: 5, completeOnStop: true, rule: { stops: [{ centerFrom: finishLine - 3.2, centerTo: finishLine + 3.2, hold: 0.8, label: '종료선 정지' }] }, text: '종료선 5~10m 전 서행표지에 따라 감속해 우측 방향지시등을 켜고 도로 우측에 붙여 정지합니다.' })
      ],
      plan: [
        { step: 0, to: M.m1, vmax: 6.5, wait: 1.0 },
        { step: 1, to: M.ramp0 + 1.0 + 4.5 - hl, vmax: 6, wait: 2.0 },   // 경사로 정지구간 (앞범퍼 = ramp0+5.5)
        { step: 1, to: M.m2, vmax: 7, wait: 0.4 },
        { step: 2, to: (M.j0 - 4) - 0.3 - hl, vmax: 6, wait: 1.4 },      // 교차로 정지선 (앞범퍼 j0-4.3)
        { step: 2, to: M.m3, vmax: 7, wait: 0.3 },
        { step: 3, to: RA.start, vmax: 5.2, wait: 0.8 },                 // 직각주차 진입 전 정지
        { step: 3, script: RA.rev.map(o => Object.assign({ v: RA.v }, o)), wait: 1.6 },
        { step: 3, script: RA.exit.map(o => Object.assign({ v: RA.v }, o)), wait: 0.4 },
        { step: 3, to: M.m4, vmax: 6, wait: 0.4 },
        { step: 4, to: M.sud0 + 4.0 - hl, vmax: 4.8, wait: 2.2 },        // 돌발상황 정지
        { step: 4, to: M.m5, vmax: 6.5, wait: 0.3 },
        { step: 5, to: M.m6, vmax: 11.5, roll: true },
        { step: 6, to: finishLine, vmax: 7, wait: 2.0 }
      ]
    };
    return c;
  }

  /* ═════════════ 4) 특수 구난차 (별표 23 「3. 특수면허 구난차」 B형: 6.43×2.19×3.79 이상) ═════════════ */
  function courseWrecker() {
    const B = RB();
    B.st(16, 4.4); B.mk('m1');                                    // 가. 연결·출발
    // 나. 굴절 B형 : 폭 4.3 · 모퉁이 사이 15.0 · 출입구 쪽 6.0 · 모퉁이 반경 1.5 (중심선 R = 1.5+2.15 = 3.65)
    B.st(1.5, 4.3, 1.5);
    B.st(6.0, 4.3); B.arc(3.65, 90, 4.3); B.st(15.0, 4.3); B.arc(3.65, -90, 4.3); B.st(6.0, 4.3);
    B.mk('m2');
    B.st(6, 4.3); B.mk('m3');
    // 다. 곡선 B형 : 폭 3.8 · 반경 10.0 · 외측원주 3/8(135°) × 2 (중심선 R = 10-1.9 = 8.1)
    B.st(1.5, 3.8, 1.5);
    B.arc(8.1, -135, 3.8); B.arc(8.1, 135, 3.8);
    B.mk('m4');
    // 피견인차 분리 구역
    B.st(10, 3.8); B.mk('detachS');
    B.st(6, 3.8); B.mk('detachE');
    B.st(3, 4.4, 3); B.mk('m5');
    // 라. 방향전환 B형 : 폭 4.4 · 차고 길이 8.0 · 출입구 쪽 8.0 · 모퉁이 반경 1.5 · 확인선 간격 1.0
    B.st(8.0, 4.4); B.mk('turnA');
    B.st(8.0, 4.4); B.mk('turnOpen');
    B.st(8.0, 4.4); B.mk('turnOpenE');
    B.st(5.0, 4.4); B.mk('m6');
    B.st(8, 4.4); B.mk('m7');
    const R = B.out(); const M = R.marks;
    const finishLine = M.m7 - 2.0;
    const turnCheck = 2.2 + 8.0 - 1.0;                            // 9.2
    // 자동 시연 스크립트 (B형 방향전환 : 개구부 8.0 · 깊이 8.0 · 확인선 1.0) — v13 실측 재조정
    const WR = { start: 0, v: 1.2,
      rev: [{ d: -1, k: 0.71, len: 8.476 }, { d: -1, k: 0.751, len: 3.192 }, { d: -1, k: -0.128, len: 0.072 }, { d: -1, k: 0.512, len: 1.061 }],
      exit: [{ d: 1, k: 0.775, len: 8.38 }, { d: 1, k: 0.453, len: 5.525 }] };
    WR.start = M.turnOpen + 5.97;
    const c = {
      id: 'wrecker', name: '특수 구난차', label: '특수 구난차 (렉카 B형)', specKey: 'wrecker',
      desc: '렉카 5.0×2.19m + 피견인차 3.95m · 연결→굴절(4.3)→곡선(3.8)→분리→방향전환(4.4)→종료 (별표 23 B형)',
      pass: 90, totalTime: 1140, segs: R.segs, len: R.len, marks: M, widths: R.widths,
      badges: [{ k: '굴절', l: '굴절' }, { k: '곡선', l: '곡선' }, { k: '분리', l: '분리' }, { k: '직각', l: '방향전환' }],
      zones: [Z(M.turnOpen, M.turnOpenE, 2.2, 2.2 + 8.0, { kind: 'bay', shape: 'rect', label: '방향전환 차고 4.4×8.0', check: { lat: turnCheck }, corner: 1.5 })],
      stencils: [
        { t: '출발', s: 3.6, lat: 0, w: 2.4, len: 2.0 },
        { t: '굴절', s: M.m1 + 3.4, lat: 0, w: 2.0, len: 1.3 },
        { t: '곡선', s: M.m3 - 2.6, lat: 0, w: 1.8, len: 1.3 },
        { t: '분리', s: M.detachS + 1.5, lat: 0, w: 1.8, len: 1.3 },
        { t: '방향전환', s: M.turnOpen + 4.0, lat: 2.2 + 4.2, w: 2.6, len: 1.4 },
        { t: '종료', s: finishLine - 2.7, lat: 0, w: 2.2, len: 2.0 }
      ],
      signs: [
        { k: 'limit20', s: 6.5, side: 1 },
        { k: 'slow', s: finishLine - 7, side: 1 }
      ],
      finishLine,
      steps: [
        T(1, '연결·출발', { s0: 0, s1: M.m1, tl: 0, pen: 5, rule: { startWithin: 30 }, text: '견인차에 피견인차를 5분 이내에 연결하고 출발합니다. 굴절 코스까지 천천히 직진하세요.' }),
        T(2, '굴절 코스', { badge: '굴절', s0: M.m1, s1: M.m2, tl: 180, pen: 10, text: 'B형 폭 4.3m·모퉁이 사이 15.0m·출입구 쪽 6.0m·모퉁이 반경 1.5m 굴절 코스입니다. 피견인차가 안쪽 검지선을 밟지 않도록 크게 돌아 통과합니다. (지정시간 3분)' }),
        T(3, '곡선 코스', { badge: '곡선', s0: M.m2, s1: M.m4, tl: 180, pen: 10, text: 'B형 폭 3.8m·외측원주 반경 10.0m·3/8(135°) S자 곡선입니다. 견인 중에는 피견인차 궤적을 확인하며 천천히 통과합니다. (지정시간 3분)' }),
        T(4, '피견인차 분리', { badge: '분리', s0: M.m4, s1: M.m5, tl: 0, pen: 10, claim: 10, completeOnStop: true, detach: true, rule: { stops: [{ centerFrom: M.detachS + 1.0, centerTo: M.detachE - 1.0, hold: 0.8, label: '분리 구역 정지' }] }, text: '분리 구역에 정지한 뒤 피견인차를 5분 이내에 분리하고 다시 출발합니다.' }),
        T(5, '방향전환 코스', { badge: '직각', s0: M.m5, s1: M.m6, tl: 180, pen: 10, claim: 10, completeOnStop: true, rule: { stops: [{ centerFrom: M.turnOpen, centerTo: M.turnOpenE, rearLatFrom: turnCheck - 0.3, rearLatTo: turnCheck + 0.3, hold: 0.8, label: '방향전환 차고 확인선 접촉' }] }, text: 'B형 폭 4.4m·차고 길이 8.0m·출입구 쪽 8.0m·모퉁이 반경 1.5m T자 코스입니다. 후진으로 차고 확인선(후미 1m 안쪽)에 뒷바퀴를 접촉시킨 뒤 전진으로 되돌아 나옵니다. (지정시간 3분)' }),
        T(6, '종료 코스', { s0: M.m6, s1: M.m7, tl: 0, pen: 5, claim: 5, completeOnStop: true, rule: { stops: [{ centerFrom: finishLine - 3.2, centerTo: finishLine + 3.2, hold: 0.8, label: '종료선 정지' }] }, text: '종료선에 정지하고 시험을 마칩니다.' })
      ],
      plan: [
        { step: 0, to: M.m1, vmax: 6, wait: 0.5 },
        { step: 1, to: M.m2, vmax: 5.2, wait: 0.3 },
        { step: 2, to: M.m4, vmax: 5.2, wait: 0.3 },
        { step: 3, to: M.detachS + 3.5, vmax: 5, wait: 2.0 },               // 분리 구역 정지
        { step: 3, to: M.m5, vmax: 5, wait: 0.3 },
        { step: 4, to: WR.start, vmax: 4.5, wait: 0.8 },
        { step: 4, script: WR.rev.map(o => Object.assign({ v: WR.v }, o)), wait: 1.6 },
        { step: 4, script: WR.exit.map(o => Object.assign({ v: WR.v }, o)), wait: 0.4 },
        { step: 4, to: M.m6, vmax: 4.5, wait: 0.3 },
        { step: 5, to: finishLine, vmax: 5.5, wait: 1.5 }
      ]
    };
    return c;
  }

  /* ═════════════ 5) 2종 소형 (별표 23 「2. 제2종 소형면허」 가~라 각 코스 분리 실시) ═════════════ */
  function courseMoto() {
    const B = RB();
    B.st(10, 2.2); B.mk('m1');                                    // 출발
    // 가. 굴절 : 폭 1.0 · 모퉁이 사이 10.0 · 출입구 쪽 3.0 · 모퉁이 반경 1.0 (중심선 R = 1.5)
    B.st(2.0, 1.0, 2.0);
    B.st(3.0, 1.0); B.mk('bend0');
    B.arc(1.5, 90, 1.0); B.st(10.0, 1.0); B.arc(1.5, -90, 1.0); B.st(3.0, 1.0);
    B.mk('m2');
    B.st(5, 2.0, 2); B.mk('m3a');
    B.st(2, 2.0); B.mk('m3');
    // 나. 곡선 : 폭 1.0 · 진입구·출구 반경 6.0 · 외측원주 3/8(135°) × 2 (중심선 R = 6-0.5 = 5.5)
    B.st(1.5, 1.0, 1.5); B.mk('curve0');
    B.arc(5.5, -135, 1.0); B.arc(5.5, 135, 1.0);
    B.mk('m4');
    B.st(5, 2.0, 3); B.mk('m4a');
    B.st(2, 2.0); B.mk('m5');
    // 다. 좁은길 : 폭 0.4 · 높이 0.05 · 길이 15.0 · 경사부 0.4 (콘크리트 구조물)
    B.st(1.5, 0.4, 1.5);
    B.st(0.4, 0.4); B.mk('nar0');
    B.st(14.2, 0.4); B.mk('nar1');
    B.st(0.4, 0.4); B.mk('nar2');
    B.st(1.5, 2.0, 1.5); B.mk('m6');
    B.st(2, 2.0); B.mk('m7');
    // 라. 연속진로전환 : 폭 3.0 · 교통콘 5개(중심선, 4.5m 간격) · 길이 27.0
    B.st(3, 3.0, 2); B.mk('sl0');
    B.st(27.0, 3.0); B.mk('sl1');
    B.st(5, 3.0, 2); B.mk('m8');
    B.st(14, 2.2, 2); B.mk('m9');
    const R = B.out(); const M = R.marks;
    const finishLine = M.m9 - 7;
    const coneS = []; for (let k = 0; k < 5; k++) coneS.push(M.sl0 + 1.5 + k * 4.5);  // 별표 23 ㄴ=1.5, ㄷ=4.5, 5개소
    const c = {
      id: 'moto', name: '2종 소형', label: '2종 소형 (이륜)', specKey: 'moto',
      desc: '이륜 2.05×0.78m · 굴절(폭1.0)→곡선(폭1.0·R6·3/8)→좁은길(폭0.4·15m)→연속진로전환(폭3.0·콘5개) 각 코스 분리 (별표 23)',
      pass: 90, totalTime: 600, segs: R.segs, len: R.len, marks: M, widths: R.widths,
      badges: [{ k: '굴절', l: '굴절' }, { k: '곡선', l: '곡선' }, { k: '좁은길', l: '좁은길' }, { k: '진로', l: '진로전환' }],
      zones: [],
      cones: coneS.map(s => ({ s, lat: 0 })),
      narrow: { s0: M.nar0, s1: M.nar0 + 0.4, s2: M.nar1 - 0.4, s3: M.nar1, h: 0.05 },
      // 연속진로전환(별표 23): 첫 콘은 시작점에서 1.5m(ㄴ), 콘 5개 4.5m 간격 → 1.5·6.0·10.5·15.0·19.5m
      // 양 끝 10cm 황색 실선 · 권장 경로는 콘 5개를 번갈아 피하는 사인 곡선
      guideLatFn: (sv) => {
        const s0 = M.sl0, s1 = M.sl1, A = 0.80;
        if (sv <= s0 + 0.1 || sv >= s1 - 0.1) return 0;
        const env = Math.min(1, (sv - s0) / 1.25, (s1 - sv) / 1.25);
        return A * Math.cos(Math.PI * (sv - (s0 + 1.5)) / 4.5) * U.smooth(env);
      },
      stencils: [
        { t: '출발', s: 3.4, lat: 0, w: 1.6, len: 1.4 },
        { t: '굴절', s: M.m1 - 1.6, lat: 0, w: 0.9, len: 0.9 },
        { t: '곡선', s: M.m2 + 2.6, lat: 0, w: 0.9, len: 0.9 },
        { t: '좁은길', s: M.m4 + 2.2, lat: 0, w: 0.9, len: 0.9 },
        { t: '진로전환', s: M.m7 + 1.0, lat: 0, w: 1.8, len: 1.0 },
        { t: '종료', s: finishLine - 2.5, lat: 0, w: 1.6, len: 1.4 }
      ],
      signs: [],
      finishLine,
      steps: [
        T(1, '출발 코스', { s0: 0, s1: M.m1, tl: 0, pen: 10, rule: { startWithin: 30 }, text: '안전모를 쓰고 출발합니다. 굴절 코스까지 직진하세요.' }),
        T(2, '굴절 코스', { badge: '굴절', s0: M.m1, s1: M.m2, tl: 120, pen: 10, text: '폭 1.0m·모퉁이 사이 10.0m·출입구 쪽 3.0m·모퉁이 반경 1.0m 굴절 코스입니다. 전진으로 진입해 검지선 접촉·발이 땅에 닿지 않게 통과하세요. (지정시간 2분)' }),
        T(3, '곡선 코스', { badge: '곡선', s0: M.m2, s1: M.m4, tl: 120, pen: 10, text: '폭 1.0m·반경 6.0m·외측원주 3/8(135°) S자 곡선 코스입니다. 검지선 접촉·발이 땅에 닿지 않게 통과하세요. (지정시간 2분)' }),
        T(4, '좁은길 코스', { badge: '좁은길', s0: M.m4, s1: M.m6, tl: 120, pen: 10, text: '폭 0.4m·길이 15.0m·높이 0.05m 좁은길(콘크리트 구조물, 양 끝 경사부 0.4m)입니다. 차체를 일직선으로 유지하며 통과하세요. (지정시간 2분)' }),
        T(5, '연속진로전환', { badge: '진로', s0: M.m6, s1: M.m8, tl: 120, pen: 10, text: '폭 3.0m·길이 27.0m 구간 중심선에 교통콘 5개(4.5m 간격)가 설치되어 있습니다. 화살표 방향으로 진로를 변경하며 검지선·교통콘 접촉 없이 통과하세요. (지정시간 2분)' }),
        T(6, '종료 코스', { s0: M.m8, s1: M.m9, tl: 0, pen: 10, claim: 10, completeOnStop: true, rule: { stops: [{ centerFrom: finishLine - 3.0, centerTo: finishLine + 3.0, hold: 0.8, label: '종료선 정지' }] }, text: '종료선에 정지하고 시험을 마칩니다.' })
      ],
      plan: [
        { step: 0, to: M.m1, vmax: 4.5, wait: 0.6 },
        { step: 1, to: M.m2, vmax: 3.0, wait: 0.3 },                // 굴절 (폭 1.0 · 모퉁이 반경 1.0)
        { step: 2, to: M.m4, vmax: 4.0, wait: 0.3 },                // 곡선
        { step: 3, to: M.m6, vmax: 2.8, wait: 0.3 },                // 좁은길 (폭 0.4 · 15m)
        { step: 4, to: M.m8, vmax: 4.2, wait: 0.3 },                // 연속진로전환 (콘 5개)
        { step: 5, to: finishLine, vmax: 3.5, wait: 1.5 }
      ]
    };
    return c;
  }

  /* ═════════════ 6) 1종 대형견인 (별표 23 「3. 특수면허 대형견인차면허」) ═════════════
     폭 10 · 높이 25 · 여유 폭 12 · 차고의 길이 9.7 · 차고 폭 3.6 · 입구 쪽의 길이 17.4 · 전·후진 차로 길이 46 · 확인선 간격 1.0 */
  function courseBigT() {
    const B = RB();
    B.st(46, 10.0); B.mk('m1');
    const R = B.out(); const M = R.marks;
    const A = 45.0;                                               // A 확인선 (차로 끝 1m 안쪽)
    const garS1 = 17.4;                                           // 출발점에서 차고 입구(아래변)까지 = 입구 쪽 길이 17.4
    const garS0 = garS1 + 3.6;                                    // 21.0 = 차고 폭 3.6
    const apronS0 = garS0;                                        // 21.0 = 높이 25 (여유 폭 12는 차고 위쪽 25m)
    const garDepth = 9.7, apronW = 12;
    const Bline = -(5 + garDepth - 1.0);                          // -13.7 (차고 후미 1m 안쪽)
    const c = {
      id: 'bigT', name: '1종 대형견인', label: '1종 대형견인 (트랙터+세미트레일러)', specKey: 'tractor',
      desc: '트랙터 5.6m + 세미트레일러 8.8m · 전·후진 차로 46×10m → A 확인선 전진 → 차고(9.7×3.6) B 확인선 후진 → A 재전진 → 출발점 후진·분리 (별표 23)',
      pass: 90, totalTime: 900, segs: R.segs, len: R.len, marks: M, widths: R.widths,
      badges: [{ k: 'A전진', l: 'A전진' }, { k: 'B후진', l: 'B후진' }, { k: '재전진', l: '재전진' }, { k: '분리', l: '분리' }],
      zones: [
        Z(apronS0, 46, -5 - apronW, -5, { kind: 'apron', shape: 'apron', label: '여유 폭 12 (높이 25)', allow: true }),
        Z(garS1, garS0, -5 - garDepth, -5, { kind: 'bay', shape: 'rect', label: '차고 9.7×3.6 (벽으로 막힌 T자)', check: { lat: Bline }, corner: 0 , side: -1 })
      ],
      A, Bline, garS0, garS1, apronS0, garDepth, apronW, finishLine: null,
      stencils: [
        { t: '출발', s: 4.0, lat: 0, w: 4.0, len: 3.2 },
        { t: 'A', s: A - 2.2, lat: 0, w: 2.6, len: 2.6 },
        { t: 'B', s: (garS1 + garS0) / 2, lat: -5 - garDepth * 0.55, w: 2.2, len: 2.2 },
        { t: '출발지점', s: 10.5, lat: 0, w: 3.6, len: 1.6 }
      ],
      signs: [
        { k: 'limit20', s: 8.0, side: 1 }
      ],
      steps: [
        T(1, '연결·출발', { s0: 0, s1: 40, rev: false, tl: 0, pen: 10, rule: { startWithin: 30 }, cur: true, text: '트랙터에 세미트레일러를 5분 이내에 연결하고 출발점에서 화살표 방향으로 전진합니다.' }),
        T(2, 'A 확인선 전진', { badge: 'A전진', s0: 40, s1: 45, tl: 300, pen: 20, cur: true, completeOnStop: true, claim: 20, rule: { stops: [{ frontFrom: A - 0.5, frontTo: A + 0.5, hold: 0.8, label: 'A 확인선 접촉' }] }, text: 'A 확인선(차로 끝에서 1m 안쪽)에 차량 앞부분을 접촉시키고 정지합니다.' }),
        T(3, '차고 B 확인선 후진', { badge: 'B후진', rev: true, s0: 45, s1: 25, tl: 300, pen: 20, completeOnStop: true, rule: { stops: [{ trlLatFrom: Bline - 0.35, trlLatTo: Bline + 0.35, trlSFrom: garS1 + 0.2, trlSTo: garS0 - 0.2, hold: 0.8, label: '차고 B 확인선 접촉' }] }, text: '후진으로 왼쪽 차고(길이 9.7m·폭 3.6m)에 들어가 차고 후미 1m 안쪽 B 확인선에 트레일러 뒷바퀴를 접촉합니다.' }),
        T(4, 'A 확인선 재전진', { badge: '재전진', s0: 25, s1: 45, tl: 300, pen: 20, completeOnStop: true, claim: 20, rule: { stops: [{ frontFrom: A - 0.5, frontTo: A + 0.5, hold: 0.8, label: 'A 확인선 재접촉' }] }, text: '차고에서 빠져나와 다시 A 확인선에 접촉하고 정지합니다.' }),
        T(5, '출발점 후진·분리', { badge: '분리', rev: true, s0: 45, s1: 0, tl: 300, pen: 20, completeOnStop: true, detach: true, rule: { stops: [{ centerFrom: 6.0, centerTo: 14.0, hold: 0.8, label: '출발지점 도착·분리' }] }, text: 'A 확인선에서 출발지점까지 후진해 도착한 뒤 피견인차를 5분 이내에 분리합니다.' })
      ],
      // 자동 시연: A 정지 → 후진으로 차고 진입(B 확인선) → A 재전진 → 직선 후진 출발점
      plan: [
        { step: 0, to: 40, vmax: 5, roll: true },
        { step: 1, to: A - 2.8, vmax: 3.2, wait: 1.5 },
        { step: 2, script: [{ d: -1, k: 0.066, len: 8.443, v: 1.2 }, { d: -1, k: 0.247, len: 1.983, v: 1.2 }, { d: -1, k: 0.624, len: 1.983, v: 1.2 }, { d: -1, k: -0.686, len: 7.913, v: 1.2 }, { d: -1, k: -0.898, len: 8.323, v: 1.2 }], wait: 1.8 },
        { step: 3, to: A - 2.8, vmax: 2.8, wait: 1.5 },
        { step: 4, rev: true, to: 10, vmax: 1.9, wait: 2.2 }
      ]
    };
    return c;
  }

  EX.COURSES = {
    large: courseLarge(),
    manual: courseCommon('manual', '1종 보통', '1종 보통 (포터급 트럭)', 'truck', 80),
    auto: courseCommon('auto', '2종 보통 오토', '2종 보통 오토 (승용)', 'sedan', 80),
    wrecker: courseWrecker(),
    moto: courseMoto(),
    bigT: courseBigT()
  };
  EX.LIC_ORDER = ['large', 'manual', 'auto', 'wrecker', 'moto', 'bigT'];

  /* 코스 마무리: 경로 객체 · 폭 함수 · 표고 · 확인선/가이드 연결 */
  EX.prepareCourse = function (c) {
    const P = EX.buildPath(c.segs);
    c.P = P;
    c.len = P.L;
    c.halfWAt = hwFn(c.widths);
    c.halfW = c.halfWAt(0);
    // 직각 차고(shape rect · 오른쪽 · corner>0) 개구부 모퉁이 원호(필렛) 안쪽도 주행 가능 영역
    if (!c._flareDone && c.zones) {
      c._flareDone = true;
      const extra = [];
      for (const z of c.zones) {
        if (z.kind === 'bay' && z.shape === 'rect' && z.corner > 0 && z.lat0 > 0) {
          // 개구부 양 모퉁이 원호 필렛 (그림과 동일한 반경 r 원호)
          extra.push({ kind: 'flare', arcC: z.s0, s0: z.s0 - z.corner, s1: z.s0, lat0: z.lat0, lat1: z.lat0 + z.corner, r: z.corner, allow: true });
          extra.push({ kind: 'flare', arcC: z.s1, s0: z.s1, s1: z.s1 + z.corner, lat0: z.lat0, lat1: z.lat0 + z.corner, r: z.corner, allow: true });
        }
      }
      for (const e2 of extra) c.zones.push(e2);
    }
    if (c.ramp) {
      const r = c.ramp;
      P.elev = sv => {
        if (sv <= r.s0 || sv >= r.s3) return 0;
        if (sv < r.s1) return r.h * U.smooth((sv - r.s0) / (r.s1 - r.s0));
        if (sv <= r.s2) return r.h;
        return r.h * (1 - U.smooth((sv - r.s2) / (r.s3 - r.s2)));
      };
    } else if (c.narrow) {
      const n = c.narrow;
      P.elev = sv => {
        if (sv <= n.s0 || sv >= n.s3) return 0;
        if (sv < n.s1) return n.h * U.smooth((sv - n.s0) / (n.s1 - n.s0));
        if (sv <= n.s2) return n.h;
        return n.h * (1 - U.smooth((sv - n.s2) / (n.s3 - n.s2)));
      };
    }
    // 권장 경로(파란선) 옆오프셋
    P.guideLat = sv => {
      if (c.guideLatFn) return c.guideLatFn(sv, c);
      return 0;
    };
    c.spec = EX.SPECS[c.specKey];
    return c;
  };

  /* ───────────── 허용 영역 판정 ─────────────
     경로 좌우 halfWAt(s) 안이면 허용. zones 중 allow!==false 인 직사각형도 허용. */
  EX.zoneAt = function (c, s, lat) {
    const zs = c.zones || [];
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      if (!z.allow) continue;
      if (s >= z.s0 && s <= z.s1 && lat >= z.lat0 && lat <= z.lat1) return z;
    }
    return null;
  };
  EX.excessAt = function (c, s, lat) {
    const hw = c.halfWAt(s);
    let ex = 0;
    if (lat > hw) ex = lat - hw; else if (lat < -hw) ex = -hw - lat;
    const zs = c.zones || [];
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      if (!z.allow) continue;
      if (z.kind === 'flare') {
        // 모퉁이 원호 필렛: s 구간 안에서만 허용, lat 한계는 원호 L(s)
        if (s < z.s0 || s > z.s1) continue;
        const d = Math.min(z.r, Math.abs(s - z.arcC));
        const L = z.lat0 + z.r - Math.sqrt(Math.max(0, z.r * z.r - d * d));
        if (lat <= L) { if (ex > 0 && lat >= z.lat0 - 0.001) ex = Math.min(ex, Math.max(0, lat - L)); }
        continue;
      }
      // s 방향으로 겹치는 zone 만 후보
      const ds = Math.max(z.s0 - s, s - z.s1, 0);
      const dl = Math.max(z.lat0 - lat, lat - z.lat1, 0);
      const dz = Math.max(ds, dl);
      if (dz < ex) ex = dz;
    }
    return ex;
  };
  EX.allowedAt = function (c, s, lat) { return EX.excessAt(c, s, lat) <= 1e-6; };
})(window);
