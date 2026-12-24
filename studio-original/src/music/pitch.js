// Turning a hummed, sung or whistled melody (microphone or audio file) into notes, all in the browser.
// Pitch: normalized square-difference autocorrelation (McLeod-style) on ~40 ms frames. Notes: stable runs of one semitone.

/** Pitch of one frame. Returns { midi, clarity, rms } (midi null when unvoiced). */
export function detectPitch(frame, sampleRate) {
  // downsample by 2 to keep it cheap on phones
  const n = frame.length >> 1;
  const x = new Float32Array(n);
  let rms = 0;
  for (let i = 0; i < n; i++) { x[i] = (frame[2 * i] + frame[2 * i + 1]) * 0.5; rms += x[i] * x[i]; }
  rms = Math.sqrt(rms / n);
  const sr = sampleRate / 2;
  if (rms < 0.01) return { midi: null, clarity: 0, rms };
  const minLag = Math.floor(sr / 1100), maxLag = Math.min(n - 1, Math.floor(sr / 70));
  const nsdf = new Float32Array(maxLag + 1);
  for (let tau = minLag; tau <= maxLag; tau++) {
    let acf = 0, m = 0;
    for (let i = 0; i < n - tau; i++) { acf += x[i] * x[i + tau]; m += x[i] * x[i] + x[i + tau] * x[i + tau]; }
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }
  // first peak that reaches 85% of the highest peak (avoids octave errors)
  let maxVal = 0;
  for (let t = minLag; t <= maxLag; t++) maxVal = Math.max(maxVal, nsdf[t]);
  if (maxVal < 0.6) return { midi: null, clarity: maxVal, rms };
  let tau = -1;
  for (let t = minLag + 1; t < maxLag; t++) {
    if (nsdf[t] > nsdf[t - 1] && nsdf[t] >= nsdf[t + 1] && nsdf[t] >= 0.85 * maxVal) { tau = t; break; }
  }
  if (tau < 0) return { midi: null, clarity: maxVal, rms };
  const a = nsdf[tau - 1], b = nsdf[tau], c = nsdf[tau + 1];
  const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
  const freq = sr / (tau + (Number.isFinite(shift) ? shift : 0));
  return { midi: 69 + 12 * Math.log2(freq / 440), clarity: b, rms };
}

/** Frames [{ t (s), midi|null, rms }] -> notes [{ p, start, end }] */
export function framesToNotes(frames) {
  const voiced = frames.map((f) => (f.midi != null ? f.midi : null));
  // median of 5 to remove blips
  const med = voiced.map((_, i) => {
    const win = voiced.slice(Math.max(0, i - 2), i + 3).filter((v) => v != null);
    if (voiced[i] == null || win.length < 3) return null;
    win.sort((a, b) => a - b);
    return win[Math.floor(win.length / 2)];
  });
  const notes = [];
  let cur = null;
  const hop = frames.length > 1 ? frames[1].t - frames[0].t : 0.02;
  med.forEach((m, i) => {
    const t = frames[i].t;
    const r = m == null ? null : Math.round(m);
    if (cur && r != null && Math.abs(m - cur.sum / cur.n) < 0.7) { cur.sum += m; cur.n++; cur.end = t + hop; return; }
    if (cur && r == null && t - cur.end < 0.06) return; // tiny gap: keep the note open
    if (cur) notes.push(cur);
    cur = r == null ? null : { start: t, end: t + hop, sum: m, n: 1 };
  });
  if (cur) notes.push(cur);
  let out = notes.filter((n) => n.end - n.start >= 0.09).map((n) => ({ p: Math.round(n.sum / n.n), start: n.start, end: n.end }));
  // merge repeated pitches separated by a very short dip
  out = out.reduce((acc, n) => {
    const last = acc[acc.length - 1];
    if (last && last.p === n.p && n.start - last.end < 0.05) last.end = n.end; else acc.push({ ...n });
    return acc;
  }, []);
  if (!out.length) return out;
  // move the whole melody by octaves so it sits around C4-C5
  const sorted = out.map((n) => n.p).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  let shift = 0;
  while (median + shift < 60) shift += 12;
  while (median + shift > 76) shift -= 12;
  return out.map((n) => ({ ...n, p: n.p + shift }));
}

/** Decodes an audio file and finds its notes. */
export async function notesFromFile(file, ctx) {
  const ab = await file.arrayBuffer();
  const buf = await new Promise((ok, bad) => ctx.decodeAudioData(ab, ok, bad));
  const data = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const size = 2048, hop = Math.round(sr * 0.02);
  const frames = [];
  const maxSamples = Math.min(data.length, sr * 30);
  for (let i = 0; i + size < maxSamples; i += hop) {
    const f = detectPitch(data.subarray(i, i + size), sr);
    frames.push({ t: i / sr, midi: f.midi, rms: f.rms });
  }
  return framesToNotes(frames);
}

/** Live microphone capture. onFrame({ midi, rms }) is called ~50 times a second. stop() resolves to notes. */
export async function startMic(ctx, onFrame) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  const frames = [];
  const t0 = ctx.currentTime;
  let running = true;
  const loop = () => {
    if (!running) return;
    an.getFloatTimeDomainData(buf);
    const f = detectPitch(buf, ctx.sampleRate);
    const t = ctx.currentTime - t0;
    if (!frames.length || t - frames[frames.length - 1].t > 0.012) frames.push({ t, midi: f.midi, rms: f.rms });
    onFrame?.(f, t);
    setTimeout(loop, 15);
  };
  loop();
  return {
    stop() {
      running = false;
      stream.getTracks().forEach((tr) => tr.stop());
      src.disconnect();
      return framesToNotes(frames);
    },
  };
}

