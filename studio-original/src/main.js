// You & AI Studio: an optional page next to the questionnaire (served at /studio when STUDIO=on).
import { h, svg, api } from './ui.js';
import { sketchPanel } from './sketch.js';
import { musicPanel } from './music/ui.js';
import { bot } from '../../src/art.js';

const app = document.getElementById('app');
const sky = h('div.sky', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
document.body.prepend(sky);

let health = null;
const panels = {};

const sketchArt = `<svg viewBox="0 0 200 140" aria-hidden="true">
  <rect class="f-card-paper" x="18" y="16" width="92" height="108" rx="14" transform="rotate(-6 64 70)"/>
  <path class="s-ink" d="M38 92q14-30 28-6t26-22" fill="none" stroke-width="4" stroke-linecap="round" transform="rotate(-6 64 70)"/>
  <circle class="s-ink" cx="84" cy="44" r="10" fill="none" stroke-width="4" transform="rotate(-6 64 70)"/>
  <rect class="f-sky" x="96" y="26" width="88" height="100" rx="14" transform="rotate(5 140 76)"/>
  <circle class="f-lemon" cx="160" cy="48" r="11"/>
  <path class="f-mint" d="M100 118q20-40 40-14t44-20v42h-84z" transform="rotate(5 140 76)"/>
  <path class="f-pink-d twinkle" d="M106 22l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>
</svg>`;
const musicArt = `<svg viewBox="0 0 200 140" aria-hidden="true">
  <rect class="f-card-paper" x="20" y="64" width="160" height="58" rx="12"/>
  ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect class="f-white" x="${28 + i * 21}" y="72" width="18" height="42" rx="4"/>`).join('')}
  ${[0, 1, 3, 4, 5].map((i) => `<rect class="f-ink" x="${41 + i * 21}" y="72" width="11" height="24" rx="3"/>`).join('')}
  <g class="float"><path class="f-lilac-d" d="M70 18v30a9 9 0 1 1-5-8V22l40-8v28a9 9 0 1 1-5-8V20z"/></g>
  <circle class="f-peach twinkle t2" cx="150" cy="30" r="8"/><circle class="f-mint twinkle t3" cx="170" cy="50" r="5"/>
</svg>`;

function topbar() {
  const tab = (id, label) => h('a.tab', { href: '#' + id, 'data-id': id }, label);
  return h('header.topbar.wide',
    h('a.brand', { href: '#' }, 'You ', h('i', '&'), ' AI', h('span.pill', 'Studio')),
    h('nav.tabs-top', tab('sketch', 'Sketch'), tab('music', 'Music')));
}

function home() {
  return h('main.wide.home',
    h('section.s-hero',
      svg(`<svg class="orb" viewBox="-80 -110 160 190" aria-hidden="true"><ellipse class="f-shade bot-shadow" cx="0" cy="72" rx="40" ry="6"/><g class="float">${bot('blink')}</g></svg>`),
      h('h1', 'Make something ', h('em', 'together')),
      h('div.cards',
        h('a.big-card.c-sketch', { href: '#sketch' }, svg(sketchArt), h('h2', 'Sketch → picture'), h('span.go', 'Draw →')),
        h('a.big-card.c-music', { href: '#music' }, svg(musicArt), h('h2', 'Idea → music'), h('span.go', 'Play →')))));
}

function route() {
  const id = location.hash.slice(1);
  const which = id === 'sketch' || id === 'music' ? id : 'home';
  for (const a of document.querySelectorAll('.tab')) a.setAttribute('aria-current', String(a.dataset.id === which));
  let main = app.querySelector('main');
  if (!panels[which]) {
    panels[which] = which === 'home' ? home() : h('main.wide', h('h1.panel-title', which === 'sketch' ? 'Sketch → picture' : 'Idea → music'), which === 'sketch' ? sketchPanel(health) : musicPanel(health));
  }
  for (const [k, p] of Object.entries(panels)) p.hidden = k !== which;
  if (!panels[which].isConnected) app.append(panels[which]);
  document.documentElement.style.setProperty('--hue', which === 'music' ? 'var(--mint)' : which === 'sketch' ? 'var(--peach)' : 'var(--pink)');
  document.documentElement.style.setProperty('--hue-2', which === 'music' ? 'var(--sky)' : which === 'sketch' ? 'var(--lemon)' : 'var(--lilac)');
  window.scrollTo({ top: 0 });
  void main;
}

(async () => {
  app.replaceChildren(topbar());
  try { health = await api('api/studio/health'); } catch { health = { ok: false }; }
  if (!health.ok) health.video = false;
  window.addEventListener('hashchange', route);
  route();
})();

