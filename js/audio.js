/* GitHub Pages 3D 운전면허 기능시험 — Web Audio 사운드 엔진 (v14: 속도 연동 엔진음·깜빡이 틱톡·시험 차임·경적) */
(function (W) {
  'use strict';
  const EX = W.EX = W.EX || {};

  const A = EX.Audio = {
    ctx: null, master: null, eng: null, enabled: true, unlocked: false, _lastTick: 0, _speechOk: true,

    ensure() {
      if (this.ctx) { this.resume(); return true; }
      try {
        const AC = W.AudioContext || W.webkitAudioContext;
        if (!AC) return false;
        const ctx = new AC();
        const master = ctx.createGain();
        master.gain.value = this.enabled ? 0.9 : 0;
        master.connect(ctx.destination);
        // 엔진: 톱니 + 사각 서브 + 로우패스 필터
        const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 42;
        const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 84;
        const o2g = ctx.createGain(); o2g.gain.value = 0.35;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
        const gain = ctx.createGain(); gain.gain.value = 0;
        o1.connect(lp); o2.connect(o2g); o2g.connect(lp); lp.connect(gain); gain.connect(master);
        o1.start(); o2.start();
        this.ctx = ctx; this.master = master;
        this.eng = { o1, o2, lp, gain };
        this.resume();
        return true;
      } catch (e) { this.ctx = null; return false; }
    },

    resume() {
      try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) { }
    },

    unlock() { if (this.ensure()) { this.unlocked = true; this.resume(); } },

    setEnabled(on) {
      this.enabled = on;
      try { if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.03); } catch (e) { }
      if (!on) { try { if (this.eng) this.eng.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); } catch (e) { } }
    },

    /* 속도·가속 반응 엔진음 */
    updateEngine(v, throttle, vmax) {
      if (!this.ctx || !this.eng) return;
      try {
        const sp = Math.min(1, Math.abs(v) / (vmax || 16));
        const g = (this.enabled && this.unlocked) ? Math.min(0.085, 0.012 + sp * 0.055 + (throttle ? 0.02 : 0)) : 0;
        const t = this.ctx.currentTime;
        this.eng.gain.gain.setTargetAtTime(g, t, 0.08);
        const f = 38 + sp * 70 + (throttle ? 10 : 0);
        this.eng.o1.frequency.setTargetAtTime(f, t, 0.08);
        this.eng.o2.frequency.setTargetAtTime(f * 2.02, t, 0.08);
        this.eng.lp.frequency.setTargetAtTime(220 + sp * 520, t, 0.1);
      } catch (e) { }
    },

    /* 단음 (주파수 글라이드 지원) */
    tone(freq, dur, type, vol, slideTo, delay) {
      if (!this.enabled || !this.ctx) return;
      try {
        const ctx = this.ctx, t0 = ctx.currentTime + (delay || 0);
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(this.master);
        o.start(t0); o.stop(t0 + dur + 0.03);
      } catch (e) { }
    },

    /* 현실적인 이중 톤 경적 (약 0.55초) */
    horn() {
      this.unlock();
      if (!this.enabled || !this.ctx) return;
      try {
        const ctx = this.ctx, t0 = ctx.currentTime, dur = 0.55;
        for (const [f, det] of [[415, 0], [523, 3]]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
          const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.02);
          g.gain.setValueAtTime(0.14, t0 + dur - 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          o.connect(lp); lp.connect(g); g.connect(this.master);
          o.start(t0); o.stop(t0 + dur + 0.02);
        }
      } catch (e) { }
    },

    /* 시험 시작 차임 (도-미-솔) */
    chimeStart() {
      this.tone(523, 0.16, 'triangle', 0.12, null, 0);
      this.tone(659, 0.16, 'triangle', 0.12, null, 0.14);
      this.tone(784, 0.32, 'triangle', 0.13, null, 0.28);
    },

    /* 돌발 상황 경보 */
    sudden() {
      for (let i = 0; i < 3; i++) {
        this.tone(988, 0.11, 'square', 0.11, null, i * 0.2);
        this.tone(988, 0.11, 'square', 0.08, null, i * 0.2 + 0.001);
      }
      this.speak('돌발');
    },

    /* 감점 경고음 */
    deduct() {
      this.tone(360, 0.12, 'sawtooth', 0.12, 230, 0);
      this.tone(230, 0.2, 'sawtooth', 0.1, 160, 0.12);
    },

    /* 확인선·정지구간 접촉 비프 */
    stopBeep() {
      this.tone(1046, 0.08, 'sine', 0.14, null, 0);
      this.tone(1318, 0.14, 'sine', 0.14, null, 0.09);
    },

    /* 단계 통과 차임 */
    stepDone() {
      this.tone(698, 0.1, 'triangle', 0.09, null, 0);
      this.tone(880, 0.16, 'triangle', 0.1, null, 0.09);
    },

    /* 합격 팡파레 / 불합격 하강음 */
    pass() {
      const seq = [523, 659, 784, 1046];
      seq.forEach((f, i) => this.tone(f, i === 3 ? 0.5 : 0.16, 'triangle', 0.14, null, i * 0.13));
      this.tone(1318, 0.6, 'sine', 0.09, null, 0.52);
    },
    fail() {
      this.tone(392, 0.22, 'sawtooth', 0.1, 294, 0);
      this.tone(294, 0.3, 'sawtooth', 0.1, 196, 0.2);
    },

    /* 깜빡이 틱-톡 (1초 주기, on/off 교대) */
    blinkerTick(on) {
      if (!this.enabled || !this.ctx) return;
      this.tone(on ? 1250 : 900, 0.025, 'square', 0.045, null, 0);
    },

    /* 한국어 음성 안내 (지원 시에만, 외부 요청 없음) */
    speak(text) {
      try {
        if (!this.enabled || !this._speechOk || !W.speechSynthesis) return;
        const u = new W.SpeechSynthesisUtterance(text);
        u.lang = 'ko-KR'; u.rate = 1.15; u.volume = 0.8;
        const vs = W.speechSynthesis.getVoices ? W.speechSynthesis.getVoices() : [];
        const kv = vs.find(v => v.lang && v.lang.indexOf('ko') === 0);
        if (kv) u.voice = kv;
        W.speechSynthesis.cancel(); W.speechSynthesis.speak(u);
      } catch (e) { this._speechOk = false; }
    }
  };
})(window);
