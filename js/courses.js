/* GitHub Pages 3D 운전면허 기능시험 — 경로 엔진 & 종목별 코스 정의 */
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
        const a = Math.max(0, c - 40), b = Math.min(n - 1, c + 40);
        for (let i = a; i <= b; i++) { const d = (N[i].x - px) ** 2 + (N[i].z - pz) ** 2; if (d < bd) { bd = d; i0 = i; } }
        if (bd > 400) return P.locate(px, pz, null);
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

  /* 기준(mark) 붙인 세그먼트 목록 → {segs, marks, len} */
  function build(list) {
    const segs = []; const marks = {}; let s = 0;
    for (const it of list) {
      const g = [it[0], it[1], it[2]]; segs.push(g); s += segLen(g);
      if (it[3]) marks[it[3]] = s;
    }
    return { segs, marks, len: s };
  }
  /* 원호 반지름 13·각 90° 길이 등 계산용 헬퍼 */
  const arcLen = (r, deg) => Math.abs(deg * DEG) * r;

  /* ───────────── 차량 제원 (단위 m, 라디안) ───────────── */
  EX.SPECS = {
    bus: {
      key: 'bus', label: '버스', L: 10.9, W: 2.5, H: 3.2, wb: 5.4, fo: 2.35, ro: 3.15, wr: 0.50, tw: 0.32, track: 2.04,
      maxSteer: 0.70, steerRate: 1.1, acc: 1.15, brk: 4.2, vmax: 16.5, drag: 1.15,
      trans: 'manual', eye: [3.32, 2.33, -0.55], door: [4.2, 2.0, -1.42], mirrorH: 2.55, mirrorOut: 1.75,
      camDist: 17.2, camH: 7.0, hoodL: 0.2, color: 0xf2c21b
    },
    truck: {
      key: 'truck', label: '1t 트럭', L: 5.175, W: 1.74, H: 2.1, wb: 2.64, fo: 1.19, ro: 1.345, wr: 0.33, tw: 0.22, track: 1.46,
      maxSteer: 0.62, steerRate: 1.4, acc: 1.45, brk: 4.6, vmax: 15.5, drag: 1.15,
      trans: 'manual', eye: [1.58, 1.62, -0.38], door: [1.75, 1.35, -0.96], mirrorH: 1.62, mirrorOut: 1.18,
      camDist: 12, camH: 5.2, color: 0x2f6fc0
    },
    sedan: {
      key: 'sedan', label: '승용차', L: 4.64, W: 1.80, H: 1.48, wb: 2.70, fo: 0.93, ro: 1.01, wr: 0.32, tw: 0.21, track: 1.56,
      maxSteer: 0.60, steerRate: 1.6, acc: 1.7, brk: 4.8, vmax: 16.5, drag: 1.15,
      trans: 'auto', eye: [0.35, 1.18, -0.36], door: [0.45, 1.02, -1.02], mirrorH: 1.12, mirrorOut: 1.04,
      camDist: 11, camH: 4.8, color: 0xe8ecf0
    },
    wrecker: {
      key: 'wrecker', label: '구난차 (렉카)', L: 5.0, W: 2.19, H: 2.35, wb: 2.94, fo: 0.98, ro: 1.08, wr: 0.42, tw: 0.28, track: 1.74,
      maxSteer: 0.68, steerRate: 1.2, acc: 1.15, brk: 4.2, vmax: 13, drag: 1.15,
      trans: 'manual', eye: [1.52, 1.9, -0.5], door: [1.7, 1.55, -1.24], mirrorH: 2.05, mirrorOut: 1.42,
      camDist: 14, camH: 5.8, color: 0xf0a01e, hitchBack: 1.5 + 1.08 + 0.55, towed: 'towedCar'
    },
    moto: {
      key: 'moto', label: '이륜차', L: 2.05, W: 0.78, H: 1.25, wb: 1.34, fo: 0.36, ro: 0.35, wr: 0.28, tw: 0.13, track: 0,
      maxSteer: 0.80, steerRate: 2.2, acc: 2.3, brk: 5.0, vmax: 14, drag: 1.2,
      trans: 'auto', eye: [-0.05, 1.28, 0], door: [0.2, 1.05, 0], mirrorH: 1.12, mirrorOut: 0.42,
      camDist: 7, camH: 3.2, color: 0xd0322a
    },
    tractor: {
      key: 'tractor', label: '트랙터 + 세미트레일러', L: 5.6, W: 2.30, H: 2.95, wb: 3.30, fo: 1.05, ro: 1.25, wr: 0.48, tw: 0.30, track: 1.86,
      maxSteer: 0.62, steerRate: 1.1, acc: 1.15, brk: 4.2, vmax: 12, drag: 1.15,
      trans: 'manual', eye: [1.5, 2.42, -0.58], door: [1.95, 1.95, -1.34], mirrorH: 2.55, mirrorOut: 1.5,
      camDist: 24, camH: 9.5, color: 0x2e6fc0, trailer: true
    },
    towedCar: { key: 'towedCar', L: 3.95, W: 1.65, H: 1.45, wb: 2.45, fo: 0.82, ro: 0.68, wr: 0.29, tw: 0.2, track: 1.42, color: 0xc9d0d6 },
    trailer: { key: 'trailer', L: 8.8, W: 2.42, H: 2.75, wb: 6.65, fo: 1.2, ro: 0.95, wr: 0.50, tw: 0.3, track: 2.06, kingpin: 1.2, color: 0xe9edf0 }
  };

  /* ───────────── 6개 종목 코스 ───────────── */
  const T = (n, name, extra) => Object.assign({ n, name }, extra);

  // 1) 1종 대형 (버스) — 11단계
  function courseLarge() {
    const B = build([
      ['s', 12, 0, 'm1'],                 // 1 출발
      ['s', 18, 0, 'm2'],                 // 2 직선 정렬
      ['s', 6, 0, 'm3'],                  // 3 굴절 진입로
      ['a', 9.5, 60], ['a', 9.5, -120], ['a', 9.5, 60, 'm4'], // 4 굴절 (39.79m)
      ['s', 14], ['a', 13, -90], ['s', 14], ['a', 13, 90, 'm5'], // 5 곡선
      ['s', 10], ['a', 10, -90], ['s', 14, 0, 'm6'],            // 6 방향전환
      ['s', 52, 0, 'm7'],                 // 7 평행주차
      ['s', 30, 0, 'm8'],                 // 8 기어변속
      ['s', 26, 0, 'm9'],                 // 9 +형 교차로·횡단보도
      ['s', 40, 0, 'm10'],                // 10 철길건널목·경사로
      ['s', 24, 0, 'm11']                 // 11 종료
    ]);
    const M = B.marks;
    const s7 = M.m6, s9 = M.m8, s10 = M.m9, s11 = M.m10;
    const bay = { s0: s7 + 8, s1: s7 + 50, lat0: 1.0, lat1: 4.9 };
    const bayHold = { a: s7 + 22, b: s7 + 36, lat: 3.3 };
    const c = {
      id: 'large', name: '1종 대형', label: '1종 대형 (버스)', specKey: 'bus',
      desc: '대형 버스 10.9×2.5m · 출발→굴절→곡선→방향전환→평행주차→기어변속→교차로→횡단보도→철길→경사로→종료',
      pass: 80, totalTime: 600, halfW: 2.0, segs: B.segs, len: B.len, marks: M,
      badges: [{ k: '굴절', l: '굴절' }, { k: '곡선', l: '곡선' }, { k: '직각', l: '직각' }, { k: '평행', l: '평행' }],
      bays: [bay],
      ramp: { s0: s10 + 18, s1: s10 + 26, s2: s10 + 32, s3: s10 + 40, h: 1.0 },
      crosswalk: { line: s9 + 10, x0: s9 + 10.8, x1: s9 + 13.2, j0: s9 + 14, j1: s9 + 24 },
      rail: { line: s10 + 6, r0: s10 + 8.2, r1: s10 + 10.4 },
      finishLine: s11 + 16,
      bayStop: s7 + 29,
      steps: [
        T(1, '출발 코스', { s0: 0, s1: M.m1, tl: 0, pen: 5, rule: { startWithin: 20 }, text: '안전띠를 매고 기어를 D에 넣은 뒤 방향지시등을 켜고 20초 이내에 출발합니다. 출발선을 넘어 차로 중앙으로 진입하세요.' }),
        T(2, '직선 정렬', { s0: M.m1, s1: M.m2, tl: 0, pen: 5, text: '차로 중앙을 유지하며 굴절 코스 진입로까지 천천히 직진합니다.' }),
        T(3, '굴절 진입로', { s0: M.m2, s1: M.m3, tl: 0, pen: 5, text: '오른쪽 황색선 쪽으로 차체를 맞추고 속도를 줄여 굴절 코스로 진입합니다.' }),
        T(4, '굴절 코스', { badge: '굴절', s0: M.m3, s1: M.m4, tl: 120, pen: 5, text: '오른쪽 앞·뒷바퀴를 오른쪽 황색선에 붙여 진입 → 앞 범퍼를 정면 황색선에 맞춤 → 핸들 왼쪽 끝, 오른쪽 앞바퀴 옆바퀴가 황색선 가운데에 올 때까지 전진 → 옆바퀴 바로 하고 후진, 앞 범퍼 오른쪽 모서리가 정면 황색선에 닿으면 정지 → 핸들 왼쪽 끝 전진으로 첫 굴절 통과 → 두 번째는 왼쪽 선에 붙여 직진한 뒤 좌우앞 바퀴 같은 방법(후진은 동그란 거울에서 앞 범퍼 왼쪽 모서리가 황색선 위에 올 때까지) → 핸들을 풀고 왼쪽 황색선 쪽으로' }),
        T(5, '곡선 코스', { badge: '곡선', s0: M.m4, s1: M.m5, tl: 120, pen: 5, text: 'S자 곡선 코스입니다. 앞바퀴가 황색선 안쪽을 유지하도록 핸들을 부드럽게 돌리며 천천히 통과합니다. (지정시간 2분)' }),
        T(6, '방향전환 코스', { badge: '직각', s0: M.m5, s1: M.m6, tl: 120, pen: 5, text: '직각으로 꺾인 방향전환 코스입니다. 확인선까지 충분히 진입한 뒤 핸들을 최대한 꺾어 방향을 전환합니다. (지정시간 2분)' }),
        T(7, '평행주차 코스', { badge: '평행', s0: M.m6, s1: M.m7, tl: 120, pen: 5, claim: 10, rule: { stops: [{ centerS: s7 + 29, win: 4.2, hold: 0.8, label: '평행주차 구획 정지' }] }, text: '도로 우측 평행주차 구획입니다. 전·후 확인선에 차체를 맞추고 검지선을 밟지 않도록 후진으로 진입해 정지합니다. (전·후 확인선 미접촉·전진 진입 −10, 지정시간 2분)' }),
        T(8, '기어변속 코스', { s0: M.m7, s1: M.m8, tl: 0, pen: 5, rule: { minSpeed: 20 }, text: '기어변속 코스입니다. 기어를 변속하고 시속 20킬로미터 이상으로 직선 구간을 통과합니다.' }),
        T(9, '+형 교차로·횡단보도', { s0: M.m8, s1: M.m9, tl: 0, pen: 5, claim: 5, rule: { stops: [{ frontS: s9 + 10, win: 1.0, hold: 0.8, label: '횡단보도 정지선 정지' }] }, text: '+형 교차로입니다. 신호를 확인하고 횡단보도 정지선 1m 이내에 앞범퍼를 맞춰 일시정지한 뒤 좌우를 살피고 통과합니다.' }),
        T(10, '철길건널목·경사로', { s0: M.m9, s1: M.m10, tl: 0, pen: 5, claim: 5, rule: { stops: [{ frontS: s10 + 6, win: 1.0, hold: 0.8, label: '철길건널목 정지' }, { centerS: s10 + 29, win: 2.8, hold: 0.8, label: '경사로 정지구간 정지' }] }, text: '철길건널목 정지선 앞에 일시정지한 뒤 창문을 확인하고 통과합니다. 이어지는 경사로 정지구간에서 정지한 뒤 출발하세요. (밀림 50cm 이상 −10)' }),
        T(11, '종료 코스', { s0: M.m10, s1: M.m11, tl: 0, pen: 5, claim: 5, rule: { stops: [{ centerS: s11 + 11.5, win: 6, hold: 0.8, label: '종료선 정지' }] }, text: '종료 코스입니다. 우측 가장자리로 진입해 종료선에 정지하고 시험을 마칩니다.' })
      ],
      autoPlan: [
        { centerS: s7 + 29, vmax: 5.2, wait: 2.2 },           // 평행주차 정지
        { frontS: s9 + 10, vmax: 6.4, wait: 2.2 },            // 횡단보도 정지
        { frontS: s10 + 6, vmax: 5.6, wait: 2.0 },            // 철길 정지
        { centerS: s10 + 29, vmax: 4.6, wait: 2.2 },          // 경사로 정지
        { centerS: s11 + 11.5, vmax: 6.4, wait: 2.0 }         // 종료
      ]
    };
    return c;
  }

  // 2·3) 1종 보통(트럭) / 2종 보통 오토(승용) — 공통 코스 7단계
  function courseCommon(id, name, label, specKey, pass) {
    const B = build([
      ['s', 14, 0, 'm1'],                   // 1 출발
      ['s', 30, 0, 'm2'],                   // 2 경사로
      ['s', 28, 0, 'm3'],                   // 3 교차로·횡단보도
      ['s', 40, 0, 'm4'],                   // 4 직각주차
      ['s', 24, 0, 'm5'],                   // 5 돌발
      ['a', 10, -90], ['s', 28, 0, 'm6'],   // 6 가속
      ['s', 22, 0, 'm7']                    // 7 종료
    ]);
    const M = B.marks;
    const s4 = M.m3, s5 = M.m4, s6 = M.m5;
    const bay = { s0: s4 + 4, s1: s4 + 38, lat0: 1.0, lat1: 5.0 };
    const c = {
      id, name, label, specKey,
      desc: (specKey === 'truck' ? '수동 1t 트럭 5.18×1.74m' : '오토 세단 4.64×1.80m') + ' · 출발→경사로→교차로→직각주차→돌발→가속→종료',
      pass, totalTime: 300, halfW: 1.9, segs: B.segs, len: B.len, marks: M,
      badges: [{ k: '경사로', l: '경사로' }, { k: '교차로', l: '교차로' }, { k: '직각', l: '직각' }, { k: '돌발', l: '돌발' }],
      bays: [bay],
      ramp: { s0: 20, s1: 28, s2: 34, s3: 40, h: 1.0 },
      crosswalk: { line: M.m2 + 10, x0: M.m2 + 10.8, x1: M.m2 + 13.2, j0: M.m2 + 14, j1: M.m2 + 24 },
      finishLine: M.m6 + 14,
      bayStop: s4 + 24,
      steps: [
        T(1, '출발 코스', { s0: 0, s1: M.m1, tl: 0, pen: 5, rule: { startWithin: 20 }, text: '안전띠를 매고 기어를 D에 넣은 뒤 방향지시등을 켜고 20초 이내에 출발합니다. 출발선을 넘어 직진하세요.' }),
        T(2, '경사로 정지·출발', { badge: '경사로', s0: M.m1, s1: M.m2, tl: 0, pen: 5, claim: 10, rule: { stops: [{ centerS: 31, win: 2.8, hold: 0.8, label: '경사로 정지검지구역 정지' }] }, text: '경사로 정지검지구역 안에 앞범퍼를 맞춰 정지한 뒤 출발합니다. 출발 시 뒤로 50cm 이상 밀리면 감점입니다.' }),
        T(3, '+형 교차로·횡단보도', { badge: '교차로', s0: M.m2, s1: M.m3, tl: 0, pen: 5, claim: 5, rule: { stops: [{ frontS: M.m2 + 10, win: 1.0, hold: 0.8, label: '횡단보도 정지선 정지' }] }, text: '신호를 확인하고 횡단보도 정지선 1m 이내에 일시정지한 뒤 좌우를 살피고 통과합니다.' }),
        T(4, '직각주차 코스', { badge: '직각', s0: M.m3, s1: M.m4, tl: 120, pen: 10, claim: 10, rule: { stops: [{ centerS: s4 + 24, win: 4.0, hold: 0.8, label: '직각주차 구획 정지' }] }, text: '도로 우측 직각주차 구획입니다. 확인선에 차체를 맞춰 진입한 뒤 정지하고, 검지선을 밟지 않도록 빠져나옵니다. (확인선 미접촉·전진 진입 −10)' }),
        T(5, '돌발상황', { badge: '돌발', s0: M.m4, s1: M.m5, tl: 0, pen: 5, claim: 10, rule: { sudden: { triggerS: s5 + 9, win: 6, within: 2.0, hold: 2.0, label: '돌발 급정지' } }, text: '돌발등이 켜지면 2초 이내에 정지하고, 정지 후 비상점멸등을 켜 3초 이상 유지한 뒤 출발합니다.' }),
        T(6, '가속 코스', { s0: M.m5, s1: M.m6, tl: 0, pen: 5, rule: { minSpeed: 20 }, text: '기어를 변속하고 시속 20킬로미터 이상으로 가속 코스를 통과합니다.' }),
        T(7, '종료 코스', { s0: M.m6, s1: M.m7, tl: 0, pen: 5, claim: 5, rule: { stops: [{ centerS: M.m6 + 12.5, win: 5.5, hold: 0.8, label: '종료선 정지' }] }, text: '우측 가장자리로 진입해 종료선에 정지하고 시험을 마칩니다.' })
      ],
      autoPlan: [
        { centerS: 31, vmax: 4.2, wait: 2.0 },
        { frontS: M.m2 + 10, vmax: 5.2, wait: 2.0 },
        { centerS: s4 + 24, vmax: 3.8, wait: 2.2 },
        { centerS: s5 + 13, vmax: 5.0, wait: 2.4 },
        { centerS: M.m6 + 12.5, vmax: 6.2, wait: 2.0 }
      ]
    };
    return c;
  }

  // 4) 특수 구난차 (렉카 + 피견인차)
  function courseWrecker() {
    const B = build([
      ['s', 16, 0, 'm1'],                                  // 1 연결·출발
      ['s', 8], ['a', 11, 90], ['s', 22, 0, 'm2'],         // 2 굴절
      ['a', 11, -90], ['s', 12], ['a', 11, 90], ['s', 14, 0, 'm3'], // 3 곡선
      ['s', 20, 0, 'm4'],                                  // 4 피견인차 분리
      ['s', 10], ['a', 10, -90], ['s', 18, 0, 'm5']        // 5 방향전환
    ]);
    const M = B.marks;
    const s4 = M.m3, s5 = M.m4;
    const c = {
      id: 'wrecker', name: '특수 구난차', label: '특수 구난차 (렉카)', specKey: 'wrecker',
      desc: '렉카 5.0×2.19m + 피견인차 3.95m · 연결→굴절→곡선→분리→방향전환',
      pass: 90, totalTime: 360, halfW: 2.4, segs: B.segs, len: B.len, marks: M,
      badges: [{ k: '굴절', l: '굴절' }, { k: '곡선', l: '곡선' }, { k: '분리', l: '분리' }, { k: '직각', l: '직각' }],
      bays: [], finishLine: M.m5 - 7,
      detachS: s4 + 2,
      steps: [
        T(1, '연결·출발', { s0: 0, s1: M.m1, tl: 0, pen: 5, rule: { startWithin: 30 }, text: '피견인차를 견인 연결하고 출발합니다. 굴절 코스까지 천천히 직진하세요.' }),
        T(2, '굴절 코스', { badge: '굴절', s0: M.m1, s1: M.m2, tl: 120, pen: 5, text: '직각으로 꺾이는 굴절 코스입니다. 뒤따라오는 피견인차가 안쪽 검지선을 밟지 않도록 크게 돌아 통과합니다. (지정시간 2분)' }),
        T(3, '곡선 코스', { badge: '곡선', s0: M.m2, s1: M.m3, tl: 120, pen: 5, text: 'S자 곡선 코스입니다. 견인 중에는 차체보다 뒤따라오는 피견인차의 궤적을 확인하며 천천히 통과합니다. (지정시간 2분)' }),
        T(4, '피견인차 분리', { badge: '분리', s0: M.m3, s1: M.m4, tl: 0, pen: 5, claim: 5, rule: { stops: [{ centerS: s4 + 8, win: 5, hold: 0.8, label: '분리 구역 정지' }] }, text: '분리 구역에 정지한 뒤 피견인차를 분리하고 다시 출발합니다.' }),
        T(5, '방향전환 코스', { badge: '직각', s0: M.m4, s1: M.m5, tl: 120, pen: 5, claim: 5, rule: { stops: [{ centerS: M.m5 - 10, win: 7, hold: 0.8, label: '종료선 정지' }] }, text: '직각으로 꺾인 방향전환 코스입니다. 확인선까지 진입한 뒤 방향을 전환해 종료선에 정지합니다. (지정시간 2분)' })
      ],
      autoPlan: [
        { centerS: s4 + 8, vmax: 4.2, wait: 2.0 },
        { centerS: M.m5 - 10, vmax: 4.6, wait: 2.0 }
      ]
    };
    return c;
  }

  // 5) 2종 소형 (이륜)
  function courseMoto() {
    const B = build([
      ['s', 12, 0, 'm1'],
      ['a', 6.5, 60], ['a', 6.5, -120], ['a', 6.5, 60], ['s', 12, 0, 'm2'],
      ['a', 7, -90], ['s', 10], ['a', 7, 90], ['s', 12, 0, 'm3'],
      ['s', 30, 0, 'm4'],
      ['a', 6, 60], ['a', 6, -120], ['a', 6, 120], ['a', 6, -120], ['a', 6, 60], ['s', 8, 0, 'm5'],
      ['s', 22, 0, 'm6']
    ]);
    const M = B.marks;
    const c = {
      id: 'moto', name: '2종 소형', label: '2종 소형 (이륜)', specKey: 'moto',
      desc: '이륜 2.05×0.78m · 출발→굴절→곡선→좁은길→연속진로전환→종료 (검지선·콘 접촉 −10)',
      pass: 90, totalTime: 420, halfW: 1.35, segs: B.segs, len: B.len, marks: M,
      badges: [{ k: '굴절', l: '굴절' }, { k: '곡선', l: '곡선' }, { k: '좁은길', l: '좁은길' }, { k: '진로', l: '진로전환' }],
      bays: [], finishLine: M.m5 + 12,
      steps: [
        T(1, '출발 코스', { s0: 0, s1: M.m1, tl: 0, pen: 10, rule: { startWithin: 30 }, text: '안전모를 쓰고 출발합니다. 굴절 코스까지 직진하세요.' }),
        T(2, '굴절 코스', { badge: '굴절', s0: M.m1, s1: M.m2, tl: 120, pen: 10, text: 'S자 굴절 코스입니다. 앞·뒷바퀴가 황색선을 밟지 않도록 차체를 세워 통과합니다. (지정시간 2분)' }),
        T(3, '곡선 코스', { badge: '곡선', s0: M.m2, s1: M.m3, tl: 120, pen: 10, text: '곡선 코스입니다. 속도를 줄이고 곡선 안쪽 검지선을 밟지 않도록 통과합니다.' }),
        T(4, '좁은길 코스', { badge: '좁은길', s0: M.m3, s1: M.m4, tl: 120, pen: 10, text: '좁은길 코스입니다. 차체를 일직선으로 유지하며 통과합니다.' }),
        T(5, '연속진로전환', { badge: '진로', s0: M.m4, s1: M.m5, tl: 120, pen: 10, text: '연속으로 진로를 전환하는 코스입니다. 교통콘과 검지선에 닿지 않도록 부드럽게 핸들을 돌립니다.' }),
        T(6, '종료 코스', { s0: M.m5, s1: M.m6, tl: 0, pen: 10, claim: 10, rule: { stops: [{ centerS: M.m5 + 12, win: 6, hold: 0.8, label: '종료선 정지' }] }, text: '종료선에 정지하고 시험을 마칩니다.' })
      ],
      autoPlan: [
        { centerS: M.m5 + 12, vmax: 3.8, wait: 2.0 }
      ]
    };
    return c;
  }

  // 6) 1종 대형견인 (트랙터 + 세미트레일러) — 전진/후진 반복
  function courseBigT() {
    const B = build([['s', 74, 0, 'm1']]);
    const c = {
      id: 'bigT', name: '1종 대형견인', label: '1종 대형견인 (트레일러)', specKey: 'tractor',
      desc: '트랙터 5.6m + 세미트레일러 8.8m · 연결→A 전진→B 후진→A 재전진→출발점 후진·분리',
      pass: 90, totalTime: 600, halfW: 2.4, segs: B.segs, len: B.len, marks: B.marks,
      badges: [{ k: 'A전진', l: 'A전진' }, { k: 'B후진', l: 'B후진' }, { k: '재전진', l: '재전진' }, { k: '분리', l: '분리' }],
      bays: [], startS: 14, A: 20, B: 66,
      steps: [
        T(1, '연결·출발', { s0: 0, s1: 20, tl: 0, pen: 5, rule: { startWithin: 30 }, text: '트랙터에 세미트레일러를 연결하고 A 확인선까지 출발합니다.' }),
        T(2, 'A → B 전진', { badge: 'A전진', s0: 20, s1: 66, tl: 120, pen: 5, text: 'A 확인선에서 B 확인선까지 46m 직선 구간을 전진합니다. 차로를 벗어나지 않도록 직진하세요. (지정시간 2분)' }),
        T(3, 'B → A 후진', { badge: 'B후진', rev: true, s0: 66, s1: 20, tl: 120, pen: 5, text: 'B 확인선에서 핸들을 중앙에 두고 A 확인선까지 46m 후진합니다. (지정시간 2분)' }),
        T(4, 'A → B 재전진', { badge: '재전진', s0: 20, s1: 66, tl: 120, pen: 5, text: 'A 확인선에서 B 확인선까지 다시 전진합니다. (지정시간 2분)' }),
        T(5, '출발점 후진·분리', { badge: '분리', rev: true, s0: 66, s1: 15.5, tl: 120, pen: 5, rule: { stops: [{ centerS: 15.5, win: 3, hold: 0.8, label: '출발점 정지·분리' }] }, text: 'B 확인선에서 출발점까지 후진해 정지한 뒤 세미트레일러를 분리합니다. (지정시간 2분)' })
      ],
      autoPlan: [
        { centerS: 66, dir: 1, vmax: 3.4, wait: 1.5 },
        { centerS: 20, dir: -1, vmax: 2.8, wait: 1.5 },
        { centerS: 66, dir: 1, vmax: 3.4, wait: 1.5 },
        { centerS: 15.5, dir: -1, vmax: 2.8, wait: 2.4 }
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

  /* 코스 마무리: 경로 객체·가이드 경로·표고 연결 */
  EX.prepareCourse = function (c) {
    const P = EX.buildPath(c.segs);
    c.P = P;
    c.len = P.L;
    // 경사로 표고
    if (c.ramp) {
      const r = c.ramp;
      P.elev = sv => {
        if (sv <= r.s0 || sv >= r.s3) return 0;
        if (sv < r.s1) return r.h * U.smooth((sv - r.s0) / (r.s1 - r.s0));
        if (sv <= r.s2) return r.h;
        return r.h * (1 - U.smooth((sv - r.s2) / (r.s3 - r.s2)));
      };
    }
    // 권장 경로(파란선) 옆오프셋: 주차 구획에서만 우측으로 벗어났다 복귀
    const bays = c.bays || [];
    P.guideLat = sv => {
      let lat = 0;
      for (const b of bays) {
        if (sv <= b.s0 || sv >= b.s1) continue;
        const span = b.s1 - b.s0;
        const tin = Math.min(14, span * 0.34), tout = Math.min(14, span * 0.34);
        const mid = b.lat; // 구획 중앙 오프셋 (b.lat)
        if (!mid) continue;
        if (sv < b.s0 + tin) { const u = (sv - b.s0) / tin; lat = Math.max(lat, mid * (0.5 - 0.5 * Math.cos(Math.PI * U.clamp(u, 0, 1)))); }
        else if (sv > b.s1 - tout) { const u = (b.s1 - sv) / tout; lat = Math.max(lat, mid * (0.5 - 0.5 * Math.cos(Math.PI * U.clamp(u, 0, 1)))); }
        else lat = Math.max(lat, mid);
      }
      return lat;
    };
    for (const b of bays) { if (!b.lat) b.lat = 3.3; }
    c.spec = EX.SPECS[c.specKey];
    c.autoPlanC = (c.autoPlan || []).map(p => {
      const t = Object.assign({ dir: 1, wait: 1.6, vmax: 5.0 }, p);
      if (t.frontS != null) t.centerS = t.frontS - c.spec.L / 2;
      return t;
    });
    return c;
  };

  EX.allowedAt = function (c, s, lat) {
    if (Math.abs(lat) <= c.halfW + 1e-4) return true;
    const bays = c.bays || [];
    for (let i = 0; i < bays.length; i++) {
      const b = bays[i];
      if (s >= b.s0 && s <= b.s1 && lat >= b.lat0 && lat <= b.lat1) return true;
    }
    return false;
  };
})(window);
