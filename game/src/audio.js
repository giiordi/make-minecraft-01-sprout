// Every sound in Sproutbound is synthesised live with WebAudio: no audio files.
// Small helpers build the bursts, and the blight drone is a pair of detuned saws
// whose volume follows the rot's progress.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.droneGain = null;
    this.droneOn = false;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  tone({ freq = 440, to = null, type = 'sine', dur = 0.18, gain = 0.2, delay = 0 }) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  noise({ dur = 0.2, gain = 0.14, freq = 1200, type = 'lowpass', delay = 0 }) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  plant() {
    this.tone({ freq: 330, to: 520, type: 'triangle', dur: 0.16, gain: 0.16 });
    this.noise({ dur: 0.1, gain: 0.06, freq: 900 });
  }

  water() {
    this.noise({ dur: 0.42, gain: 0.13, freq: 2600, type: 'highpass' });
    this.tone({ freq: 900, to: 300, type: 'sine', dur: 0.3, gain: 0.08 });
  }

  breakBlock() {
    this.noise({ dur: 0.16, gain: 0.2, freq: 700 });
    this.tone({ freq: 180, to: 90, type: 'square', dur: 0.12, gain: 0.1 });
  }

  place() {
    this.tone({ freq: 150, to: 70, type: 'sine', dur: 0.13, gain: 0.22 });
    this.noise({ dur: 0.08, gain: 0.07, freq: 480 });
  }

  bloom() {
    [0, 0.09, 0.18, 0.3].forEach((d, i) => {
      this.tone({ freq: 660 * Math.pow(1.26, i), type: 'sine', dur: 0.5, gain: 0.13, delay: d });
      this.tone({ freq: 990 * Math.pow(1.26, i), type: 'triangle', dur: 0.36, gain: 0.05, delay: d });
    });
  }

  rot() {
    this.tone({ freq: 120, to: 60, type: 'sawtooth', dur: 0.22, gain: 0.045 });
  }

  cleanse() {
    this.tone({ freq: 520, to: 1200, type: 'sine', dur: 0.3, gain: 0.12 });
    this.noise({ dur: 0.28, gain: 0.08, freq: 3200, type: 'highpass' });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.7, gain: 0.16, delay: i * 0.14 });
    });
  }

  lose() {
    [330, 262, 196, 147].forEach((f, i) => {
      this.tone({ freq: f, to: f * 0.85, type: 'sawtooth', dur: 0.7, gain: 0.09, delay: i * 0.2 });
    });
  }

  /** Drone starts quietly when the rot does and swells with it. */
  setBlight(level) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.droneOn) {
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 3;
      [55, 55.7, 82.4].forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        if (i === 2) osc.frequency.value = 41.2;
        osc.connect(filter);
        osc.start();
      });
      filter.connect(g);
      g.connect(this.master);
      this.droneGain = g;
      this.droneOn = true;
    }
    if (!this.droneGain) return;
    const target = this.muted ? 0.0001 : 0.0001 + level * 0.055;
    this.droneGain.gain.setTargetAtTime(target, ctx.currentTime, 0.8);
  }
}
