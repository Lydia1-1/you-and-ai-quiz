// Standard MIDI file (format 1) from an arranged piece, so it can be opened in GarageBand, MuseScore, FL Studio...
import { arrange } from './score.js';

const PROGRAM = { piano: 0, epiano: 4, strings: 48, guitar: 24, marimba: 12, flute: 73, sax: 65, musicbox: 10, pad: 89, bass: 33, synth: 81, chip: 80 };
const DRUM_NOTE = { kick: 36, snare: 38, hat: 42, clap: 39 };
const PPQ = 480;

function vlq(n) {
  const bytes = [n & 0x7f];
  while ((n >>= 7)) bytes.unshift((n & 0x7f) | 0x80);
  return bytes;
}
function track(events, name) {
  // events: [{ tick, data: [..] }]
  const nameBytes = [...new TextEncoder().encode(name)];
  const out = [0, 0xff, 0x03, ...vlq(nameBytes.length), ...nameBytes];
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  let last = 0;
  for (const e of events) { out.push(...vlq(e.tick - last), ...e.data); last = e.tick; }
  out.push(0, 0xff, 0x2f, 0);
  return [0x4d, 0x54, 0x72, 0x6b, ...u32(out.length), ...out];
}
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

export function pieceToMidi(piece, muted = {}) {
  const ev = arrange(piece);
  const tracks = [];
  const tempo = Math.round(60000000 / piece.bpm);
  tracks.push(track([{ tick: 0, order: 0, data: [0xff, 0x51, 0x03, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] }, { tick: 0, order: 1, data: [0xff, 0x58, 0x04, 4, 2, 24, 8] }], piece.title || 'Studio'));
  ['melody', 'chords', 'bass'].forEach((t, ch) => {
    if (muted[t]) return;
    const list = [{ tick: 0, order: 0, data: [0xc0 | ch, PROGRAM[piece.instruments[t]] ?? 0] }];
    for (const e of ev[t]) {
      const on = Math.round(e.t * PPQ), off = Math.round((e.t + e.d) * PPQ);
      const vel = Math.max(1, Math.min(127, Math.round(e.v * 110)));
      list.push({ tick: on, order: 2, data: [0x90 | ch, e.p, vel] }, { tick: off, order: 1, data: [0x80 | ch, e.p, 0] });
    }
    tracks.push(track(list, t[0].toUpperCase() + t.slice(1)));
  });
  if (!muted.drums && ev.drums.length) {
    const list = [];
    for (const e of ev.drums) {
      const on = Math.round(e.t * PPQ);
      list.push({ tick: on, order: 2, data: [0x99, DRUM_NOTE[e.drum], Math.round(e.v * 110)] }, { tick: on + PPQ / 8, order: 1, data: [0x89, DRUM_NOTE[e.drum], 0] });
    }
    tracks.push(track(list, 'Drums'));
  }
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (PPQ >> 8) & 255, PPQ & 255];
  return new Blob([new Uint8Array([...header, ...tracks.flat()])], { type: 'audio/midi' });
}

