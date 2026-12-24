// Character portraits for the eight relationship types on the result page.
// Each one is a small scene: the same person and the same little AI, in a different relationship.
// 320×230 box; colors come from the palette classes in styles.css.
import { star, bot } from './art.js';

const HAIR = {
  bob: 'M-42 -114C-49 -158 -23 -172 2 -172C29 -172 49 -156 44 -114L41 -104C39 -128 31 -138 19 -144C7 -136 -15 -132 -32 -130L-34 -98C-38 -102 -41 -108 -42 -114Z',
  short: 'M-41 -124C-46 -160 -20 -172 2 -170C28 -170 46 -156 41 -122C36 -138 24 -146 10 -144C0 -150 -24 -146 -41 -124Z',
  bun: 'M-41 -124C-46 -160 -20 -172 2 -170C28 -170 46 -156 41 -122C36 -138 24 -146 10 -144C0 -150 -24 -146 -41 -124Z',
};
const CURLY = [[-30, -152, 16], [-11, -165, 17], [11, -167, 17], [30, -155, 16], [41, -136, 12], [-41, -134, 12]];

/** The person, standing on (x, y) (bottom of the shoulders). look: right | left | front. mood: happy | content | wow */
function person(x, y, s, { top = 'sky', hair = 'bob', look = 'right', mood = 'happy', hat = '' } = {}) {
  const flip = look === 'left' ? -1 : 1;
  const eyes = look === 'front' ? [[-13, -120], [13, -120]] : [[7 * flip, -118], [28 * flip, -118]];
  const mx = look === 'front' ? 0 : 18 * flip;
  const eyeMarks = mood === 'content'
    ? `<path class="s-face" d="${eyes.map(([ex, ey]) => `M${ex - 4} ${ey}q4 3.6 8 0`).join('')}" fill="none" stroke-width="3" stroke-linecap="round"/>`
    : eyes.map(([ex, ey]) => `<circle class="f-face" cx="${ex}" cy="${ey}" r="3.8"/><circle class="f-white" cx="${ex + 1.2}" cy="${ey - 1.3}" r="1.2"/>`).join('');
  const mouth = mood === 'wow'
    ? `<ellipse class="f-face" cx="${mx}" cy="-102" rx="3.4" ry="4.4"/>`
    : `<path class="s-face" d="M${mx - 6} -105q6 6 12 0" fill="none" stroke-width="3" stroke-linecap="round"/>`;
  const blush = `<ellipse class="f-pink-d cheek" cx="${eyes[0][0] - 9 * (look === 'front' ? 1 : flip)}" cy="-107" rx="6.5" ry="4"/><ellipse class="f-pink-d cheek" cx="${eyes[1][0] + 8 * (look === 'front' ? 1 : flip)}" cy="-107" rx="5.5" ry="4"/>`;
  const hairMark = hair === 'curly'
    ? `<g class="f-hair">${CURLY.map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join('')}</g>`
    : `${hair === 'bun' ? '<circle class="f-hair" cx="3" cy="-172" r="16"/>' : ''}<path class="f-hair" d="${HAIR[hair] || HAIR.bob}" transform="scale(${flip} 1)"/>`;
  const hatMark = hat === 'captain'
    ? `<path class="f-white" d="M-36 -150C-38 -186 38 -186 36 -150Z"/><rect class="f-screen" x="-37" y="-160" width="74" height="10" rx="3"/>
       <ellipse class="f-screen" cx="${8 * flip}" cy="-150" rx="44" ry="7"/><circle class="f-lemon-d" cx="0" cy="-172" r="5.5"/>`
    : '';
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path class="f-${top}" d="M-62 0C-62 -52 -33 -76 0 -76C33 -76 62 -52 62 0Z"/>
    <path class="f-white" d="M-15 -74l15 16 15-16Z" opacity=".75"/>
    <rect class="f-skin" x="-10" y="-98" width="20" height="28" rx="9"/>
    <g class="head"><circle class="f-skin" cx="0" cy="-126" r="40"/>${hairMark}${eyeMarks}${blush}${mouth}${hatMark}</g>
  </g>`;
}

const robot = (x, y, s, extra = 'blink', ground = y + 66 * s) => `<ellipse class="f-shade" cx="${x}" cy="${ground}" rx="${44 * s}" ry="${7 * s}"/>
  <g transform="translate(${x} ${y}) scale(${s})"><g class="float">${bot(extra)}</g></g>`;
const sparkles = (...pts) => pts.map(([x, y, r, c]) => `<path class="f-${c || 'lemon-d'} twinkle" d="${star(x, y, r)}"/>`).join('');
const heart = (cx, cy, s, cls = 'f-pink-d') => `<path class="${cls}" d="M${cx} ${cy + 7 * s}c${-7 * s} ${-5 * s} ${-10 * s} ${-8.5 * s} ${-10 * s} ${-12 * s}a${4.7 * s} ${4.7 * s} 0 0 1 ${10 * s} ${-2 * s}a${4.7 * s} ${4.7 * s} 0 0 1 ${10 * s} ${2 * s}c0 ${3.5 * s} ${-3 * s} ${7 * s} ${-10 * s} ${12 * s}Z"/>`;
const backdrop = '<circle class="f-white backdrop" cx="160" cy="132" r="104"/><ellipse class="f-shade" cx="160" cy="226" rx="140" ry="7"/>';
const box = (x, y, w, h, rot = 0) => `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"><rect class="f-peach" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>
  <rect class="f-peach-d" x="${x}" y="${y}" width="${w}" height="${h * 0.28}" rx="3" opacity=".55"/><rect class="f-lemon-d" x="${x + w / 2 - 4}" y="${y}" width="8" height="${h}" opacity=".7"/></g>`;

const SCENES = {
  // The Commander: at the helm, the AI is the crew.
  commander: () => {
    let spokes = '';
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i + Math.PI / 8;
      spokes += `M${118 + Math.cos(a) * 16} ${118 + Math.sin(a) * 16}L${118 + Math.cos(a) * 74} ${118 + Math.sin(a) * 74}`;
    }
    const knobs = Array.from({ length: 8 }, (_, i) => { const a = (Math.PI / 4) * i + Math.PI / 8; return `<circle cx="${118 + Math.cos(a) * 78}" cy="${118 + Math.sin(a) * 78}" r="7"/>`; }).join('');
    return `${backdrop}<g class="spin-slow" style="transform-origin:118px 118px"><path class="s-peach-d" d="${spokes}" stroke-width="7" stroke-linecap="round"/>
      <circle class="s-peach-d" cx="118" cy="118" r="58" fill="none" stroke-width="9"/><circle class="f-peach-d" cx="118" cy="118" r="16"/><g class="f-peach-d">${knobs}</g></g>
      ${person(118, 228, 0.92, { top: 'sky', hair: 'short', look: 'right', hat: 'captain' })}
      ${robot(262, 168, 0.5)}<path class="f-lemon-d" d="M290 120l14-6v14Z"/><path class="s-soft" d="M290 114v34" stroke-width="3" stroke-linecap="round"/>
      ${sparkles([252, 60, 8], [40, 50, 6, 'sky-d'])}`;
  },
  // The Delegator: hands the boxes over and lets the AI carry them.
  delegator: () => `${backdrop}
      ${person(98, 228, 0.9, { top: 'lemon', hair: 'bob', look: 'right', mood: 'content' })}
      ${robot(242, 112, 0.58, 'blink', 214)}
      ${box(210, 176, 64, 38)}${box(216, 146, 52, 32, -4)}
      <g class="bob-y">${box(150, 66, 38, 30, 14)}</g><path class="s-soft" d="M128 92h-14M132 104h-18" stroke-width="3" stroke-linecap="round" opacity=".5"/>
      ${sparkles([292, 70, 7], [40, 60, 6, 'mint-d'])}`,
  // The Co-creator: one idea, built by both.
  cocreator: () => `${backdrop}
      ${person(100, 228, 0.9, { top: 'mint', hair: 'bun', look: 'right' })}
      ${robot(236, 160, 0.6)}
      <path class="s-lemon-d" d="M168 22v-10M134 34l-8-7M202 34l8-7M124 64h-10M212 64h10" stroke-width="5" stroke-linecap="round"/>
      <circle class="f-lemon glow-soft" cx="168" cy="64" r="30"/><path class="f-sky-d" d="M156 92h24v10a6 6 0 0 1-6 6h-12a6 6 0 0 1-6-6Z"/>
      <path class="s-lemon-d" d="M158 74l5 8 5-8 5 8 5-8" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${sparkles([118, 40, 7, 'pink-d'], [222, 34, 6, 'mint-d'])}`,
  // The Explorer: curious, magnifier out, AI as the lab partner.
  explorer: () => `${backdrop}
      ${person(104, 228, 0.9, { top: 'lemon', hair: 'curly', look: 'right', mood: 'wow' })}
      <g transform="rotate(-24 196 96)"><path class="s-peach-d" d="M196 120v40" stroke-width="10" stroke-linecap="round"/>
      <circle class="f-white" cx="196" cy="96" r="24" opacity=".7"/><circle class="s-screen" cx="196" cy="96" r="24" fill="none" stroke-width="6"/></g>
      ${sparkles([196, 96, 11], [230, 54, 8, 'pink-d'], [168, 46, 6, 'mint-d'], [44, 62, 6, 'sky-d'])}
      ${robot(264, 176, 0.46)}
      <g transform="rotate(14 286 108)"><rect class="f-card" x="278" y="72" width="16" height="48" rx="8"/><rect class="f-mint" x="278" y="96" width="16" height="24" rx="8"/></g>
      <circle class="f-mint-d bubble-up" cx="292" cy="78" r="3"/><circle class="f-mint-d bubble-up b2" cx="282" cy="68" r="2.4"/>`,
  // The Reflector: a mirror that talks back.
  reflector: () => `${backdrop}
      ${person(96, 228, 0.9, { top: 'lilac', hair: 'bob', look: 'right', mood: 'content' })}
      <path class="s-peach-d" d="M236 196l-18 28M236 196l18 28" stroke-width="5" stroke-linecap="round"/>
      <ellipse class="f-peach-d" cx="236" cy="118" rx="56" ry="78"/><ellipse class="f-sky" cx="236" cy="118" rx="45" ry="67"/>
      <g opacity=".85"><rect class="f-screen" x="212" y="104" width="48" height="36" rx="16"/><rect class="f-glow" x="224" y="114" width="7" height="10" rx="3.5"/><rect class="f-glow" x="241" y="114" width="7" height="10" rx="3.5"/>
      <path class="s-glow" d="M229 129q7 6 14 0" fill="none" stroke-width="3" stroke-linecap="round"/></g>
      <path class="s-white" d="M206 76q8-18 26-24" fill="none" stroke-width="6" stroke-linecap="round" opacity=".7"/>
      ${sparkles([292, 52, 7], [178, 40, 6, 'lilac-d'])}`,
  // The Confidant: late-night talks, heart to heart.
  confidant: () => `${backdrop}
      <path class="f-lemon" d="M282 22A26 26 0 1 0 304 62A20 20 0 1 1 282 22Z"/>
      ${sparkles([250, 30, 6, 'lilac-d'], [36, 46, 6, 'sky-d'], [70, 24, 4])}
      ${person(108, 228, 0.9, { top: 'pink', hair: 'curly', look: 'right', mood: 'content' })}
      ${robot(230, 160, 0.58)}
      <path class="f-card" d="M146 50h42a20 20 0 0 1 0 40h-24l-14 12 3-12a20 20 0 0 1-7-40Z"/>${heart(167, 66, 1.05)}`,
  // The Observer: watching AI from across the water.
  observer: () => `${backdrop}
      <ellipse class="f-mint" cx="268" cy="168" rx="44" ry="12"/>${robot(268, 132, 0.34)}
      <path class="f-sky" d="M0 196q20-10 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0V230H0Z"/>
      <path class="s-white" d="M30 210q10-5 20 0M150 214q10-5 20 0M250 208q10-5 20 0" fill="none" stroke-width="3" stroke-linecap="round" opacity=".7"/>
      ${person(82, 228, 0.86, { top: 'sky', hair: 'short', look: 'right' })}
      <g transform="rotate(-10 150 112)"><rect class="f-lilac-d" x="112" y="104" width="62" height="18" rx="6"/><rect class="f-lilac-d" x="170" y="100" width="14" height="26" rx="5"/><circle class="f-glow" cx="184" cy="113" r="5"/></g>
      ${sparkles([210, 44, 7], [300, 70, 5, 'pink-d'])}`,
  // The Symbiont: grown together, hard to tell where one ends.
  symbiont: () => `${backdrop}
      ${person(96, 228, 0.9, { top: 'mint', hair: 'bun', look: 'right' })}
      ${robot(236, 160, 0.6)}
      <path class="s-mint-d" d="M128 168C150 120 120 80 166 64S210 110 222 84 250 46 270 60" fill="none" stroke-width="5" stroke-linecap="round"/>
      <g class="f-mint"><ellipse cx="146" cy="128" rx="12" ry="6" transform="rotate(-50 146 128)"/><ellipse cx="160" cy="70" rx="12" ry="6" transform="rotate(-10 160 70)"/>
      <ellipse cx="196" cy="94" rx="12" ry="6" transform="rotate(30 196 94)"/><ellipse cx="248" cy="60" rx="12" ry="6" transform="rotate(-30 248 60)"/></g>
      <circle class="f-pink" cx="186" cy="66" r="7"/><circle class="f-lemon-d" cx="186" cy="66" r="3"/><circle class="f-pink" cx="226" cy="80" r="6"/><circle class="f-lemon-d" cx="226" cy="80" r="2.6"/>
      ${sparkles([292, 40, 7], [40, 56, 6, 'pink-d'])}`,
};

export function portraitArt(typeId, label = '') {
  const draw = SCENES[typeId];
  if (!draw) return '';
  return `<svg class="portrait" viewBox="0 0 320 230" role="img" aria-label="${label.replace(/"/g, '&quot;')}">${draw()}</svg>`;
}

export const PORTRAIT_IDS = Object.keys(SCENES);

