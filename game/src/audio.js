// Synthesized sound, no assets: a puttering flat-four engine, slipstream
// wind, ring chimes, a stall horn and little jingles. Everything is built
// from oscillators and filtered noise the first time the pilot interacts.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, putter from an LFO on gain.
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 620;
    this.engineOsc = [0, 7].map((detune) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = 58; o.detune.value = detune;
      o.connect(engineFilter); o.start();
      return o;
    });
    this.putter = ctx.createOscillator();
    this.putter.frequency.value = 13;
    const putterDepth = ctx.createGain(); putterDepth.gain.value = 0.35;
    this.putter.connect(putterDepth); this.putter.start();
    engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    putterDepth.connect(this.engineGain.gain);

    // Wind: looping noise through a bandpass that opens with speed.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = noise;
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise; windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 480; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master); windSrc.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.8;
  }

  // Called every frame with the flight state.
  update(s, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = s.fuel > 0 ? 0.25 + s.throttle * 0.75 : 0.06;
    const freq = 42 + rpm * 88;
    for (const o of this.engineOsc) o.frequency.setTargetAtTime(freq, t, 0.08);
    this.putter.frequency.setTargetAtTime(9 + rpm * 17, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + rpm * 0.11 : 0, t, 0.1);
    this.windFilter.frequency.setTargetAtTime(320 + s.speed * 13, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.16, s.speed * 0.0021) : 0, t, 0.1);
  }

  tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  noiseBurst(dur, gain = 0.25, freq = 300) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  ring(centred) {
    this.tone(centred ? 1318 : 1046, 0.28, { gain: 0.15 });
    this.tone(centred ? 1975 : 1568, 0.4, { gain: 0.12, delay: 0.07 });
    if (centred) this.tone(2637, 0.5, { gain: 0.1, delay: 0.14 });
  }
  stallHorn() { this.tone(392, 0.32, { type: 'square', gain: 0.045 }); }
  touchdown(hard) { this.noiseBurst(hard ? 0.5 : 0.25, hard ? 0.4 : 0.18, hard ? 500 : 260); }
  crash() { this.noiseBurst(0.9, 0.5, 420); this.tone(70, 0.8, { type: 'triangle', gain: 0.3, slide: -35 }); }
  splash() { this.noiseBurst(1.1, 0.35, 900); }
  crateAway() { this.tone(660, 0.18, { type: 'triangle', gain: 0.12, slide: -260 }); }
  click() { this.tone(880, 0.06, { type: 'triangle', gain: 0.08 }); }
  success() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, { gain: 0.13, delay: i * 0.13 })); }
  fail() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', gain: 0.12, delay: i * 0.18 })); }
}
