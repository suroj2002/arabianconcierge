// Procedural Web Audio API Soundscape Engine (Zero external MP3 bloat!)
// Mode 'ocean': Realistic layered ocean waves, yacht hull water lap, gentle coastal breeze.
// Mode 'lounge': Warm 5-star luxury hotel / VIP showroom ambient pad.

export class LuxurySoundscape {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.nodes = [];
    this.playing = false;
    this.mode = 'lounge';
  }

  initContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  clearNodes() {
    for (const n of this.nodes) {
      try { if (n.stop) n.stop(); } catch (_) {}
      try { if (n.disconnect) n.disconnect(); } catch (_) {}
    }
    this.nodes = [];
  }

  buildNoiseBuffer(seconds = 6) {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        // Pink noise filter for organic natural water sound
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  startOcean(master) {
    const noiseBuf = this.buildNoiseBuffer(8);

    // Layer 1: Deep rolling ocean swell
    const swellSrc = this.ctx.createBufferSource();
    swellSrc.buffer = noiseBuf;
    swellSrc.loop = true;

    const swellFilter = this.ctx.createBiquadFilter();
    swellFilter.type = 'lowpass';
    swellFilter.frequency.value = 340;
    swellFilter.Q.value = 0.7;

    const swellGain = this.ctx.createGain();
    swellGain.gain.value = 0.55;

    const lfo1 = this.ctx.createOscillator();
    lfo1.type = 'sine';
    lfo1.frequency.value = 0.11; // ~9 second wave cycle
    const lfo1Gain = this.ctx.createGain();
    lfo1Gain.gain.value = 210;
    lfo1.connect(lfo1Gain);
    lfo1Gain.connect(swellFilter.frequency);

    const lfoAmp = this.ctx.createOscillator();
    lfoAmp.type = 'sine';
    lfoAmp.frequency.value = 0.11;
    const lfoAmpGain = this.ctx.createGain();
    lfoAmpGain.gain.value = 0.28;
    lfoAmp.connect(lfoAmpGain);
    lfoAmpGain.connect(swellGain.gain);

    swellSrc.connect(swellFilter);
    swellFilter.connect(swellGain);
    swellGain.connect(master);

    // Layer 2: Shimmering water spray & yacht hull lap
    const spraySrc = this.ctx.createBufferSource();
    spraySrc.buffer = noiseBuf;
    spraySrc.loop = true;

    const sprayFilter = this.ctx.createBiquadFilter();
    sprayFilter.type = 'bandpass';
    sprayFilter.frequency.value = 980;
    sprayFilter.Q.value = 0.9;

    const sprayGain = this.ctx.createGain();
    sprayGain.gain.value = 0.14;

    const lfo2 = this.ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.value = 0.17; // secondary gentle lap
    const lfo2Gain = this.ctx.createGain();
    lfo2Gain.gain.value = 0.09;
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(sprayGain.gain);

    spraySrc.connect(sprayFilter);
    sprayFilter.connect(sprayGain);
    sprayGain.connect(master);

    swellSrc.start();
    spraySrc.start();
    lfo1.start();
    lfoAmp.start();
    lfo2.start();

    this.nodes.push(swellSrc, swellFilter, swellGain, lfo1, lfo1Gain, lfoAmp, lfoAmpGain, spraySrc, sprayFilter, sprayGain, lfo2, lfo2Gain);
  }

  startLounge(master) {
    // Warm ultra-subtle 5-star hotel lobby ambient chord (Dmaj9 soft pad)
    const freqs = [146.83, 220.0, 277.18, 329.63];
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const padGain = this.ctx.createGain();
    padGain.gain.value = 0.06;

    filter.connect(padGain);
    padGain.connect(master);

    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 4;
      osc.connect(filter);
      osc.start();
      this.nodes.push(osc);
    });

    lfo.start();
    this.nodes.push(filter, lfo, lfoGain, padGain);
  }

  start(mode = 'lounge') {
    this.mode = mode;
    this.initContext();
    this.clearNodes();

    const master = this.ctx.createGain();
    master.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.55, this.ctx.currentTime + 1.1);
    master.connect(this.ctx.destination);
    this.master = master;
    this.nodes.push(master);

    if (mode === 'ocean') this.startOcean(master);
    else this.startLounge(master);

    this.playing = true;
    return true;
  }

  stop() {
    if (!this.playing || !this.ctx || !this.master) {
      this.playing = false;
      return false;
    }
    const now = this.ctx.currentTime;
    try {
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    } catch (_) {}
    setTimeout(() => this.clearNodes(), 500);
    this.playing = false;
    return false;
  }

  toggle(mode) {
    if (this.playing) return this.stop();
    return this.start(mode);
  }
}
