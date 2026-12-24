// Web Audio engine: sampled instruments (FluidR3 GM, CC BY 3.0, served from studio/samples), two synth voices,
// synthesized drums, a small room reverb, live notes for the on-screen piano, a look-ahead player, and WAV export.
import { arrange } from './score.js';

const NAMES = ['C', 'Eb', 'Gb', 'A'];
const PCS = { C: 0, Eb: 3, Gb: 6, A: 9 };
const RANGES = { piano: [2, 6], epiano: [2, 6], strings: [2, 6], guitar: [2, 5], marimba: [3, 6], flute: [4, 6], sax: [3, 5], musicbox: [4, 6], pad: [2, 5], bass: [1, 3] };
const SHAPE = {
  piano: { a: 0.003, r: 0.35, g: 0.9 }, epiano: { a: 0.004, r: 0.4, g: 0.85 }, strings: { a: 0.09, r: 0.6, g: 0.75, loop: true },
  guitar: { a: 0.002, r: 0.25, g: 1 }, marimba: { a: 0.002, r: 0.2, g: 1 }, flute: { a: 0.05, r: 0.2, g: 0.8, loop: true },
  sax: { a: 0.03, r: 0.15, g: 0.75, loop: true }, musicbox: { a: 0.002, r: 0.8, g: 0.8 }, pad: { a: 0.35, r: 0.9, g: 0.6, loop: true },
  bass: { a: 0.004, r: 0.12, g: 1.1 }, synth: { a: 0.01, r: 0.18, g: 0.32 }, chip: { a: 0.003, r: 0.05, g: 0.22 },
};
const TRACKS = ['melody', 'chords', 'bass', 'drums'];

export class Engine {
  constructor(sampleBase = 'studio/samples') {
    this.base = sampleBase;
    this.ctx = null;
    this.samples = {}; // inst -> Map(midi -> AudioBuffer) | null when unavailable
    this.loading = {};
    this.player = null;
    this.mix = { melody: 1, chords: 0.7, bass: 0.85, drums: 0.8 };
    this.muted = {};
  }

  context() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.out = buildChain(this.ctx, this.ctx.destination);
      this.noise = noiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  /** Loads (once) the samples for an instrument. Resolves to true when they are ready, false for synth-only voices or on failure. */
  load(inst) {
    if (!RANGES[inst]) return Promise.resolve(false);
    if (this.samples[inst] !== undefined) return Promise.resolve(!!this.samples[inst]);
    if (!this.loading[inst]) {
      const ctx = this.context();
      const [lo, hi] = RANGES[inst];
      const jobs = [];
      for (let o = lo; o <= hi; o++) for (const n of NAMES) jobs.push(
        fetch(`${this.base}/${inst}/${n}${o}.mp3`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
          .then((ab) => new Promise((ok, bad) => ctx.decodeAudioData(ab, ok, bad)))
          .then((buf) => [12 * (o + 1) + PCS[n], buf]).catch(() => null));
      this.loading[inst] = Promise.all(jobs).then((rows) => {
        const map = new Map(rows.filter(Boolean));
        this.samples[inst] = map.size >= 3 ? map : null;
        return !!this.samples[inst];
      });
    }
    return this.loading[inst];
  }
  loadAll(insts) { return Promise.all([...new Set(insts)].map((i) => this.load(i))); }

  // ---------- one note ----------
  voice(ctx, dest, inst, midi, when, vel = 0.8, noise = this.noise) {
    const shape = SHAPE[inst] || SHAPE.piano;
    const g = ctx.createGain();
    g.connect(dest);
    const peak = shape.g * (0.25 + 0.75 * vel);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peak, when + shape.a);
    const map = this.samples[inst];
    const srcs = [];
    if (map) {
      let best = null;
      for (const k of map.keys()) if (best == null || Math.abs(k - midi) < Math.abs(best - midi)) best = k;
      const s = ctx.createBufferSource();
      s.buffer = map.get(best);
      s.playbackRate.value = Math.pow(2, (midi - best) / 12);
      if (shape.loop) { s.loop = true; s.loopStart = 0.9; s.loopEnd = Math.min(2.7, s.buffer.duration - 0.2); }
      s.connect(g);
      s.start(when);
      srcs.push(s);
    } else {
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const types = inst === 'chip' ? ['square'] : inst === 'synth' ? ['sawtooth', 'sawtooth'] : inst === 'bass' ? ['triangle', 'sine'] : ['triangle', 'sine'];
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = inst === 'chip' ? 6000 : inst === 'synth' ? 2600 : 3200;
      filt.connect(g);
      types.forEach((type, i) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        if (i === 1) o.detune.value = inst === 'synth' ? 9 : 1200;
        const og = ctx.createGain();
        og.gain.value = i ? 0.35 : 1;
        o.connect(og).connect(filt);
        o.start(when);
        srcs.push(o);
      });
      if (!SHAPE[inst]?.loop && inst !== 'synth' && inst !== 'chip') g.gain.setTargetAtTime(peak * 0.4, when + shape.a, 0.4);
    }
    const decays = !map && !SHAPE[inst]?.loop && inst !== 'synth' && inst !== 'chip';
    return {
      stop(at) {
        const t = Math.max(at, when + shape.a);
        if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(t);
        else {
          g.gain.cancelScheduledValues(t);
          g.gain.setValueAtTime(decays ? peak * (0.4 + 0.6 * Math.exp(-(t - when - shape.a) / 0.4)) : peak, t);
        }
        g.gain.setTargetAtTime(0.0001, t, shape.r / 3);
        for (const s of srcs) { try { s.stop(t + shape.r * 2 + 0.05); } catch { /* already stopped */ } }
      },
    };
  }

  drum(ctx, dest, kind, when, vel = 0.9, noise = this.noise) {
    const g = ctx.createGain();
    g.connect(dest);
    if (kind === 'kick') {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(150, when);
      o.frequency.exponentialRampToValueAtTime(42, when + 0.13);
      g.gain.setValueAtTime(1.3 * vel, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.38);
      o.connect(g); o.start(when); o.stop(when + 0.4);
      return;
    }
    const n = ctx.createBufferSource();
    n.buffer = noise;
    const f = ctx.createBiquadFilter();
    n.connect(f).connect(g);
    if (kind === 'snare') {
      f.type = 'highpass'; f.frequency.value = 1200;
      g.gain.setValueAtTime(0.7 * vel, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.2);
      const o = ctx.createOscillator(); const og = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(190, when); o.frequency.exponentialRampToValueAtTime(140, when + 0.08);
      og.gain.setValueAtTime(0.5 * vel, when); og.gain.exponentialRampToValueAtTime(0.001, when + 0.1);
      o.connect(og).connect(dest); o.start(when); o.stop(when + 0.12);
      n.start(when, Math.random() * 0.5); n.stop(when + 0.22);
    } else if (kind === 'hat') {
      f.type = 'highpass'; f.frequency.value = 7500;
      g.gain.setValueAtTime(0.35 * vel, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
      n.start(when, Math.random() * 0.5); n.stop(when + 0.06);
    } else { // clap
      f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, when);
      for (let i = 0; i < 3; i++) { g.gain.setValueAtTime(0.8 * vel, when + i * 0.011); g.gain.exponentialRampToValueAtTime(0.05, when + i * 0.011 + 0.009); }
      g.gain.setValueAtTime(0.5 * vel, when + 0.033);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.2);
      n.start(when, Math.random() * 0.5); n.stop(when + 0.22);
    }
  }

  // ---------- live notes (on-screen piano, drum pads) ----------
  noteOn(inst, midi, vel = 0.85) {
    const ctx = this.context();
    return this.voice(ctx, this.out.live, inst, midi, ctx.currentTime + 0.005, vel);
  }
  noteOff(v) { if (v) v.stop(this.ctx.currentTime); }
  hit(kind, vel = 0.9) { const ctx = this.context(); this.drum(ctx, this.out.live, kind, ctx.currentTime + 0.003, vel); }
  click(accent) {
    const ctx = this.context();
    const o = ctx.createOscillator(); const g = ctx.createGain(); const t = ctx.currentTime + 0.01;
    o.frequency.value = accent ? 1600 : 1100; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g).connect(this.out.live); o.start(t); o.stop(t + 0.06);
  }

  setLevel(track, value) { this.mix[track] = value; this.apply(); }
  setMute(track, m) { this.muted[track] = m; this.apply(); }
  apply() {
    if (!this.out) return;
    for (const t of TRACKS) this.out.tracks[t].gain.setTargetAtTime(this.muted[t] ? 0 : this.mix[t], this.ctx.currentTime, 0.02);
  }

  // ---------- playing a whole piece (look-ahead scheduler) ----------
  /** Events: { melody, chords, bass, drums } in beats. Returns a promise that resolves when playback ends or stops. */
  play(piece, { onBeat, from = 0, loop = false, events } = {}) {
    this.stop();
    const ctx = this.context();
    this.apply();
    const ev = events || arrange(piece);
    const list = [];
    for (const t of ['melody', 'chords', 'bass']) for (const e of ev[t]) list.push({ ...e, track: t });
    for (const e of ev.drums) list.push({ ...e, track: 'drums' });
    list.sort((a, b) => a.t - b.t);
    const spb = 60 / piece.bpm;
    const inst = piece.instruments;
    const length = ev.length;
    const state = { start: ctx.currentTime + 0.1 - from * spb, idx: list.findIndex((e) => e.t >= from - 1e-6), voices: [], stopped: false, pass: 0 };
    if (state.idx < 0) state.idx = list.length;
    let done;
    const finished = new Promise((ok) => { done = ok; });
    const tick = () => {
      if (state.stopped) return;
      const now = ctx.currentTime;
      const horizon = now + 0.25;
      while (state.idx < list.length && state.start + list[state.idx].t * spb < horizon) {
        const e = list[state.idx++];
        const when = Math.max(now, state.start + e.t * spb);
        if (e.track === 'drums') this.drum(ctx, this.out.tracks.drums, e.drum, when, e.v);
        else {
          const v = this.voice(ctx, this.out.tracks[e.track], inst[e.track], e.p, when, e.v);
          v.stop(when + e.d * spb * 0.98);
          state.voices.push({ v, end: when + e.d * spb });
        }
      }
      state.voices = state.voices.filter((x) => x.end > now - 2);
      const beat = (now - state.start) / spb;
      if (beat >= length) {
        if (loop) { state.start += length * spb; state.idx = 0; state.pass++; }
        else { this.stop(); return; }
      }
      onBeat?.(Math.max(0, beat));
    };
    state.timer = setInterval(tick, 25);
    state.raf = () => { if (state.stopped) return; onBeat?.(Math.max(0, (ctx.currentTime - state.start) / spb)); requestAnimationFrame(state.raf); };
    tick();
    requestAnimationFrame(state.raf);
    state.done = done;
    this.player = state;
    return finished;
  }

  stop() {
    const s = this.player;
    if (!s) return;
    s.stopped = true;
    clearInterval(s.timer);
    const now = this.ctx.currentTime;
    for (const x of s.voices) x.v.stop(now);
    this.player = null;
    s.done?.();
  }
  get playing() { return !!this.player; }

  // ---------- export ----------
  async renderWav(piece) {
    await this.loadAll(Object.values(piece.instruments));
    const ev = arrange(piece);
    const spb = 60 / piece.bpm;
    const seconds = ev.length * spb + 2.5;
    const rate = 44100;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new OAC(2, Math.ceil(seconds * rate), rate);
    const out = buildChain(ctx, ctx.destination);
    for (const t of TRACKS) out.tracks[t].gain.value = this.muted[t] ? 0 : this.mix[t];
    const noise = noiseBuffer(ctx);
    const start = 0.05;
    for (const t of ['melody', 'chords', 'bass']) for (const e of ev[t]) {
      const when = start + e.t * spb;
      this.voice(ctx, out.tracks[t], piece.instruments[t], e.p, when, e.v, noise).stop(when + e.d * spb * 0.98);
    }
    for (const e of ev.drums) this.drum(ctx, out.tracks.drums, e.drum, start + e.t * spb, e.v, noise);
    const buf = await ctx.startRendering();
    return encodeWav(buf);
  }
}

function buildChain(ctx, destination) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
  const master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(comp).connect(destination);
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, 1.8);
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  verb.connect(wet).connect(master);
  const tracks = {};
  for (const t of [...TRACKS, 'live']) {
    const g = ctx.createGain();
    g.connect(master);
    if (t !== 'drums' && t !== 'bass') g.connect(verb);
    tracks[t] = g;
  }
  return { master, tracks, live: tracks.live };
}

function noiseBuffer(ctx) {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function impulse(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}

export function encodeWav(buf) {
  const ch = buf.numberOfChannels, len = buf.length, rate = buf.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); out.setUint32(4, 36 + len * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, rate, true);
  out.setUint32(28, rate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let peak = 0;
  for (const c of chans) for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(c[i]));
  const norm = peak > 0.98 ? 0.98 / peak : 1;
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { out.setInt16(o, Math.max(-1, Math.min(1, chans[c][i] * norm)) * 0x7fff, true); o += 2; }
  return new Blob([out], { type: 'audio/wav' });
}

