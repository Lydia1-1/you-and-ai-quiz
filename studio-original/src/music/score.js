// Shared by the browser and the server (pure ESM, no DOM or Node APIs).
// A "piece" is the compact form the AI writes and the editor changes:
//   { title, note, bpm, key, bars, melody: "E5:1 D5:0.5 C5:0.5 R:2 | ...", chords: ["Am", "F G", ...],
//     accomp, bass, drums: {kick, snare, hat, clap}, fill: {...} | null, instruments: {melody, chords, bass} }
// It expands into timed note events (in beats) for playback, the piano roll and MIDI export.

export const BEATS = 4; // 4/4 only
export const INSTRUMENTS = ['piano', 'epiano', 'strings', 'guitar', 'marimba', 'flute', 'sax', 'musicbox', 'pad', 'bass', 'synth', 'chip'];
export const INSTRUMENT_NAMES = {
  piano: 'Piano', epiano: 'Electric piano', strings: 'Strings', guitar: 'Nylon guitar', marimba: 'Marimba', flute: 'Flute',
  sax: 'Saxophone', musicbox: 'Music box', pad: 'Warm pad', bass: 'Bass', synth: 'Synth lead', chip: '8-bit',
};
export const ACCOMP = ['block', 'arp', 'strum', 'pad', 'none'];
export const BASS = ['root', 'pulse', 'walk', 'octave', 'none'];
export const DRUMS = ['kick', 'snare', 'hat', 'clap'];
export const STYLES = ['Pop', 'Lo-fi', 'Jazz', 'Classical', 'Electronic', 'Cinematic', 'Folk', '8-bit'];
export const MOODS = ['Happy', 'Calm', 'Dreamy', 'Sad', 'Epic', 'Playful', 'Mysterious'];

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function noteToMidi(name) {
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(name).trim());
  if (!m) return null;
  let pc = NOTE_INDEX[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 12 * (Number(m[3]) + 1) + pc;
}
export function midiToNote(midi, flats = false) {
  const names = flats ? FLAT_NAMES : SHARP_NAMES;
  return names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}
export const pitchClassName = (pc, flats = false) => (flats ? FLAT_NAMES : SHARP_NAMES)[((pc % 12) + 12) % 12];

const q = (x, step = 0.25) => Math.round(x / step) * step;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- chords ----------
const QUALITIES = {
  '': [0, 4, 7], maj: [0, 4, 7], M: [0, 4, 7], m: [0, 3, 7], min: [0, 3, 7], '-': [0, 3, 7],
  7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], min7: [0, 3, 7, 10], '-7': [0, 3, 7, 10],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 9: [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14],
  sus2: [0, 2, 7], sus4: [0, 5, 7], sus: [0, 5, 7], '7sus4': [0, 5, 7, 10], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], '+': [0, 4, 8],
};
/** "Am7" -> { root: 9, tones: [0,3,7,10], bass: 9, name } or null */
export function parseChord(name) {
  const m = /^([A-G])([#b]?)([a-zA-Z0-9+\-]*)(?:\/([A-G])([#b]?))?$/.exec(String(name).trim());
  if (!m || !(m[3] in QUALITIES)) return null;
  const root = (NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const bass = m[4] ? (NOTE_INDEX[m[4]] + (m[5] === '#' ? 1 : m[5] === 'b' ? -1 : 0) + 12) % 12 : root;
  return { root, tones: QUALITIES[m[3]], bass, name: `${m[1]}${m[2]}${m[3]}${m[4] ? '/' + m[4] + m[5] : ''}` };
}

// ---------- melody strings ----------
/** "E5:1 D5:0.5 | R:4" -> { events: [{p,t,d}], bars, problems } (each bar padded / trimmed to 4 beats) */
export function parseMelody(str, maxBars = 32) {
  const events = [];
  const problems = [];
  const bars = String(str || '').split('|').map((b) => b.trim()).filter((b, i, all) => b || i < all.length - 1);
  bars.slice(0, maxBars).forEach((bar, bi) => {
    let pos = 0;
    for (const tok of bar.split(/\s+/).filter(Boolean)) {
      const m = /^([A-Ga-g][#b]?-?\d|R|r|rest)(?::(\d+(?:\.\d+)?|\d+\/\d+))?$/.exec(tok);
      if (!m) { problems.push(`bad token ${tok}`); continue; }
      let d = m[2] ? (m[2].includes('/') ? Number(m[2].split('/')[0]) / Number(m[2].split('/')[1]) : Number(m[2])) : 1;
      d = clamp(q(d), 0.25, BEATS);
      if (pos + d > BEATS + 1e-6) { d = BEATS - pos; if (d < 0.25 - 1e-6) { problems.push(`bar ${bi + 1} too long`); break; } }
      if (!/^r/i.test(m[1])) {
        const p = noteToMidi(m[1]);
        if (p == null || p < 24 || p > 108) problems.push(`bad note ${m[1]}`);
        else events.push({ p, t: bi * BEATS + pos, d });
      }
      pos += d;
    }
  });
  return { events, bars: Math.min(bars.length, maxBars), problems };
}

/** events -> "E5:1 D5:0.5 | ..." (monophonic: the highest note wins at each onset; notes are cut at bar lines) */
export function serializeMelody(events, bars) {
  const sorted = [...events].sort((a, b) => a.t - b.t || b.p - a.p);
  const mono = [];
  for (const e of sorted) { if (mono.length && Math.abs(mono[mono.length - 1].t - e.t) < 1e-6) continue; mono.push({ ...e }); }
  for (let i = 0; i < mono.length - 1; i++) mono[i].d = Math.min(mono[i].d, mono[i + 1].t - mono[i].t);
  const nBars = bars || Math.max(1, Math.ceil(Math.max(0, ...mono.map((e) => e.t + e.d)) / BEATS - 1e-6));
  const out = [];
  for (let b = 0; b < nBars; b++) {
    const start = b * BEATS, end = start + BEATS;
    let pos = start;
    const toks = [];
    for (const e of mono) {
      if (e.t < start - 1e-6 || e.t >= end - 1e-6) continue;
      if (e.t > pos + 1e-6) toks.push(`R:${fmt(e.t - pos)}`);
      const d = Math.min(e.d, end - e.t);
      if (d < 0.25 - 1e-6) continue;
      toks.push(`${midiToNote(e.p)}:${fmt(q(d))}`);
      pos = e.t + q(d);
    }
    if (end - pos > 1e-6) toks.push(`R:${fmt(end - pos)}`);
    out.push(toks.join(' '));
  }
  return out.join(' | ');
}
const fmt = (x) => String(Math.round(x * 100) / 100);

// ---------- normalizing what the AI wrote ----------
const STEP_RE = /^[x.oX-]{16}$/;
function cleanPattern(p) {
  const out = {};
  for (const k of DRUMS) {
    let s = typeof p?.[k] === 'string' ? p[k].replace(/\s+/g, '') : '';
    if (s.length === 32) s = s.slice(0, 16);
    out[k] = STEP_RE.test(s) ? s.replace(/[oX]/g, 'x').replace(/-/g, '.') : '................';
  }
  return out;
}
export const emptyDrums = () => Object.fromEntries(DRUMS.map((k) => [k, '................']));

/** Accepts the model's JSON (already parsed) and returns a valid piece, or throws with the reasons. */
export function normalizePiece(raw, fallback = {}) {
  if (!raw || typeof raw !== 'object') throw new Error('not an object');
  const problems = [];
  const mel = parseMelody(raw.melody, 32);
  if (mel.events.length < 4) problems.push('melody has fewer than 4 notes');
  problems.push(...mel.problems.slice(0, 5));
  let chords = Array.isArray(raw.chords) ? raw.chords.map((c) => String(c).trim()) : String(raw.chords || '').split('|').map((c) => c.trim());
  chords = chords.filter(Boolean).slice(0, 32).map((bar) => {
    const names = bar.split(/\s+/).filter(Boolean).slice(0, 2);
    const ok = names.filter((n) => parseChord(n));
    if (ok.length < names.length) problems.push(`bad chord in "${bar}"`);
    return ok.map((n) => parseChord(n).name).join(' ');
  });
  const bars = clamp(Math.max(mel.bars, chords.length), 2, 32);
  if (!chords.some(Boolean)) problems.push('no chords');
  while (chords.length < bars) chords.push(chords[chords.length % Math.max(1, chords.length)] || 'C');
  chords = chords.map((c, i) => c || chords[i - 1] || 'C');
  const inst = raw.instruments || {};
  const pick = (v, list, d) => (list.includes(String(v)) ? String(v) : d);
  if (problems.length && (mel.events.length < 4 || !chords.some(Boolean))) throw Object.assign(new Error(problems.join('; ')), { problems });
  return {
    title: String(raw.title || fallback.title || 'Untitled').slice(0, 60),
    note: String(raw.note || '').slice(0, 400),
    bpm: clamp(Math.round(Number(raw.bpm) || fallback.bpm || 96), 50, 180),
    key: String(raw.key || '').slice(0, 20),
    bars,
    melody: serializeMelody(mel.events, bars),
    chords: chords.slice(0, bars),
    accomp: pick(raw.accomp, ACCOMP, 'block'),
    bass: pick(raw.bass, BASS, 'root'),
    drums: cleanPattern(raw.drums),
    fill: raw.fill ? cleanPattern(raw.fill) : null,
    instruments: {
      melody: pick(inst.melody, INSTRUMENTS, fallback.melody || 'piano'),
      chords: pick(inst.chords, INSTRUMENTS, 'epiano'),
      bass: pick(inst.bass, INSTRUMENTS, 'bass'),
    },
    problems,
  };
}

// ---------- arrangement: piece -> timed events ----------
function voiceChord(chord, prev) {
  // Close voicing of up to 4 tones around E4 (64), moved to stay near the previous voicing.
  const tones = chord.tones.slice(0, 4).map((iv) => (chord.root + iv) % 12);
  let best = null;
  for (let inv = 0; inv < tones.length; inv++) {
    const order = tones.slice(inv).concat(tones.slice(0, inv));
    for (const base of [52, 55, 57, 60]) {
      const notes = [];
      let cur = base - 1;
      for (const pc of order) { let n = cur + 1; while ((n % 12 + 12) % 12 !== pc) n++; notes.push(n); cur = n; }
      if (notes[notes.length - 1] > 76) continue;
      const center = notes.reduce((a, b) => a + b, 0) / notes.length;
      const cost = prev ? Math.abs(center - prev) : Math.abs(center - 62);
      if (!best || cost < best.cost) best = { notes, cost, center };
    }
  }
  return best;
}

export function chordSlots(piece) {
  const slots = [];
  piece.chords.slice(0, piece.bars).forEach((bar, bi) => {
    const names = String(bar).split(/\s+/).filter(Boolean);
    const n = names.length || 1;
    names.forEach((name, i) => {
      const c = parseChord(name);
      if (c) slots.push({ chord: c, t: bi * BEATS + (i * BEATS) / n, d: BEATS / n });
    });
  });
  return slots;
}

/** Full arrangement. Returns { melody, chords, bass, drums, length } with events in beats. */
export function arrange(piece) {
  const melody = parseMelody(piece.melody, piece.bars).events.map((e) => ({ ...e, v: 0.9 }));
  const chords = [], bass = [], drums = [];
  let prevCenter = null;
  for (const s of chordSlots(piece)) {
    const v = voiceChord(s.chord, prevCenter);
    prevCenter = v.center;
    const notes = v.notes;
    const { t, d } = s;
    switch (piece.accomp) {
      case 'arp': {
        const seq = [...notes, notes[0] + 12, ...notes.slice(1).reverse()];
        for (let k = 0, x = t; x < t + d - 1e-6; k++, x += 0.5) chords.push({ p: seq[k % seq.length], t: x, d: 0.75, v: 0.55 });
        break;
      }
      case 'strum': {
        const hits = d >= 4 ? [[0, 1.5, 0.75], [1.5, 1, 0.5], [2.5, 0.5, 0.45], [3, 1, 0.6]] : [[0, 1, 0.7], [1, 1, 0.5]];
        for (const [o, len, vel] of hits) if (o < d) notes.forEach((p, i) => chords.push({ p, t: t + o + i * 0.03, d: len, v: vel }));
        break;
      }
      case 'pad':
        notes.forEach((p) => chords.push({ p, t, d, v: 0.45 }));
        break;
      case 'none':
        break;
      default: // block: half notes
        for (let o = 0; o < d - 1e-6; o += 2) notes.forEach((p) => chords.push({ p, t: t + o, d: Math.min(2, d - o), v: 0.5 }));
    }
    let root = 36 + s.chord.bass; // C2..B2
    if (root > 43) root -= 12; // keep it low: G1..G2
    const fifth = root + 7, third = root + (s.chord.tones[1] ?? 4);
    switch (piece.bass) {
      case 'pulse': for (let x = 0; x < d - 1e-6; x += 0.5) bass.push({ p: root, t: t + x, d: 0.45, v: 0.7 }); break;
      case 'walk': [root, third, fifth, root + 12].forEach((p, i) => { if (i < d) bass.push({ p, t: t + i, d: 0.95, v: 0.75 }); }); break;
      case 'octave': for (let x = 0, k = 0; x < d - 1e-6; x += 0.5, k++) bass.push({ p: k % 2 ? root + 12 : root, t: t + x, d: 0.45, v: 0.7 }); break;
      case 'none': break;
      default: bass.push({ p: root, t, d: Math.min(2, d), v: 0.8 }); if (d > 2) bass.push({ p: d >= 4 ? fifth : root, t: t + 2, d: d - 2, v: 0.7 });
    }
  }
  for (let b = 0; b < piece.bars; b++) {
    const pat = piece.fill && (b + 1) % 4 === 0 ? piece.fill : piece.drums;
    for (const k of DRUMS) {
      const s = pat?.[k] || '';
      for (let i = 0; i < 16; i++) if (s[i] === 'x') drums.push({ drum: k, t: b * BEATS + i / 4, v: k === 'hat' ? (i % 2 ? 0.45 : 0.65) : 0.9 });
    }
  }
  return { melody, chords, bass, drums, length: piece.bars * BEATS };
}

export const hasDrums = (p) => !!p && DRUMS.some((k) => (p[k] || '').includes('x'));

export function transposePiece(piece, semis) {
  if (!semis) return piece;
  const events = parseMelody(piece.melody, piece.bars).events.map((e) => ({ ...e, p: clamp(e.p + semis, 36, 96) }));
  const chords = piece.chords.map((bar) => String(bar).split(/\s+/).filter(Boolean).map((n) => {
    const c = parseChord(n);
    if (!c) return n;
    const q = n.replace(/^[A-G][#b]?/, '').replace(/\/[A-G][#b]?$/, '');
    const slash = c.bass !== c.root ? '/' + pitchClassName(c.bass + semis) : '';
    return pitchClassName(c.root + semis) + q + slash;
  }).join(' '));
  return { ...piece, melody: serializeMelody(events, piece.bars), chords, key: piece.key ? shiftKey(piece.key, semis) : piece.key };
}
function shiftKey(key, semis) {
  const m = /^([A-G][#b]?)(.*)$/.exec(key.trim());
  if (!m) return key;
  const pc = noteToMidi(m[1] + '4');
  return pc == null ? key : pitchClassName(pc + semis) + m[2];
}

// ---------- the user's own idea, from typed text ----------
const SOLFEGE = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, so: 7, la: 9, ti: 11, si: 11 };
const JIANPU = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };
/**
 * Typed notes -> events. Understands letter names (C D E, C#5, Eb4:2), solfege (do re mi), numbered notation
 * (1 2 3 5, with ' for an octave up and , for down), rests (R, 0 or -), "-" after a note to hold it one more beat,
 * ":n" durations in beats, and "|" bar lines (ignored).
 */
export function parseTypedNotes(text) {
  const events = [];
  let t = 0;
  const toks = String(text || '').replace(/[|，]/g, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 128);
  for (const raw of toks) {
    let tok = raw;
    let d = 1;
    const dm = /:(\d+(?:\.\d+)?|\d+\/\d+)$/.exec(tok);
    if (dm) { d = dm[1].includes('/') ? Number(dm[1].split('/')[0]) / Number(dm[1].split('/')[1]) : Number(dm[1]); tok = tok.slice(0, dm.index); }
    d = clamp(q(d), 0.25, 8);
    if (tok === '-' || tok === '—') { if (events.length) events[events.length - 1].d += d; t += d; continue; }
    if (/^(r|rest|0|_)$/i.test(tok)) { t += d; continue; }
    let p = null;
    let m;
    if ((m = /^([A-Ga-g])([#b]?)(\d)?$/.exec(tok))) p = noteToMidi(m[1].toUpperCase() + m[2] + (m[3] || '4'));
    else if ((m = /^([#b]?)([1-7])(['’]*)([,.]*)$/.exec(tok))) p = 60 + JIANPU[m[2]] + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0) + 12 * m[3].length - 12 * m[4].length;
    else if ((m = /^(do|re|mi|fa|sol|so|la|ti|si)(\d)?$/i.exec(tok))) p = 12 * ((m[2] ? Number(m[2]) : 4) + 1) + SOLFEGE[m[1].toLowerCase()];
    if (p == null) continue;
    events.push({ p, t, d });
    t += d;
  }
  return events;
}

/** Recorded notes in seconds -> beats. Guesses the tempo from the playing when bpm is not given. */
export function quantizeTake(notes, bpm) {
  if (!notes.length) return { events: [], bpm: bpm || 96 };
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const t0 = sorted[0].start;
  let tempo = bpm;
  if (!tempo) {
    const iois = [];
    for (let i = 1; i < sorted.length; i++) { const x = sorted[i].start - sorted[i - 1].start; if (x > 0.08) iois.push(x); }
    iois.sort((a, b) => a - b);
    const med = iois.length ? iois[Math.floor(iois.length / 2)] : 0.6;
    tempo = 60 / med;
    while (tempo > 150) tempo /= 2;
    while (tempo < 60) tempo *= 2;
    tempo = Math.round(tempo);
  }
  const beat = 60 / tempo;
  const events = sorted.map((n) => ({ p: n.p, t: q((n.start - t0) / beat, 0.25), d: Math.max(0.25, q((n.end - n.start) / beat, 0.25)) }));
  // remove exact duplicates created by quantizing
  const seen = new Set();
  return { events: events.filter((e) => { const k = e.p + '@' + e.t; if (seen.has(k)) return false; seen.add(k); return true; }), bpm: tempo };
}

export function eventsToText(events) {
  return [...events].sort((a, b) => a.t - b.t).map((e) => `${midiToNote(e.p)}:${fmt(e.d)}`).join(' ');
}

