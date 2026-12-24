// UI for the AI relationship questionnaire.
// Model API (pure, synchronous) comes from ./model/index.js; AI calls from ./ai.js; voice from ./voice.js; artwork from ./art.js.
import * as M from './model/index.js';
import { detectBackend, redetectBackend, inClaudeViewer } from './ai.js';
import { voiceSupported, createVoiceSession } from './voice.js';
import { coverArt, orbArt, sparkle, CHECK } from './art.js';
import { sceneFor, sceneArt, sceneHue } from './icons.js';
import { portraitArt } from './portraits.js';
import { newResponseId, recordResponse } from './record.js';

const STORE_KEY = 'ai-relationship-quiz:v2';
const TOTAL = M.DEFAULT_ROUNDS || 5;
const MIN_FOR_RESULT = M.MIN_ROUNDS_FOR_RESULT || 2;
const AI_TIMEOUT_MS = 70000; // an AI call that takes longer than this counts as failed
const API_FAIL = 'Fail to call API';
const SPEECH_LANGS = [['en-US', 'English'], ['zh-CN', 'Mandarin']];
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEBUG = /debug/.test(location.hash || '');
const HUES = ['pink', 'mint', 'lilac', 'peach', 'sky', 'lemon'];
// Each relationship type gets its own pair of colors on the result page.
const TYPE_HUES = {
  commander: ['sky', 'lilac'], delegator: ['peach', 'lemon'], cocreator: ['mint', 'lemon'], explorer: ['lemon', 'peach'],
  reflector: ['lilac', 'pink'], confidant: ['pink', 'peach'], observer: ['sky', 'mint'], symbiont: ['mint', 'sky'],
};
// What the AI character "says" while it works. It cycles through these.
const PHRASES = {
  first: ['Reading your answers', 'Picturing your week', 'Writing a question just for you'],
  next: ['Thinking about what you said', 'Imagining another moment', 'Choosing the words'],
  final: ['Putting it all together', 'Finding your colors', 'Painting your portrait'],
};
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

function speechLang() { try { return localStorage.getItem('ai-relationship-quiz:speech') || 'en-US'; } catch { return 'en-US'; } }
function setSpeechLang(v) { try { localStorage.setItem('ai-relationship-quiz:speech', v); } catch { /* ignore */ } }

let backend; // undefined while detecting, null when no AI is available
let busy = null; // AbortController of the running AI call
let voice = null;

// ---------- state ----------
function fresh() {
  return {
    phase: 'intro', // intro | core | bridge | followup | finishing | result
    coreIndex: 0,
    answers: [],
    round: 0,
    current: null, // { question, round }
    insight: null,
    insightState: 'idle', // idle | loading | done | failed
    insightError: '',
    rid: newResponseId(), // research record id (record.js)
    startedAt: new Date().toISOString(),
  };
}
let state = load() || fresh();

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.answers)) return null;
    // Drop answers to questions that no longer exist (the question set changed since this was saved).
    const ids = new Set(M.getFixedQuestions().map((q) => q.id));
    s.answers = s.answers.filter((a) => a.kind !== 'fixed' || ids.has(a.questionId));
    return { ...fresh(), ...s };
  } catch { return null; }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
}
function reset() {
  abortBusy();
  state = fresh();
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
}

const questions = () => M.getFixedQuestions();
const fixedAnswer = (qid) => state.answers.find((a) => a.kind === 'fixed' && a.questionId === qid);
const followupAnswers = () => state.answers.filter((a) => a.kind === 'followup');

function setFixed(qid, optionIds) {
  const rest = state.answers.filter((a) => !(a.kind === 'fixed' && a.questionId === qid));
  state.answers = optionIds.length ? [...rest, { kind: 'fixed', questionId: qid, optionIds }] : rest;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const minWait = (ms) => (REDUCED ? Math.min(ms, 700) : ms);
/** Resolves (or rejects) no sooner than `ms`, so the thinking animation never just flashes. */
async function atLeast(ms, promise) {
  const t = sleep(ms);
  try { const v = await promise; await t; return v; } catch (e) { await t; throw e; }
}

// ---------- tiny DOM helper ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const art = (markup, cls = 'art') => h('div', { class: cls, html: markup });

/** Sets the two ambient colors (background clouds, badges, focus rings). */
function tint(a, b) {
  const root = document.documentElement.style;
  root.setProperty('--hue', `var(--${a})`);
  root.setProperty('--hue-2', `var(--${b || HUES[(HUES.indexOf(a) + 2) % HUES.length]})`);
}
const hueAt = (i) => HUES[((i % HUES.length) + HUES.length) % HUES.length];

// ---------- page shell (built once) ----------
const app = document.getElementById('app');
const ui = (() => {
  const fill = h('b');
  const progress = h('div', { class: 'progress off', role: 'progressbar', 'aria-label': 'Progress', 'aria-valuemin': 0 }, fill);
  const header = h('header', { class: 'topbar' },
    h('button', { class: 'brand', type: 'button', 'aria-label': 'Back to start', onclick: () => { abortBusy(); state.phase = 'intro'; render(); } }, 'You', h('i', null, '&'), 'AI'),
    progress,
    h('button', { class: 'home-link', type: 'button', onclick: () => { abortBusy(); state.phase = 'intro'; render(); } }, 'Home'),
  );
  const stage = h('div', { class: 'stage' });
  // Background: four drifting color clouds and a few floating macaron dots.
  const dots = [[8, 22, 14, 'pink-d'], [88, 14, 10, 'lilac-d'], [93, 58, 16, 'mint'], [5, 70, 12, 'lemon-d'], [76, 88, 9, 'sky-d'], [30, 92, 11, 'peach'], [60, 6, 8, 'peach-d']]
    .map(([x, y, s, c]) => h('b', { style: `left:${x}%;top:${y}%;--s:${s}px;--c:var(--${c})` }));
  const sky = h('div', { class: 'sky', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), dots);
  const debug = DEBUG ? h('div', { class: 'debug', 'aria-live': 'polite' }, 'AI: checking…') : null;
  app.replaceChildren(...[sky, header, stage, debug].filter(Boolean));
  return { fill, progress, header, stage, debug };
})();

function updateBar() {
  const qs = questions();
  const classStage = state.phase === 'core' || state.phase === 'bridge' || state.phase === 'classdone';
  const total = classStage ? qs.length : qs.length + TOTAL;
  const done = qs.filter((q) => fixedAnswer(q.id)).length + (classStage ? 0 : followupAnswers().length);
  const show = ['core', 'bridge', 'classdone', 'followup', 'finishing'].includes(state.phase);
  ui.progress.classList.toggle('off', !show);
  ui.progress.setAttribute('aria-valuemax', total);
  ui.progress.setAttribute('aria-valuenow', done);
  ui.fill.style.width = `${Math.max(3, Math.min(100, (done / total) * 100))}%`;
}

function mount(wide, ...content) {
  stopVoice();
  const stage = ui.stage;
  stage.querySelectorAll('main.leaving').forEach((n) => n.remove());
  const old = stage.querySelector('main');
  const main = h('main', { class: wide ? 'wide' : '' }, content);
  if (old && !REDUCED) {
    old.classList.add('leaving');
    old.setAttribute('aria-hidden', 'true');
    old.inert = true;
    setTimeout(() => old.remove(), 300);
    main.classList.add('entering');
    main.addEventListener('animationend', (e) => { if (e.target === main) main.classList.remove('entering'); });
  } else if (old) old.remove();
  stage.append(main);
  ui.header.classList.toggle('wide', !!wide);
  updateBar();
  save();
  const first = main.querySelector('[data-autofocus]');
  if (first) first.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
  return main;
}

function render() {
  switch (state.phase) {
    case 'core': return renderCore();
    case 'bridge': return renderBridge();
    case 'classdone': return renderClassDone();
    case 'followup': return state.current ? renderFollowup() : startRound(state.round || 1);
    case 'finishing': return finish();
    case 'result': return renderResult();
    default: return renderIntro();
  }
}

// ---------- intro ----------
function renderIntro() {
  tint('pink', 'lilac');
  const inProgress = state.phase === 'intro' && hasProgress();
  const begin = () => { reset(); state.phase = 'core'; render(); };
  mount(false, h('section', { class: 'intro' },
    art(coverArt(), 'cover'),
    h('h1', null, 'What is your relationship with ', h('em', null, 'AI'), '?'),
    h('p', { class: 'sub' }, 'A few everyday moments, a few questions back, and a portrait of you and AI.'),
    h('div', { class: 'actions' },
      inProgress
        ? [
          h('button', { class: 'btn primary big', type: 'button', onclick: resume }, 'Continue ', h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→')),
          h('button', { class: 'btn ghost', type: 'button', onclick: begin }, 'Start over'),
        ]
        : h('button', { class: 'btn primary big', type: 'button', onclick: begin }, 'Let’s begin ', h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→')),
    ),
    state.lastResult ? h('button', { class: 'link', type: 'button', onclick: () => { state.phase = 'result'; render(); } }, 'See my last result') : null,
  ));
}
function hasProgress() { return state.answers.some((a) => a.kind === 'fixed'); }
function resume() {
  const qs = questions();
  const firstOpen = qs.findIndex((q) => !fixedAnswer(q.id));
  if (firstOpen >= 0) { state.phase = 'core'; state.coreIndex = firstOpen; }
  else if (!followupAnswers().length && !state.current) state.phase = 'bridge';
  else state.phase = 'followup';
  render();
}

// ---------- options (shared by core and follow-up questions) ----------
const isExclusive = (o) => /^none\b/i.test(o.text || '');

function optionList({ options, multi, chosen, offset, onPick }) {
  const list = h('div', { class: 'options', role: multi ? 'group' : 'radiogroup', 'aria-labelledby': 'qtext' });
  const buttons = options.map((o, k) => {
    const hue = hueAt(k + offset);
    return h('button', {
      class: 'opt', type: 'button',
      role: multi ? 'checkbox' : 'radio',
      'aria-checked': String(chosen.has(o.id)),
      style: `--o:var(--${hue});--od:var(--${hue}-d);--i:${k}`,
      onclick: () => { list.classList.add('settled'); onPick(o); paintChecks(); },
    }, h('span', { class: 'dot', html: CHECK }), h('span', { class: 'txt' }, o.text));
  });
  function paintChecks() { buttons.forEach((b, k) => b.setAttribute('aria-checked', String(chosen.has(options[k].id)))); }
  setTimeout(() => list.classList.add('settled'), 900);
  list.append(...buttons);
  return list;
}

function questionHead(scene, text, aiWritten) {
  return h('div', { class: 'q-head' },
    h('div', { class: 'badge', 'aria-hidden': 'true', style: `--badge:var(--${sceneHue(scene)})`, html: sceneArt(scene) }, aiWritten ? h('span', { html: sparkle() }) : null),
    h('h2', { class: 'q-text', id: 'qtext' }, text),
  );
}

// ---------- core questions ----------
let keyHandler = null;
function renderCore() {
  const qs = questions();
  const i = Math.min(state.coreIndex, qs.length - 1);
  const q = qs[i];
  const chosen = new Set(fixedAnswer(q.id)?.optionIds || []);
  let moving = false;
  const scene = sceneFor({ id: q.id, emoji: q.emoji });
  tint(sceneHue(scene));

  const next = () => {
    if (moving || !fixedAnswer(q.id)) return;
    moving = true;
    if (i + 1 < qs.length) { state.coreIndex = i + 1; render(); }
    else { state.phase = 'bridge'; render(); }
  };
  const back = () => {
    if (moving) return;
    if (i === 0) { state.phase = 'intro'; render(); return; }
    state.coreIndex = i - 1; render();
  };
  const nextBtn = h('button', { class: 'btn primary', type: 'button', disabled: !chosen.size, onclick: next },
    i + 1 < qs.length ? 'Next ' : 'Done ', h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→'));

  const list = optionList({
    options: q.options, multi: q.multi, chosen, offset: i,
    onPick: (o) => {
      if (moving) return;
      if (q.multi) {
        if (chosen.has(o.id)) chosen.delete(o.id);
        else {
          chosen.add(o.id);
          // "None of them" cannot be combined with the other choices.
          for (const x of q.options) if (x.id !== o.id && (isExclusive(o) || isExclusive(x))) chosen.delete(x.id);
        }
        setFixed(q.id, q.options.filter((x) => chosen.has(x.id)).map((x) => x.id));
        nextBtn.disabled = !chosen.size;
        save(); updateBar();
      } else {
        chosen.clear(); chosen.add(o.id);
        setFixed(q.id, [o.id]);
        save(); updateBar();
        setTimeout(next, REDUCED ? 120 : 400);
      }
    },
  });

  mount(false, h('section', { class: 'q card' },
    questionHead(scene, q.text, false),
    list,
    h('div', { class: 'nav' },
      h('button', { class: 'btn ghost', type: 'button', onclick: back }, h('span', { 'aria-hidden': 'true' }, '←'), ' Back'),
      (q.multi || chosen.size) ? h('div', { class: 'right' }, nextBtn) : null,
    ),
  ));
  keyHandler = (e) => {
    if (e.target && e.target.tagName === 'TEXTAREA') return;
    const k = e.key.toUpperCase();
    const idx = k.length === 1 ? k.charCodeAt(0) - 65 : -1;
    if (idx >= 0 && idx < q.options.length) { e.preventDefault(); list.querySelectorAll('.opt')[idx].click(); }
    else if (e.key === 'Enter' && chosen.size && e.target.tagName !== 'BUTTON') { e.preventDefault(); next(); }
  };
}
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (state.phase === 'core' && keyHandler) keyHandler(e);
});

// ---------- bridge ----------
function renderBridge() {
  tint('lilac', 'mint');
  const status = h('p', { 'aria-live': 'polite' }, 'Saving your class answers…');
  const finishBtn = h('button', { class: 'btn primary big', type: 'button', disabled: true, 'data-autofocus': true, onclick: () => { state.phase = 'classdone'; render(); } }, 'Finish for class');
  const saveClass = () => { status.textContent = 'Saving your class answers…'; recordResponse(state).then((ok) => { status.textContent = ok ? 'Your choices have been added to the class results.' : 'Could not save your answers. Please check your connection and try again.'; finishBtn.disabled = !ok; }); };
  saveClass();
  const qs = questions();
  mount(false, h('section', { class: 'moment' },
    art(orbArt('happy')),
    h('h2', null, 'You finished the class questions!'),
    status,
    h('div', { class: 'actions' },
      finishBtn,
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { state.phase = 'followup'; state.current = null; startRound(1); } }, 'Continue with AI →'),
      h('button', { class: 'btn ghost', type: 'button', onclick: saveClass }, 'Retry save'),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { state.phase = 'core'; state.coreIndex = qs.length - 1; render(); } }, h('span', { 'aria-hidden': 'true' }, '←'), ' Back'),
    ),
  ));
}

function renderClassDone() {
  tint('mint', 'sky');
  mount(false, h('section', { class: 'moment' },
    art(orbArt('happy')),
    h('h2', null, 'Thank you for taking part!'),
    h('p', null, 'Your seven answers are in the class results.'),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary big', type: 'button', onclick: () => { state.phase = 'followup'; state.current = null; startRound(1); } }, 'Explore my personal result →'),
    ),
  ));
}

// ---------- AI calls ----------
function abortBusy() { if (busy) { busy.abort(); busy = null; } }

/** The AI character at work, with a line that changes every couple of seconds. */
function waiting(phrases, skip) {
  const phrase = h('p', { class: 'phrase', 'aria-live': 'polite' }, h('span', { class: 'in' }, phrases[0]));
  const section = h('section', { class: 'moment waiting' },
    art(orbArt('think')),
    phrase,
    h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
  );
  mount(false, section);
  let k = 0;
  const timer = setInterval(() => {
    if (!phrase.isConnected || phrase.closest('main.leaving')) { clearInterval(timer); return; }
    if (k + 1 >= phrases.length) return; // stay on the last line
    k += 1;
    const old = phrase.querySelector('span:not(.out)');
    if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 460); }
    phrase.append(h('span', { class: 'in' }, phrases[k]));
  }, 1900);
  if (skip) setTimeout(() => {
    if (section.isConnected && !section.closest('main.leaving')) section.append(h('button', { class: 'link', type: 'button', onclick: skip.onClick }, skip.label));
  }, 9000);
}

function aiVia() {
  if (!backend) return 'none';
  return backend.kind === 'server' ? `${backend.vendor || 'server'}` : 'Claude (in this page)';
}
function logCall(task, t0, outcome) {
  const ms = Math.round(performance.now() - t0);
  const line = `${task} ${outcome} in ${(ms / 1000).toFixed(1)} s via ${aiVia()}`;
  console.info('[AI] ' + line);
  if (ui.debug) ui.debug.textContent = 'AI: ' + line;
}

// Runs one AI call with a time limit. Resolves to the model's text; throws on failure or timeout.
async function callAI(task, payload, prompt, ctl) {
  if (backend === undefined) backend = await detectBackend();
  if (!backend || backend.disabled) throw { code: 'no_ai', message: 'No AI service is available.' };
  let timedOut = false;
  const t0 = performance.now();
  const t = setTimeout(() => { timedOut = true; ctl.abort(); }, AI_TIMEOUT_MS);
  try {
    const text = await backend.complete(task, payload, prompt, ctl.signal);
    logCall(task, t0, 'answered');
    return text;
  } catch (e) {
    logCall(task, t0, timedOut ? 'timed out' : 'failed');
    if (timedOut) throw { code: 'timeout', message: 'The AI service did not answer in time.' };
    throw e;
  } finally {
    clearTimeout(t);
  }
}

function failDetail(e) {
  if (!e) return '';
  const msg = e.message || (e.code ? `Error: ${e.code}` : String(e));
  return e.code && e.message && !/^Error/.test(e.message) ? `${msg} (${e.code})` : msg;
}

// Shown whenever an AI call fails. There is no built-in fallback.
function renderApiError({ detail, retry, onResults }) {
  tint('sky', 'lilac');
  mount(false, h('section', { class: 'moment', role: 'alert' },
    art(orbArt('sad')),
    h('h2', { id: 'api-error' }, API_FAIL),
    detail ? h('p', { class: 'detail' }, detail) : null,
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'button', 'data-autofocus': true, onclick: async () => {
        if (!backend || backend.disabled) { backend = undefined; backend = await redetectBackend(); }
        retry();
      } }, 'Try again'),
      onResults ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { abortBusy(); state.current = null; onResults(); } }, 'See my results now') : null,
    ),
  ));
}

// ---------- follow-ups ----------
async function startRound(round) {
  state.round = round;
  state.phase = 'followup';
  state.current = null;
  const step = M.prepareFollowup(state.answers, { round, totalRounds: TOTAL });
  if (!step) { state.phase = 'finishing'; return finish(); }
  const ctl = new AbortController();
  abortBusy();
  busy = ctl;
  tint(hueAt(questions().length + round), 'lilac');
  waiting(round === 1 ? PHRASES.first : PHRASES.next);
  let failure = null;
  try {
    const text = await atLeast(minWait(round === 1 ? 2600 : 1900),
      callAI('followup', { answers: state.answers, round, totalRounds: TOTAL }, step.prompt, ctl));
    if (busy !== ctl) return;
    const parsed = M.parseFollowupResponse(text, step);
    if (parsed.scores && Object.keys(parsed.scores).length) state.answers = M.applyTextScores(state.answers, parsed.scores);
    if (parsed.ok) state.current = { question: parsed.question, round };
    else failure = { code: 'bad_reply', message: 'The AI replied, but the reply could not be read.' };
  } catch (e) {
    if (busy !== ctl) return;
    failure = e || { code: 'unknown' };
  } finally {
    if (busy === ctl) busy = null;
  }
  if (failure) {
    console.warn('follow-up: ' + API_FAIL, failure);
    return renderApiError({
      detail: failDetail(failure),
      retry: () => startRound(round),
      onResults: followupAnswers().length >= MIN_FOR_RESULT ? () => finish() : null,
    });
  }
  renderFollowup();
}

function renderFollowup() {
  const { question: q, round } = state.current;
  let mode = q.format === 'open' ? 'open' : 'choice';
  const answered = followupAnswers().length;
  const offset = questions().length + round;
  let sent = false;
  const scene = sceneFor({ probeId: q.probeId, emoji: q.emoji });
  tint(sceneHue(scene));

  const box = h('div', { class: 'answer-area' });
  const nav = h('div', { class: 'nav' });

  function submit(answer) {
    if (sent) return;
    sent = true;
    state.answers = [...state.answers, { kind: 'followup', question: q, ...answer }];
    state.current = null;
    if (round >= TOTAL) { state.phase = 'finishing'; save(); finish(); }
    else startRound(round + 1);
  }
  const skipBtn = () => h('button', { class: 'link', type: 'button', onclick: () => submit({ skipped: true }) }, 'Skip');

  function paintChoice() {
    const chosen = new Set();
    box.replaceChildren(optionList({
      options: q.options || [], multi: false, chosen, offset,
      onPick: (o) => {
        if (sent) return;
        chosen.clear(); chosen.add(o.id);
        setTimeout(() => submit({ optionIds: [o.id], mode: "choice" }), REDUCED ? 120 : 400);
      },
    }));
    nav.replaceChildren(
      h('button', { class: 'chip', type: 'button', onclick: () => { mode = 'open'; paint(); } }, '✎ In my own words'),
      h('div', { class: 'right' }, skipBtn()),
    );
  }

  function paintOpen() {
    const ta = h('textarea', { id: 'answer-' + q.id, 'aria-labelledby': 'qtext', placeholder: 'Write a line or two…', 'data-autofocus': true, maxlength: 1500 });
    const interim = h('span', { class: 'interim' });
    const status = h('span', { class: 'voice-status', 'aria-live': 'polite' });
    let usedVoice = false;
    const send = h('button', { class: 'btn primary', type: 'button', disabled: true, onclick: () => {
      const text = ta.value.trim();
      if (!text) return;
      submit({ text, mode: usedVoice ? 'voice' : 'text' });
    } }, round >= TOTAL ? 'See my result ' : 'Send ', h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→'));
    ta.addEventListener('input', () => { send.disabled = !ta.value.trim(); });

    let tools = null;
    if (voiceSupported && !inClaudeViewer()) {
      const label = h('span', null, 'Speak');
      const mic = h('button', { class: 'mic', type: 'button', 'aria-pressed': 'false', onclick: () => {
        if (voice && voice.listening) { voice.stop(); return; }
        voice = createVoiceSession({
          lang: speechLang(),
          onText: (finalText, interimText) => {
            ta.value = finalText;
            interim.textContent = interimText;
            send.disabled = !ta.value.trim();
            if (finalText) usedVoice = true;
          },
          onState: (st, msg) => {
            mic.setAttribute('aria-pressed', String(st === 'listening'));
            label.textContent = st === 'listening' ? 'Stop' : 'Speak';
            status.className = 'voice-status' + (st === 'error' ? ' err' : '');
            status.textContent = st === 'listening' ? 'Listening…' : (msg || '');
          },
        });
        voice.start(ta.value ? ta.value.trimEnd() + ' ' : '');
      } }, h('span', { class: 'dot', html: MIC }), label);
      const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Speech language' },
        SPEECH_LANGS.map(([v, name]) => h('button', { type: 'button', 'aria-pressed': String(v === speechLang()), onclick: (e) => {
          setSpeechLang(v);
          if (voice && voice.listening) voice.stop();
          seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
        } }, name)));
      tools = h('div', { class: 'answer-tools' }, mic, status, seg);
    }
    box.replaceChildren(h('div', { class: 'answer-box' }, ta, interim, tools));
    nav.replaceChildren(
      q.format === 'choice' ? h('button', { class: 'chip', type: 'button', onclick: () => { mode = 'choice'; paint(); } }, '← Back to the options') : h('span'),
      h('div', { class: 'right' }, skipBtn(), send),
    );
  }

  function paint() {
    stopVoice();
    if (mode === 'open') paintOpen(); else paintChoice();
    const f = box.querySelector('[data-autofocus]');
    if (f) f.focus({ preventScroll: true });
  }

  paint();
  mount(false, h('section', { class: 'q card' },
    questionHead(scene, q.text, q.source === 'ai'),
    q.context ? h('p', { class: 'context' }, q.context) : null,
    box,
    nav,
  ),
  answered >= MIN_FOR_RESULT
    ? h('p', { class: 'early' }, h('button', { class: 'link', type: 'button', onclick: () => { abortBusy(); state.current = null; state.phase = 'finishing'; finish(); } }, 'Finish here and see my result'))
    : null);
}

function stopVoice() { if (voice) { try { voice.stop(); } catch { /* ignore */ } voice = null; } }

// ---------- finishing ----------
async function finish() {
  state.phase = 'finishing';
  state.insight = null;
  state.insightState = 'idle';
  const scoring = M.buildScoringPrompt(state.answers);
  const ctl = new AbortController();
  abortBusy();
  busy = ctl;
  let skipped = false;
  tint('lemon', 'pink');
  waiting(PHRASES.final, scoring ? { label: 'Skip this and show my results', onClick: () => { skipped = true; ctl.abort(); showResult(); } } : null);
  let failure = null;
  try {
    if (scoring) {
      const text = await atLeast(minWait(2600), callAI('scoring', { answers: state.answers }, scoring.prompt, ctl));
      if (skipped || busy !== ctl) return;
      const scores = M.parseScoringResponse(text, scoring.ids);
      if (scores && Object.keys(scores).length) state.answers = M.applyTextScores(state.answers, scores);
      else failure = { code: 'bad_reply', message: 'The AI replied, but the reply could not be read.' };
    } else {
      await sleep(minWait(2200)); // a short moment before the reveal
      if (busy !== ctl) return;
    }
  } catch (e) {
    if (skipped || busy !== ctl) return;
    failure = e || { code: 'unknown' };
  } finally {
    if (busy === ctl) busy = null;
  }
  if (failure) {
    console.warn('scoring: ' + API_FAIL, failure);
    return renderApiError({
      detail: failDetail(failure) + ' Your written answers were not scored. You can try again, or see your results based on your chosen options only.',
      retry: () => finish(),
      onResults: () => showResult(),
    });
  }
  showResult();
}

function showResult() {
  state.phase = 'result';
  state.lastResult = true;
  state.insightState = 'loading';
  state.insightError = '';
  renderResult();
  recordResponse(state);
  loadInsight();
}

async function loadInsight() {
  const result = M.buildResult(state.answers);
  const prompt = M.buildInsightPrompt(state.answers, result);
  const ctl = new AbortController();
  abortBusy();
  busy = ctl;
  try {
    if (!backend || backend.disabled) backend = await redetectBackend();
    const text = await callAI('insight', { answers: state.answers }, prompt, ctl);
    if (busy !== ctl) return;
    const parsed = M.parseInsightResponse(text);
    state.insight = parsed;
    state.insightState = parsed ? 'done' : 'failed';
    state.insightError = parsed ? '' : 'The AI replied, but the reply could not be read.';
  } catch (e) {
    if (busy !== ctl) return;
    console.warn('insight: ' + API_FAIL, e);
    state.insightState = 'failed';
    state.insightError = failDetail(e);
  } finally {
    if (busy === ctl) busy = null;
  }
  save();
  recordResponse(state);
  const slot = document.getElementById('personal');
  if (slot && state.phase === 'result') slot.replaceWith(personalBlock());
}

// ---------- result ----------
const DIM_HUES = { usage: ['lemon', 'peach'], dependence: ['mint', 'pink'], control: ['sky', 'lilac'], emotion: ['sky', 'pink'], stance: ['peach', 'lilac'], process: ['lemon', 'mint'] };

function leaning(d) {
  if (d.score < 42) return `closer to ${d.low}`;
  if (d.score > 58) return `closer to ${d.high}`;
  return `between ${d.low} and ${d.high}`;
}

function dimCard(d, k) {
  const v = Math.max(3, Math.min(97, d.score));
  const [a, b] = DIM_HUES[d.id] || [hueAt(k), hueAt(k + 2)];
  const toward = d.score >= 50 ? b : a;
  const unsure = typeof d.confidence === 'number' && d.confidence < 0.34;
  return h('div', { class: 'dim', style: `--a:var(--${a});--b:var(--${b});--bd:var(--${toward}-d);--i:${k}` },
    h('h3', null, d.name),
    h('div', { class: 'track', role: 'img', 'aria-label': `${d.name}: ${leaning(d)}` },
      h('span', { class: 'pin' + (unsure ? ' unsure' : ''), style: `left:${v}%` })),
    h('div', { class: 'poles', 'aria-hidden': 'true' }, h('span', null, d.low), h('span', null, d.high)),
    d.levelText ? h('p', null, d.levelText) : null,
  );
}

function confetti() {
  if (REDUCED) return null;
  const colors = ['pink-d', 'peach-d', 'lemon-d', 'mint-d', 'sky-d', 'lilac-d', 'white'];
  const bits = Array.from({ length: 16 }, (_, i) => {
    const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 110 + Math.random() * 170;
    const s = 5 + Math.round(Math.random() * 5);
    return h('i', { style: `--x:${Math.round(Math.cos(ang) * dist)}px;--y:${Math.round(Math.sin(ang) * dist * 0.75)}px;--r:${Math.round(Math.random() * 540 - 270)}deg;--s:${s}px;--br:${i % 3 ? '50%' : '3px'};--c:var(--${colors[i % colors.length]});--d:${(0.35 + Math.random() * 0.3).toFixed(2)}s` });
  });
  return h('div', { class: 'confetti', 'aria-hidden': 'true' }, bits);
}

function personalBlock() {
  const st = state.insightState;
  const wrap = (...kids) => h('section', { class: 'sec', id: 'personal' }, h('h2', null, 'A note for you'),
    h('div', { class: 'note' }, art(orbArt(st === 'loading' ? 'think' : st === 'done' ? 'happy' : 'sad')), h('div', { class: 'body' }, kids)));
  if (st === 'loading') return wrap(h('div', { class: 'skeleton', 'aria-label': 'Writing your note' }, h('i'), h('i'), h('i')));
  if (st === 'failed' || st === 'off' || !state.insight) {
    const el = wrap(
      h('p', { class: 'fail' }, API_FAIL),
      state.insightError ? h('p', { class: 'detail' }, state.insightError) : null,
      h('div', null, h('button', { class: 'chip', type: 'button', onclick: () => { state.insightState = 'loading'; document.getElementById('personal').replaceWith(personalBlock()); loadInsight(); } }, 'Try again')),
    );
    el.setAttribute('role', 'alert');
    return el;
  }
  return wrap(
    h('p', null, state.insight.paragraph),
    state.insight.questions?.length ? h('ul', { class: 'qlist' }, state.insight.questions.map((q) => h('li', null, q))) : null,
  );
}

function renderResult() {
  if (!state.answers.some((a) => a.kind === 'fixed')) { state.phase = 'intro'; return render(); }
  const r = M.buildResult(state.answers);
  const t = r.primary.type;
  const second = r.secondary && r.secondary.type.id !== t.id ? r.secondary : null;
  const [c1, c2] = TYPE_HUES[t.id] || ['pink', 'lilac'];
  tint(c1, c2);
  const tones = { quadrant: 'lilac', tension: 'peach', care: 'sky', note: 'mint' };
  const word = String(t.word || t.name);

  mount(true, h('article', { class: 'result' },
    h('header', { class: 'hero', style: `--t1:var(--${c1});--t2:var(--${c2})` },
      confetti(),
      h('div', { class: 'portrait-frame', html: portraitArt(t.id, `${t.name}: ${t.tagline}`) || '' }),
      r.family ? h('p', { class: 'family' }, r.family.name) : null,
      h('p', { class: 'word', 'aria-hidden': 'true' }, [...word].map((ch, i) => h('span', { style: `--i:${i}` }, ch))),
      h('h1', null, t.name),
      h('p', { class: 'tagline' }, t.tagline),
      second ? h('p', { class: 'also' }, 'with a hint of ', second.type.name) : null,
    ),
    h('p', { class: 'desc' }, t.description),

    r.wellbeingFlag ? h('p', { class: 'care' }, h('b', null, 'A gentle note. '),
      'Some of what you wrote sounded heavy. If things feel hard right now, talking with someone you trust, or a local support line, can help. You do not have to carry it alone.') : null,

    h('section', { class: 'sec' },
      h('h2', null, 'Where you stand'),
      h('div', { class: 'dims' }, r.dimensions.map(dimCard)),
    ),

    personalBlock(),

    r.quotes?.length ? h('section', { class: 'sec' },
      h('h2', null, 'In your own words'),
      h('div', { class: 'quotes' }, [...new Set(r.quotes)].map((q) => h('blockquote', null, q))),
    ) : null,

    r.insights?.length ? h('section', { class: 'sec' },
      h('h2', null, 'Worth noticing'),
      h('div', { class: 'grid2' }, r.insights.map((i) => h('div', { class: 'panel insight', style: `--tone:var(--${tones[i.kind] || 'mint'})` },
        h('h3', null, i.title),
        h('p', null, i.text),
        i.question ? h('p', { class: 'q' }, i.question) : null,
      ))),
    ) : null,

    (t.strengths?.length || t.blindSpots?.length) ? h('div', { class: 'grid2' },
      t.strengths?.length ? h('div', { class: 'panel', style: '--tone:var(--mint);--bullet:var(--mint-d)' }, h('h3', null, 'What it does well'), h('ul', { class: 'list' }, t.strengths.map((x) => h('li', null, x)))) : null,
      t.blindSpots?.length ? h('div', { class: 'panel', style: '--tone:var(--pink);--bullet:var(--pink-d)' }, h('h3', null, 'What it can miss'), h('ul', { class: 'list' }, t.blindSpots.map((x) => h('li', null, x)))) : null,
    ) : null,

    t.reflections?.length ? h('section', { class: 'panel', style: '--tone:var(--lilac);--bullet:var(--lilac-d)' },
      h('h2', null, 'Points to reflect on'),
      h('ul', { class: 'list' }, t.reflections.map((x) => h('li', null, x))),
    ) : null,

    t.questions?.length ? h('section', { class: 'panel', style: '--tone:var(--sky)' },
      h('h2', null, 'Questions to think over'),
      h('ul', { class: 'qlist' }, t.questions.map((x) => h('li', null, x))),
    ) : null,

    t.experiment ? h('section', { class: 'panel experiment', style: '--tone:var(--lemon)' },
      h('h2', null, 'Try this week'),
      h('p', null, t.experiment),
    ) : null,

    reviewBlock(),

    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'button', onclick: (e) => copySummary(r, e.currentTarget) }, 'Copy my result'),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { reset(); state.phase = 'core'; render(); } }, 'Take it again'),
      h('span', { class: 'toast', id: 'toast', 'aria-live': 'polite' }),
    ),
  ));
}

function reviewBlock() {
  const items = [];
  questions().forEach((q) => {
    const a = fixedAnswer(q.id);
    if (!a) return;
    items.push(h('li', null, h('div', { class: 'qa-q' }, q.text),
      h('div', { class: 'qa-a' }, a.optionIds.map((id) => q.options.find((o) => o.id === id)?.text).filter(Boolean).join(' · '))));
  });
  followupAnswers().forEach((a) => {
    const q = a.question;
    const ans = a.optionIds?.length
      ? a.optionIds.map((id) => q.options?.find((o) => o.id === id)?.text).filter(Boolean).join(' · ')
      : a.text ? `“${a.text}”` : 'Skipped';
    items.push(h('li', null, h('div', { class: 'qa-q' }, q.text), h('div', { class: 'qa-a' }, ans)));
  });
  return h('details', { class: 'review' }, h('summary', null, 'Your answers'), h('ol', null, items));
}

async function copySummary(r, btn) {
  const t = r.primary.type;
  const lines = [
    `My relationship with AI: ${t.name}${t.word ? ` (${t.word})` : ''}`,
    t.tagline,
    '',
    ...r.dimensions.map((d) => `${d.name}: ${d.levelText || leaning(d)}`),
  ];
  if (state.insight?.paragraph) lines.push('', state.insight.paragraph);
  const text = lines.join('\n');
  const toast = document.getElementById('toast');
  try {
    await navigator.clipboard.writeText(text);
    toast.textContent = 'Copied.';
  } catch {
    const ta = h('textarea', { class: 'copybox', id: 'copy-text', 'aria-label': 'Your result as text' });
    ta.value = text;
    btn.closest('.actions').after(ta);
    ta.select();
    toast.textContent = 'Copying is blocked here, so the text is selected below.';
  }
}

// ---------- boot ----------
detectBackend().then((b) => {
  backend = b;
  const line = b ? `ready via ${aiVia()}` : 'not available';
  console.info('[AI] ' + line);
  if (ui.debug) ui.debug.textContent = 'AI: ' + line;
});
render();

