// Small DOM and network helpers shared by the studio panels.

/** h('div.card#id', { onclick, ...attrs }, ...children) */
export function h(sel, attrs, ...kids) {
  const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(sel);
  const el = document.createElement(m[1] || 'div');
  for (const part of m[2].match(/[.#][\w-]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1);
  }
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const svg = (markup) => { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstElementChild; };

/** A row of chips where one is chosen. options: [[value, label]] */
export function choice(options, value, onChange, cls = '') {
  const row = h(`div.choice${cls ? '.' + cls : ''}`, { role: 'radiogroup' });
  const set = (v) => {
    value = v;
    for (const b of row.children) b.setAttribute('aria-checked', String(b.dataset.v === String(v)));
  };
  for (const [v, label] of options) {
    row.append(h('button.chip', { type: 'button', role: 'radio', 'data-v': String(v), onclick: () => { set(v); onChange?.(v); } }, label));
  }
  set(value);
  row.set = set;
  row.get = () => value;
  return row;
}

export async function api(path, body, { method = body ? 'POST' : 'GET', signal } = {}) {
  let res;
  try {
    res = await fetch(path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw Object.assign(new Error('Could not reach the server.'), { code: 'network' });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText || 'Request failed'), { code: data.code || 'http_' + res.status, status: res.status });
  return data;
}

export function download(blobOrUrl, name) {
  const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export const slug = (s) => String(s || 'studio').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'studio';
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** The quiz's "Fail to call API" box, with a reason and a retry. */
export function apiError(err, retry) {
  return h('div.api-error', { role: 'alert' },
    h('strong', 'Fail to call API'),
    h('p', err?.message || 'Something went wrong.'),
    retry ? h('button.btn.ghost.small', { type: 'button', onclick: retry }, 'Try again') : null);
}

export function toast(msg) {
  const t = h('div.s-toast', { role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 2200);
  setTimeout(() => t.remove(), 2700);
}

