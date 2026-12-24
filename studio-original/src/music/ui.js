// Idea -> music. Play the on-screen piano, tap drums, hum, or type notes; pick a taste; the AI composes;
// then change it by hand (piano roll, chords, drums, instruments, tempo, key) or by asking the AI.
import { h, svg, choice, api, download, slug, apiError, toast } from '../ui.js';
import { Engine } from './audio.js';
import { startMic, notesFromFile } from './pitch.js';
import { pieceToMidi } from './midi.js';
import {
  INSTRUMENTS, INSTRUMENT_NAMES, STYLES, MOODS, ACCOMP, BASS, DRUMS, BEATS, parseMelody, serializeMelody, parseTypedNotes,
  quantizeTake, midiToNote, transposePiece, emptyDrums, hasDrums, parseChord, arrange,
} from './score.js';

const engine = new Engine('studio/samples');
const KEYMAP = 'awsedftgyhujkolp;'; // C .. E an octave up
const LEAD = INSTRUMENTS.filter((i) => i !== 'bass');
const DRUM_NAMES = { kick: 'Kick', snare: 'Snare', hat: 'Hi-hat', clap: 'Clap' };
const PRESETS = {
  Pop: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', clap: '................' },
  'Lo-fi': { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', clap: '................' },
  Dance: { kick: 'x...x...x...x...', snare: '................', hat: '..x...x...x...x.', clap: '....x.......x...' },
};
const ASKS = ['Happier', 'Calmer', 'Faster', 'Add a bridge', 'More drums', 'Simpler melody', 'Make it longer'];
const ACCOMP_NAMES = { block: 'Chords', arp: 'Arpeggio', strum: 'Strum', pad: 'Long pads', none: 'Off' };
const BASS_NAMES = { root: 'Simple', pulse: 'Pulse', walk: 'Walking', octave: 'Octaves', none: 'Off' };

const icon = {
  play: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 5v14l12-7z" fill="currentColor"/></svg>',
  stop: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
  rec: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="6.5" fill="currentColor"/></svg>',
  mic: '<svg viewBox="0 0 24 24" width="34" height="34"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
const btnIcon = (name) => svg(icon[name]);

// ---------- piano keyboard ----------
function keyboard(onDown, onUp) {
  let base = 60;
  const el = h('div.keys', { role: 'group', 'aria-label': 'Piano' });
  const label = h('span.oct-label');
  const held = new Map(); // pointerId|key -> midi
  const keyEls = new Map();
  const build = () => {
    el.replaceChildren();
    keyEls.clear();
    const whites = [];
    for (let i = 0; i <= 24; i++) if (![1, 3, 6, 8, 10].includes(i % 12)) whites.push(i);
    whites.forEach((i, wi) => {
      const k = h('button.key.white', { type: 'button', 'data-m': base + i, tabindex: -1, style: { left: (wi / whites.length) * 100 + '%', width: 100 / whites.length + '%' } },
        i % 12 === 0 ? h('span', midiToNote(base + i)) : null);
      el.append(k); keyEls.set(base + i, k);
    });
    for (let i = 0; i < 24; i++) if ([1, 3, 6, 8, 10].includes(i % 12)) {
      const wi = whites.indexOf(i - 1);
      const k = h('button.key.black', { type: 'button', 'data-m': base + i, tabindex: -1, style: { left: ((wi + 0.68) / whites.length) * 100 + '%', width: (0.64 / whites.length) * 100 + '%' } });
      el.append(k); keyEls.set(base + i, k);
    }
    label.textContent = `${midiToNote(base)}–${midiToNote(base + 24)}`;
  };
  const press = (id, m) => { if (held.has(id)) return; held.set(id, m); keyEls.get(m)?.classList.add('down'); onDown(m); };
  const release = (id) => { const m = held.get(id); if (m == null) return; held.delete(id); keyEls.get(m)?.classList.remove('down'); onUp(m); };
  el.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('.key'); if (!k) return;
    e.preventDefault(); el.setPointerCapture?.(e.pointerId);
    press('p' + e.pointerId, Number(k.dataset.m));
  });
  el.addEventListener('pointermove', (e) => {
    if (!held.has('p' + e.pointerId)) return;
    const k = document.elementFromPoint(e.clientX, e.clientY)?.closest('.key');
    if (k && Number(k.dataset.m) !== held.get('p' + e.pointerId)) { release('p' + e.pointerId); press('p' + e.pointerId, Number(k.dataset.m)); }
  });
  for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, (e) => release('p' + e.pointerId));
  build();
  return {
    el, label,
    shift(d) { base = Math.max(36, Math.min(72, base + d)); build(); },
    keyDown(key) { const i = KEYMAP.indexOf(key); if (i >= 0) press('k' + key, base + i); return i >= 0; },
    keyUp(key) { release('k' + key); },
  };
}

// ---------- drum grid ----------
function drumGrid(pattern, onChange) {
  const el = h('div.dgrid');
  const cells = {};
  for (const k of DRUMS) {
    const row = h('div.drow', h('button.dname', { type: 'button', onclick: () => engine.hit(k) }, DRUM_NAMES[k]));
    cells[k] = [];
    for (let i = 0; i < 16; i++) {
      const c = h('button.cell', { type: 'button', 'aria-label': `${DRUM_NAMES[k]} step ${i + 1}`, 'data-beat': String(i % 4 === 0) });
      c.addEventListener('click', () => {
        const s = pattern[k].split('');
        s[i] = s[i] === 'x' ? '.' : 'x';
        pattern[k] = s.join('');
        if (s[i] === 'x') engine.hit(k, 0.8);
        paint(); onChange?.(pattern);
      });
      cells[k].push(c); row.append(c);
    }
    el.append(row);
  }
  const paint = () => { for (const k of DRUMS) cells[k].forEach((c, i) => c.setAttribute('aria-pressed', String(pattern[k][i] === 'x'))); };
  paint();
  return {
    el,
    set(p) { pattern = p; paint(); },
    get: () => pattern,
    mark(step) { for (const k of DRUMS) cells[k].forEach((c, i) => c.classList.toggle('now', i === step)); },
  };
}

// ---------- tiny piano roll for the idea ----------
function miniRoll(events) {
  if (!events.length) return h('div.mini-empty', svg('<svg viewBox="0 0 24 24" width="26" height="26"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="17" cy="16" r="3" fill="currentColor"/></svg>'));
  const lo = Math.min(...events.map((e) => e.p)) - 1, hi = Math.max(...events.map((e) => e.p)) + 1;
  const len = Math.max(4, ...events.map((e) => e.t + e.d));
  const W = 600, H = 90;
  const rects = events.map((e) => `<rect x="${(e.t / len) * W}" y="${((hi - e.p) / (hi - lo + 1)) * H}" width="${Math.max(3, (e.d / len) * W - 2)}" height="${Math.max(4, H / (hi - lo + 1) - 1)}" rx="3"/>`).join('');
  return svg(`<svg class="mini-roll" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="${events.length} notes">${rects}</svg>`);
}

export function musicPanel(health) {
  const st = {
    lead: 'piano', idea: [], drums: emptyDrums(), bpm: 96, tab: 'play',
    style: 'auto', mood: 'auto', bars: 8, freedom: 'balanced', wish: '',
    piece: null, versions: [], vIndex: -1, recording: null,
  };

  // ----- instrument -----
  const instRow = choice(LEAD.map((i) => [i, INSTRUMENT_NAMES[i]]), st.lead, (v) => { st.lead = v; engine.load(v); }, 'scroll');
  engine.load('piano');

  // ----- idea strip -----
  const ideaView = h('div.idea-view');
  const ideaCount = h('span.idea-count');
  const playIdeaBtn = h('button.btn.ghost.small', { type: 'button', onclick: () => playIdea() }, btnIcon('play'), 'Play');
  const clearIdeaBtn = h('button.link', { type: 'button', onclick: () => setIdea([]) }, 'Clear');
  function setIdea(events, bpm) {
    st.idea = events;
    if (bpm) setBpm(bpm);
    ideaView.replaceChildren(miniRoll(events));
    ideaCount.textContent = events.length ? `${events.length} notes` : '';
    playIdeaBtn.disabled = !events.length && !hasDrums(st.drums);
    clearIdeaBtn.hidden = !events.length;
  }
  async function playIdea() {
    if (engine.playing) { engine.stop(); return; }
    await engine.load(st.lead);
    const len = Math.max(4, Math.ceil(Math.max(0, ...st.idea.map((e) => e.t + e.d)) / BEATS) * BEATS);
    const bars = len / BEATS;
    const drums = [];
    if (hasDrums(st.drums)) for (let b = 0; b < bars; b++) for (const k of DRUMS) for (let i = 0; i < 16; i++) if (st.drums[k][i] === 'x') drums.push({ drum: k, t: b * 4 + i / 4, v: 0.8 });
    playIdeaBtn.replaceChildren(btnIcon('stop'), 'Stop');
    await engine.play({ bpm: st.bpm, instruments: { melody: st.lead } }, { events: { melody: st.idea.map((e) => ({ ...e, v: 0.85 })), chords: [], bass: [], drums, length: len } });
    playIdeaBtn.replaceChildren(btnIcon('play'), 'Play');
  }

  // ----- Play tab -----
  let take = [];
  const live = new Map();
  const kb = keyboard((m) => {
    live.set(m, { v: engine.noteOn(st.lead, m), start: performance.now() / 1000 });
  }, (m) => {
    const n = live.get(m); if (!n) return;
    live.delete(m);
    engine.noteOff(n.v);
    if (st.recording) { take.push({ p: m, start: n.start, end: performance.now() / 1000 }); recInfo.textContent = `${take.length} notes`; }
  });
  engine.load('piano');
  const recBtn = h('button.btn.rec', { type: 'button', onclick: () => toggleRec() }, btnIcon('rec'), 'Record');
  const recInfo = h('span.rec-info');
  const metro = h('label.toggle', h('input', { type: 'checkbox' }), h('span', 'Metronome'));
  let metroTimer = null;
  function toggleRec() {
    if (!st.recording) {
      engine.context(); engine.stop();
      take = []; st.recording = true;
      recBtn.classList.add('on'); recBtn.replaceChildren(btnIcon('stop'), 'Stop');
      recInfo.textContent = 'Play now';
      if (metro.firstChild.checked) {
        let n = 0;
        engine.click(true);
        metroTimer = setInterval(() => engine.click(++n % 4 === 0), 60000 / st.bpm);
      }
    } else {
      st.recording = false;
      clearInterval(metroTimer);
      recBtn.classList.remove('on'); recBtn.replaceChildren(btnIcon('rec'), 'Record');
      if (!take.length) { recInfo.textContent = ''; return; }
      const q = quantizeTake(take, metro.firstChild.checked ? st.bpm : null);
      setIdea(q.events, metro.firstChild.checked ? null : q.bpm);
      recInfo.textContent = '';
    }
  }
  const playTab = h('div.tab-body',
    h('div.kb-bar', h('button.tool', { type: 'button', 'aria-label': 'Lower octave', onclick: () => kb.shift(-12) }, '−'), kb.label, h('button.tool', { type: 'button', 'aria-label': 'Higher octave', onclick: () => kb.shift(12) }, '+'),
      h('span.spacer'), metro, recInfo, recBtn),
    kb.el);

  // ----- Drums tab -----
  let drumLoop = false;
  const grid = drumGrid(st.drums, () => setIdea(st.idea));
  const drumPlay = h('button.btn.ghost.small', { type: 'button', onclick: () => toggleDrumLoop() }, btnIcon('play'), 'Loop');
  async function toggleDrumLoop() {
    if (engine.playing) { engine.stop(); return; }
    const drums = [];
    for (const k of DRUMS) for (let i = 0; i < 16; i++) if (st.drums[k][i] === 'x') drums.push({ drum: k, t: i / 4, v: k === 'hat' ? 0.55 : 0.9 });
    drumLoop = true;
    drumPlay.replaceChildren(btnIcon('stop'), 'Stop');
    await engine.play({ bpm: st.bpm, instruments: {} }, { loop: true, events: { melody: [], chords: [], bass: [], drums, length: 4 }, onBeat: (b) => grid.mark(Math.floor((b % 4) * 4)) });
    drumLoop = false; grid.mark(-1);
    drumPlay.replaceChildren(btnIcon('play'), 'Loop');
  }
  const pads = h('div.pads', DRUMS.map((k, i) => h('button.pad-btn', { type: 'button', 'data-k': k, onpointerdown: (e) => { e.preventDefault(); engine.hit(k); padTap(k); } }, DRUM_NAMES[k], h('small', String(i + 1)))));
  let tapStart = 0;
  function padTap(k) {
    // tapping pads while the loop plays writes the hit into the grid
    if (!drumLoop || !engine.player) return;
    const beat = (engine.ctx.currentTime - engine.player.start) / (60 / st.bpm);
    const step = Math.round((beat % 4) * 4) % 16;
    const s = st.drums[k].split(''); s[step] = 'x'; st.drums[k] = s.join('');
    grid.set(st.drums); setIdea(st.idea);
    tapStart = beat;
  }
  const drumsTab = h('div.tab-body',
    h('div.kb-bar', Object.keys(PRESETS).map((name) => h('button.chip', { type: 'button', onclick: () => { Object.assign(st.drums, PRESETS[name]); grid.set(st.drums); setIdea(st.idea); } }, name)),
      h('button.chip', { type: 'button', onclick: () => { Object.assign(st.drums, emptyDrums()); grid.set(st.drums); setIdea(st.idea); } }, 'Clear'),
      h('span.spacer'), drumPlay),
    grid.el, pads);

  // ----- Hum tab -----
  const micBtn = h('button.mic-btn', { type: 'button', 'aria-label': 'Start humming' }, btnIcon('mic'));
  const micNote = h('div.mic-note', '');
  const trail = h('canvas.trail', { width: 600, height: 120 });
  const fileIn = h('input', { type: 'file', accept: 'audio/*', hidden: true });
  let mic = null, micTimer = null, points = [];
  const drawTrail = () => {
    const c = trail.getContext('2d'); const W = trail.width, H = trail.height;
    c.clearRect(0, 0, W, H);
    c.strokeStyle = getComputedStyle(trail).color; c.lineWidth = 4; c.lineCap = 'round';
    const now = points.length ? points[points.length - 1].t : 0;
    c.beginPath(); let pen = false;
    for (const p of points) {
      const x = W - ((now - p.t) / 6) * W;
      if (p.m == null || x < 0) { pen = false; continue; }
      const y = H - ((p.m - 48) / 36) * H;
      if (!pen) { c.moveTo(x, y); pen = true; } else c.lineTo(x, y);
    }
    c.stroke();
  };
  micBtn.addEventListener('click', async () => {
    if (mic) return stopMic();
    engine.stop();
    try {
      points = [];
      mic = await startMic(engine.context(), (f, t) => {
        points.push({ t, m: f.midi != null && f.rms > 0.015 ? f.midi : null });
        if (points.length > 600) points.shift();
        micNote.textContent = f.midi != null && f.rms > 0.015 ? midiToNote(Math.round(f.midi)) : '';
        drawTrail();
      });
      micBtn.classList.add('on'); micBtn.setAttribute('aria-label', 'Stop');
      micTimer = setTimeout(stopMic, 15000);
    } catch {
      mic = null;
      toast('The microphone is not available here. Try the piano or type notes.');
    }
  });
  function stopMic() {
    clearTimeout(micTimer);
    const notes = mic.stop();
    mic = null;
    micBtn.classList.remove('on'); micBtn.setAttribute('aria-label', 'Start humming');
    micNote.textContent = '';
    if (notes.length < 2) { toast('No clear notes heard. Hum a little louder, one note at a time.'); return; }
    const q = quantizeTake(notes, null);
    setIdea(q.events, q.bpm);
  }
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0]; fileIn.value = '';
    if (!f) return;
    try {
      const notes = await notesFromFile(f, engine.context());
      if (notes.length < 2) throw new Error('none');
      const q = quantizeTake(notes, null);
      setIdea(q.events, q.bpm);
      toast(`Found ${q.events.length} notes.`);
    } catch { toast('No clear melody found in that file. A single voice or instrument works best.'); }
  });
  const humTab = h('div.tab-body.hum',
    h('div.hum-row', micBtn, h('div.hum-meter', micNote, trail)),
    h('div.actions.center', h('button.link', { type: 'button', onclick: () => fileIn.click() }, 'Use an audio file instead'), fileIn));

  // ----- Type tab -----
  const typed = h('textarea.words.mono', { rows: 2, placeholder: 'C D E G - | E D C   or   1 2 3 5 | 3 2 1   or   do re mi' });
  const typedUse = h('button.btn.ghost.small', { type: 'button', onclick: () => {
    const ev = parseTypedNotes(typed.value);
    if (!ev.length) { toast('No notes found.'); return; }
    setIdea(ev);
  } }, 'Use these notes');
  const typeTab = h('div.tab-body', typed, h('div.actions', typedUse));

  // ----- tabs -----
  const bodies = { play: playTab, drums: drumsTab, hum: humTab, type: typeTab };
  const tabs = choice([['play', 'Piano'], ['drums', 'Drums'], ['hum', 'Hum'], ['type', 'Type notes']], 'play', (v) => {
    st.tab = v;
    for (const [k, b] of Object.entries(bodies)) b.hidden = k !== v;
    if (v === 'drums') engine.context();
  }, 'tabs');
  for (const [k, b] of Object.entries(bodies)) b.hidden = k !== 'play';

  // computer keyboard for the piano and drum pads
  const typing = (e) => e.target.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey;
  document.addEventListener('keydown', (e) => {
    if (typing(e) || e.repeat || panel.hidden || !panel.isConnected) return;
    if (st.tab === 'play' && kb.keyDown(e.key.toLowerCase())) e.preventDefault();
    if (st.tab === 'drums' && /^[1-4]$/.test(e.key)) { const k = DRUMS[Number(e.key) - 1]; engine.hit(k); padTap(k); }
  });
  document.addEventListener('keyup', (e) => { if (st.tab === 'play') kb.keyUp(e.key.toLowerCase()); });

  // ----- taste -----
  const bpmOut = h('output.bpm-out', String(st.bpm));
  const bpmIn = h('input.range', { type: 'range', min: 60, max: 160, step: 1, value: st.bpm, 'aria-label': 'Tempo', oninput: () => { st.bpm = Number(bpmIn.value); bpmOut.textContent = st.bpm; } });
  function setBpm(v) { st.bpm = Math.max(60, Math.min(160, Math.round(v))); bpmIn.value = st.bpm; bpmOut.textContent = st.bpm; }
  const wish = h('input.edit-input', { type: 'text', maxlength: 300, placeholder: 'Anything else? (e.g. sounds like a rainy café)' });
  const taste = h('div.taste',
    h('h3.label', 'Style'), choice([['auto', 'AI picks'], ...STYLES.map((s) => [s, s])], 'auto', (v) => { st.style = v; }),
    h('h3.label', 'Mood'), choice([['auto', 'AI picks'], ...MOODS.map((s) => [s, s])], 'auto', (v) => { st.mood = v; }),
    h('div.two',
      h('div', h('h3.label', 'Tempo ', bpmOut), bpmIn),
      h('div', h('h3.label', 'Length'), choice([[4, '4 bars'], [8, '8 bars'], [16, '16 bars']], 8, (v) => { st.bars = v; }, 'segs'))),
    h('h3.label', 'Creative freedom'), choice([['close', 'Stay close'], ['balanced', 'Balanced'], ['free', 'Surprise me']], 'balanced', (v) => { st.freedom = v; }, 'segs'),
    wish);

  const compose = h('button.btn.primary.big', { type: 'button', onclick: () => doCompose() }, 'Compose', h('span.arrow', '→'));
  const out = h('section.results', { 'aria-live': 'polite' });

  const form = h('section.s-card.make',
    h('h2.step', h('b', '1'), 'Your idea'),
    h('h3.label', 'Instrument'), instRow,
    tabs, playTab, drumsTab, humTab, typeTab,
    h('div.idea', ideaView, h('div.idea-actions', ideaCount, clearIdeaBtn, playIdeaBtn)),
    h('h2.step', h('b', '2'), 'Your taste'), taste,
    h('div.actions.go', compose));

  async function doCompose() {
    if (compose.disabled) return;
    if (st.recording) toggleRec();
    engine.stop();
    compose.disabled = true;
    const box = h('div.thinking', svg('<svg class="eq" viewBox="0 0 60 40" aria-hidden="true"><rect x="4" y="10" width="8" height="26" rx="4"/><rect x="18" y="4" width="8" height="32" rx="4"/><rect x="32" y="14" width="8" height="22" rx="4"/><rect x="46" y="8" width="8" height="28" rx="4"/></svg>'), h('p.thinking-text', 'Composing…'));
    out.replaceChildren(box);
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try {
      const r = await api('api/studio/music', {
        action: 'compose',
        idea: { melody: st.idea.length ? serializeMelody(st.idea) : '', drums: hasDrums(st.drums) ? st.drums : null },
        prefs: { instrument: st.lead, style: st.style, mood: st.mood, bpm: st.bpm, bars: st.bars, freedom: st.freedom, wish: wish.value },
      });
      st.versions = []; addVersion(r.piece);
      await engine.loadAll(Object.values(r.piece.instruments));
      out.replaceChildren(resultView());
      setTimeout(() => out.querySelector('.play-btn')?.click(), 50);
    } catch (e) {
      out.replaceChildren(apiError(e, doCompose));
    } finally { compose.disabled = false; }
  }
  function addVersion(p) { st.versions = st.versions.slice(0, st.vIndex + 1); st.versions.push(structuredClone(p)); st.vIndex = st.versions.length - 1; st.piece = structuredClone(p); }

  // ---------- result + editor ----------
  function resultView() {
    let beatNow = 0;
    const title = h('h2.art-title');
    const note = h('p.ai-note');
    const playBtn = h('button.btn.primary.play-btn', { type: 'button' });
    const loopT = h('label.toggle', h('input', { type: 'checkbox' }), h('span', 'Loop'));
    const prog = h('div.prog', h('b'));
    const time = h('span.time');
    const tempo = h('input.range', { type: 'range', min: 50, max: 180, step: 1, 'aria-label': 'Tempo' });
    const tempoOut = h('output.bpm-out');
    const keyOut = h('span.key-out');
    const versions = h('div.versions');
    const rollBox = h('div.roll-box');
    const chordRow = h('div.chord-row');
    const tracks = h('div.tracks');
    const dgrid = drumGrid(st.piece.drums, (p) => { st.piece.drums = { ...p }; edited(); });
    const askIn = h('input.edit-input', { type: 'text', maxlength: 300, placeholder: 'Ask for a change… (e.g. make the ending sadder)' });
    const askBtn = h('button.btn.ghost', { type: 'button', onclick: () => ask() }, 'Change');
    askIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') ask(); });
    const status = h('div.card-status');

    const setPlayUI = (on) => playBtn.replaceChildren(btnIcon(on ? 'stop' : 'play'), on ? 'Stop' : 'Play');
    async function play(from = 0) {
      await engine.loadAll(Object.values(st.piece.instruments));
      setPlayUI(true);
      const total = st.piece.bars * BEATS;
      await engine.play(st.piece, {
        from, loop: loopT.firstChild.checked,
        onBeat: (b) => {
          beatNow = b % total;
          prog.firstChild.style.width = (beatNow / total) * 100 + '%';
          time.textContent = `${Math.floor(beatNow / BEATS) + 1} / ${st.piece.bars}`;
          const line = rollBox.querySelector('.playhead');
          if (line) line.setAttribute('x', (beatNow * 2 * CELL).toFixed(1));
          dgrid.mark(Math.floor((beatNow % 4) * 4));
        },
      });
      if (!engine.playing) { setPlayUI(false); dgrid.mark(-1); }
    }
    playBtn.addEventListener('click', () => (engine.playing ? engine.stop() : play(0)));
    prog.addEventListener('click', (e) => {
      const r = prog.getBoundingClientRect();
      play(((e.clientX - r.left) / r.width) * st.piece.bars * BEATS);
    });
    const restartIfPlaying = () => { if (engine.playing) play(beatNow); };
    tempo.addEventListener('input', () => { st.piece.bpm = Number(tempo.value); tempoOut.textContent = tempo.value; });
    tempo.addEventListener('change', () => { edited(false); restartIfPlaying(); });

    // piano roll for the melody: cells are eighth notes
    const CELL = 14, ROW = 12;
    function drawRoll() {
      const ev = parseMelody(st.piece.melody, st.piece.bars).events;
      const ps = ev.map((e) => e.p);
      let lo = Math.min(60, ...ps) - 2, hi = Math.max(79, ...ps) + 2;
      const cols = st.piece.bars * BEATS * 2;
      const W = cols * CELL, H = (hi - lo + 1) * ROW;
      let bg = '';
      for (let p = lo; p <= hi; p++) {
        const black = [1, 3, 6, 8, 10].includes(p % 12);
        bg += `<rect class="${black ? 'r-black' : 'r-white'}" x="0" y="${(hi - p) * ROW}" width="${W}" height="${ROW}"/>`;
        if (p % 12 === 0) bg += `<text class="r-c" x="3" y="${(hi - p) * ROW + ROW - 2}">${midiToNote(p)}</text>`;
      }
      for (let c = 0; c <= cols; c++) bg += `<line class="${c % 8 === 0 ? 'r-bar' : c % 2 === 0 ? 'r-beat' : 'r-sub'}" x1="${c * CELL}" x2="${c * CELL}" y1="0" y2="${H}"/>`;
      const notes = ev.map((e, i) => `<rect class="r-note" data-i="${i}" x="${e.t * 2 * CELL + 1}" y="${(hi - e.p) * ROW + 1}" width="${Math.max(4, e.d * 2 * CELL - 2)}" height="${ROW - 2}" rx="3"/>`).join('');
      const s = svg(`<svg class="roll" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Melody editor">${bg}${notes}<rect class="playhead" x="0" y="0" width="2" height="${H}"/></svg>`);
      s.addEventListener('click', (e) => {
        const r = s.getBoundingClientRect();
        const x = (e.clientX - r.left) * (W / r.width), y = (e.clientY - r.top) * (H / r.height);
        const hit = e.target.closest('.r-note');
        let list = parseMelody(st.piece.melody, st.piece.bars).events;
        if (hit) list.splice(Number(hit.dataset.i), 1);
        else {
          const t = Math.floor(x / CELL) / 2, p = hi - Math.floor(y / ROW);
          list = list.filter((n) => !(n.t <= t + 1e-6 && n.t + n.d > t + 1e-6));
          list.push({ p, t, d: 0.5 });
          engine.noteOn(st.piece.instruments.melody, p, 0.8)?.stop(engine.ctx.currentTime + 0.3);
        }
        st.piece.melody = serializeMelody(list, st.piece.bars);
        edited();
      });
      rollBox.replaceChildren(s);
      // chords under the roll, one box per bar
      chordRow.replaceChildren(...st.piece.chords.map((c, bi) => {
        const inp = h('input.chord', { type: 'text', value: c, maxlength: 16, 'aria-label': `Chord in bar ${bi + 1}`, style: { width: BEATS * 2 * CELL + 'px' } });
        inp.addEventListener('change', () => {
          const names = inp.value.trim().split(/\s+/).filter(Boolean).slice(0, 2);
          if (!names.length || !names.every((n) => parseChord(n))) { toast('Try a chord like C, Am, F#m7 or "F G".'); inp.value = st.piece.chords[bi]; return; }
          st.piece.chords[bi] = names.map((n) => parseChord(n).name).join(' ');
          edited();
        });
        return inp;
      }));
      chordRow.style.width = W + 'px';
    }

    function drawTracks() {
      const row = (track, name, extra) => {
        const mute = h('button.mute', { type: 'button', 'aria-pressed': String(!!engine.muted[track]), title: 'Mute', onclick: () => { engine.setMute(track, !engine.muted[track]); mute.setAttribute('aria-pressed', String(!!engine.muted[track])); } }, 'M');
        const vol = h('input.range.vol', { type: 'range', min: 0, max: 1.2, step: 0.05, value: engine.mix[track], 'aria-label': `${name} volume`, oninput: () => engine.setLevel(track, Number(vol.value)) });
        return h('div.s-track', h('span.tname', name), extra, mute, vol);
      };
      const instSel = (track, listOf) => {
        const s = h('select', { 'aria-label': `${track} instrument` }, listOf.map((i) => h('option', { value: i, selected: st.piece.instruments[track] === i }, INSTRUMENT_NAMES[i])));
        s.addEventListener('change', async () => { st.piece.instruments[track] = s.value; await engine.load(s.value); edited(false); restartIfPlaying(); });
        return s;
      };
      const patSel = (field, opts, names) => {
        const s = h('select', { 'aria-label': `${field} pattern` }, opts.map((o) => h('option', { value: o, selected: st.piece[field] === o }, names[o])));
        s.addEventListener('change', () => { st.piece[field] = s.value; edited(false); restartIfPlaying(); });
        return s;
      };
      tracks.replaceChildren(
        row('melody', 'Melody', h('div.sel', instSel('melody', LEAD))),
        row('chords', 'Chords', h('div.sel', instSel('chords', LEAD), patSel('accomp', ACCOMP, ACCOMP_NAMES))),
        row('bass', 'Bass', h('div.sel', instSel('bass', INSTRUMENTS), patSel('bass', BASS, BASS_NAMES))),
        row('drums', 'Drums', h('div.sel')));
    }

    function drawVersions() {
      versions.replaceChildren(...st.versions.map((v, i) => h('button.chip', { type: 'button', 'aria-pressed': String(i === st.vIndex), onclick: () => {
        st.vIndex = i; st.piece = structuredClone(st.versions[i]); refresh(); restartIfPlaying();
      } }, `v${i + 1}`)));
      versions.hidden = st.versions.length < 2;
    }

    function refresh() {
      title.textContent = st.piece.title;
      note.textContent = st.piece.note || '';
      tempo.value = st.piece.bpm; tempoOut.textContent = st.piece.bpm;
      keyOut.textContent = st.piece.key || '';
      dgrid.set({ ...st.piece.drums });
      drawRoll(); drawTracks(); drawVersions();
      time.textContent = `1 / ${st.piece.bars}`;
    }
    // hand edits change the current version in place
    function edited(redraw = true) {
      st.versions[st.vIndex] = structuredClone(st.piece);
      if (redraw) drawRoll();
      restartIfPlaying();
    }
    const transpose = (d) => { st.piece = transposePiece(st.piece, d); edited(false); refresh(); };

    async function ask(text) {
      text = (text ?? askIn.value).trim();
      if (!text || card.classList.contains('busy')) return;
      card.classList.add('busy');
      status.replaceChildren(h('div.thinking', svg('<svg class="eq" viewBox="0 0 60 40" aria-hidden="true"><rect x="4" y="10" width="8" height="26" rx="4"/><rect x="18" y="4" width="8" height="32" rx="4"/><rect x="32" y="14" width="8" height="22" rx="4"/><rect x="46" y="8" width="8" height="28" rx="4"/></svg>'), h('p.thinking-text', 'Rewriting…')));
      try {
        const { problems, ...current } = st.piece;
        const r = await api('api/studio/music', { action: 'revise', current, feedback: text, prefs: { freedom: st.freedom } });
        askIn.value = '';
        status.replaceChildren();
        engine.stop();
        addVersion(r.piece);
        await engine.loadAll(Object.values(r.piece.instruments));
        refresh();
        play(0);
      } catch (e) { status.replaceChildren(apiError(e, () => ask(text))); }
      finally { card.classList.remove('busy'); }
    }

    const card = h('article.s-card.s-result.music-result',
      h('div.result-head', h('div', title, note), versions),
      h('div.transport', playBtn, prog, time, loopT),
      h('div.knobs',
        h('label.knob', h('span', 'Tempo ', tempoOut), tempo),
        h('div.knob', h('span', 'Key ', keyOut), h('div.keybtns', h('button.tool', { type: 'button', 'aria-label': 'Key down', onclick: () => transpose(-1) }, '−'), h('button.tool', { type: 'button', 'aria-label': 'Key up', onclick: () => transpose(1) }, '+')))),
      h('h3.label', 'Melody and chords'),
      h('div.roll-scroll', rollBox, chordRow),
      h('h3.label', 'Drums'), dgrid.el,
      h('h3.label', 'Sound'), tracks,
      h('div.edit', askIn, askBtn),
      h('div.choice.quick', ASKS.map((t) => h('button.chip', { type: 'button', onclick: () => ask(t) }, t))),
      status,
      h('div.actions.downloads',
        h('button.btn.ghost', { type: 'button', onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true; b.textContent = 'Rendering…';
          try { download(await engine.renderWav(st.piece), `${slug(st.piece.title)}.wav`); } catch { toast('Could not render the audio in this browser.'); }
          b.disabled = false; b.textContent = 'Download WAV';
        } }, 'Download WAV'),
        h('button.btn.ghost', { type: 'button', onclick: () => download(pieceToMidi(st.piece, engine.muted), `${slug(st.piece.title)}.mid`) }, 'Download MIDI'),
        h('button.link', { type: 'button', onclick: () => doCompose() }, 'Compose a new one')));
    refresh();
    setPlayUI(false);
    return card;
  }

  setIdea([]);
  const panel = h('div.s-panel.music', form, out);
  return panel;
}

