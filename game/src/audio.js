// Lantern Tide sound: every noise is synthesized with WebAudio — no files,
// no network. The context is created lazily on the first user gesture so
// browsers never block it, and everything is routed through one gain node
// so M can mute the whole lake at once.

class LakeAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientTimer = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  tone(freq, dur, { type = "sine", gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { gain = 0.15, from = 1200, to = 300, delay = 0 } = {}) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  cast() { this.noise(0.45, { gain: 0.12, from: 500, to: 2400 }); }
  splash(big = false) {
    this.noise(big ? 0.5 : 0.28, { gain: big ? 0.3 : 0.18, from: 900, to: 220 });
    this.tone(big ? 180 : 260, 0.22, { type: "sine", gain: 0.08, slideTo: 90 });
  }
  plip() { this.tone(880, 0.12, { gain: 0.14, slideTo: 520 }); }
  bite() {
    this.tone(1240, 0.1, { type: "triangle", gain: 0.2 });
    this.tone(1560, 0.14, { type: "triangle", gain: 0.2, delay: 0.09 });
  }
  hook() { this.noise(0.16, { gain: 0.2, from: 2000, to: 700 }); this.tone(420, 0.16, { gain: 0.12, slideTo: 760 }); }
  reelTick() { this.tone(2100, 0.03, { type: "square", gain: 0.025 }); }
  strain() { this.tone(140, 0.3, { type: "sawtooth", gain: 0.05, slideTo: 110 }); }
  snap() { this.noise(0.12, { gain: 0.3, from: 3200, to: 900 }); this.tone(980, 0.25, { gain: 0.12, slideTo: 240 }); }
  caught(rare = false) {
    const notes = rare ? [659, 784, 988, 1319, 1568] : [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.34, { type: "triangle", gain: 0.16, delay: i * 0.09 }));
  }
  coin() {
    this.tone(1568, 0.09, { type: "square", gain: 0.06 });
    this.tone(2093, 0.18, { type: "square", gain: 0.06, delay: 0.07 });
  }
  buy() { this.coin(); this.tone(1047, 0.25, { type: "triangle", gain: 0.14, delay: 0.12 }); }
  denied() { this.tone(196, 0.22, { type: "triangle", gain: 0.14, slideTo: 147 }); }
  ui() { this.tone(740, 0.06, { type: "triangle", gain: 0.07 }); }
  dayEnd() { [392, 523, 659, 523].forEach((f, i) => this.tone(f, 0.4, { type: "triangle", gain: 0.13, delay: i * 0.16 })); }

  // Gentle water lapping + the odd night insect, called once per frame.
  ambient(dt, night) {
    if (!this.ctx || this.muted) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 1.6 + Math.random() * 2.4;
    this.noise(1.1, { gain: 0.018, from: 420, to: 180 });
    if (night > 0.45 && Math.random() < 0.6) {
      const base = 4200 + Math.random() * 900;
      for (let i = 0; i < 3; i++) this.tone(base, 0.05, { gain: 0.012, delay: i * 0.11 });
    }
  }
}
