/* GitHub Pages 3D 운전면허 기능시험 — 주행 물리 · 채점 · 자동 시연 궤적 */
(function (W) {
  'use strict';
  const EX = W.EX = W.EX || {};
  const U = EX.U;

  /* ───────────── 차량 물리 (자전거 모델) ───────────── */
  EX.integrate = function (st, spec, dt, motor, brake, steerCmd) {
    // 조향각 변화율 제한
    const rate = spec.steerRate * (Math.abs(st.v) < 0.2 ? 1.5 : 1.0);
    const ds = steerCmd - st.steer;
    st.steer += U.clamp(ds, -rate * dt, rate * dt);
    // 구동
    if (motor !== 0) {
      const dir = Math.sign(motor);
      const dv = spec.acc * Math.abs(motor) * dt * (1 - 0.9 * U.clamp(Math.abs(st.v) / spec.vmax, 0, 1));
      if (st.v * dir < -0.01) st.v += dir * Math.min(Math.abs(st.v), dv * 1.4);
      else st.v += dir * dv;
    }
    // 제동
    if (brake > 0) {
      const dv = spec.brk * brake * dt;
      if (st.v > 0) st.v = Math.max(0, st.v - dv);
      else if (st.v < 0) st.v = Math.min(0, st.v + dv);
    }
    // 주행저항
    st.v *= Math.max(0, 1 - 0.22 * dt);
    if (Math.abs(st.v) < 0.012 && (brake > 0.3 || motor === 0)) st.v = 0;
    if (Math.abs(st.v) > spec.vmax) st.v = Math.sign(st.v) * spec.vmax;
    // 자세
    const yawRate = st.v / spec.wb * Math.tan(st.steer);
    st.h += yawRate * dt;
    st.x += Math.cos(st.h) * st.v * dt;
    st.z += Math.sin(st.h) * st.v * dt;
    st.dist = (st.dist || 0) + st.v * dt;
    return st;
  };

  /* ───────────── 차량 자세 도우미 ───────────── */
  function wheelPatches(sim, spec, st) {
    // 접지면 4개(±전후, ±좌우) 모서리 중 바깥쪽 2개씩 → 검지선 판정용 모서리 좌표
    const out = [];
    const hl = Math.max(0.12, spec.wr * 0.3), hw = spec.tw / 2;
    const ax = [spec.wb / 2, -spec.wb / 2];
    for (let ai = 0; ai < 2; ai++) {
      const front = ai === 0;
      const ang = st.h + (front ? st.steer : 0);
      const fx = Math.cos(ang), fz = Math.sin(ang);
      const rx = -Math.sin(ang), rz = Math.cos(ang);
      const lx = ax[ai];
      for (const sd of (spec.track === 0 ? [0] : [1, -1])) {
        const z = sd * spec.track / 2;
        const wcx = st.x + Math.cos(st.h) * lx - Math.sin(st.h) * z;
        const wcz = st.z + Math.sin(st.h) * lx + Math.cos(st.h) * z;
        const corners = [];
        for (const a of [1, -1]) for (const b of (spec.track === 0 ? [1, -1] : [1])) {
          // a=전후, b=좌우 (트랙이 있으면 양쪽 바퀴의 바깥 모서리만 판정)
          const ox = wcx + fx * hl * a + rx * hw * b;
          const oz = wcz + fz * hl * a + rz * hw * b;
          corners.push([ox, oz]);
        }
        out.push({ wheel: (front ? 'F' : 'R') + (sd < 0 ? 'L' : sd > 0 ? 'R' : 'C'), wcx, wcz, corners });
      }
    }
    return out;
  }

  function towWheelPatches(tow, spec, st) {
    const out = [];
    if (!tow || !tow.active) return out;
    if (tow.kind === 'towed') {
      // 피견인차: 뒷바퀴만 지면 접촉 (앞바퀴는 들림)
      const ts = EX.SPECS.towedCar;
      const ang = tow.h, fx = Math.cos(ang), fz = Math.sin(ang), rx = -Math.sin(ang), rz = Math.cos(ang);
      const hl = Math.max(0.1, ts.wr * 0.3), hw = ts.tw / 2;
      const lx = -ts.wb / 2;
      for (const sd of [1, -1]) {
        const z = sd * ts.track / 2;
        const wcx = tow.cx + fx * lx + rx * z, wcz = tow.cz + fz * lx + rz * z;
        const corners = [];
        for (const a of [1, -1]) corners.push([wcx + fx * hl * a + rx * hw * sd, wcz + fz * hl * a + rz * hw * sd]);
        out.push({ wheel: 'T' + (sd < 0 ? 'L' : 'R'), wcx, wcz, corners });
      }
    } else if (tow.kind === 'trailer') {
      const tr = EX.SPECS.trailer;
      const ang = tow.h, fx = Math.cos(ang), fz = Math.sin(ang), rx = -Math.sin(ang), rz = Math.cos(ang);
      const hl = 0.16, hw = tr.tw / 2;
      for (const lx of [-3.2, -4.05]) for (const sd of [1, -1]) {
        const z = sd * 1.10;
        const wcx = tow.cx + fx * lx + rx * z, wcz = tow.cz + fz * lx + rz * z;
        const corners = [];
        for (const a of [1, -1]) corners.push([wcx + fx * hl * a + rx * hw * sd, wcz + fz * hl * a + rz * hw * sd]);
        out.push({ wheel: 'TR' + (sd < 0 ? 'L' : 'R'), wcx, wcz, corners });
      }
    }
    return out;
  }

  EX.makeTow = function (course, spec) {
    if (spec.towed) return { kind: 'towed', active: true, cx: 0, cz: 0, h: 0, ax: 0, az: 0, specKey: 'towedCar', hitch: spec.hitchBack };
    if (spec.trailer) return { kind: 'trailer', active: true, cx: 0, cz: 0, h: 0, ax: 0, az: 0, specKey: 'trailer', hitch: spec.wb / 2 + spec.ro - 0.05 };
    return null;
  };
  EX.resetTow = function (tow, st, spec) {
    if (!tow) return;
    const tr = EX.SPECS[tow.specKey];
    const f = { x: Math.cos(st.h), z: Math.sin(st.h) };
    const hx = st.x - f.x * tow.hitch, hz = st.z - f.z * tow.hitch;
    tow.h = st.h; tow.active = true;
    if (tow.kind === 'towed') {
      const off = tr.wb / 2 + tr.fo;
      tow.cx = hx - f.x * off; tow.cz = hz - f.z * off;
      tow.ax = hx - f.x * tr.wb; tow.az = hz - f.z * tr.wb;
    } else {
      const off = tr.L / 2 - tr.kingpin;
      tow.cx = hx - f.x * off; tow.cz = hz - f.z * off;
      tow.ax = hx - f.x * tr.wb; tow.az = hz - f.z * tr.wb;
    }
  };
  EX.updateTow = function (tow, st, spec) {
    if (!tow) return;
    if (!tow.active) return;
    const tr = EX.SPECS[tow.specKey];
    const f = { x: Math.cos(st.h), z: Math.sin(st.h) };
    const hx = st.x - f.x * tow.hitch, hz = st.z - f.z * tow.hitch;
    let ftH = Math.atan2(hz - tow.az, hx - tow.ax);
    const rel = U.wrap(ftH - st.h);
    const lim = 72 * U.DEG;
    if (rel > lim) ftH = st.h + lim; else if (rel < -lim) ftH = st.h - lim;
    const ft = { x: Math.cos(ftH), z: Math.sin(ftH) };
    tow.ax = hx - ft.x * tr.wb; tow.az = hz - ft.z * tr.wb;
    tow.h = ftH;
    if (tow.kind === 'towed') {
      const off = tr.wb / 2 + tr.fo;
      tow.cx = hx - ft.x * off; tow.cz = hz - ft.z * off;
    } else {
      const off = tr.L / 2 - tr.kingpin;
      tow.cx = hx - ft.x * off; tow.cz = hz - ft.z * off;
    }
  };

  /* ───────────── 코스 채점(수동 주행) ───────────── */
  EX.createSim = function (course) {
    const spec = course.spec, P = course.P;
    const sim = {
      course, spec, P,
      st: { x: 0, z: 0, h: 0, v: 0, steer: 0, dist: 0 },
      gear: 'D', stopSwitch: 0,
      score: 100, t: 0, started: false, stepIdx: 0, stepT: 0, stepMaxV: 0,
      finished: false, dq: false, dqReason: '', badgeTimes: {}, log: [], toasts: [],
      lineCd: 0, coneCd: 0, stopState: [], sudden: null, startedPen: false,
      sHint: 0, sC: 0, latC: 0, sF: 0, sR: 0, sA: 0, latA: 0, sT: null, latT: null, loc: null,
      tow: EX.makeTow(course, spec),
      revStepDir: 1
    };
    sim.reset = function () {
      const a = P.at(0);
      sim.st = { x: a.x, z: a.z, h: a.h, v: 0, steer: 0, dist: 0 };
      sim.gear = 'D'; sim.stopSwitch = 0; sim.score = 100; sim.t = 0; sim.started = false;
      sim.stepIdx = 0; sim.stepT = 0; sim.stepMaxV = 0; sim.finished = false; sim.dq = false; sim.dqReason = '';
      sim.badgeTimes = {}; sim.log = []; sim.lineCd = 0; sim.coneCd = 0; sim.sudden = null; sim.startedPen = false;
      sim.sHint = 0; sim.sC = 0; sim.latC = 0; sim.sF = 0; sim.sR = 0; sim.sA = 0; sim.latA = 0; sim.sT = null; sim.latT = null;
      sim.stopState = [];
      sim.tow = EX.makeTow(course, spec);
      EX.resetTow(sim.tow, sim.st, spec);
      if (sim.onReset) sim.onReset();
      sim.locate();
    };
    sim.locate = function () {
      const st = sim.st;
      const loc = P.locate(st.x, st.z, sim.sHint);
      sim.sHint = loc.s; sim.sC = loc.s; sim.latC = loc.lat; sim.loc = loc;
      const L2 = spec.L / 2;
      const fx = st.x + Math.cos(st.h) * L2, fz = st.z + Math.sin(st.h) * L2;
      const rx = st.x - Math.cos(st.h) * L2, rz = st.z - Math.sin(st.h) * L2;
      sim.sF = P.locate(fx, fz, loc.s).s;
      sim.sR = P.locate(rx, rz, loc.s).s;
      // 뒷축 · 피견인차(트레일러) 축
      const wb2 = spec.wb / 2;
      const la = P.locate(st.x - Math.cos(st.h) * wb2, st.z - Math.sin(st.h) * wb2, loc.s);
      sim.sA = la.s; sim.latA = la.lat;
      if (sim.tow && sim.tow.active) { const lt = P.locate(sim.tow.ax, sim.tow.az, loc.s); sim.sT = lt.s; sim.latT = lt.lat; }
      else { sim.sT = null; sim.latT = null; }
      return loc;
    };
    sim.reset();
    return sim;
  };

  /* 검지선 접촉 판정: 모든 바퀴(피견인·트레일러 포함)의 접지면 모서리 — 구간별 허용 폭(halfWAt)+구역(zones) 기준 */
  EX.checkContact = function (course, sim) {
    const P = course.P, st = sim.st, spec = sim.spec;
    let maxEx = 0, hit = null;
    const patches = wheelPatches(sim, spec, st).concat(towWheelPatches(sim.tow, spec, st));
    for (const p of patches) {
      for (const c of p.corners) {
        const loc = P.locate(c[0], c[1], sim.sHint);
        const ex = EX.excessAt(course, loc.s, loc.lat);
        if (ex > maxEx) { maxEx = ex; hit = { wheel: p.wheel, s: loc.s, lat: loc.lat, ex }; }
      }
    }
    return { hit: !!hit, maxEx, info: hit };
  };

  EX.deduct = function (sim, pts, name, code) {
    if (sim.finished) return;
    sim.score = Math.max(0, sim.score - pts);
    const entry = { t: sim.t, pts, name, code: code || name };
    sim.log.push(entry);
    if (sim.onToast) sim.onToast('−' + pts + ' ' + entry.code, false, entry);
    if (sim.onDeduct) sim.onDeduct(pts, entry);
  };
  EX.setDQ = function (sim, reason) {
    if (sim.dq) return;
    sim.dq = true; sim.dqReason = reason;
    if (sim.onToast) sim.onToast('실격: ' + reason + ' (연습 계속)', true);
  };

  function prepStops(step) {
    const stops = (step.rule && step.rule.stops) || [];
    return stops.map(s => {
      const o = Object.assign({ hold: 0.7, holdT: 0, hit: false }, s);
      if (s.frontFrom != null) { o.k = 'sF'; o.c0 = s.frontFrom; o.c1 = s.frontTo; }
      else if (s.frontS != null) { o.k = 'sF'; o.c0 = s.frontS - s.win; o.c1 = s.frontS + 0.5; }
      else if (s.centerFrom != null) { o.k = 'sC'; o.c0 = s.centerFrom; o.c1 = s.centerTo; }
      else if (s.centerS != null) { o.k = 'sC'; o.c0 = s.centerS - s.win; o.c1 = s.centerS + s.win; }
      else if (s.axFrom != null) { o.k = 'sA'; o.c0 = s.axFrom; o.c1 = s.axTo; }
      else { o.k = 'sC'; o.c0 = -1e9; o.c1 = 1e9; }
      return o;
    });
  }
  function stopCondOK(o, sim) {
    const v = sim[o.k];
    if (v < o.c0 || v > o.c1) return false;
    if (o.latFrom != null && (sim.latC < o.latFrom || sim.latC > o.latTo)) return false;
    if (o.rearLatFrom != null) {
      if (sim.latA < o.rearLatFrom || sim.latA > o.rearLatTo) return false;
      if (o.rearSFrom != null && (sim.sA < o.rearSFrom || sim.sA > o.rearSTo)) return false;
    }
    if (o.trlLatFrom != null) {
      if (sim.latT == null || sim.latT < o.trlLatFrom || sim.latT > o.trlLatTo) return false;
      if (o.trlSFrom != null && (sim.sT < o.trlSFrom || sim.sT > o.trlSTo)) return false;
    }
    return true;
  }

  /* 수동 주행 1프레임 */
  EX.stepManual = function (sim, dt, input) {
    const course = sim.course, spec = sim.spec, st = sim.st;
    dt = Math.min(dt, 0.05);
    if (sim.finished) {
      EX.integrate(st, spec, dt, 0, 1, 0);
      sim.locate(); EX.updateTow(sim.tow, st, spec);
      return;
    }
    let motor = 0, brake = 0;
    if (sim.gear === 'D') { if (input.fwd) motor = 1; if (input.rev) brake = 1; }
    else if (sim.gear === 'R') { if (input.fwd) motor = -0.85; if (input.rev) brake = 1; }
    else if (sim.gear === 'P') brake = 1;
    if (input.hand) brake = 1;
    if (motor > 0 && input.cap && st.v >= input.cap) motor = 0;
    const steerCmd = U.clamp(input.steer, -1, 1) * spec.maxSteer;
    EX.integrate(st, spec, dt, motor, brake, steerCmd);
    sim.locate();
    EX.updateTow(sim.tow, st, spec);

    if (!sim.started && Math.abs(st.v) > 0.05) sim.started = true;
    if (sim.started) sim.t += dt;
    sim.stepT += dt;
    sim.stepMaxV = Math.max(sim.stepMaxV, Math.abs(st.v) * 3.6);

    const step = course.steps[sim.stepIdx];
    // 검지선 접촉
    sim.lineCd -= dt;
    const ct = EX.checkContact(course, sim);
    if (ct.hit && sim.lineCd <= 0) {
      EX.deduct(sim, step.pen || 5, step.name + ' 검지선 접촉', '검지선 접촉');
      sim.lineCd = 2.4;
      if (sim.onLineHit) sim.onLineHit(ct.info);
    }
    if (ct.maxEx > 1.15) EX.setDQ(sim, '차로 이탈');
    // 교통콘 접촉 (2종 소형 연속진로전환)
    if (course.cones && course.cones.length) {
      sim.coneCd -= dt;
      if (sim.coneCd <= 0) {
        const L2 = spec.L / 2, fx = st.x + Math.cos(st.h) * L2, fz = st.z + Math.sin(st.h) * L2;
        const pts = [[st.x, st.z], [st.x - Math.cos(st.h) * L2, st.z - Math.sin(st.h) * L2], [fx, fz]];
        let hitCone = false;
        for (const cn of course.cones) {
          const cp = sim.P.pt(cn.s, cn.lat);
          for (const p of pts) if (Math.hypot(p[0] - cp.x, p[1] - cp.z) < 0.3) { hitCone = true; break; }
          if (hitCone) break;
        }
        if (hitCone) { EX.deduct(sim, step.pen || 10, '연속진로전환 교통콘 접촉', '교통콘 접촉'); sim.coneCd = 2.0; }
      }
    }

    // 규칙: 출발 시간
    if (step.rule && step.rule.startWithin && !sim.started && !sim.startedPen && sim.t > step.rule.startWithin) {
      sim.startedPen = true; EX.deduct(sim, 5, '출발 지연 (20초 초과)', '출발 지연');
    }
    // 규칙: 정지 구역
    if (step.rule && step.rule.stops) {
      let arr = sim.stopState[sim.stepIdx];
      if (!arr) { arr = prepStops(step); sim.stopState[sim.stepIdx] = arr; }
      for (const sdef of arr) {
        if (stopCondOK(sdef, sim)) {
          if (Math.abs(st.v) < 0.12) {
            sdef.holdT += dt;
            if (sdef.holdT >= sdef.hold) { sdef.hit = true; if (sim.onStopHit) sim.onStopHit(sdef); }
          } else sdef.holdT = 0;
        } else sdef.holdT = 0;
      }
    }
    // 규칙: 돌발상황
    if (step.rule && step.rule.sudden) {
      if (!sim.sudden) sim.sudden = { armed: false, t: 0, stopped: false, hold: 0, ok: false, failed: false };
      const sd = step.rule.sudden, su = sim.sudden;
      if (!su.armed && sim.sF >= sd.triggerS) { su.armed = true; su.t = 0; if (sim.onSudden) sim.onSudden(); }
      if (su.armed && !su.stopped) {
        su.t += dt;
        if (Math.abs(st.v) < 0.12) { su.stopped = true; su.hold = 0; }
        else if (su.t > sd.within) { su.failed = true; su.stopped = true; su.hold = 0; EX.deduct(sim, step.claim || 10, '돌발 급정지·비상점멸등 미이행', '돌발 급정지·비상등 미이행'); }
      }
      if (su.armed && su.stopped && !su.failed && !su.ok) { su.hold += dt; if (su.hold >= sd.hold) su.ok = true; }
    }

    // 단계 완료 판정
    let done;
    if (step.done) done = step.done(sim);
    else if (step.completeOnStop) {
      const arr = sim.stopState[sim.stepIdx] || [];
      done = arr.length > 0 && arr.every(s => s.hit) && Math.abs(st.v) < 0.15;
    } else done = step.rev ? (sim.sC <= step.s1) : (sim.sC >= step.s1);
    if (done) EX.completeStep(sim);
  };

  EX.completeStep = function (sim) {
    const course = sim.course, step = course.steps[sim.stepIdx];
    if (step.tl && sim.stepT > step.tl) EX.deduct(sim, step.pen || 5, step.name + ' 지정시간 초과', '지정시간 초과');
    if (step.rule && step.rule.stops) {
      let arr = sim.stopState[sim.stepIdx];
      if (!arr) arr = prepStops(step);
      for (const sdef of arr) if (!sdef.hit) {
        let code;
        if (sdef.label.indexOf('경사로') >= 0) code = '경사로 정지 미준수';
        else if (sdef.label.indexOf('확인선') >= 0) code = sdef.label.replace(' 접촉', '') + ' 미접촉';
        else code = sdef.label + ' 미이행';
        EX.deduct(sim, step.claim || 5, sdef.label + ' 미이행', code);
      }
    }
    if (step.rule && step.rule.sudden) {
      const su = sim.sudden;
      if (!su || !su.ok) EX.deduct(sim, step.claim || 10, '돌발 급정지·비상점멸등 미이행', '돌발 급정지·비상등 미이행');
    }
    if (step.rule && step.rule.minSpeed && sim.stepMaxV < step.rule.minSpeed) {
      EX.deduct(sim, step.pen || 5, step.name + ' 최저 속도 미달 (' + step.rule.minSpeed + 'km/h 이상)', step.rule.minSpeed >= 20 ? '기어변속/가속 20km/h 미달' : '최저속도 미달');
    }
    if (step.badge) sim.badgeTimes[step.badge] = sim.stepT;
    if (step.detach && sim.tow) sim.tow.active = false;
    if (step.onComplete) step.onComplete(sim);
    sim.stepIdx++;
    sim.stepT = 0; sim.stepMaxV = 0;
    if (step.rule && step.rule.sudden) sim.sudden = null;
    if (sim.stepIdx >= course.steps.length) {
      sim.finished = true;
      sim.finishTime = sim.t;
      if (sim.onFinish) sim.onFinish();
    } else if (sim.onStep) sim.onStep(sim.stepIdx);
  };

  /* ═════════════ 자동 시연 궤적 생성 ═════════════
     course.plan : 자동 시연 명령 목록
       { step, to, vmax, wait }            — 경로를 따라 전진 (s ≥ to 까지)
       { step, rev:true, to, vmax, wait }  — 경로를 따라 후진 (s ≤ to 까지)
       { step, script:[...], wait }        — 국소 조종 스크립트 {d, k, len, v} | {d, k, deg} | {wait}
       { step, key:<fn> }                  — 키프레임(겸인차 궤적 등) 별도 생성
     각 명령은 끝에서 정지 후 wait 초 대기한다. */
  EX.buildTrajectory = function (course) {
    const spec = course.spec, P = course.P, dt = 1 / 60;
    // 가이드 경로(파란선) 곡률 미리 계산
    const GN = Math.ceil(P.L / 0.5) + 1;
    const G = new Array(GN);
    for (let i = 0; i < GN; i++) {
      const s = Math.min(P.L, i * 0.5);
      G[i] = P.pt(s, P.guideLat(s));
    }
    function curvAt(s, dir) {
      let maxK = 0;
      const look = Math.max(2.0, spec.wb * 0.9);
      for (let d = 0.5; d < look; d += 0.5) {
        const iA = U.clamp(Math.round((s + dir * d) / 0.5), 1, GN - 2);
        const iB = U.clamp(Math.round((s + dir * (d + 1.0)) / 0.5), 1, GN - 2);
        const ha = Math.atan2(G[iA + 1].z - G[iA - 1].z, G[iA + 1].x - G[iA - 1].x);
        const hb = Math.atan2(G[iB + 1].z - G[iB - 1].z, G[iB + 1].x - G[iB - 1].x);
        const k = Math.abs(U.wrap(hb - ha)) / Math.max(0.01, Math.abs((iB - iA) * 0.5));
        if (k > maxK) maxK = k;
      }
      return maxK;
    }

    const st = { x: P.at(0).x, z: P.at(0).z, h: P.at(0).h, v: 0, steer: 0, dist: 0 };
    const tow = EX.makeTow(course, spec);
    EX.resetTow(tow, st, spec);
    const frames = [];
    const steps = course.steps;
    const stepStart = [0];
    const badgeTimes = {}, badgeStep = {}, stepDur = [];
    let curStep = 0, tNow = 0, sHint = 0;
    let maxEx = 0, maxExAt = 0;
    let finished = false;

    const pushF = (stepIdx) => {
      const loc = P.locate(st.x, st.z, sHint); sHint = loc.s;
      const y = P.y(loc.s);
      const pitch = Math.atan2(P.y(Math.min(P.L, loc.s + 0.6)) - P.y(Math.max(0, loc.s - 0.6)), 1.2);
      frames.push(st.x, st.z, st.h, st.steer, st.v, stepIdx, y, pitch, tow ? tow.h : 0, tow ? tow.cx : 0, tow ? tow.cz : 0, tow ? (tow.active ? 1 : 0) : 0);
      const simTmp = { st, spec, tow, sHint };
      const ct = EX.checkContact(course, simTmp);
      if (ct.maxEx > maxEx) { maxEx = ct.maxEx; maxExAt = loc.s; }
      tNow += dt;
    };
    const closeStepsUpTo = (stepIdx) => {
      while (curStep < stepIdx) {
        if (steps[curStep].badge) { badgeTimes[steps[curStep].badge] = tNow - (stepStart[curStep] || 0); badgeStep[steps[curStep].badge] = curStep; }
        stepDur[curStep] = tNow - (stepStart[curStep] || 0);
        if (steps[curStep].detach && tow) tow.active = false;
        curStep++; stepStart[curStep] = tNow;
      }
    };
    const hold = (stepIdx, secs) => {
      const n = Math.round(secs / dt);
      for (let i = 0; i < n; i++) {
        st.v = 0; EX.integrate(st, spec, dt, 0, 1, st.steer);
        EX.updateTow(tow, st, spec);
        pushF(stepIdx);
      }
    };
    // 경로 추종 한 프레임 (dir=+1 전진 / -1 후진). 반환: true 면 도착
    const follow = (stepIdx, dir, targetS, vmax) => {
      const loc = P.locate(st.x, st.z, sHint); sHint = loc.s;
      const s = loc.s;
      const remain = (targetS - s) * dir;
      if (remain <= 0.03) return true;
      let motor = 0, brake = 0;
      let vT = Math.min(vmax, Math.sqrt(0.9 / Math.max(0.0008, curvAt(s, dir))) * 0.92);
      vT = Math.min(vT, Math.sqrt(2 * 2.8 * Math.max(0, remain - 0.02)));
      const ldk = spec.ldK || 1;
      const Ld = U.clamp((1.0 + spec.wb * 0.55 + 0.7 * Math.abs(st.v)) * ldk, Math.max(0.55, spec.wb * 0.6 * ldk), 7.5);
      const ts = U.clamp(s + dir * Ld, 0, P.L);
      const tp = P.pt(ts, P.guideLat(ts));
      let alpha;
      if (dir > 0) alpha = U.wrap(Math.atan2(tp.z - st.z, tp.x - st.x) - st.h);
      else alpha = U.wrap(Math.atan2(tp.z - st.z, tp.x - st.x) - (st.h + Math.PI));
      let sc = Math.atan2(2 * spec.wb * Math.sin(alpha) / Ld, 1);
      if (dir < 0) {
        sc = -sc;
        if (tow && tow.active && tow.kind === 'trailer') {
          // 세미트레일러 후진 안정화 제어: 트레일러 헤딩 오차를 줄이도록 견인차 헤딩 목표를 계산
          const ph = P.at(s).h;
          const tl = P.locate(tow.ax, tow.az, s);
          const th = U.wrap(tow.h - ph);
          const thDes = U.clamp(0.12 * tl.lat, -0.4, 0.4);
          const G = EX.SPECS.trailer.wb;
          const lam = U.clamp(0.45 * G / Math.max(0.3, Math.abs(st.v)) * (th - thDes), -0.5, 0.5);
          const hTarget = ph + th + lam;
          const hErrT = U.wrap(hTarget - st.h);
          const rate = U.clamp(1.2 * hErrT, -1, 1);
          sc = Math.atan(spec.wb * rate / Math.min(-0.3, st.v)) / spec.maxSteer;
        }
      }
      const steerCmd = U.clamp(sc, -spec.maxSteer, spec.maxSteer);
      const dv = vT - Math.abs(st.v);
      if (dv > 0.03) motor = dir * U.clamp(dv / 1.0, 0, 1);
      else if (dv < -0.03) brake = U.clamp(-dv / 1.6, 0.12, 1);
      else motor = dir * 0.22;
      if (dir * st.v < -0.05 && motor * dir > 0) { brake = 1; motor = 0; }
      EX.integrate(st, spec, dt, motor, brake, steerCmd);
      EX.updateTow(tow, st, spec);
      pushF(stepIdx);
      return false;
    };
    // 조종 스크립트 실행 — 같은 방향 구간은 정지하지 않고 이어 달린다. 방향이 바뀔 때만 정지 후 전환.
    const runScript = (stepIdx, script) => {
      for (let si = 0; si < script.length; si++) {
        const seg = script[si];
        if (seg.wait != null) { hold(stepIdx, seg.wait); continue; }
        const dir = seg.d || 1, vT = seg.v || 1.5;
        const steerCmd = U.clamp(seg.k || 0, -1, 1) * spec.maxSteer;
        if (dir * st.v < -0.03) {
          // 반대 방향으로 가고 있으면 제자리 정지 후 출발
          let g0 = 0; while (Math.abs(st.v) > 0.02 && g0++ < 300) { EX.integrate(st, spec, dt, 0, 1, st.steer); EX.updateTow(tow, st, spec); pushF(stepIdx); }
        }
        let remain = seg.len != null ? seg.len : Math.abs(seg.deg) * DEG * spec.wb / Math.max(0.05, Math.abs(Math.tan(steerCmd)));
        let guard = 0;
        while (remain > 1e-4 && guard++ < 60 * 120) {
          let motor = 0, brake = 0;
          if (dir * st.v < -0.03) brake = 1;
          else {
            const sp = Math.abs(st.v);
            if (sp < vT - 0.04) motor = dir * U.clamp((vT - sp) * 2.4 + 0.25, 0.25, 1);
            else if (sp > vT + 0.12) brake = U.clamp((sp - vT) * 2.0, 0.2, 1);
            else motor = dir * 0.25;
          }
          EX.integrate(st, spec, dt, motor, brake, steerCmd);
          EX.updateTow(tow, st, spec);
          remain -= Math.abs(st.v) * dt;
          pushF(stepIdx);
        }
        const nxt = script[si + 1];
        const nextDir = nxt && nxt.wait == null ? (nxt.d || 1) : null;
        if (nextDir !== dir) {
          // 마지막 구간이거나 다음 구간이 반대 방향이면 완전히 정지
          let g2 = 0;
          while (Math.abs(st.v) > 0.02 && g2++ < 240) { EX.integrate(st, spec, dt, 0, 1, steerCmd); EX.updateTow(tow, st, spec); pushF(stepIdx); }
        }
        if (seg.dwell) hold(stepIdx, seg.dwell);
      }
    };

    const plan = course.plan || [{ step: 0, to: P.L - 1, vmax: 6, wait: 1 }];
    for (const it of plan) {
      if (it.step != null && it.step > curStep) closeStepsUpTo(it.step);
      const stepIdx = U.clamp(it.step != null ? it.step : curStep, 0, steps.length - 1);
      if (it.key) { it.key({ st, tow, pushF, hold, stepIdx, spec, P, course, setPose: (x, z, h, steer, v) => { st.x = x; st.z = z; st.h = h; st.steer = steer; st.v = v; } }); continue; }
      if (it.script) { runScript(stepIdx, it.script); if (it.wait) hold(stepIdx, it.wait); continue; }
      // 경로 추종
      const dir = it.rev ? -1 : 1;
      let guard = 0;
      while (guard++ < 60 * 240) {
        const arrived = follow(stepIdx, dir, it.to, it.vmax || 6);
        if (arrived) break;
        if (it.stopAt && it.stopAt(frames.length, tNow)) break;
      }
      // 도착 정지 (roll: 정지하지 않고 다음 명령으로 이어 달림)
      if (!it.roll) {
        let g2 = 0;
        while (Math.abs(st.v) > 0.03 && g2++ < 240) { EX.integrate(st, spec, dt, 0, 1, st.steer); EX.updateTow(tow, st, spec); pushF(stepIdx); }
        hold(stepIdx, it.wait != null ? it.wait : 1.2);
      }
    }
    closeStepsUpTo(steps.length - 1);
    if (steps[steps.length - 1].badge && badgeTimes[steps[steps.length - 1].badge] == null) {
      badgeTimes[steps[steps.length - 1].badge] = tNow - (stepStart[steps.length - 1] || 0);
      badgeStep[steps[steps.length - 1].badge] = steps.length - 1;
    }
    const stride = 12;
    return {
      dt, stride, n: frames.length / stride, data: new Float32Array(frames), duration: frames.length / stride * dt,
      stepStart, badgeTimes, badgeStep, maxEx, maxExAt, finalStep: curStep, len: steps.length
    };
  };

  /* 궤적 보간 */
  EX.sampleTraj = function (traj, t) {
    const f = U.clamp(t / traj.dt, 0, traj.n - 1.001);
    const i = Math.floor(f), a = f - i, d = traj.data, S = traj.stride;
    const o = i * S, p = (i + 1) * S;
    const L = (k) => d[o + k] + (d[p + k] - d[o + k]) * a;
    return {
      x: L(0), z: L(1), h: L(2), steer: L(3), v: L(4), stepIdx: Math.round(d[o + 5]), y: L(6), pitch: L(7),
      towH: L(8), towX: L(9), towZ: L(10), towActive: d[p + 11] > 0.5, towActiveNow: d[o + 11] > 0.5
    };
  };
})(window);
