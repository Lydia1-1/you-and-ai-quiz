// Research dashboard for the "You & AI" questionnaire, served by server.mjs at /research.
// Signs in with RESEARCH_PASSWORD, loads every saved response, and computes all statistics in the browser,
// so every chart, table and export follows the same filters.
// Everything shown here comes from respondents, so it is inserted as text only (never as HTML).
import * as M from './model/index.js';

const QUESTIONS = M.getFixedQuestions();
const TYPES = M.getTypes();
const TYPE = new Map(TYPES.map((t) => [t.id, t]));
const FAMILIES = M.getFamilies();
const FAMILY = new Map(FAMILIES.map((f) => [f.id, f]));
const FAM_SLOT = Object.fromEntries(FAMILIES.map((f, i) => [f.id, i + 1]));
const DIMS = M.getDimensions();
const PROBES = new Map(M.getProbes().map((p) => [p.id, p]));
const CUTS = M.LEVEL_CUTS || { lowMax: 37, highMin: 63 };
const MODES = [['choice', 'Tapped an option'], ['text', 'Typed an answer'], ['voice', 'Spoke an answer'], ['skipped', 'Skipped']];
const DEVICES = [['phone', 'Phone'], ['tablet', 'Tablet'], ['desktop', 'Computer'], ['unknown', 'Unknown']];
const BASE = location.pathname.replace(/research\/?$/, '');
const DAY = 86400000;

// ---------- helpers ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const pctText = (n, d) => (d ? `${pct(n, d)}%` : '–');
const typeName = (id) => TYPE.get(id)?.name || id || '–';
const typeLabel = (id) => { const t = TYPE.get(id); return t ? `${t.emoji} ${t.name}` : id || '–'; };
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function median(xs) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function sd(xs) {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}
function pearson(xs, ys) {
  const n = xs.length;
  if (n < 3) return NaN;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = xs[i] - mx, b = ys[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN;
}
function fmtDuration(sec) {
  if (!Number.isFinite(sec)) return '–';
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
const fmtDateTime = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtDay = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const band = (v) => (v <= CUTS.lowMax ? 'low' : v >= CUTS.highMin ? 'high' : 'mid');
const ownWords = (f) => f.mode === 'text' || f.mode === 'voice';
const followupsOf = (r) => r.followups || [];
const fixedOf = (r, qid) => (r.fixed || []).find((f) => f.id === qid);
const step = (v, steps) => Math.max(0, Math.min(steps - 1, Math.floor((v / 100) * steps)));
function niceStep(max, target = 4) {
  if (max <= target) return 1;
  const raw = max / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw);
}
const tip = (value, label) => ({ 'data-tv': value, 'data-tl': label || '', tabindex: '0' });

// ---------- API ----------
async function api(path, opts = {}) {
  const res = await fetch(BASE + 'api/research/' + path, {
    credentials: 'same-origin',
    ...opts,
    headers: { 'x-research': '1', ...(opts.body ? { 'content-type': 'application/json' } : {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText || 'Request failed'), { status: res.status, code: data.code });
  return data;
}

// ---------- state ----------
const app = document.getElementById('app');
let all = [];
let meta = {};
let signature = '';
const ui = {
  range: 'all', from: '', to: '', type: '', device: '',
  sort: { key: 'createdAt', dir: -1 }, rowsShown: 100,
  quoteSearch: '', quotesShown: 30,
  xRow: QUESTIONS[0]?.id || 'type', xCol: 'family', xShow: 'row',
};
let content = null;
let countEl = null;

function filtered() {
  let from = -Infinity, to = Infinity;
  const now = Date.now();
  if (ui.range === 'today') from = dayStart(now);
  else if (ui.range === '7d') from = dayStart(now) - 6 * DAY;
  else if (ui.range === '30d') from = dayStart(now) - 29 * DAY;
  else if (ui.range === 'custom') {
    if (ui.from) from = new Date(ui.from + 'T00:00:00').getTime();
    if (ui.to) to = new Date(ui.to + 'T00:00:00').getTime() + DAY - 1;
  }
  return all.filter((r) => {
    const t = Date.parse(r.createdAt);
    if (t < from || t > to) return false;
    if (ui.type && r.result?.type !== ui.type) return false;
    if (ui.device && r.device !== ui.device) return false;
    return true;
  });
}

// ---------- tooltip ----------
const tipEl = h('div', { class: 'tip', role: 'tooltip', hidden: true });
document.body.append(tipEl);
let tipFor = null;
function showTip(el, x, y) {
  tipFor = el;
  tipEl.replaceChildren(h('b', null, el.dataset.tv), el.dataset.tl ? h('span', null, el.dataset.tl) : null);
  tipEl.hidden = false;
  placeTip(x, y);
}
function placeTip(x, y) {
  const w = tipEl.offsetWidth, ht = tipEl.offsetHeight;
  let left = x + 14, top = y - ht - 12;
  if (left + w > innerWidth - 8) left = Math.max(8, x - w - 14);
  if (top < 8) top = y + 18;
  tipEl.style.left = left + 'px';
  tipEl.style.top = top + 'px';
}
function hideTip() { tipFor = null; tipEl.hidden = true; }
document.addEventListener('pointerover', (e) => { const el = e.target.closest?.('[data-tv]'); if (el) showTip(el, e.clientX, e.clientY); });
document.addEventListener('pointermove', (e) => { if (tipFor) placeTip(e.clientX, e.clientY); });
document.addEventListener('pointerout', (e) => { const el = e.target.closest?.('[data-tv]'); if (el && !el.contains(e.relatedTarget)) hideTip(); });
document.addEventListener('focusin', (e) => {
  const el = e.target.closest?.('[data-tv]');
  if (!el) return hideTip();
  const r = el.getBoundingClientRect();
  showTip(el, r.left + r.width / 2, r.top);
});
document.addEventListener('focusout', hideTip);
addEventListener('scroll', hideTip, { passive: true });

function toast(text) {
  const t = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

// ---------- sign in ----------
function renderLogin(message) {
  const input = h('input', { type: 'password', id: 'pw', autocomplete: 'current-password', required: true, 'aria-describedby': 'pw-err' });
  const err = h('p', { class: 'err', id: 'pw-err', role: 'alert' }, message || '');
  const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Sign in');
  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      btn.disabled = true; err.textContent = '';
      try {
        await api('login', { method: 'POST', body: JSON.stringify({ password: input.value }) });
        await loadAndShow();
      } catch (x) {
        err.textContent = x.status === 401 ? 'That password is not right.' : x.status === 429 ? x.message : 'Could not reach the server.';
        btn.disabled = false; input.select();
      }
    },
  },
  h('div', { class: 'logo', 'aria-hidden': 'true' }),
  h('div', null, h('h1', null, 'Research dashboard'), h('p', { class: 'sub' }, 'You & AI questionnaire')),
  h('label', { class: 'field', for: 'pw' }, 'Password', input),
  err,
  btn);
  app.replaceChildren(h('main', { class: 'login' }, form));
  input.focus();
}

async function boot() {
  try {
    const s = await api('session');
    if (s.signedIn) return await loadAndShow();
  } catch { /* show the form */ }
  renderLogin();
}

async function loadAndShow() {
  const data = await api('responses');
  setData(data);
  renderShell();
  renderContent();
}
function setData(data) {
  all = (data.records || []).filter((r) => r && r.result).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  meta = data;
  signature = all.length + '|' + all.map((r) => r.updatedAt).sort().pop();
}

// Picks up new responses while the dashboard is open (for example during a class session).
setInterval(async () => {
  if (!content || document.visibilityState !== 'visible' || document.querySelector('dialog[open]')) return;
  const active = document.activeElement;
  if (active && content.contains(active) && /INPUT|SELECT|TEXTAREA/.test(active.tagName)) return;
  try {
    const data = await api('responses');
    const before = signature;
    setData(data);
    if (signature !== before) renderContent();
  } catch (e) { if (e.status === 401) renderLogin('Your session ended. Sign in again.'); }
}, 30000);

// ---------- page shell ----------
function exportMenu() {
  const item = (label, fn) => h('button', { class: 'btn', type: 'button', onclick: () => { fn(); menu.open = false; } }, label);
  const menu = h('details', { class: 'menu' },
    h('summary', { class: 'btn' }, 'Export'),
    h('div', { class: 'menu-list' },
      item('Responses (CSV, one row each)', exportResponsesCsv),
      item('Answers (CSV, one row per answer)', exportAnswersCsv),
      item('Everything (JSON)', exportJson),
      h('a', { class: 'btn', href: BASE + 'api/research/raw', download: true }, 'Full save log (JSONL)'),
      h('p', { class: 'muted small' }, 'CSV and JSON follow the filters.'),
    ));
  return menu;
}

function renderShell() {
  const period = h('select', { id: 'f-range', onchange: (e) => { ui.range = e.target.value; custom.hidden = ui.range !== 'custom'; renderContent(); } },
    [['all', 'All time'], ['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['custom', 'Custom range']].map(([v, l]) => h('option', { value: v, selected: ui.range === v }, l)));
  const dateIn = (key, label) => h('label', { class: 'field' }, label,
    h('input', { type: 'date', value: ui[key], onchange: (e) => { ui[key] = e.target.value; renderContent(); } }));
  const custom = h('div', { class: 'filters-custom' }, dateIn('from', 'From'), dateIn('to', 'To'));
  custom.hidden = ui.range !== 'custom';
  const typeSel = h('select', { id: 'f-type', onchange: (e) => { ui.type = e.target.value; renderContent(); } },
    h('option', { value: '' }, 'All types'), TYPES.map((t) => h('option', { value: t.id, selected: ui.type === t.id }, t.name)));
  const devSel = h('select', { id: 'f-device', onchange: (e) => { ui.device = e.target.value; renderContent(); } },
    h('option', { value: '' }, 'All devices'), DEVICES.map(([v, l]) => h('option', { value: v, selected: ui.device === v }, l)));
  countEl = h('p', { class: 'count', 'aria-live': 'polite' });
  content = h('div', { class: 'content' });

  app.replaceChildren(
    h('header', { class: 'top' }, h('div', { class: 'in' },
      h('div', { class: 'brand' }, h('i', { 'aria-hidden': 'true' }), h('div', null, h('h1', null, 'Research dashboard'), h('p', { class: 'sub' }, 'You & AI questionnaire'))),
      h('div', { class: 'tools' },
        h('button', { class: 'btn', type: 'button', onclick: refresh }, 'Refresh'),
        exportMenu(),
        h('button', { class: 'btn', type: 'button', onclick: signOut }, 'Sign out')),
    )),
    h('div', { class: 'wrap' },
      h('div', { class: 'filters', role: 'group', 'aria-label': 'Filters' },
        h('label', { class: 'field', for: 'f-range' }, 'Period', period),
        custom,
        h('label', { class: 'field', for: 'f-type' }, 'Relationship type', typeSel),
        h('label', { class: 'field', for: 'f-device' }, 'Device', devSel),
        countEl),
      content,
      h('footer', { class: 'foot', id: 'foot' })),
  );
}

async function refresh() {
  content.classList.add('loading');
  try { setData(await api('responses')); renderContent(); toast('Up to date.'); } catch (e) {
    if (e.status === 401) return renderLogin('Your session ended. Sign in again.');
    toast('Could not refresh.');
  } finally { content.classList.remove('loading'); }
}
async function signOut() {
  try { await api('logout', { method: 'POST', body: '{}' }); } catch { /* ignore */ }
  content = null;
  renderLogin();
}

// ---------- content ----------
function card(title, sub, ...body) {
  return h('section', { class: 'card' }, h('header', null, h('div', null, h('h2', null, title), sub ? h('p', { class: 'sub' }, sub) : null)), body);
}
const empty = (text) => h('p', { class: 'empty' }, text);

function renderContent() {
  if (!content) return;
  hideTip();
  const view = filtered();
  countEl.textContent = view.length === all.length ? `${all.length} response${all.length === 1 ? '' : 's'}` : `Showing ${view.length} of ${all.length} responses`;
  const foot = document.getElementById('foot');
  if (foot) foot.replaceChildren(h('p', { class: 'muted small' },
    `Saved on the server in ${meta.dataFile || 'data/responses.jsonl'}. `,
    meta.recording === false ? 'Saving new responses is turned off (RECORD_RESPONSES=off). ' : 'New responses are saved as people finish. ',
    meta.ai ? `AI service: ${meta.ai}. ` : '',
    meta.deleted ? `${meta.deleted} deleted response${meta.deleted === 1 ? ' is' : 's are'} hidden.` : ''));

  if (!all.length) {
    content.replaceChildren(h('section', { class: 'card' }, empty('No responses yet. Each questionnaire is saved here as soon as someone reaches their result.')));
    return;
  }
  if (!view.length) {
    content.replaceChildren(h('section', { class: 'card' }, empty('No responses match these filters.')));
    return;
  }
  content.replaceChildren(
    tiles(view),
    h('div', { class: 'grid' },
      h('div', { class: 'span-7' }, card('Responses over time', 'When people finished the questionnaire', timeChart(view))),
      h('div', { class: 'span-5' }, card('Relationship types', 'Closest type on each result page, grouped by family', typeBars(view)))),
    h('h2', { class: 'section-title' }, 'Dimensions'),
    card('Where people stand', 'Score distribution on each dimension, 0 at the left pole and 100 at the right', dimHistograms(view)),
    h('div', { class: 'grid' },
      h('div', { class: 'span-6' }, card('Average profile by type', 'Mean score on each dimension', profileHeat(view))),
      h('div', { class: 'span-6' }, card('How the dimensions move together', 'Correlation between dimension scores', correlations(view)))),
    h('h2', { class: 'section-title' }, 'Scene questions'),
    h('div', { class: 'qgrid' }, QUESTIONS.map((q) => questionCard(q, view))),
    h('h2', { class: 'section-title' }, 'Follow-up questions written by AI'),
    h('div', { class: 'grid' },
      h('div', { class: 'span-5' }, card('How people answered', 'All follow-up questions shown', modeBars(view))),
      h('div', { class: 'span-7' }, card('Topics the AI asked about', 'How often each follow-up topic came up', topicBars(view)))),
    crossTab(view),
    quotesCard(view),
    responsesTable(view),
  );
}

// ---------- tiles ----------
function tiles(view) {
  const today = dayStart(Date.now());
  const durations = view.map((r) => r.durationSec).filter((x) => Number.isFinite(x));
  const fus = view.flatMap(followupsOf);
  const answered = fus.filter((f) => !f.skipped && f.mode !== 'none');
  const own = answered.filter(ownWords);
  const spoken = answered.filter((f) => f.mode === 'voice').length;
  const flagged = view.filter((r) => r.result.wellbeingFlag).length;
  const noteFailed = view.filter((r) => r.insightState === 'failed').length;
  const tile = (label, value, note) => h('div', { class: 'tile' }, h('p', { class: 'label' }, label), h('p', { class: 'value' }, value), note ? h('p', { class: 'note' }, note) : null);
  return h('div', { class: 'tiles' },
    tile('Responses', view.length.toLocaleString('en-US'), `${view.filter((r) => Date.parse(r.createdAt) >= today).length} today`),
    tile('Median time to finish', fmtDuration(median(durations)), durations.length ? `middle half ${fmtDuration(quantile(durations, 0.25))} to ${fmtDuration(quantile(durations, 0.75))}` : 'no timing data'),
    tile('Follow-ups answered', Number.isFinite(mean(view.map((r) => r.result.answeredFollowups))) ? mean(view.map((r) => r.result.answeredFollowups)).toFixed(1) : '–', 'average per person'),
    tile('Answered in own words', pctText(own.length, answered.length), `${own.length} written or spoken, ${spoken} spoken`),
    tile('Gentle note shown', String(flagged), 'answers that sounded heavy'),
    tile('AI note failed', String(noteFailed), 'personal note not shown'),
  );
}
function quantile(xs, q) {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

// ---------- columns (shared by the time chart and histograms) ----------
function columns(buckets, { small, xLabels }) {
  const max = Math.max(1, ...buckets.map((b) => b.n));
  const stepV = niceStep(max, small ? 2 : 4);
  const top = Math.ceil(max / stepV) * stepV;
  const lines = [];
  for (let v = 0; v <= top; v += stepV) lines.push(h('div', { class: 'gl', style: `bottom:${(v / top) * 100}%`, 'aria-hidden': 'true' }, h('span', null, v)));
  const row = h('div', { class: 'row' }, buckets.map((b) => h('div', { class: 'c', ...tip(`${b.n} response${b.n === 1 ? '' : 's'}`, b.label), 'aria-label': `${b.label}: ${b.n}` },
    b.n ? h('i', { style: `height:${(b.n / top) * 100}%` }) : null)));
  return [h('div', { class: 'cols' + (small ? ' small' : '') }, lines, row), h('div', { class: 'xlab', 'aria-hidden': 'true' }, xLabels.map((l) => h('span', null, l)))];
}

function timeChart(view) {
  const times = view.map((r) => Date.parse(r.createdAt));
  const now = Date.now();
  let start = dayStart(Math.min(...times));
  let end = dayStart(Math.max(...times));
  if (ui.range === 'today') start = end = dayStart(now);
  else if (ui.range === '7d' || ui.range === '30d') { start = dayStart(now) - (ui.range === '7d' ? 6 : 29) * DAY; end = dayStart(now); }
  const days = Math.round((end - start) / DAY) + 1;
  let buckets;
  if (days <= 2) {
    buckets = [];
    for (let t = start; t < end + DAY; t += 3600000) {
      const d = new Date(t);
      buckets.push({ t0: t, t1: t + 3600000, label: `${fmtDay(d)}, ${String(d.getHours()).padStart(2, '0')}:00–${String(d.getHours() + 1).padStart(2, '0')}:00` });
    }
  } else {
    const size = days <= 62 ? 1 : 7;
    buckets = [];
    for (let t = start; t <= end; t += size * DAY) {
      const d = new Date(t);
      buckets.push({ t0: t, t1: t + size * DAY, label: size === 1 ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : `Week of ${fmtDay(d)}` });
    }
  }
  for (const b of buckets) b.n = times.filter((t) => t >= b.t0 && t < b.t1).length;
  const first = new Date(buckets[0].t0), last = new Date(buckets[buckets.length - 1].t0);
  const hourly = days <= 2;
  const xl = hourly
    ? [`${fmtDay(first)} 00:00`, days === 2 ? `${fmtDay(last)} 00:00` : '12:00', hourly && days === 1 ? '23:00' : `${fmtDay(last)} 23:00`]
    : [fmtDay(first), fmtDay(new Date(buckets[Math.floor(buckets.length / 2)].t0)), fmtDay(last)];
  return columns(buckets, { xLabels: xl });
}

// ---------- types ----------
function barRow(name, value, share, { color, sub } = {}) {
  return h('div', { class: 'bar-row' },
    h('div', { class: 'name' }, name, sub ? h('span', { class: 'muted' }, sub) : null),
    h('div', { class: 'track', 'aria-hidden': 'true' }, h('span', { class: 'fill', style: `width:${Math.max(0, Math.min(100, share))}%;${color ? `--c:${color}` : ''}` })),
    h('div', { class: 'val' }, h('b', null, value.n), ' ', value.p));
}

function typeBars(view) {
  const n = view.length;
  const byType = new Map(TYPES.map((t) => [t.id, 0]));
  for (const r of view) byType.set(r.result.type, (byType.get(r.result.type) || 0) + 1);
  const max = Math.max(...byType.values(), 1);
  const famCount = (fid) => TYPES.filter((t) => t.family === fid).reduce((a, t) => a + byType.get(t.id), 0);
  const seg = h('div', { class: 'segbar', role: 'img', 'aria-label': 'Families: ' + FAMILIES.map((f) => `${f.name} ${pctText(famCount(f.id), n)}`).join(', ') },
    FAMILIES.filter((f) => famCount(f.id)).map((f) => {
      const share = famCount(f.id) / n;
      return h('span', { class: 'f' + FAM_SLOT[f.id], style: `flex:${share} 1 0;--c:var(--f${FAM_SLOT[f.id]})`, ...tip(`${famCount(f.id)} · ${pctText(famCount(f.id), n)}`, f.name) },
        share >= 0.14 ? pctText(famCount(f.id), n) : '');
    }));
  const groups = FAMILIES.map((f) => [
    h('p', { class: 'group-label' }, h('span', { class: 'sw', style: `--c:var(--f${FAM_SLOT[f.id]})` }), f.name, h('span', { class: 'muted' }, ` · ${famCount(f.id)}`)),
    TYPES.filter((t) => t.family === f.id).map((t) => barRow(`${t.emoji} ${t.name}`, { n: byType.get(t.id), p: pctText(byType.get(t.id), n) }, (byType.get(t.id) / max) * 100, { color: `var(--f${FAM_SLOT[f.id]})` })),
  ]);
  return [seg, h('div', { class: 'bars' }, groups)];
}

// ---------- dimensions ----------
function dimHistograms(view) {
  return h('div', { class: 'dims' }, DIMS.map((d) => {
    const xs = view.map((r) => r.result.dims?.[d.id]).filter((x) => Number.isFinite(x));
    const buckets = Array.from({ length: 10 }, (_, i) => ({ n: 0, label: `${d.name} ${i * 10}–${i === 9 ? 100 : i * 10 + 9}` }));
    for (const x of xs) buckets[Math.min(9, Math.floor(x / 10))].n += 1;
    return h('div', { class: 'dim' },
      h('h3', null, d.name, h('span', null, xs.length ? `median ${Math.round(median(xs))} · mean ${Math.round(mean(xs))}${xs.length > 1 ? ` · sd ${Math.round(sd(xs))}` : ''}` : 'no data')),
      columns(buckets, { small: true, xLabels: [d.low, d.high] }));
  }));
}

function heatCell(v, label) {
  if (!Number.isFinite(v)) return h('td', { class: 'cell muted' }, '–');
  const k = step(v, 9);
  return h('td', { class: 'cell', style: `background:var(--h${k});color:var(--h${k}t)`, ...tip(String(Math.round(v)), label) }, Math.round(v));
}

function profileHeat(view) {
  const rows = [['All responses', view, '']];
  for (const t of TYPES) {
    const rs = view.filter((r) => r.result.type === t.id);
    if (rs.length) rows.push([`${t.emoji} ${t.name}`, rs, t.name]);
  }
  const table = h('table', { class: 'heat fixed' },
    h('thead', null, h('tr', null, h('th', null, ''), DIMS.map((d) => h('th', { class: 'n', title: `${d.low} → ${d.high}` }, d.name)))),
    h('tbody', null, rows.map(([label, rs, nm]) => h('tr', null,
      h('th', { class: 'rowh', scope: 'row' }, label, h('small', null, `n=${rs.length}`)),
      DIMS.map((d) => heatCell(mean(rs.map((r) => r.result.dims?.[d.id]).filter(Number.isFinite)), `${nm || 'All responses'} · ${d.name} · mean of ${rs.length}`))))));
  const ramp = h('span', { class: 'ramp', 'aria-hidden': 'true' }, Array.from({ length: 9 }, (_, i) => h('i', { style: `background:var(--h${i})` })));
  return [h('div', { class: 'scroll' }, table), h('p', { class: 'scale' }, '0', ramp, '100'),
    h('p', { class: 'chart-note' }, '0 is the left pole of each dimension and 100 the right one. Hover a column name to see the poles.')];
}

function correlations(view) {
  const rs = view.filter((r) => DIMS.every((d) => Number.isFinite(r.result.dims?.[d.id])));
  if (rs.length < 5) return empty('Needs at least 5 responses.');
  const col = (id) => rs.map((r) => r.result.dims[id]);
  const cell = (r, a, b) => {
    if (!Number.isFinite(r)) return h('td', { class: 'cell muted' }, '–');
    const k = r <= -0.6 ? 0 : r <= -0.4 ? 1 : r <= -0.2 ? 2 : r < 0.2 ? 3 : r < 0.4 ? 4 : r < 0.6 ? 5 : 6;
    return h('td', { class: 'cell', style: `background:var(--d${k});color:var(--d${k}t)`, ...tip(`r = ${r.toFixed(2)}`, `${a.name} and ${b.name}, ${rs.length} responses`) }, r.toFixed(2).replace(/^(-?)0\./, '$1.'));
  };
  const table = h('table', { class: 'heat fixed' },
    h('thead', null, h('tr', null, h('th', null, ''), DIMS.map((d) => h('th', { class: 'n', title: `${d.low} → ${d.high}` }, d.name)))),
    h('tbody', null, DIMS.map((a, i) => h('tr', null,
      h('th', { class: 'rowh', scope: 'row' }, a.name),
      DIMS.map((b, j) => (i === j ? h('td', { class: 'cell muted' }, '') : cell(pearson(col(a.id), col(b.id)), a, b)))))));
  const ramp = h('span', { class: 'ramp', 'aria-hidden': 'true' }, Array.from({ length: 7 }, (_, i) => h('i', { style: `background:var(--d${i})` })));
  return [h('div', { class: 'scroll' }, table), h('p', { class: 'scale' }, '−1', ramp, '+1'),
    h('p', { class: 'chart-note' }, `Pearson r over ${rs.length} responses. Red: the two rise together. Blue: one rises as the other falls.`)];
}

// ---------- scene questions ----------
function questionCard(q, view) {
  const answered = view.filter((r) => fixedOf(r, q.id));
  const n = answered.length;
  const counts = new Map(q.options.map((o) => [o.id, 0]));
  for (const r of answered) for (const id of fixedOf(r, q.id).chosen || []) if (counts.has(id)) counts.set(id, counts.get(id) + 1);
  return h('section', { class: 'card qcard' },
    h('h3', null, h('span', { 'aria-hidden': 'true' }, q.emoji || ''), `${q.id.toUpperCase()} · ${q.topic}`, q.multi ? h('span', { class: 'tag' }, 'Select all that apply') : null),
    h('p', { class: 'qt' }, q.text),
    h('div', { class: 'bars wide-label' }, q.options.map((o) => {
      const c = counts.get(o.id);
      const row = barRow(h('span', null, h('span', { class: 'k' }, o.id.toUpperCase()), ' ', o.text), { n: c, p: pctText(c, n) }, n ? (c / n) * 100 : 0);
      return row;
    })),
    q.multi ? h('p', { class: 'muted small' }, `Shares are of the ${n} people who answered; they add up to more than 100% because people could pick several.`) : null);
}

// ---------- follow-ups ----------
function modeBars(view) {
  const fus = view.flatMap(followupsOf);
  if (!fus.length) return empty('No follow-up answers yet.');
  const counts = Object.fromEntries(MODES.map(([k]) => [k, 0]));
  for (const f of fus) if (counts[f.mode] != null) counts[f.mode] += 1;
  return [
    h('div', { class: 'bars' }, MODES.map(([k, label]) => barRow(label, { n: counts[k], p: pctText(counts[k], fus.length) }, pct(counts[k], fus.length)))),
    h('p', { class: 'muted small', style: 'margin-top:10px' }, `${fus.length} follow-up questions in total, ${(fus.length / view.length).toFixed(1)} per person.`),
  ];
}

function topicBars(view) {
  const by = new Map();
  for (const f of view.flatMap(followupsOf)) {
    const e = by.get(f.probeId) || { n: 0, own: 0, skipped: 0 };
    e.n += 1; if (ownWords(f)) e.own += 1; if (f.skipped) e.skipped += 1;
    by.set(f.probeId, e);
  }
  if (!by.size) return empty('No follow-up answers yet.');
  const total = view.length;
  const rows = [...by.entries()].sort((a, b) => b[1].n - a[1].n);
  const max = rows[0][1].n;
  return h('div', { class: 'bars wide-label' }, rows.map(([id, e]) => {
    const p = PROBES.get(id);
    return barRow(h('span', null, p?.emoji ? `${p.emoji} ` : '', p?.title || id), { n: e.n, p: pctText(e.n, total) }, (e.n / max) * 100,
      { sub: ` · ${pctText(e.own, e.n)} own words${e.skipped ? `, ${pctText(e.skipped, e.n)} skipped` : ''}` });
  }));
}

// ---------- cross-tab ----------
function variables() {
  return [
    { id: 'type', label: 'Relationship type', cats: TYPES.map((t) => [t.id, t.name]), of: (r) => [r.result.type] },
    { id: 'family', label: 'Type family', cats: FAMILIES.map((f) => [f.id, f.name]), of: (r) => [r.result.family] },
    ...DIMS.map((d) => ({
      id: 'dim:' + d.id, label: `${d.name} (low / middle / high)`,
      cats: [['low', `Low · ${d.low}`], ['mid', 'Middle'], ['high', `High · ${d.high}`]],
      of: (r) => (Number.isFinite(r.result.dims?.[d.id]) ? [band(r.result.dims[d.id])] : []),
    })),
    ...QUESTIONS.map((q) => ({
      id: q.id, label: `${q.id.toUpperCase()} · ${q.topic}${q.multi ? ' (several allowed)' : ''}`, multi: q.multi,
      cats: q.options.map((o) => [o.id, `${o.id.toUpperCase()}. ${o.text}`]),
      of: (r) => fixedOf(r, q.id)?.chosen || [],
    })),
    { id: 'device', label: 'Device', cats: DEVICES, of: (r) => [r.device || 'unknown'] },
    { id: 'own', label: 'Used own words in a follow-up', cats: [['yes', 'Yes'], ['no', 'No']], of: (r) => [followupsOf(r).some(ownWords) ? 'yes' : 'no'] },
  ];
}

function crossTab(view) {
  const vars = variables();
  const V = new Map(vars.map((v) => [v.id, v]));
  const rowV = V.get(ui.xRow) || vars[0];
  const colV = V.get(ui.xCol) || vars[1];
  const pick = (key, label) => h('label', { class: 'field' }, label,
    h('select', { onchange: (e) => { ui[key] = e.target.value; slot.replaceWith(crossTab(filtered())); } },
      vars.map((v) => h('option', { value: v.id, selected: v.id === (key === 'xRow' ? rowV.id : colV.id) }, v.label))));
  const show = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' },
    [['row', 'Row %'], ['col', 'Column %'], ['n', 'Counts']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(ui.xShow === k), onclick: () => { ui.xShow = k; slot.replaceWith(crossTab(filtered())); } }, l)));

  const counts = new Map();
  const rowTot = new Map(), colTot = new Map();
  for (const r of view) {
    const rs = rowV.of(r), cs = colV.of(r);
    for (const a of rs) {
      rowTot.set(a, (rowTot.get(a) || 0) + 1);
      for (const b of cs) counts.set(a + '\u0000' + b, (counts.get(a + '\u0000' + b) || 0) + 1);
    }
    for (const b of cs) colTot.set(b, (colTot.get(b) || 0) + 1);
  }
  const rows = rowV.cats.filter(([id]) => rowTot.get(id));
  const cols = colV.cats.filter(([id]) => colTot.get(id));
  let body;
  if (rowV.id === colV.id) body = empty('Pick two different questions or measures.');
  else if (!rows.length || !cols.length) body = empty('No data for this combination.');
  else {
    const value = (a, b) => {
      const c = counts.get(a + '\u0000' + b) || 0;
      if (ui.xShow === 'n') return { c, shown: String(c), share: c / Math.max(...counts.values()) };
      const d = ui.xShow === 'row' ? rowTot.get(a) : colTot.get(b);
      return { c, shown: d ? `${pct(c, d)}%` : '–', share: d ? c / d : 0 };
    };
    body = h('div', { class: 'scroll' }, h('table', { class: 'heat xtab' },
      h('thead', null, h('tr', null, h('th', null, ''), cols.map(([, l]) => h('th', { class: 'n colh' }, l)), h('th', { class: 'n' }, 'All'))),
      h('tbody', null,
        rows.map(([a, la]) => h('tr', null,
          h('th', { class: 'rowh long', scope: 'row' }, la),
          cols.map(([b, lb]) => {
            const v = value(a, b);
            const k = step(v.share * 100, 9);
            return h('td', { class: 'cell', style: `background:var(--h${k});color:var(--h${k}t)`, ...tip(`${v.c} response${v.c === 1 ? '' : 's'}`, `${la} × ${lb}`) }, v.shown);
          }),
          h('td', { class: 'n' }, rowTot.get(a)))),
        h('tr', null, h('th', { class: 'rowh', scope: 'row' }, 'All'), cols.map(([b]) => h('td', { class: 'n' }, colTot.get(b))), h('td', { class: 'n' }, view.length)))));
  }
  const multi = rowV.multi || colV.multi;
  const slot = card('Cross-tab', 'Compare any two questions, types or dimension bands',
    h('div', { class: 'toolbar', style: 'margin-bottom:12px' }, pick('xRow', 'Rows'), pick('xCol', 'Columns'), h('div', { class: 'field' }, 'Show', show)),
    body,
    multi ? h('p', { class: 'muted small', style: 'margin-top:8px' }, 'A question that allows several answers counts a person once for each option they picked.') : null);
  return slot;
}

// ---------- written answers ----------
function quotesCard(view) {
  const items = [];
  for (const r of view) for (const f of followupsOf(r)) if (f.text) items.push({ r, f });
  const list = h('div', { class: 'quotes' });
  const more = h('div');
  const paint = () => {
    const q = ui.quoteSearch.trim().toLowerCase();
    const hits = q ? items.filter(({ r, f }) => [f.text, f.question, f.score?.summary, typeName(r.result.type)].some((s) => s && s.toLowerCase().includes(q))) : items;
    list.replaceChildren(...(hits.length ? hits.slice(0, ui.quotesShown).map(({ r, f }) => h('article', { class: 'quote' },
      h('p', { class: 'q' }, f.question),
      h('p', { class: 'a' }, f.text),
      h('p', { class: 'm' },
        h('span', null, fmtDateTime(r.createdAt)),
        h('span', null, typeName(r.result.type)),
        h('span', null, f.mode === 'voice' ? 'Spoken' : 'Typed'),
        f.score?.summary ? h('span', null, `AI read: ${f.score.summary}`) : null,
        f.score?.wellbeingFlag ? h('span', { class: 'tag warn' }, 'Sounded heavy') : null,
        h('button', { class: 'linkish', type: 'button', onclick: () => openDetail(r) }, 'Open response')))) : [empty(q ? 'No written answers match.' : 'No written answers yet.')]));
    more.replaceChildren(hits.length > ui.quotesShown ? h('button', { class: 'btn', type: 'button', onclick: () => { ui.quotesShown += 30; paint(); } }, `Show more (${hits.length - ui.quotesShown} left)`) : '');
  };
  const search = h('input', { type: 'search', placeholder: 'Search answers, questions, types…', value: ui.quoteSearch, 'aria-label': 'Search written answers',
    oninput: (e) => { ui.quoteSearch = e.target.value; ui.quotesShown = 30; paint(); } });
  paint();
  return card('Written and spoken answers', `${items.length} answers in people’s own words`, h('div', { class: 'toolbar', style: 'margin-bottom:12px' }, search), list, more);
}

// ---------- responses table ----------
function responsesTable(view) {
  const cols = [
    { key: 'createdAt', label: 'Finished', nw: true, get: (r) => Date.parse(r.createdAt), show: (r) => fmtDateTime(r.createdAt) },
    { key: 'type', label: 'Type', nw: true, get: (r) => typeName(r.result.type), show: (r) => typeLabel(r.result.type) },
    { key: 'secondary', label: 'Hint of', nw: true, get: (r) => typeName(r.result.secondary), show: (r) => typeName(r.result.secondary) },
    { key: 'durationSec', label: 'Time', n: true, get: (r) => r.durationSec ?? -1, show: (r) => fmtDuration(r.durationSec) },
    { key: 'fu', label: 'Follow-ups', n: true, get: (r) => r.result.answeredFollowups, show: (r) => r.result.answeredFollowups },
    { key: 'own', label: 'Own words', n: true, get: (r) => followupsOf(r).filter(ownWords).length, show: (r) => followupsOf(r).filter(ownWords).length },
    ...DIMS.map((d) => ({ key: 'dim:' + d.id, label: d.name, n: true, get: (r) => r.result.dims?.[d.id] ?? -1, show: (r) => r.result.dims?.[d.id] ?? '–' })),
    { key: 'device', label: 'Device', get: (r) => r.device || '', show: (r) => (DEVICES.find(([k]) => k === r.device) || [, '–'])[1] },
    { key: 'flags', label: '', nw: true, get: (r) => (r.result.wellbeingFlag ? 1 : 0), show: (r) => [r.result.wellbeingFlag ? h('span', { class: 'tag warn' }, 'Heavy') : null, r.insightState === 'failed' ? h('span', { class: 'tag' }, 'Note failed') : null] },
  ];
  const col = cols.find((c) => c.key === ui.sort.key) || cols[0];
  const sorted = [...view].sort((a, b) => {
    const x = col.get(a), y = col.get(b);
    return (x < y ? -1 : x > y ? 1 : 0) * ui.sort.dir;
  });
  const slotRefresh = () => slot.replaceWith(responsesTable(filtered()));
  const head = h('tr', null, cols.map((c) => h('th', { class: c.n ? 'n' : '', 'aria-sort': c.key === ui.sort.key ? (ui.sort.dir > 0 ? 'ascending' : 'descending') : null },
    c.label ? h('button', { type: 'button', onclick: () => { ui.sort = { key: c.key, dir: ui.sort.key === c.key ? -ui.sort.dir : (c.key === 'createdAt' ? -1 : 1) }; slotRefresh(); } },
      c.label, c.key === ui.sort.key ? (ui.sort.dir > 0 ? ' ↑' : ' ↓') : '') : '')));
  const body = h('tbody', null, sorted.slice(0, ui.rowsShown).map((r) => h('tr', {
    tabindex: '0', 'aria-label': `Open response from ${fmtDateTime(r.createdAt)}`,
    onclick: () => openDetail(r),
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r); } },
  }, cols.map((c) => h('td', { class: [c.n ? 'n' : '', c.nw ? 'nw' : ''].join(' ').trim() || null }, c.show(r))))));
  const slot = card('All responses', 'Select a row to read the whole response',
    h('div', { class: 'scroll' }, h('table', { class: 'list' }, h('thead', null, head), body)),
    sorted.length > ui.rowsShown ? h('div', { style: 'margin-top:10px' }, h('button', { class: 'btn', type: 'button', onclick: () => { ui.rowsShown += 100; slotRefresh(); } }, `Show more (${sorted.length - ui.rowsShown} left)`)) : null);
  return slot;
}

// ---------- one response ----------
function openDetail(r) {
  hideTip();
  const close = () => { dlg.close(); };
  const del = async () => {
    if (!confirm('Delete this response? It disappears from the dashboard and from exports. The full save log keeps a copy.')) return;
    try {
      await api('responses/' + encodeURIComponent(r.id), { method: 'DELETE' });
      all = all.filter((x) => x.id !== r.id);
      meta.deleted = (meta.deleted || 0) + 1;
      close();
      renderContent();
      toast('Response deleted.');
    } catch (e) {
      if (e.status === 401) { close(); return renderLogin('Your session ended. Sign in again.'); }
      toast('Could not delete it.');
    }
  };
  const t = TYPE.get(r.result.type);
  const kv = (k, v) => h('div', null, h('span', null, k), v);
  const fixed = (r.fixed || []).map((f) => h('li', null,
    h('p', { class: 'qq' }, `${f.id.toUpperCase()} · ${f.text}`),
    h('p', { class: 'aa' }, (f.chosenText || []).join(' · ') || '–')));
  const fus = followupsOf(r).map((f) => h('li', null,
    h('p', { class: 'qq' }, `Follow-up ${f.round} · ${PROBES.get(f.probeId)?.title || f.probeId}${f.format === 'open' ? ' · open question' : ''}`),
    h('p', { class: 'aa' }, f.question),
    f.options?.length ? h('ul', { class: 'opts' }, f.options.map((o) => h('li', { class: f.chosen?.includes(o.id) ? 'on' : '' }, `${f.chosen?.includes(o.id) ? '● ' : '○ '}${o.id.toUpperCase()}. ${o.text}`))) : null,
    f.text ? h('p', { class: 'aa' }, `${f.mode === 'voice' ? 'Said' : 'Wrote'}: “${f.text}”`) : null,
    f.skipped ? h('p', { class: 'aa muted' }, 'Skipped') : null,
    f.score ? h('p', { class: 'ai' }, 'AI scoring: ',
      DIMS.filter((d) => typeof f.score.scores?.[d.id] === 'number').map((d) => `${d.name} ${f.score.scores[d.id] > 0 ? '+' : ''}${f.score.scores[d.id]}`).join(', ') || 'no dimension',
      Number.isFinite(f.score.confidence) ? ` · confidence ${f.score.confidence}` : '',
      f.score.summary ? ` · ${f.score.summary}` : '') : null));
  const dlg = h('dialog', { 'aria-labelledby': 'd-title', onclose: () => dlg.remove() },
    h('div', { class: 'dh' },
      h('div', null, h('h2', { id: 'd-title' }, t ? `${t.emoji} ${t.name}` : r.result.type), h('p', { class: 'sub' }, `${fmtDateTime(r.createdAt)} · response ${r.id.slice(0, 8)}`)),
      h('button', { class: 'btn danger', type: 'button', onclick: del }, 'Delete'),
      h('button', { class: 'btn', type: 'button', onclick: close, autofocus: true }, 'Close')),
    h('div', { class: 'db' },
      h('div', { class: 'kv' },
        kv('Hint of', typeName(r.result.secondary)),
        kv('Family', FAMILY.get(r.result.family)?.name || '–'),
        kv('Time to finish', fmtDuration(r.durationSec)),
        kv('Device', (DEVICES.find(([k]) => k === r.device) || [, '–'])[1]),
        kv('AI service', r.ai || '–'),
        kv('Gentle note', r.result.wellbeingFlag ? 'Shown' : 'Not shown'),
        DIMS.map((d) => kv(`${d.name} (${d.low} → ${d.high})`, String(r.result.dims?.[d.id] ?? '–')))),
      h('section', null, h('h3', null, 'Scene questions'), h('ol', { class: 'qa' }, fixed)),
      h('section', null, h('h3', null, 'Follow-up questions'), fus.length ? h('ol', { class: 'qa' }, fus) : h('p', { class: 'muted' }, 'None.')),
      h('section', null, h('h3', null, 'Personal note from the AI'),
        r.insight?.paragraph ? h('div', { class: 'note-box' }, r.insight.paragraph, r.insight.questions?.length ? h('ul', null, r.insight.questions.map((q) => h('li', null, q))) : null)
          : h('p', { class: 'muted' }, r.insightState === 'failed' ? 'The AI call failed, so no note was shown.' : 'No note was saved (the person may have left before it loaded).'))));
  document.body.append(dlg);
  dlg.showModal();
}

// ---------- exports ----------
function csvCell(v) {
  if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return '';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep spreadsheet apps from running a respondent's text as a formula
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const toCsv = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const stamp = () => new Date().toISOString().slice(0, 10);

function exportResponsesCsv() {
  const view = filtered();
  const maxFu = Math.max(0, ...view.map((r) => followupsOf(r).length));
  const header = ['response_id', 'finished_at', 'started_at', 'duration_sec', 'device', 'ai_service', 'model_version',
    'type', 'type_name', 'secondary_type', 'family', ...DIMS.map((d) => d.id), 'answered_followups', 'own_words_answers', 'wellbeing_flag', 'personal_note_status',
    ...QUESTIONS.flatMap((q) => [q.id, q.id + '_text'])];
  for (let i = 1; i <= maxFu; i++) header.push(...['topic', 'format', 'question', 'options', 'choice', 'answer', 'mode', 'ai_summary', 'ai_quote'].map((k) => `fu${i}_${k}`));
  header.push('personal_note', 'personal_note_questions');
  const rows = view.map((r) => {
    const row = [r.id, r.createdAt, r.startedAt, r.durationSec, r.device, r.ai, r.modelVersion,
      r.result.type, typeName(r.result.type), r.result.secondary, r.result.family, ...DIMS.map((d) => r.result.dims?.[d.id]),
      r.result.answeredFollowups, followupsOf(r).filter(ownWords).length, !!r.result.wellbeingFlag, r.insightState,
      ...QUESTIONS.flatMap((q) => { const f = fixedOf(r, q.id); return [f ? f.chosen.join(';') : '', f ? f.chosenText.join(' | ') : '']; })];
    const fus = followupsOf(r);
    for (let i = 0; i < maxFu; i++) {
      const f = fus[i];
      row.push(...(f ? [f.probeId, f.format, f.question, (f.options || []).map((o) => `${o.id}) ${o.text}`).join(' | '), (f.chosen || []).join(';'),
        f.chosenText?.length ? f.chosenText.join(' | ') : f.text || '', f.mode, f.score?.summary, f.score?.quote] : Array(9).fill('')));
    }
    row.push(r.insight?.paragraph || '', (r.insight?.questions || []).join(' | '));
    return row;
  });
  download(`you-and-ai-responses-${stamp()}.csv`, toCsv([header, ...rows]), 'text/csv;charset=utf-8');
}

function exportAnswersCsv() {
  const view = filtered();
  const header = ['response_id', 'finished_at', 'type', 'item', 'kind', 'round', 'topic', 'format', 'question', 'options', 'choice', 'answer', 'mode',
    'ai_summary', 'ai_quote', 'ai_confidence', ...DIMS.map((d) => 'weight_' + d.id)];
  const rows = [];
  for (const r of view) {
    for (const f of r.fixed || []) {
      rows.push([r.id, r.createdAt, r.result.type, f.id, 'scene', '', f.topic, f.multi ? 'multi' : 'single', f.text, '', f.chosen.join(';'), f.chosenText.join(' | '), 'choice', '', '', '', ...DIMS.map(() => '')]);
    }
    for (const f of followupsOf(r)) {
      // For a tapped option: the option's weights. For words: the AI's scores for that answer.
      const w = f.chosen?.length ? (f.options.find((o) => o.id === f.chosen[0])?.weights || {}) : (f.score?.scores || {});
      rows.push([r.id, r.createdAt, r.result.type, `fu${f.round}`, 'followup', f.round, f.probeId, f.format, f.question,
        (f.options || []).map((o) => `${o.id}) ${o.text}`).join(' | '), (f.chosen || []).join(';'),
        f.chosenText?.length ? f.chosenText.join(' | ') : f.text || '', f.mode, f.score?.summary, f.score?.quote, f.score?.confidence,
        ...DIMS.map((d) => (typeof w[d.id] === 'number' ? w[d.id] : ''))]);
    }
  }
  download(`you-and-ai-answers-${stamp()}.csv`, toCsv([header, ...rows]), 'text/csv;charset=utf-8');
}

function exportJson() {
  const view = filtered();
  download(`you-and-ai-responses-${stamp()}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), filters: { range: ui.range, from: ui.from, to: ui.to, type: ui.type, device: ui.device }, count: view.length, responses: view }, null, 2), 'application/json');
}

boot();

