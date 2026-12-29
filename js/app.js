/* GitHub Pages 3D 운전면허 기능시험 — 앱 런타임 (렌더러 · PiP 거울 · 카메라 · UI · 입력) */
(function (W) {
  'use strict';
  const EX = W.EX, U = EX.U, $ = U.$;
  const THREE = W.THREE;

  const S = {
    licId: 'large', course: null, world: null, vehicle: null, towObj: null,
    sim: null, traj: null, trajT: 0, trajSpeed: 1, trajPlaying: true,
    mode: 'drive', camMode: 'diag', zoom: 1, orbitAz: 2.36, orbitEl: 0.42, mapAz: 0.42,
    camYaw: 0, camPitch: 0, camPtrs: new Map(), camDragId: null, camPinchD: 0, camMoved: 0, dragX: 0, dragY: 0,
    showTrail: false, showGuide: true, showMirror: true, showBanner: true, sound: true, showCtl: true,
    keys: {}, ped: { gas: new Set(), brake: new Set() },
    wheelDeg: 0, wheelPtr: null, wheelAng: 0, wheelDragging: false, wheelLatch: false,
    blink: 0, hazard: false, stepSel: 0,
    dragging: false, dragX: 0, dragY: 0,
    pipRects: {}, mirrorCams: {}, pipEls: {},
    rollDist: 0, prevV: 0, lastHud: 0, lastStepShown: -1, lastScore: -1,
    hintT: 0, showHint: false, trailCount: 0, trailLastX: 0, trailLastZ: 0, trailMesh: null,
    audio: null, time: 0, firstDrive: false, ready: false,
    lastWheelShown: null, lastFwShown: null, lastStepShownUi: null, lastGearSeen: null,
    // v14
    showMini: true, mini: null, miniCtx: null, miniStep: -1, miniSubTxt: '',
    camSnap: true, smPos: null, smQuat: null,
    cdT: 0, cdActive: false, lastCdNum: -1, lastTickHalf: -1, lastLogLen: -1,
    deductT: 0, scorePulseT: 0
  };
  W.__exam = S;

  let renderer, canvas, camera, wheelRotEl = null;
  function moveToward(cur, tgt, step) { return cur < tgt ? Math.min(tgt, cur + step) : Math.max(tgt, cur - step); }
  /* 터치 핸들 셀프 센터링 — 손을 떼면 0°로 부드럽게 복귀 (정지 시 450°→0° 약 0.4초, 속도가 빠를수록 조금 더 빠르게) */
  function selfCenterStep(deg, dt, spdK) {
    if (!deg) return 0;
    const rate = U.clamp(Math.abs(deg) * 10, 520, 1500) * (spdK || 1) * dt;
    return Math.abs(deg) <= rate ? 0 : deg - Math.sign(deg) * rate;
  }

  /* ───────────── 사운드 (v14: EX.Audio Web Audio 엔진) ───────────── */
  function ensureAudio() { if (EX.Audio) EX.Audio.unlock(); }
  function blip(freq, dur, type, vol, slideTo) { if (EX.Audio) EX.Audio.tone(freq || 330, dur || 0.1, type || 'square', vol == null ? 0.09 : vol, slideTo, 0); }
  function updateAudio(speed, active, throttle) {
    if (!EX.Audio) return;
    EX.Audio.updateEngine(speed, throttle, S.sim ? S.sim.spec.vmax : 16);
  }

  /* ───────────── 종목 로드 ───────────── */
  function disposeWorld() {
    if (S.world && S.world.scene) {
      S.world.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) { if (m.map && !m.map.__shared) m.map.dispose(); m.dispose(); }
        }
      });
    }
    S.world = null; S.vehicle = null; S.towObj = null;
    S.mini = null;
  }

  function loadLicense(id) {
    const course = EX.prepareCourse(EX.COURSES[id]);
    S.licId = id; S.course = course;
    disposeWorld();
    S.world = EX.buildWorld(course);
    S.vehicle = EX.buildVehicle(course.specKey);
    S.world.scene.add(S.vehicle.root);
    if (course.spec.towed) { S.towObj = EX.buildTowedCar(); S.world.scene.add(S.towObj.root); }
    else if (course.spec.trailer) { S.towObj = EX.buildTrailer(); S.world.scene.add(S.towObj.root); }
    S.sim = EX.createSim(course);
    S.sim.onToast = (txt, ok, entry) => { toast(txt, ok ? 'ok' : 'bad'); };
    S.sim.onDeduct = (pts, entry) => { if (EX.Audio) EX.Audio.deduct(); flashDeduct(pts, entry); S.scorePulseT = 0.7; };
    S.sim.onFinish = () => showFinish();
    S.sim.onSudden = () => { toast('돌발! 즉시 정지하세요', 'bad'); if (EX.Audio) EX.Audio.sudden(); };
    S.sim.onReset = () => { S.rollDist = 0; clearTrail(); S.lastLogLen = -1; renderLedger(); };
    S.sim.onStopHit = (sdef) => { if (EX.Audio) EX.Audio.stopBeep(); toast('✓ ' + sdef.label, 'ok'); };
    S.sim.onLineHit = (info) => { if (S.world && S.world.flashSensors) S.world.flashSensors(info); };
    S.sim.onStep = (idx) => {
      const st = S.course.steps[idx];
      if (st) { toast('통과 → ' + st.n + '. ' + st.name, 'ok'); if (EX.Audio) EX.Audio.stepDone(); }
    };
    S.traj = null; S.trajT = 0; S.trajPlaying = true; S.trajSpeed = 1;
    S.lastStepShown = -1; S.lastScore = -1; S.firstDrive = false;
    S.showHint = (S.mode === 'drive');
    S.rollDist = 0; S.prevV = 0;
    S.lastLogLen = -1; S.lastTickHalf = -1; S.scorePulseT = 0;
    S.camSnap = true; S.miniStep = -1;
    resetDriveCtl();
    S.camYaw = 0; S.camPitch = 0; S.zoom = 1; updateViewState();
    syncCamButtons();
    const dg = $('dGears'); if (dg) dg.classList.toggle('no-steps', course.spec.trans !== 'manual');
    clearTrail();
    // UI 메타
    $('brandTitle').textContent = course.name + ' 기능시험 3D';
    document.title = course.name + ' 기능시험 3D — 3D 운전면허 기능시험';
    $('licSel').value = id;
    $('scLimit').textContent = U.fmtTime(course.totalTime);
    if ($('scPass')) $('scPass').textContent = '합격 기준 ' + course.pass + '점';
    buildBadges(); buildMapCard(); buildPills(course.steps.length); buildMiniStatic(); renderLedger();
    $('finish').hidden = true; $('sudden').hidden = true;
    updateModeButtons();
    layoutPips(true);
    if (S.mode === 'auto' || S.mode === 'map') ensureTraj();
    if (S.mode === 'auto') S.trajT = 0;
    S.prevV = 0;
    const qs = new URLSearchParams(W.location.search);
    if (S.mode === 'drive' && qs.get('countdown') !== '0') startCountdown(3);
    else cancelCountdown(false);
    requestAnimationFrame(() => { $('loading').hidden = true; S.ready = true; });
  }

  function ensureTraj() {
    if (!S.traj && S.course) {
      S.traj = EX.buildTrajectory(S.course);
    }
    return S.traj;
  }

  /* ───────────── 운전 조작 상태 (핸들 · 기어 · 등화 · 페달) ───────────── */
  function driveInput() { // 첫 조작 → 키 힌트 배지 페이드 + 카운트다운 즉시 스킵
    if (S.showHint) { S.showHint = false; $('hint').classList.remove('show'); }
    if (S.cdActive) cancelCountdown(false);
  }
  function resetDriveCtl() {
    S.wheelDeg = 0; S.wheelLatch = false; S.wheelDragging = false; S.wheelPtr = null;
    S.blink = 0; S.hazard = false; S.stepSel = 0;
    S.ped.gas.clear(); S.ped.brake.clear();
    const pg = $('pedGas'), pb = $('pedBrake');
    if (pg) pg.classList.remove('down'); if (pb) pb.classList.remove('down');
    const dg = $('dGears'); if (dg) dg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === 'D'));
    updateWheelUI(true);
  }
  function setGear(g) {
    if (!S.sim) return;
    S.sim.gear = g; S.sim.stopSwitch = 0;
    if ((g === 'P' || g === 'N') && Math.abs(S.sim.st.v) < 0.5) S.sim.st.v = 0;
    blip(g === 'R' ? 250 : 330, 0.07, 'square');
    S.lastGearSeen = null;
  }
  function toggleBlink(dir) {
    S.blink = S.blink === dir ? 0 : dir;
    blip(S.blink ? 540 : 300, 0.05, 'square');
  }
  function toggleHazard() {
    S.hazard = !S.hazard;
    blip(600, 0.06, 'square');
  }
  function honk() {
    ensureAudio();
    if (EX.Audio) EX.Audio.horn();
  }
  function centerWheel() {
    S.wheelDeg = 0; S.wheelLatch = false;
    if (S.sim) S.sim.st.steer = 0;
    updateWheelUI(true);
  }
  function setStep(n) {
    if (!S.sim) return;
    if (S.sim.spec.trans !== 'manual') return;
    S.stepSel = S.stepSel === n ? 0 : n;
    blip(480, 0.05, 'square');
  }
  function updateWheelUI(force) {
    const w = Math.round(S.wheelDeg);
    if (force || S.lastWheelShown !== w) {
      S.lastWheelShown = w;
      if (wheelRotEl) wheelRotEl.setAttribute('transform', 'rotate(' + w + ')');
      const wd = $('wheelDegNum'); if (wd) wd.textContent = '핸들 ' + (w > 0 ? '+' : '') + w + '°';
      const ww = $('wheelWrap'); if (ww) ww.setAttribute('aria-valuenow', String(w));
    }
    const fw = S.sim ? Math.round(S.sim.st.steer * 180 / Math.PI) : 0;
    if (force || S.lastFwShown !== fw) {
      S.lastFwShown = fw;
      const sn = $('steerNum'); if (sn) sn.textContent = (fw > 0 ? '+' : '') + fw + '°';
    }
  }

  /* ───────────── 모드 ───────────── */
  function setMode(mode) {
    if (mode === S.mode) return;
    const prev = S.mode;
    S.mode = mode;
    updateModeButtons();
    document.body.classList.remove('mode-auto', 'mode-drive', 'mode-map');
    document.body.classList.add('mode-' + mode);
    if (mode === 'auto') {
      ensureTraj();
      if (S.trajT >= S.traj.duration - 0.05) S.trajT = 0;
      S.trajPlaying = true; updatePlayBtn();
    }
    if (mode === 'drive') {
      if (prev === 'auto') { S.trajPlaying = false; updatePlayBtn(); }
      S.showHint = true; S.firstDrive = true;
      $('finish').hidden = true;
      S.sim.reset();
      resetDriveCtl();
      driveHintShow();
    }
    if (mode !== 'drive' && S.vehicle) { S.vehicle.setSignal(false, false, false, false); S.vehicle.setReverse(false); }
    if (mode !== 'drive' && EX.Audio) EX.Audio.updateEngine(0, false, 16);
    S.camSnap = true;
    if (mode === 'map') { ensureTraj(); }
    $('sudden').hidden = true;
    layoutPips(true);
  }
  function driveHintShow() {
    const h = $('hint'); if (S.showHint && S.mode === 'drive') h.classList.add('show'); else h.classList.remove('show');
  }
  function updateModeButtons() {
    document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === S.mode));
  }
  function updatePlayBtn() {
    const b = $('tlPlay');
    b.textContent = S.trajPlaying ? '❚❚ 일시정지' : '▶ 재생';
  }

  /* ───────────── PiP 레이아웃 ───────────── */
  function setupPips() {
    S.pipEls = { LR: $('pipLR'), LF: $('pipLF'), RR: $('pipRR'), RF: $('pipRF'), bumper: $('pipBumper') };
    for (const k of ['LR', 'LF', 'RR', 'RF', 'bumper']) {
      S.mirrorCams[k] = new THREE.PerspectiveCamera(k === 'bumper' ? 56 : 42, 1.5, 0.05, 500);
    }
  }
  function layoutPips(force) {
    for (const k of ['LR', 'LF', 'RR', 'RF', 'bumper']) {
      const el = S.pipEls[k]; if (!el) continue;
      const r = el.getBoundingClientRect();
      S.pipRects[k] = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
      const c = S.mirrorCams[k]; if (c && r.height > 0) { c.aspect = r.width / r.height; c.updateProjectionMatrix(); }
    }
  }

  /* ───────────── 바퀴 자취 (InstancedMesh) ───────────── */
  const TRAIL_MAX = 1400;
  function initTrail() {
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x0b0d11, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    S.trailMesh = new THREE.InstancedMesh(geo, mat, TRAIL_MAX);
    S.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    S.trailMesh.count = 0; S.trailMesh.frustumCulled = false;
    S.trailMesh.renderOrder = 2;
    S.trailObj = new THREE.Object3D();
  }
  function clearTrail() { if (S.trailMesh) { S.trailMesh.count = 0; S.trailCount = 0; S.trailMesh.instanceMatrix.needsUpdate = true; } }
  function dropTrail(pose) {
    if (!S.showTrail || !S.trailMesh) return;
    if (S.trailCount >= TRAIL_MAX - 8) return;
    const spec = S.sim.spec;
    const ch = Math.cos(pose.h), sh = Math.sin(pose.h), cy = (pose.y || 0) + 0.055;
    const ax = spec.track === 0 ? [0] : [1, -1];
    for (let ai = 0; ai < 2; ai++) {
      const lx = ai === 0 ? spec.wb / 2 : -spec.wb / 2;
      const ang = pose.h + (ai === 0 ? pose.steer : 0);
      for (const sd of ax) {
        const z = sd * spec.track / 2;
        const wx = pose.x + ch * lx - sh * z, wz = pose.z + sh * lx + ch * z;
        const o = S.trailObj;
        o.position.set(wx, cy, wz);
        o.rotation.set(0, -ang, 0);
        o.scale.set(0.72, 1, Math.max(0.2, spec.tw + 0.08));
        o.updateMatrix();
        S.trailMesh.setMatrixAt(S.trailCount++, o.matrix);
      }
    }
    S.trailMesh.count = S.trailCount;
    S.trailMesh.instanceMatrix.needsUpdate = true;
  }

  /* ───────────── 토스트 ───────────── */
  function toast(txt, cls) {
    const box = $('toasts');
    const el = U.el('div', 'tt' + (cls ? ' ' + cls : ''), txt);
    box.appendChild(el);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 2800);
  }

  /* ───────────── 감점 플로팅 팝업 · 점수 원장 (v14) ───────────── */
  let deductTimer = 0;
  function flashDeduct(pts, entry) {
    const pop = $('deductPop');
    if (!pop) return;
    $('deductPts').textContent = '−' + pts + '점';
    $('deductTxt').textContent = (entry && entry.code) || '';
    pop.hidden = false;
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
    clearTimeout(deductTimer);
    deductTimer = setTimeout(() => { pop.hidden = true; pop.classList.remove('show'); }, 1500);
  }
  function renderLedger() {
    const box = $('scLedger'); if (!box) return;
    const sim = S.sim; if (!sim) { box.innerHTML = ''; return; }
    const log = sim.log || [];
    if (!log.length) {
      box.innerHTML = '<div class="sc-led none"><span>감점 없음</span><i>100점 유지</i></div>';
      return;
    }
    const last = log.slice(-3).reverse();
    box.innerHTML = last.map(l =>
      '<div class="sc-led"><b>−' + l.pts + '</b><span>' + (l.code || l.name) + '</span><i>' + U.fmtTime(l.t) + '</i></div>'
    ).join('');
  }

  /* ───────────── 시험 시작 카운트다운 (입력 차단 없음 · 첫 조작 즉시 스킵) ───────────── */
  let cdEndTimer = 0;
  function startCountdown(sec) {
    const el = $('countdown'); if (!el) return;
    S.cdT = sec || 3; S.cdActive = true; S.lastCdNum = -1;
    el.hidden = false; el.classList.remove('go');
    $('cdNum').textContent = String(Math.ceil(S.cdT));
    clearTimeout(cdEndTimer);
  }
  function cancelCountdown(grant) {
    const el = $('countdown');
    if (el) { el.hidden = true; el.classList.remove('go'); }
    if (S.cdActive) {
      S.cdActive = false; S.cdT = 0;
      if (grant) { toast('시험 시작!', 'ok'); if (EX.Audio && EX.Audio.unlocked) EX.Audio.chimeStart(); }
    } else if (el) el.hidden = true;
  }
  function stepCountdown(dt) {
    if (!S.cdActive) return;
    S.cdT -= dt;
    const el = $('countdown'); if (!el) { S.cdActive = false; return; }
    if (S.cdT <= -0.55) {
      S.cdActive = false; el.hidden = true; el.classList.remove('go');
      toast('시험 시작!', 'ok');
      if (EX.Audio && EX.Audio.unlocked) { EX.Audio.chimeStart(); EX.Audio.speak('시험을 시작합니다'); }
      return;
    }
    const num = Math.max(1, Math.ceil(S.cdT));
    if (S.cdT <= 0) {
      if (S.lastCdNum !== 0) { S.lastCdNum = 0; $('cdNum').textContent = '출발'; el.classList.add('go'); }
      return;
    }
    if (num !== S.lastCdNum) {
      S.lastCdNum = num; $('cdNum').textContent = String(num);
      el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick');
      if (EX.Audio && EX.Audio.unlocked) EX.Audio.tone(440, 0.09, 'sine', 0.1, null, 0);
    }
  }
  function skipCountdown() { if (S.cdActive) cancelCountdown(false); }

  /* ───────────── 카메라 모드 버튼 동기화 (후방 추격/운전석/탑뷰/자유) ───────────── */
  function syncCamButtons() {
    document.querySelectorAll('#camBar button').forEach(b => b.classList.toggle('on', b.dataset.cam === S.camMode));
    document.querySelectorAll('#views button').forEach(x => x.classList.toggle('on', x.dataset.cam === S.camMode));
  }

  /* ───────────── 코스 진행 미니맵 (캔버스 레이더, v14) ───────────── */
  function buildMiniStatic() {
    if (!S.course) return;
    const P = S.course.P, c = S.course;
    const SZ = 320, PAD = 16;
    const cv = document.createElement('canvas'); cv.width = SZ; cv.height = SZ;
    const g = cv.getContext('2d');
    // 경로 + 베이 경계
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < P.N.length; i += 4) {
      const p = P.N[i], hw = c.halfWAt(p.s) + 1.2;
      const la = P.pt(p.s, -hw), lb = P.pt(p.s, hw);
      for (const q of [la, lb]) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    }
    if (c.zones) for (const z of c.zones) {
      if (z.kind === 'flare' || z.invisible) continue;
      for (const ss of [z.s0, z.s1]) for (const ll of [z.lat0, z.lat1]) { const p = P.pt(ss, ll); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    }
    const k = Math.min((SZ - PAD * 2) / Math.max(1, x1 - x0), (SZ - PAD * 2) / Math.max(1, z1 - z0));
    const ox = PAD + ((SZ - PAD * 2) - (x1 - x0) * k) / 2 - x0 * k;
    const oz = PAD + ((SZ - PAD * 2) - (z1 - z0) * k) / 2 - z0 * k;
    const w2c = (x, z) => [x * k + ox, z * k + oz];
    g.clearRect(0, 0, SZ, SZ);
    // 1) 도로 회색 띠
    g.beginPath();
    let first = true;
    for (let s = 0; s <= P.L + 0.01; s += 0.8) {
      const p = P.pt(Math.min(P.L, s), -c.halfWAt(Math.min(P.L, s)));
      const q = w2c(p.x, p.z);
      if (first) { g.moveTo(q[0], q[1]); first = false; } else g.lineTo(q[0], q[1]);
    }
    for (let s = P.L; s >= 0; s -= 0.8) {
      const p = P.pt(s, c.halfWAt(s));
      const q = w2c(p.x, p.z); g.lineTo(q[0], q[1]);
    }
    g.closePath(); g.fillStyle = 'rgba(122,134,148,.92)'; g.fill();
    // 베이/여유 공간
    if (c.zones) for (const z of c.zones) {
      if (z.kind === 'flare' || z.invisible || z.allow === false) continue;
      const pts = [P.pt(z.s0, z.lat0), P.pt(z.s1, z.lat0), P.pt(z.s1, z.lat1), P.pt(z.s0, z.lat1)];
      g.beginPath();
      pts.forEach((p, i) => { const q = w2c(p.x, p.z); if (i === 0) g.moveTo(q[0], q[1]); else g.lineTo(q[0], q[1]); });
      g.closePath(); g.fillStyle = 'rgba(122,134,148,.92)'; g.fill();
    }
    // 2) 검지선 노란 경계선
    g.strokeStyle = '#f2c41b'; g.lineWidth = 2;
    for (const sd of [1, -1]) {
      g.beginPath();
      for (let s = 0; s <= P.L + 0.01; s += 0.8) {
        const p = P.pt(Math.min(P.L, s), sd * c.halfWAt(Math.min(P.L, s)));
        const q = w2c(p.x, p.z);
        if (s === 0) g.moveTo(q[0], q[1]); else g.lineTo(q[0], q[1]);
      }
      g.stroke();
    }
    // 3) 출발·종료 표시
    const mkPoint = (s, col) => { const p = P.pt(s, 0); const q = w2c(p.x, p.z); g.fillStyle = col; g.beginPath(); g.arc(q[0], q[1], 3.2, 0, Math.PI * 2); g.fill(); };
    mkPoint(1.0, '#39d98a');
    if (c.finishLine != null) mkPoint(c.finishLine, '#ff6b5e');
    else if (c.A != null) mkPoint(c.A, '#ff6b5e');
    S.mini = { cv, w2c, k };
    S.miniCtx = $('miniMap') ? $('miniMap').getContext('2d') : null;
  }
  function drawMiniMap(pose) {
    const cvs = $('miniMap');
    if (!cvs || !S.mini || !S.miniCtx) return;
    if (!S.showMini || S.mode === 'map') return;
    const g = S.miniCtx, SZ = cvs.width, w2c = S.mini.w2c, c = S.course;
    g.clearRect(0, 0, SZ, SZ);
    g.drawImage(S.mini.cv, 0, 0);
    const stepIdx = U.clamp(pose.stepIdx, 0, c.steps.length - 1);
    const step = c.steps[stepIdx];
    // 현재 단계 경로 강조 (파란 선)
    g.strokeStyle = 'rgba(74,158,255,.85)'; g.lineWidth = 3.2; g.lineCap = 'round';
    g.beginPath();
    const sA = Math.max(0, Math.min(step.s0, step.s1)), sB = Math.min(c.len, Math.max(step.s0, step.s1));
    let started = false;
    for (let s = sA; s <= sB + 0.01; s += Math.max(0.8, (sB - sA) / 60)) {
      const p = c.P.pt(Math.min(sB, s), 0); const q = w2c(p.x, p.z);
      if (!started) { g.moveTo(q[0], q[1]); started = true; } else g.lineTo(q[0], q[1]);
    }
    g.stroke();
    // 다음 목표 지점 비콘 (불규칙 점멸 링 + 화살표)
    const tgtS = U.clamp(step.s1, 0, c.len);
    const tp = c.P.pt(tgtS, 0), tq = w2c(tp.x, tp.z);
    const ph = (S.time * 1.6) % 1;
    g.strokeStyle = 'rgba(255,190,40,' + (1 - ph) + ')'; g.lineWidth = 2.2;
    g.beginPath(); g.arc(tq[0], tq[1], 4 + ph * 9, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffbe28'; g.beginPath(); g.arc(tq[0], tq[1], 3.4, 0, Math.PI * 2); g.fill();
    // 차량 위치·헤딩 화살표
    const vp = w2c(pose.x, pose.z);
    g.save(); g.translate(vp[0], vp[1]); g.rotate(pose.h);
    g.fillStyle = '#ffffff'; g.strokeStyle = '#0e1a2c'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, 5.4); g.lineTo(-3.2, 0); g.lineTo(-6, -5.4); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // 미니맵 하단 정보
    const locNow = c.P.locate(pose.x, pose.z, null);
    const remain = Math.round(Math.abs(tgtS - locNow.s));
    const stEl = $('miniStep'), sbEl = $('miniSub');
    if (stEl && S.miniStep !== stepIdx) { S.miniStep = stepIdx; stEl.textContent = step.n + '. ' + step.name; }
    if (sbEl) { const txt = '목표까지 ' + remain + 'm · 진행 ' + (stepIdx + 1) + '/' + c.steps.length; if (S.miniSubTxt !== txt) { S.miniSubTxt = txt; sbEl.textContent = txt; } }
  }

  function buildBadges() {
    const box = $('scBadges'); box.innerHTML = '';
    for (const b of S.course.badges) {
      const el = U.el('div', 'badge idle');
      el.dataset.k = b.k;
      el.innerHTML = '<span>' + b.l + '</span><b>—</b>';
      box.appendChild(el);
    }
    $('dqBadge').hidden = true;
  }
  function buildPills(n) {
    const box = $('pills'); box.innerHTML = '';
    for (let i = 0; i < n; i++) {
      const p = U.el('span', 'pill', String(i + 1));
      box.appendChild(p);
    }
  }
  function buildMapCard() {
    const c = S.course;
    $('mapTitle').textContent = c.name + ' 코스 안내';
    $('mapDesc').textContent = c.desc + ' · 합격 ' + c.pass + '점 · 지정시간 ' + U.fmtTime(c.totalTime) + ' · 총 길이 ' + Math.round(c.len) + 'm';
    const ol = $('mapList'); ol.innerHTML = '';
    for (const st of c.steps) {
      const li = document.createElement('li');
      li.innerHTML = '<b>' + st.name + '</b><small>' + Math.round(Math.abs(st.s1 - st.s0)) + 'm' + (st.tl ? ' · ' + st.tl + '초' : '') + (st.rev ? ' · 후진' : '') + '</small>';
      ol.appendChild(li);
    }
  }

  const CAM_LABEL = { orbit: '입체 회전', driver: '운전석', door: '앞문', rear: '뒤', diag: '사선', wheel: '바퀴', top: '위' };

  function updateHUD(pose, now) {
    const course = S.course, steps = course.steps;
    const stepIdx = U.clamp(pose.stepIdx, 0, steps.length - 1);
    const step = steps[stepIdx];
    if (stepIdx !== S.lastStepShown) {
      S.lastStepShown = stepIdx;
      $('bTitle').textContent = step.n + '. ' + step.name;
      $('bText').textContent = step.text;
      document.querySelectorAll('#pills .pill').forEach((p, i) => {
        p.classList.toggle('done', i < stepIdx);
        p.classList.toggle('now', i === stepIdx);
      });
    }
    // 현재 단계 경과 / 지정시간
    let stepT;
    if (S.mode === 'auto' && S.traj) stepT = Math.max(0, S.trajT - (S.traj.stepStart[stepIdx] || 0));
    else stepT = S.sim.stepT;
    if (now - S.lastHud > 0.08) {
      S.lastHud = now;
      $('bTimer').textContent = U.fmtTime(stepT) + (step.tl ? ' / ' + U.fmtTime(step.tl) : '');
      // 점수 카드
      let score, tElapsed, badges;
      if (S.mode === 'auto' && S.traj) {
        score = 100; tElapsed = S.trajT;
        // 자동 시연: 이미 통과한 단계의 배지 시간만 표시
        badges = {};
        const bt = S.traj.badgeTimes, bs = S.traj.badgeStep || {};
        for (const k in bt) { if (bs[k] != null && stepIdx > bs[k]) badges[k] = bt[k]; }
      } else {
        score = S.sim.score; tElapsed = S.sim.t; badges = S.sim.badgeTimes;
      }
      $('scScore').textContent = String(score);
      $('scTime').textContent = U.fmtTime(tElapsed);
      const scCard = $('scoreCard');
      if (scCard) {
        scCard.classList.toggle('below', score < course.pass);
        scCard.classList.toggle('pulse', S.scorePulseT > 0);
      }
      const logLen = (S.mode === 'auto' || S.mode === 'map') ? 0 : S.sim.log.length;
      if (S.lastLogLen !== logLen) { S.lastLogLen = logLen; renderLedger(); }
      document.querySelectorAll('#scBadges .badge').forEach(el => {
        const k = el.dataset.k;
        const t = badges[k];
        if (t != null) { el.classList.remove('idle'); el.classList.add('done'); el.querySelector('b').textContent = U.fmtTime(t); }
        else { el.classList.add('idle'); el.classList.remove('done'); el.querySelector('b').textContent = '—'; }
      });
      $('dqBadge').hidden = !(S.mode !== 'auto' && S.mode !== 'map' && S.sim.dq);
      if (S.mode !== 'auto' && S.mode !== 'map' && S.sim.dq) $('dqBadge').textContent = '실격 (연습 계속) · ' + S.sim.dqReason;

      // 속도 · 기어
      const kmh = Math.round(Math.abs(pose.v) * 3.6);
      $('spdVal').textContent = String(kmh);
      let curG = 'D';
      if (S.mode === 'drive' || S.mode === 'map') curG = S.sim.gear;
      else curG = pose.v < -0.15 ? 'R' : 'D';
      if (S.lastGearSeen !== curG) {
        S.lastGearSeen = curG;
        document.querySelectorAll('#gears button, #dGears button[data-g]').forEach(b => b.classList.toggle('on', b.dataset.g === curG));
      }
      const gearD = curG === 'D';
      const autoStep = kmh < 15 ? 1 : kmh < 30 ? 2 : 3;
      const manual = S.course && S.course.spec.trans === 'manual';
      const curStep = manual ? (S.stepSel || autoStep) : autoStep;
      document.querySelectorAll('#gears .gnum').forEach(n => n.classList.toggle('on', gearD && +n.dataset.n === curStep));
      document.querySelectorAll('#dGears .dstep').forEach(n => {
        n.classList.toggle('on', gearD && +n.dataset.n === curStep);
        n.classList.toggle('picked', S.stepSel === +n.dataset.n);
      });
      // 등화 버튼 상태
      $('btnBlinkL').classList.toggle('on', S.blink < 0);
      $('btnBlinkR').classList.toggle('on', S.blink > 0);
      $('btnHazard').classList.toggle('on', S.hazard);

      // 자동 시연 타임라인
      if (S.traj) {
        const dur = S.traj.duration;
        $('tlSlider').value = String(Math.round(U.clamp(S.trajT / dur, 0, 1) * 1000));
        $('tlTime').textContent = U.fmtTime(S.trajT) + ' / ' + U.fmtTime(dur);
      }
      // 보기 상태
      updateViewState();
      // 돌발 경고
      const su = S.sim.sudden;
      const showSud = S.mode === 'drive' && su && su.armed && !su.ok && !su.failed;
      $('sudden').hidden = !showSud;
      // 힌트 (첫 조작 전까지만 표시)
      driveHintShow();
    }
    // 타임라인 진행은 매 프레임
    if (S.mode === 'auto' && S.traj) {
      const dur = S.traj.duration;
      $('tlSlider').value = String(Math.round(U.clamp(S.trajT / dur, 0, 1) * 1000));
    }
  }

  /* ───────────── 종료 모달 (v14: 합격 배지 · 메타 · 감점 내역 · 다음 종목) ───────────── */
  function showFinish() {
    const sim = S.sim, c = S.course;
    const pass = sim.score >= c.pass && !sim.dq;
    $('finScore').textContent = String(sim.score);
    $('finTitle').textContent = c.name + ' 기능시험 종료';
    const badge = $('finBadge');
    if (badge) { badge.textContent = pass ? '합격' : '불합격'; badge.className = 'fin-badge ' + (pass ? 'pass' : 'fail'); }
    if ($('finMeta')) $('finMeta').textContent = '합격 기준 ' + c.pass + '점 · 소요 시간 ' + U.fmtClock(sim.t) + ' / 지정 ' + U.fmtClock(c.totalTime) + ' · 감점 ' + sim.log.length + '건';
    const msg = $('finMsg');
    msg.className = 'fin-msg ' + (pass ? 'pass' : 'fail');
    msg.textContent = pass ? ('합격입니다! — ' + c.pass + '점 이상 달성') : ('불합격 — ' + (sim.dq ? '실격: ' + sim.dqReason : c.pass + '점 미만 (' + (c.pass - sim.score) + '점 부족)'));
    const ul = $('finLog'); ul.innerHTML = '';
    if (!sim.log.length) { const li = document.createElement('li'); li.innerHTML = '<span>감점 없음 — 완벽한 주행입니다!</span><b>−0</b>'; ul.appendChild(li); }
    for (const l of sim.log) {
      const li = document.createElement('li');
      const code = l.code || l.name;
      const detail = (l.name && l.name !== code) ? '<small> ' + l.name + '</small>' : '';
      li.innerHTML = '<span>' + U.fmtTime(l.t) + ' · ' + code + detail + '</span><b>−' + l.pts + '</b>';
      ul.appendChild(li);
    }
    $('finish').hidden = false;
    if (EX.Audio) { if (EX.Audio.unlocked) { pass ? EX.Audio.pass() : EX.Audio.fail(); EX.Audio.speak(pass ? '합격입니다' : '아쉽습니다. 다시 도전하세요'); } }
  }

  /* ───────────── 자동 시연 재생 ───────────── */
  function stepAuto(dt) {
    const traj = ensureTraj();
    if (S.trajPlaying) {
      S.trajT += dt * S.trajSpeed;
      if (S.trajT >= traj.duration) { S.trajT = traj.duration; S.trajPlaying = false; updatePlayBtn(); }
    }
    return EX.sampleTraj(traj, S.trajT);
  }

  /* ───────────── 차량 3D 반영 ───────────── */
  function applyPose(pose) {
    const V = S.vehicle, spec = S.sim.spec;
    if (!V) return;
    V.root.position.set(pose.x, (pose.y || 0) + 0.01, pose.z);
    V.root.rotation.set(0, -pose.h, pose.pitch || 0);
    V.setSteer(pose.steer);
    V.setRoll(S.rollDist);
    // 피견인 · 트레일러
    if (S.towObj) {
      let th, tx, tz, active = true;
      if (pose.auto) { th = pose.towH; tx = pose.towX; tz = pose.towZ; active = pose.towActive; }
      else { const tw = S.sim.tow; if (tw) { th = tw.h; tx = tw.cx; tz = tw.cz; active = tw.active; } }
      if (tx != null) {
        const gy = S.course.P.y(S.course.P.locate(tx, tz, S.sim.sC).s);
        S.towObj.root.visible = active;
        S.towObj.root.position.set(tx, gy + 0.01, tz);
        S.towObj.root.rotation.set(0, -th, 0);
        if (S.towObj.setRoll) S.towObj.setRoll(S.rollDist);
      }
    }
  }

  /* ───────────── 카메라 (드래그 회전 · 핀치/휠 줌 오프셋) ───────────── */
  // 시점 오프셋 초기화 (원위치 · 시점 버튼 재탭)
  function resetCamOffsets(keepView) {
    S.camYaw = 0; S.camPitch = 0;
    if (!keepView) { S.zoom = 1; S.orbitAz = 2.36; S.orbitEl = 0.42; }
    updateViewState();
  }
  function updateViewState() {
    const el = $('viewState'); if (!el) return;
    const yd = Math.round(S.camYaw * 180 / Math.PI), pd = Math.round(S.camPitch * 180 / Math.PI);
    let s = '시점: ' + CAM_LABEL[S.camMode];
    if (S.mode === 'map') { if (Math.abs(yd) >= 1) s += ' · 회전 ' + yd + '°'; if (Math.abs(pd) >= 1) s += ' · 기울기 ' + pd + '°'; }
    else { if (Math.abs(yd) >= 1) s += ' · 좌우 ' + yd + '°'; if (Math.abs(pd) >= 1) s += ' · 상하 ' + pd + '°'; }
    if (Math.abs(S.zoom - 1) >= 0.01) s += ' · 줌 ' + S.zoom.toFixed(2) + '×';
    el.textContent = s;
  }
  const _v0 = new THREE.Vector3(), _v1 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _ax = new THREE.Vector3();
  // 기준 위치 pos0 · 목표 T0 를 yaw(좌우)·pitch(상하) 만큼 목표 주위로 회전
  function orbitOffset(pos0, T0) {
    const v = _v0.copy(pos0).sub(T0);
    const r = Math.hypot(v.x, v.z);
    if (r < 1e-4) { camera.position.copy(pos0); return; }
    const ang = Math.atan2(v.z, v.x) - S.camYaw;
    const el = U.clamp(Math.atan2(v.y, r) + S.camPitch, -0.12, 1.5);
    const hr = r * Math.cos(el);
    camera.position.set(T0.x + Math.cos(ang) * hr, T0.y + r * Math.sin(el), T0.z + Math.sin(ang) * hr);
  }
  // 1인칭(운전석·앞문): 눈 위치 고정, 시선만 좌우·상하 회전
  function applyLookOffset() {
    if (Math.abs(S.camYaw) > 1e-5) { _ax.set(0, 1, 0); _q1.setFromAxisAngle(_ax, -S.camYaw); camera.quaternion.premultiply(_q1); }
    if (Math.abs(S.camPitch) > 1e-5) { _ax.set(1, 0, 0); _q1.setFromAxisAngle(_ax, -S.camPitch); camera.quaternion.premultiply(_q1); }
  }

  function updateMainCamera(pose, dt) {
    const spec = S.sim.spec;
    camera.up.set(0, 1, 0);
    if (S.mode === 'map') {
      const b = S.world.bounds;
      const F = S.mapFocus || { cx: b.cx, cz: b.cz, span: (Math.max(b.w, b.d) + 52) * 3.55 };
      const span = F.span;
      S._mapSpan = span;
      const zm = S.zoom;
      const D = span * 0.55 * zm, H = span * 1.3 * zm;
      camera.fov = 42; camera.near = 1; camera.far = 4000;
      _v1.set(F.cx, 0, F.cz);
      _v0.set(F.cx + Math.sin(S.mapAz) * D, H, F.cz + Math.cos(S.mapAz) * D);
      orbitOffset(_v0, _v1);
      camera.lookAt(F.cx, 0, F.cz);
      camera.updateProjectionMatrix();
      return;
    }
    camera.fov = 50; camera.near = 0.06; camera.far = 900;
    const aspK = camera.aspect < 1 ? Math.pow(1 / camera.aspect, 0.62) : 1; // 세로 화면에서는 거리를 멀리
    if (S.camMode.charAt(0) === '@') {
      const mc = S.mirrorCams[S.camMode.slice(1)];
      if (mc) { camera.fov = mc.fov; camera.aspect = W.innerWidth / W.innerHeight; camera.position.copy(mc.position); camera.quaternion.copy(mc.quaternion); camera.updateProjectionMatrix(); return; }
    }
    const ch = Math.cos(pose.h), sh = Math.sin(pose.h), cy = pose.y || 0;
    const W2 = (lx, ly, lz) => new THREE.Vector3(pose.x + ch * lx - sh * lz, cy + ly, pose.z + sh * lx + ch * lz);
    const zm = S.zoom;
    switch (S.camMode) {
      case 'diag': {
        const dist = spec.camDist * 0.95 * zm * aspK, hgt = spec.camH * 0.8 * zm * (0.55 + 0.45 * aspK);
        _v1.set(pose.x + ch * 0.8, cy + spec.H * 0.42, pose.z + sh * 0.8);
        _v0.set(pose.x + Math.cos(pose.h + 2.38) * dist, cy + hgt, pose.z + Math.sin(pose.h + 2.38) * dist);
        orbitOffset(_v0, _v1);
        camera.lookAt(_v1);
        break;
      }
      case 'orbit': {
        const dist = spec.camDist * 0.95 * zm * aspK;
        if (!S.camDragId && S.camYaw === 0) S.orbitAz += dt * 0.1; // 드래그 전에는 천천히 자동 회전
        const az = S.orbitAz, el = S.orbitEl;
        _v1.set(pose.x, cy + spec.H * 0.4, pose.z);
        _v0.set(pose.x + Math.cos(pose.h + az) * dist * Math.cos(el), cy + spec.H * 0.4 + dist * Math.sin(el), pose.z + Math.sin(pose.h + az) * dist * Math.cos(el));
        orbitOffset(_v0, _v1);
        camera.lookAt(_v1);
        break;
      }
      case 'rear': {
        const dist = spec.camDist * 0.6 * zm * aspK;
        _v1.set(pose.x + ch * 1.5, cy + spec.H * 0.45, pose.z + sh * 1.5);
        _v0.set(pose.x - ch * (spec.L * 0.5 + dist), cy + spec.camH * 0.58 * zm, pose.z - sh * (spec.L * 0.5 + dist));
        orbitOffset(_v0, _v1);
        camera.lookAt(_v1);
        break;
      }
      case 'driver': {
        const e = spec.eye;
        camera.position.copy(W2(e[0], e[1], e[2]));
        camera.lookAt(W2(e[0] + 18, e[1] - 0.55, e[2]));
        applyLookOffset();
        break;
      }
      case 'door': {
        const e = spec.door, sd = Math.sign(e[2] || -1);
        const t = W2(e[0] + 12, e[1] - 1.0, e[2] + sd * 1.6);
        camera.position.copy(W2(e[0] + 0.15, e[1], e[2] + sd * 0.25));
        camera.lookAt(t);
        applyLookOffset();
        break;
      }
      case 'wheel': {
        const lx = -spec.wb / 2;
        _v1.copy(W2(lx, 0.18, -(spec.W / 2 - 0.35)));
        _v0.copy(W2(lx - 2.3, 0.95 + spec.wr, -(spec.W / 2 + 2.7) * zm));
        orbitOffset(_v0, _v1);
        camera.lookAt(_v1);
        break;
      }
      case 'top': {
        const hgt = spec.camDist * 1.55 * zm * aspK;
        // 기본은 정수리 위에서 수직 하향, 드래그로 기울기(el)·회전(yaw) 변경
        const el = U.clamp(Math.PI / 2 + S.camPitch, 0.5, Math.PI / 2);
        const upA = Math.atan2(sh, ch) - S.camYaw;
        camera.up.set(Math.cos(upA), 0, Math.sin(upA));
        const hr = hgt * Math.cos(el);
        camera.position.set(pose.x + Math.cos(upA - Math.PI / 2) * hr, cy + hgt * Math.sin(el), pose.z + Math.sin(upA - Math.PI / 2) * hr);
        camera.lookAt(pose.x, cy, pose.z);
        break;
      }
    }
    camera.updateProjectionMatrix();
    // v14: 부드러운 카메라 추적·전환 (시점 전환 시 스무스 보간)
    if (!S.smPos) { S.smPos = new THREE.Vector3(); S.smQuat = new THREE.Quaternion(); S.camSnap = true; }
    if (S.camSnap) { S.camSnap = false; S.smPos.copy(camera.position); S.smQuat.copy(camera.quaternion); }
    else {
      const kk = 1 - Math.exp(-(S.camMode === 'driver' || S.camMode === 'door' ? 26 : 12) * Math.max(0.001, Math.min(0.05, dt)));
      S.smPos.lerp(camera.position, kk);
      S.smQuat.slerp(camera.quaternion, kk);
      camera.position.copy(S.smPos);
      camera.quaternion.copy(S.smQuat);
    }
  }

  function updateMirrorCams(pose) {
    const spec = S.sim.spec;
    const ch = Math.cos(pose.h), sh = Math.sin(pose.h), cy = pose.y || 0;
    const W2 = (lx, ly, lz) => new THREE.Vector3(pose.x + ch * lx - sh * lz, cy + ly, pose.z + sh * lx + ch * lz);
    const wd = { LF: [spec.wb / 2, -1, true], LR: [-spec.wb / 2, -1, false], RF: [spec.wb / 2, 1, true], RR: [-spec.wb / 2, 1, false] };
    for (const k of ['LF', 'LR', 'RF', 'RR']) {
      const def = wd[k], lx = def[0], sd = def[1], front = def[2];
      const cam = S.mirrorCams[k];
      let cp, tg;
      if (spec.track === 0) {
        cp = W2(lx + (front ? 1.15 : -1.15), spec.wr + 0.9, sd * 1.05);
        tg = W2(lx, 0.1, sd * 0.1);
      } else {
        const lz = sd * spec.track / 2;
        if (front) {
          // 앞바퀴: 앞축 옆 바깥에서 바퀴 접지면과 도로 경계선을 내려다봄
          cp = W2(lx + 0.85, spec.wr + 0.95 + spec.H * 0.08, lz + sd * (spec.tw / 2 + 1.05 + spec.W * 0.13));
          tg = W2(lx - 0.05, 0.3, lz + sd * (spec.tw / 2 + 0.02));
        } else {
          // 뒷바퀴: 뒷축 옆 바깥 약간 뒤에서
          cp = W2(lx - 0.85, spec.wr + 0.9 + spec.H * 0.08, lz + sd * (spec.tw / 2 + 1.0 + spec.W * 0.12));
          tg = W2(lx + 0.05, 0.3, lz + sd * (spec.tw / 2 + 0.02));
        }
      }
      cam.position.copy(cp); cam.lookAt(tg);
    }
    const bc = S.mirrorCams.bumper;
    bc.position.copy(W2(spec.L / 2 + 0.42, spec.wr + 0.7, 0));
    bc.lookAt(W2(spec.L / 2 + 3.6, 0.02, 0));
    // PiP 비율 갱신
    for (const k of ['LR', 'LF', 'RR', 'RF', 'bumper']) {
      const r = S.pipRects[k], c = S.mirrorCams[k];
      if (r && r.h > 4) { const asp = r.w / r.h; if (Math.abs(c.aspect - asp) > 0.01) { c.aspect = asp; c.updateProjectionMatrix(); } }
    }
  }

  /* ───────────── 렌더 ───────────── */
  function renderAll() {
    const w = W.innerWidth, h = W.innerHeight;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(S.world.scene, camera);
    if (S.mode !== 'map' && S.showMirror) {
      renderer.setScissorTest(true);
      for (const k of ['LR', 'LF', 'RR', 'RF', 'bumper']) {
        const r = S.pipRects[k];
        if (!r || r.w < 4 || r.h < 4) continue;
        if (r.x > w || r.y > h || r.x + r.w < 0 || r.y + r.h < 0) continue;
        const vy = h - r.y - r.h;
        renderer.setViewport(r.x, vy, r.w, r.h);
        renderer.setScissor(r.x, vy, r.w, r.h);
        renderer.render(S.world.scene, S.mirrorCams[k]);
      }
      renderer.setScissorTest(false);
    }
  }

  /* ───────────── 메인 루프 ───────────── */
  let lastT = 0, frameN = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    if (!S.world) return;
    const now = nowMs / 1000;
    const rawDt = Math.min(0.3, lastT ? now - lastT : 0.016);   // 실제 경과 시간 (핸들 셀프 센터링용 — 프레임률과 무관)
    let dt = Math.min(0.05, lastT ? now - lastT : 0.016);
    lastT = now;
    S.time += dt; frameN++;
    stepCountdown(dt);
    if (S.scorePulseT > 0) S.scorePulseT = Math.max(0, S.scorePulseT - dt);
    const sim = S.sim, spec = sim.spec;
    let pose;

    if (S.mode === 'auto' && S.traj) {
      const smp = stepAuto(dt);
      pose = { x: smp.x, z: smp.z, h: smp.h, steer: smp.steer, v: smp.v, y: smp.y, pitch: smp.pitch, stepIdx: smp.stepIdx, auto: true, towH: smp.towH, towX: smp.towX, towZ: smp.towZ, towActive: smp.towActive };
      S.rollDist += smp.v * dt;
      const braking = (S.prevV - smp.v) > 0.006 || (Math.abs(smp.v) < 0.02 && Math.abs(S.prevV) < 0.02 && S.trajPlaying && !S.traj.finishedHold);
      S.vehicle.setBrake(braking);
      S.vehicle.setSignal(false, false, false, false);
      S.vehicle.setReverse(false);
      S.prevV = smp.v;
    } else if (S.mode === 'drive') {
      const k = S.keys;
      const gas = !!(k['KeyW'] || k['ArrowUp']) || S.ped.gas.size > 0;
      const brk = !!(k['KeyS'] || k['ArrowDown']) || S.ped.brake.size > 0;
      const left = !!(k['KeyA'] || k['ArrowLeft']);
      const right = !!(k['KeyD'] || k['ArrowRight']);
      const hand = !!(k['Space']);
      // 핸들 각도: 포인터 드래그 우선, 키보드는 ±450° 목표각까지 회전(놓으면 자동 복귀)
      if (!S.wheelDragging) {
        if (left && !right) { S.wheelDeg = moveToward(S.wheelDeg, -450, 760 * dt); S.wheelLatch = false; }
        else if (right && !left) { S.wheelDeg = moveToward(S.wheelDeg, 450, 760 * dt); S.wheelLatch = false; }
        else if (!S.wheelLatch) S.wheelDeg = selfCenterStep(S.wheelDeg, rawDt, 1 + 1.1 * Math.abs(sim.st.v) / spec.vmax);
      }
      const steerIn = U.clamp(S.wheelDeg / 450, -1, 1);
      // 수동 단수 최고속도 제한 (1단 18 · 2단 38 km/h)
      const cap = (sim.spec.trans === 'manual' && S.stepSel > 0) ? [0, 18, 38, 999][S.stepSel] / 3.6 : 0;
      const input = { fwd: gas, rev: brk, steer: steerIn, hand, cap };
      EX.stepManual(sim, dt, input);
      if (gas || brk || left || right || S.wheelDragging) skipCountdown();
      const st = sim.st;
      const y = sim.P.y(sim.sC);
      const pitch = Math.atan2(sim.P.y(Math.min(sim.P.L, sim.sC + 0.6)) - sim.P.y(Math.max(0, sim.sC - 0.6)), 1.2);
      pose = { x: st.x, z: st.z, h: st.h, steer: st.steer, v: st.v, y, pitch, stepIdx: sim.stepIdx };
      S.rollDist += st.v * dt;
      S.vehicle.setBrake(brk || hand || sim.gear === 'P');
      const su = sim.sudden;
      const hazardOn = S.hazard || !!(su && su.stopped && !su.ok);
      const phase = Math.floor(S.time * 2.6) % 2 === 0;
      S.vehicle.setSignal(S.blink < 0, S.blink > 0, hazardOn, phase);
      S.vehicle.setReverse(sim.gear === 'R');
      $('pedGas').classList.toggle('down', gas);
      $('pedBrake').classList.toggle('down', brk || hand);
      updateWheelUI(false);
      updateAudio(st.v, true, gas);
      // 깜빡이·비상등 틱톡 (1초 주기, 좌/우 위상 교대)
      const blinkOn = S.hazard || S.blink !== 0 || hazardOn;
      if (blinkOn) {
        const half = Math.floor(S.time * 2);
        if (half !== S.lastTickHalf) { S.lastTickHalf = half; if (EX.Audio && EX.Audio.unlocked && S.sound) EX.Audio.blinkerTick(half % 2 === 0); }
      } else S.lastTickHalf = -1;
      S.prevV = st.v;
    } else { // map
      if (S.traj) {
        const smp = EX.sampleTraj(S.traj, S.trajT);
        pose = { x: smp.x, z: smp.z, h: smp.h, steer: smp.steer, v: 0, y: smp.y, pitch: smp.pitch, stepIdx: smp.stepIdx, auto: true, towH: smp.towH, towX: smp.towX, towZ: smp.towZ, towActive: smp.towActive };
      } else {
        const st = sim.st; pose = { x: st.x, z: st.z, h: st.h, steer: st.steer, v: 0, y: 0, pitch: 0, stepIdx: sim.stepIdx };
      }
      if (S.mode === 'map') S.mapAz += 0;
    }

    // 차량 반영
    if (S.vehicle) S.vehicle.setGlassOpacity((S.mode !== 'map' && (S.camMode === 'driver' || S.camMode === 'door')) ? 0.14 : 0.66);
    applyPose(pose);
    if (S.mode !== 'map') {
      // 자취
      if (S.showTrail) {
        const d = Math.hypot(pose.x - S.trailLastX, pose.z - S.trailLastZ);
        if (d > 0.42) { S.trailLastX = pose.x; S.trailLastZ = pose.z; dropTrail(pose); }
      }
    }
    // 해 그림자 추적 · 환경 애니메이션 (검지선 센서 점멸·철길 경광등)
    S.world.updateSun(pose.x, pose.z);
    if (S.world.tick) S.world.tick(dt);
    // 가이드 경로 표시
    if (S.world.guideGroup) S.world.guideGroup.visible = S.showGuide;

    // 카메라
    updateMainCamera(pose, dt);
    // 입체 지도(탑뷰)에서는 먼 거리에서도 또렷하게 — 안개 해제
    const fog = S.world.scene.fog;
    if (fog) { const mp = S.mode === 'map'; fog.near = mp ? 1400 : 190; fog.far = mp ? 2600 : 520; }
    if (S.world.clouds) S.world.clouds.visible = S.mode !== 'map';
    if (S.mode !== 'map' && S.showMirror) updateMirrorCams(pose);
    camera.updateProjectionMatrix();

    if (frameN % 30 === 0) layoutPips(false);
    if (frameN % 2 === 0) drawMiniMap(pose);
    updateHUD(pose, now);
    renderAll();
  }

  /* ───────────── 이벤트 바인딩 ───────────── */
  function bindEvents() {
    // 모드
    document.querySelectorAll('#modes button').forEach(b => b.addEventListener('click', () => { ensureAudio(); setMode(b.dataset.mode); }));
    // 차종
    const sel = $('licSel');
    for (const id of EX.LIC_ORDER) {
      const o = document.createElement('option');
      o.value = id; o.textContent = EX.COURSES[id].label;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => { ensureAudio(); loadLicense(sel.value); });

    // 토글
    $('tgTrail').addEventListener('click', () => {
      S.showTrail = !S.showTrail;
      $('tgTrail').classList.toggle('on', S.showTrail);
      $('tgTrail').setAttribute('aria-pressed', String(S.showTrail));
      if (S.showTrail) { clearTrail(); S.trailLastX = 1e9; } else clearTrail();
    });
    $('tgGuide').addEventListener('click', () => {
      S.showGuide = !S.showGuide;
      $('tgGuide').classList.toggle('on', S.showGuide);
      $('tgGuide').setAttribute('aria-pressed', String(S.showGuide));
    });
    $('tgMirror').addEventListener('click', () => {
      S.showMirror = !S.showMirror;
      $('tgMirror').classList.toggle('on', S.showMirror);
      $('tgMirror').textContent = S.showMirror ? '거울 숨기기' : '거울 보이기';
      document.body.classList.toggle('hide-mirror', !S.showMirror);
      layoutPips(true);
    });
    $('tgBanner').addEventListener('click', () => {
      S.showBanner = !S.showBanner;
      $('tgBanner').classList.toggle('on', S.showBanner);
      $('tgBanner').textContent = S.showBanner ? '안내 숨기기' : '안내 보이기';
      document.body.classList.toggle('hide-banner', !S.showBanner);
    });
    $('tgSound').addEventListener('click', () => {
      S.sound = !S.sound; ensureAudio();
      if (EX.Audio) EX.Audio.setEnabled(S.sound);
      $('tgSound').classList.toggle('on', S.sound);
      $('tgSound').setAttribute('aria-pressed', String(S.sound));
      $('tgSound').textContent = S.sound ? '🔊 소리' : '🔇 꺼짐';
      $('tgSound').setAttribute('aria-label', S.sound ? '소리 켜짐' : '소리 꺼짐');
    });
    const tgMapEl = $('tgMap');
    if (tgMapEl) tgMapEl.addEventListener('click', () => {
      S.showMini = !S.showMini;
      tgMapEl.classList.toggle('on', S.showMini);
      tgMapEl.setAttribute('aria-pressed', String(S.showMini));
      document.body.classList.toggle('mini-hide', !S.showMini);
    });
    $('btnRestart').addEventListener('click', restart);
    function restart() {
      $('finish').hidden = true;
      cancelCountdown(false);
      if (S.mode === 'auto' || S.mode === 'map') { S.trajT = 0; S.trajPlaying = true; updatePlayBtn(); }
      if (S.mode === 'drive') { S.sim.reset(); resetDriveCtl(); if (!S.firstDrive) { S.firstDrive = true; S.showHint = true; } }
      clearTrail(); S.rollDist = 0; S.prevV = 0; S.scorePulseT = 0; S.camSnap = true;
      if (S.mode === 'auto') S.trajPlaying = true;
    }
    $('btnRestart').addEventListener('click', restart);

    // 자동 시연 타임라인
    $('tlPlay').addEventListener('click', () => {
      ensureTraj();
      if (S.trajT >= S.traj.duration - 0.02) S.trajT = 0;
      S.trajPlaying = !S.trajPlaying; updatePlayBtn();
    });
    $('tlSlider').addEventListener('input', e => {
      ensureTraj();
      S.trajT = (+e.target.value / 1000) * S.traj.duration;
    });
    document.querySelectorAll('#spdBtns button').forEach(b => b.addEventListener('click', () => {
      S.trajSpeed = +b.dataset.sp;
      document.querySelectorAll('#spdBtns button').forEach(x => x.classList.toggle('on', x === b));
    }));

    // 시점 프리셋 (같은 시점 재탭 → 오프셋·줌 초기화)
    document.querySelectorAll('#views button').forEach(b => b.addEventListener('click', () => {
      const same = S.camMode === b.dataset.cam;
      S.camMode = b.dataset.cam;
      if (S.camMode === 'orbit' && !same) { S.orbitAz = 2.38; S.orbitEl = 0.42; }
      S.camYaw = 0; S.camPitch = 0;
      if (same) S.zoom = 1;
      syncCamButtons();
      updateViewState();
    }));
    // v14: 핵심 카메라 모드 버튼 (후방 추격 · 운전석 1인칭 · 위에서 보기 · 자유 시점)
    document.querySelectorAll('#camBar button').forEach(b => b.addEventListener('click', () => {
      ensureAudio();
      const same = S.camMode === b.dataset.cam;
      S.camMode = b.dataset.cam;
      if (S.camMode === 'orbit' && !same) { S.orbitAz = 2.38; S.orbitEl = 0.42; }
      S.camYaw = 0; S.camPitch = 0;
      if (same) S.zoom = 1;
      syncCamButtons();
      updateViewState();
    }));
    $('zIn').addEventListener('click', () => { S.zoom = U.clamp(S.zoom * 0.86, 0.4, 2.4); updateViewState(); });
    $('zOut').addEventListener('click', () => { S.zoom = U.clamp(S.zoom * 1.16, 0.4, 2.4); updateViewState(); });
    $('zReset').addEventListener('click', () => {
      S.zoom = 1; S.orbitAz = 2.38; S.orbitEl = 0.42; S.camYaw = 0; S.camPitch = 0;
      S.camMode = 'diag'; syncCamButtons();
      S.camSnap = true;
      updateViewState();
    });

    // 핸들 중앙 · 기어 (하단 바 + 운전 조작계)
    $('btnCenter').addEventListener('click', centerWheel);
    $('wheelHub').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); ensureAudio(); driveInput(); centerWheel(); });
    document.querySelectorAll('#gears button[data-g], #dGears button[data-g]').forEach(b => b.addEventListener('click', () => {
      ensureAudio(); driveInput(); setGear(b.dataset.g);
    }));
    document.querySelectorAll('#dGears .dstep').forEach(b => b.addEventListener('click', () => {
      ensureAudio(); driveInput(); setStep(+b.dataset.s);
    }));

    // 등화 버튼 (깜빡이 · 비상등 · 클락션)
    $('btnBlinkL').addEventListener('click', () => { ensureAudio(); driveInput(); toggleBlink(-1); });
    $('btnBlinkR').addEventListener('click', () => { ensureAudio(); driveInput(); toggleBlink(1); });
    $('btnHazard').addEventListener('click', () => { ensureAudio(); driveInput(); toggleHazard(); });
    $('btnHorn').addEventListener('pointerdown', e => { e.preventDefault(); driveInput(); honk(); });

    // 조작계 숨기기/보이기
    $('tgCtl').addEventListener('click', () => {
      S.showCtl = !S.showCtl;
      $('tgCtl').classList.toggle('on', S.showCtl);
      $('tgCtl').setAttribute('aria-pressed', String(S.showCtl));
      $('tgCtl').textContent = S.showCtl ? '조작 숨기기' : '조작 보이기';
      document.body.classList.toggle('ctl-hide', !S.showCtl);
      layoutPips(true);
    });

    // 키보드
    const DRIVE_KEYS = ['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight', 'Space', 'KeyQ', 'KeyE', 'KeyH', 'KeyR', 'KeyF', 'KeyC', 'KeyP', 'KeyN'];
    W.addEventListener('keydown', e => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      ensureAudio();
      S.keys[e.code] = true;
      if (S.mode === 'drive') {
        if (DRIVE_KEYS.includes(e.code)) driveInput();
        if (e.code === 'KeyQ') toggleBlink(-1);
        else if (e.code === 'KeyE') toggleBlink(1);
        else if (e.code === 'KeyH') toggleHazard();
        else if (e.code === 'KeyR') setGear('R');
        else if (e.code === 'KeyF') setGear('D');
        else if (e.code === 'KeyP') setGear('P');
        else if (e.code === 'KeyN') setGear('N');
        else if (e.code === 'KeyC') centerWheel();
      }
    });
    W.addEventListener('keyup', e => { S.keys[e.code] = false; });
    W.addEventListener('blur', () => { S.keys = {}; releaseAllPointers(); });

    // ── 핸들 드래그 회전 (연속 ±450° · pointerId 독립 추적) ──
    const wheelWrap = $('wheelWrap');
    const wheelGeom = () => { const r = wheelWrap.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
    wheelWrap.addEventListener('pointerdown', e => {
      if (e.target.closest('#wheelHub')) return;
      if (S.wheelPtr !== null) return;
      e.preventDefault(); ensureAudio(); driveInput();
      const c = wheelGeom();
      S.wheelPtr = e.pointerId; S.wheelDragging = true; S.wheelLatch = true;
      S.wheelAng = Math.atan2(e.clientY - c.cy, e.clientX - c.cx);
      try { wheelWrap.setPointerCapture(e.pointerId); } catch (_) { }
      wheelWrap.classList.add('drag');
    });
    wheelWrap.addEventListener('pointermove', e => {
      if (e.pointerId !== S.wheelPtr) return;
      e.preventDefault();
      const c = wheelGeom();
      const ang = Math.atan2(e.clientY - c.cy, e.clientX - c.cx);
      let d = ang - S.wheelAng;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      S.wheelAng = ang;
      S.wheelDeg = U.clamp(S.wheelDeg + d * 180 / Math.PI * 1.25, -450, 450);
      updateWheelUI(false);
    });
    const endWheel = e => {
      if (e.pointerId !== S.wheelPtr) return;
      S.wheelPtr = null; S.wheelDragging = false; S.wheelLatch = false; wheelWrap.classList.remove('drag');
    };
    wheelWrap.addEventListener('pointerup', endWheel);
    wheelWrap.addEventListener('pointercancel', endWheel);
    wheelWrap.addEventListener('lostpointercapture', endWheel);

    // ── 엑셀 · 브레이크 페달 (멀티터치: pointerId 별 Set 추적) ──
    const bindPedal = (el, set) => {
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); ensureAudio(); driveInput();
        try { el.setPointerCapture(e.pointerId); } catch (_) { }
        set.add(e.pointerId); el.classList.add('down');
      });
      const up = e => { if (set.delete(e.pointerId) && !set.size) el.classList.remove('down'); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    };
    bindPedal($('pedGas'), S.ped.gas);
    bindPedal($('pedBrake'), S.ped.brake);
    function cleanupPointer(id) {
      if (S.ped.gas.delete(id) && !S.ped.gas.size) $('pedGas').classList.remove('down');
      if (S.ped.brake.delete(id) && !S.ped.brake.size) $('pedBrake').classList.remove('down');
      if (S.wheelPtr === id) { S.wheelPtr = null; S.wheelDragging = false; S.wheelLatch = false; wheelWrap.classList.remove('drag'); }
    }
    function releaseAllPointers() {
      S.ped.gas.clear(); S.ped.brake.clear();
      $('pedGas').classList.remove('down'); $('pedBrake').classList.remove('down');
      S.wheelPtr = null; S.wheelDragging = false; S.wheelLatch = false; wheelWrap.classList.remove('drag');
      S.camPtrs.clear(); S.camDragId = null; S.camPinchD = 0; S.dragging = false; S.camMoved = 0;
    }
    // 시점 상태 표기
    const _origUpdateView = updateViewState;
    W.__updateViewState = _origUpdateView;

    // ── 캔버스 드래그(터치·마우스): 자유 시점 회전 + 두 손가락 핀치/마우스 휠 줌 ──
    // pointerId별로 독립 추적해 핸들·페달(다른 pointerId)과 충돌하지 않는다.
    const camDist = () => { if (S.camPtrs.size < 2) return 0; const a = [...S.camPtrs.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    const endCamPtr = id => {
      if (!S.camPtrs.has(id)) return;
      S.camPtrs.delete(id);
      if (S.camDragId === id) {
        S.camDragId = null; S.dragging = false; S.dragX = 0; S.dragY = 0;
        if (S.camPtrs.size === 1) { const p = [...S.camPtrs.entries()][0]; S.camDragId = p[0]; S.dragX = p[1].x; S.dragY = p[1].y; S.dragging = true; }
      }
      S.camPinchD = camDist();
      canvas.classList.remove('camgrab');
    };
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault(); ensureAudio(); if (S.cdActive) cancelCountdown(false);
      S.camPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
      if (S.camPtrs.size === 1) { S.camDragId = e.pointerId; S.dragX = e.clientX; S.dragY = e.clientY; S.dragging = true; S.camMoved = 0; }
      else if (S.camPtrs.size === 2) { S.camPinchD = camDist(); S.dragging = false; S.camDragId = null; }
      canvas.classList.add('camgrab');
    });
    W.addEventListener('pointermove', e => {
      const p = S.camPtrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (S.camPtrs.size >= 2) {
        const d = camDist();
        if (S.camPinchD > 8 && d > 8) {
          S.zoom = U.clamp(S.zoom * (S.camPinchD / d), 0.4, 2.4);
          updateViewState();
        }
        S.camPinchD = d;
        return;
      }
      if (e.pointerId !== S.camDragId) return;
      S.camYaw += dx * 0.005; S.camPitch += dy * 0.004;
      S.camPitch = U.clamp(S.camPitch, -1.1, 1.1);
      S.camMoved += Math.abs(dx) + Math.abs(dy);
      updateViewState();
    });
    const onCamUp = e => { endCamPtr(e.pointerId); };
    canvas.addEventListener('pointerup', onCamUp);
    canvas.addEventListener('pointercancel', onCamUp);
    canvas.addEventListener('lostpointercapture', onCamUp);
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const k = Math.exp(U.clamp(e.deltaY, -240, 240) * 0.0016);
      S.zoom = U.clamp(S.zoom * k, 0.4, 2.4);
      updateViewState();
    }, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    // 종료 모달
    $('finRetry').addEventListener('click', () => { $('finish').hidden = true; if (S.mode !== 'drive') setMode('drive'); S.sim.reset(); resetDriveCtl(); S.camSnap = true; });
    const finNextEl = $('finNext');
    if (finNextEl) finNextEl.addEventListener('click', () => {
      $('finish').hidden = true;
      const i = EX.LIC_ORDER.indexOf(S.licId);
      const nid = EX.LIC_ORDER[(i + 1) % EX.LIC_ORDER.length];
      loadLicense(nid);
    });
    $('finAuto').addEventListener('click', () => { $('finish').hidden = true; if (S.mode !== 'auto') { S.mode = ''; setMode('auto'); } else { S.trajT = 0; S.trajPlaying = true; } });
    $('finClose').addEventListener('click', () => { $('finish').hidden = true; S.sim.reset(); resetDriveCtl(); });

    // 리사이즈
    W.addEventListener('resize', () => {
      renderer.setSize(W.innerWidth, W.innerHeight, false);
      camera.aspect = W.innerWidth / W.innerHeight; camera.updateProjectionMatrix();
      layoutPips(true);
    });
    W.addEventListener('orientationchange', () => setTimeout(() => layoutPips(true), 200));
  }

  /* ───────────── 초기화 ───────────── */
  function init() {
    canvas = $('gl');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(W.devicePixelRatio || 1, 2));
    renderer.setSize(W.innerWidth, W.innerHeight, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    camera = new THREE.PerspectiveCamera(50, W.innerWidth / W.innerHeight, 0.06, 900);
    wheelRotEl = $('wheelRot');
    setupPips();
    initTrail();
    bindEvents();

    // URL 파라미터 (?lic=large&mode=drive|auto|map&cam=diag) — 기본 진입 모드는 운전 시험(drive)
    const q = new URLSearchParams(W.location.search);
    let lic = q.get('lic'); if (!EX.COURSES[lic]) lic = 'large';
    const mode = q.get('mode');
    S.mode = 'drive';
    document.body.classList.add('mode-' + (mode || 'drive'));
    if (mode === 'drive' || mode === 'auto' || mode === 'map') S.mode = mode;
    if (q.get('mirror') === '0') { S.showMirror = false; document.body.classList.add('hide-mirror'); $('tgMirror').classList.remove('on'); $('tgMirror').textContent = '거울 보이기'; }
    if (q.get('guide') === '0') { S.showGuide = false; $('tgGuide').classList.remove('on'); }
    if (q.get('cam') && CAM_LABEL[q.get('cam')]) {
      S.camMode = q.get('cam');
      document.querySelectorAll('#views button').forEach(x => x.classList.toggle('on', x.dataset.cam === S.camMode));
    }
    if (q.get('map') === '0') { S.showMini = false; document.body.classList.add('mini-hide'); if ($('tgMap')) { $('tgMap').classList.remove('on'); $('tgMap').setAttribute('aria-pressed', 'false'); } }
    if (EX.Audio) EX.Audio.enabled = S.sound;
    syncCamButtons();
    loadLicense(lic);
    updatePlayBtn();
    document.body.classList.remove('mode-auto', 'mode-drive', 'mode-map');
    document.body.classList.add('mode-' + S.mode);
    updateModeButtons();
    requestAnimationFrame(ts => { lastT = ts / 1000; requestAnimationFrame(frame); });
  }

  EX.app = {
    setMode, loadLicense, ensureTraj, setGear, centerWheel, resetDriveCtl, skipCountdown: skipCountdown,
    seek(t) { ensureTraj(); S.trajT = U.clamp(t, 0, S.traj.duration); S.lastStepShown = -1; S.lastHud = 0; S.camSnap = true; },
    setCam(c) { S.camMode = c; S.camYaw = 0; S.camPitch = 0; S.camSnap = true; syncCamButtons(); updateViewState(); },
    resetView() { S.zoom = 1; S.orbitAz = 2.38; S.orbitEl = 0.42; S.camYaw = 0; S.camPitch = 0; S.camMode = 'diag'; S.camSnap = true; syncCamButtons(); updateViewState(); },
    restartAuto() { S.trajT = 0; S.trajPlaying = true; updatePlayBtn(); },
    pauseAuto() { S.trajPlaying = false; updatePlayBtn(); },
    toggleMini() { const el = $('tgMap'); if (el) el.click(); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
