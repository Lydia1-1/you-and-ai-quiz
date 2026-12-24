// Little cartoon illustrations shown beside each question (replacing the emoji).
// One drawing per scene: the ten core questions by id, the follow-up topics by probe id.
// Every drawing uses a 100×100 box and the shared palette classes from styles.css, so both themes work.
import { star, bot } from './art.js';

const n = (v) => Math.round(v * 10) / 10;

/** A cute face centered at (cx, cy). mood: happy | content (closed eyes) | sad | wow */
function face(cx, cy, s = 1, mood = 'happy') {
  const ex = 7 * s;
  const eyes = mood === 'content'
    ? `<path class="s-ink" d="M${n(cx - ex - 3 * s)} ${n(cy)}q${n(3 * s)} ${n(2.8 * s)} ${n(6 * s)} 0M${n(cx + ex - 3 * s)} ${n(cy)}q${n(3 * s)} ${n(2.8 * s)} ${n(6 * s)} 0" fill="none" stroke-width="${n(2.2 * s)}" stroke-linecap="round"/>`
    : `<circle class="f-ink" cx="${n(cx - ex)}" cy="${n(cy)}" r="${n(2.7 * s)}"/><circle class="f-ink" cx="${n(cx + ex)}" cy="${n(cy)}" r="${n(2.7 * s)}"/>`
      + `<circle class="f-white" cx="${n(cx - ex + 0.9 * s)}" cy="${n(cy - 0.9 * s)}" r="${n(0.9 * s)}"/><circle class="f-white" cx="${n(cx + ex + 0.9 * s)}" cy="${n(cy - 0.9 * s)}" r="${n(0.9 * s)}"/>`;
  let mouth;
  if (mood === 'wow') mouth = `<ellipse class="f-ink" cx="${n(cx)}" cy="${n(cy + 6.5 * s)}" rx="${n(2.4 * s)}" ry="${n(3 * s)}"/>`;
  else {
    const d = mood === 'sad'
      ? `M${n(cx - 3.6 * s)} ${n(cy + 8 * s)}q${n(3.6 * s)} ${n(-3.2 * s)} ${n(7.2 * s)} 0`
      : `M${n(cx - 3.6 * s)} ${n(cy + 5 * s)}q${n(3.6 * s)} ${n(3.8 * s)} ${n(7.2 * s)} 0`;
    mouth = `<path class="s-ink" d="${d}" fill="none" stroke-width="${n(2.2 * s)}" stroke-linecap="round"/>`;
  }
  const blush = `<ellipse class="f-pink-d cheek" cx="${n(cx - ex - 5 * s)}" cy="${n(cy + 4.5 * s)}" rx="${n(3.4 * s)}" ry="${n(2.1 * s)}"/><ellipse class="f-pink-d cheek" cx="${n(cx + ex + 5 * s)}" cy="${n(cy + 4.5 * s)}" rx="${n(3.4 * s)}" ry="${n(2.1 * s)}"/>`;
  return eyes + mouth + blush;
}

/** Five-pointed star path. */
function star5(cx, cy, r, inner = 0.5) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    d += `${i ? 'L' : 'M'}${n(cx + Math.cos(a) * rr)} ${n(cy + Math.sin(a) * rr)}`;
  }
  return d + 'Z';
}
const sparkles = (...pts) => pts.map(([x, y, r, c]) => `<path class="f-${c || 'lemon-d'}" d="${star(x, y, r)}"/>`).join('');
const heart = (cx, cy, s, cls = 'f-pink-d') => `<path class="${cls}" d="M${cx} ${n(cy + 7 * s)}c${n(-7 * s)} ${n(-5 * s)} ${n(-10 * s)} ${n(-8.5 * s)} ${n(-10 * s)} ${n(-12 * s)}a${n(4.7 * s)} ${n(4.7 * s)} 0 0 1 ${n(10 * s)} ${n(-2 * s)}a${n(4.7 * s)} ${n(4.7 * s)} 0 0 1 ${n(10 * s)} ${n(2 * s)}c0 ${n(3.5 * s)} ${n(-3 * s)} ${n(7 * s)} ${n(-10 * s)} ${n(12 * s)}Z"/>`;

const DRAW = {
  // ---- core questions ----
  sun: () => {
    let rays = '';
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      rays += `M${n(50 + Math.cos(a) * 31)} ${n(52 + Math.sin(a) * 31)}L${n(50 + Math.cos(a) * 41)} ${n(52 + Math.sin(a) * 41)}`;
    }
    return `<path class="s-lemon-d" d="${rays}" stroke-width="6" stroke-linecap="round"/>
      <circle class="f-lemon" cx="50" cy="52" r="25"/>
      <ellipse class="f-white sheen" cx="40" cy="40" rx="6" ry="3.5" transform="rotate(-30 40 40)"/>${face(50, 54, 1.05)}`;
  },
  sunrise: () => `<circle class="f-peach" cx="50" cy="64" r="27"/>
      <path class="s-peach-d" d="M50 22v-8M24 32l-6-6M76 32l6-6M14 56H6M86 56h8" stroke-width="5" stroke-linecap="round"/>
      ${face(50, 58, 1, 'content')}
      <path class="f-mint" d="M0 78Q30 62 54 74T100 72V100H0Z"/><path class="f-mint-d" d="M0 90Q40 78 100 88V100H0Z" opacity=".5"/>`,
  suitcase: () => `<rect class="s-peach-d" x="37" y="16" width="26" height="20" rx="7" fill="none" stroke-width="6"/>
      <rect class="f-peach" x="16" y="30" width="68" height="54" rx="13"/>
      <rect class="f-peach-d" x="29" y="30" width="5" height="54" opacity=".45"/><rect class="f-peach-d" x="66" y="30" width="5" height="54" opacity=".45"/>
      <path class="f-lemon-d" d="${star5(76, 41, 6)}"/>
      <circle class="f-screen" cx="28" cy="88" r="5"/><circle class="f-screen" cx="72" cy="88" r="5"/>${face(50, 58, 1)}`,
  mic: () => `<path class="s-pink-d" d="M18 30q-6 10 0 20M10 25q-10 15 0 30M82 30q6 10 0 20M90 25q10 15 0 30" fill="none" stroke-width="4" stroke-linecap="round"/>
      <rect class="f-sky-d" x="44" y="56" width="12" height="30" rx="6"/><rect class="f-sky" x="34" y="86" width="32" height="8" rx="4"/>
      <circle class="f-lilac" cx="50" cy="36" r="23"/><rect class="f-lilac-d" x="27" y="47" width="46" height="9" rx="4.5"/>
      <ellipse class="f-white sheen" cx="40" cy="24" rx="6" ry="3.5" transform="rotate(-30 40 24)"/>${face(50, 35, 0.95)}`,
  group: () => `<path class="f-mint-d" d="M6 90c0-16 8-26 20-26s20 10 20 26Z" opacity=".7"/><circle class="f-mint" cx="26" cy="44" r="15"/>${face(26, 44, 0.62, 'content')}
      <path class="f-sky-d" d="M54 90c0-16 8-26 20-26s20 10 20 26Z" opacity=".7"/><circle class="f-sky" cx="74" cy="44" r="15"/>${face(74, 44, 0.62)}
      <path class="f-peach-d" d="M28 100c0-17 10-26 22-26s22 9 22 26Z"/><circle class="f-peach" cx="50" cy="60" r="17"/>${face(50, 60, 0.72)}`,
  notebook: () => `<rect class="f-sky" x="20" y="16" width="54" height="70" rx="9"/>
      <path class="s-sky-d" d="M34 38h30M34 48h30M34 76h22" stroke-width="3" stroke-linecap="round" opacity=".6"/>
      <g class="f-screen"><circle cx="20" cy="28" r="4"/><circle cx="20" cy="44" r="4"/><circle cx="20" cy="60" r="4"/><circle cx="20" cy="76" r="4"/></g>
      ${face(47, 60, 0.9)}
      <g transform="rotate(35 80 50)"><rect class="f-lemon-d" x="75" y="26" width="10" height="44" rx="2"/><rect class="f-pink" x="75" y="22" width="10" height="7" rx="2"/><path class="f-peach" d="M75 70h10l-5 10Z"/></g>`,
  clapper: () => `<rect class="f-lilac" x="16" y="38" width="68" height="48" rx="9"/>
      <g transform="rotate(-12 16 34)"><rect class="f-screen" x="16" y="22" width="68" height="14" rx="4"/>
      <path class="f-white" d="M24 22h8l-6 14h-8ZM42 22h8l-6 14h-8ZM60 22h8l-6 14h-8ZM78 22h6l-6 14h-6Z" opacity=".85"/></g>
      <rect class="f-lilac-d" x="16" y="38" width="68" height="8" rx="3" opacity=".55"/>${face(50, 64, 1)}`,
  phone: () => `<rect class="f-screen" x="28" y="10" width="44" height="80" rx="12"/>
      <rect class="f-sky" x="33" y="18" width="34" height="62" rx="7"/>${face(50, 46, 0.95)}
      <circle class="f-white" cx="50" cy="85" r="2.4"/>
      <circle class="f-pink-d" cx="72" cy="14" r="8"/><path class="s-white" d="M72 10v5M72 18v0" stroke-width="2.4" stroke-linecap="round"/>
      <path class="s-mint-d" d="M40 70h20" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  books: () => `<rect class="f-pink" x="14" y="68" width="70" height="17" rx="5"/><rect class="f-white" x="76" y="71" width="6" height="11" rx="2" opacity=".7"/>
      <rect class="f-mint" x="22" y="50" width="62" height="18" rx="5"/><rect class="f-white" x="18" y="53" width="6" height="12" rx="2" opacity=".7"/>
      <rect class="f-lilac" x="16" y="32" width="64" height="18" rx="5"/><rect class="f-white" x="72" y="35" width="6" height="12" rx="2" opacity=".7"/>
      <path class="f-peach-d" d="M60 30c0-8 6-14 13-14 0 8-6 14-13 14Z"/><circle class="f-pink-d" cx="56" cy="24" r="8"/>
      ${face(50, 76, 0.7, 'content')}`,
  moon: () => `<path class="f-lemon" d="M58 14A36 36 0 1 0 88 66A28 28 0 1 1 58 14Z"/>
      <ellipse class="f-white sheen" cx="34" cy="36" rx="6" ry="3.5" transform="rotate(-40 34 36)"/>${face(40, 58, 0.95, 'content')}
      ${sparkles([76, 22, 6], [88, 40, 4, 'lilac-d'], [68, 84, 4, 'sky-d'])}`,

  // ---- follow-up topics ----
  cake: () => `<rect class="f-sky-d" x="47" y="22" width="6" height="18" rx="2"/><path class="f-lemon-d" d="M50 8c4 5 4 9 0 12-4-3-4-7 0-12Z"/>
      <rect class="f-peach" x="18" y="44" width="64" height="40" rx="10"/>
      <path class="f-pink" d="M18 54v-2a10 10 0 0 1 10-10h44a10 10 0 0 1 10 10v2c0 4-4 6-7 4s-6-2-8 1-7 3-9 0-6-4-9 0-7 3-9 0-6-3-8-1-7 3-9-1-5-4-7-1-6 2-8-2Z"/>
      <rect class="f-sky" x="12" y="84" width="76" height="7" rx="3.5"/>${face(50, 68, 0.9)}`,
  music: () => `<rect class="f-lilac-d" x="52" y="18" width="7" height="56" rx="3"/><path class="f-lilac-d" d="M59 18c10 4 20 10 18 26-4-10-10-12-18-12Z"/>
      <ellipse class="f-lilac" cx="42" cy="74" rx="18" ry="14" transform="rotate(-18 42 74)"/>${face(41, 74, 0.72)}
      <path class="f-pink-d" d="M80 60v14a5 5 0 1 1-3-4.6V60Z"/>${sparkles([22, 30, 5], [84, 20, 4, 'mint-d'])}`,
  chat: () => `<path class="f-pink" d="M14 22h50a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10H34l-12 10 2-10h-10a10 10 0 0 1-10-10V32a10 10 0 0 1 10-10Z"/>
      ${face(39, 44, 0.9)}
      <path class="f-sky" d="M60 52h26a8 8 0 0 1 8 8v14a8 8 0 0 1-8 8h-4l2 8-10-8H60a8 8 0 0 1-8-8V60a8 8 0 0 1 8-8Z"/>${heart(73, 64, 0.62)}`,
  plug: () => `<path class="s-soft" d="M50 70c0 12-14 10-22 18s4 12 14 6" fill="none" stroke-width="3.5" stroke-linecap="round"/>
      <rect class="f-screen" x="38" y="8" width="6" height="16" rx="2"/><rect class="f-screen" x="56" y="8" width="6" height="16" rx="2"/>
      <rect class="f-peach" x="26" y="20" width="48" height="48" rx="14"/><rect class="f-peach-d" x="40" y="66" width="20" height="8" rx="3"/>
      ${face(50, 42, 0.95, 'sad')}<path class="f-sky-d" d="M76 36c3 4 3 7 0 9-3-2-3-5 0-9Z"/>`,
  kid: () => `<path class="s-soft" d="M76 40Q70 62 66 80" fill="none" stroke-width="2"/><ellipse class="f-pink" cx="80" cy="26" rx="11" ry="13"/><path class="f-pink-d" d="M78 38l2 4 2-4Z"/>
      <path class="f-sky" d="M20 100c0-18 12-26 28-26s28 8 28 26Z"/>
      <circle class="f-skin" cx="20" cy="54" r="6"/><circle class="f-skin" cx="76" cy="54" r="6"/>
      <circle class="f-skin" cx="48" cy="52" r="27"/>
      <path class="f-hair" d="M22 48c0-18 12-26 26-26s26 8 26 26c-6-8-14-12-22-12-2 4-6 6-10 6 2-2 2-4 1-6-8 2-15 6-21 12Z"/>
      ${face(48, 56, 0.95)}`,
  pencil: () => `<g transform="rotate(-6 46 54)"><rect class="f-card-paper" x="16" y="18" width="56" height="70" rx="6"/>
      <path class="s-sky-d" d="M26 34h36M26 44h36M26 54h24" stroke-width="3" stroke-linecap="round" opacity=".55"/>${face(42, 70, 0.8, 'content')}</g>
      <g transform="rotate(40 72 50)"><rect class="f-lemon-d" x="66" y="18" width="12" height="50" rx="2"/><rect class="f-pink" x="66" y="12" width="12" height="9" rx="3"/><path class="f-peach" d="M66 68h12l-6 12Z"/><path class="f-screen" d="M70 76h4l-2 4Z"/></g>`,
  trophy: () => `<path class="s-lemon-d" d="M28 30c-14 0-14 22 4 22M72 30c14 0 14 22-4 22" fill="none" stroke-width="5"/>
      <path class="f-lemon" d="M26 18h48v20a24 24 0 0 1-48 0Z"/><rect class="f-peach-d" x="44" y="60" width="12" height="14" rx="3"/>
      <rect class="f-peach" x="30" y="74" width="40" height="14" rx="5"/><ellipse class="f-white sheen" cx="34" cy="28" rx="3" ry="6"/>
      ${face(50, 38, 0.9)}${sparkles([16, 14, 5], [86, 12, 5, 'pink-d'])}`,
  envelope: () => `<rect class="f-sky" x="12" y="26" width="76" height="52" rx="9"/>
      <path class="s-sky-d" d="M16 32l34 24 34-24" fill="none" stroke-width="4" stroke-linejoin="round" opacity=".7"/>
      ${heart(50, 50, 0.55)}${face(50, 66, 0.8)}`,
  gradcap: () => `<circle class="f-mint" cx="50" cy="62" r="26"/>${face(50, 66, 0.95)}
      <path class="f-screen" d="M50 18l40 14-40 14-40-14Z"/><path class="f-screen" d="M30 39v12c12 6 28 6 40 0V39l-20 7Z" opacity=".85"/>
      <path class="s-lemon-d" d="M74 32v18" stroke-width="2.5"/><circle class="f-lemon-d" cx="74" cy="53" r="4"/>`,
  chart: () => `<rect class="f-card-paper" x="14" y="16" width="72" height="70" rx="10"/>
      <rect class="f-mint" x="24" y="56" width="12" height="20" rx="3"/><rect class="f-sky" x="44" y="44" width="12" height="32" rx="3"/><rect class="f-pink" x="64" y="30" width="12" height="46" rx="3"/>
      <path class="s-soft" d="M22 78h56" stroke-width="2.5" stroke-linecap="round"/>${face(70, 44, 0.55, 'wow')}
      <circle class="f-lemon" cx="30" cy="30" r="9"/><path class="s-lemon-d" d="M27 27q3-4 6 0t-3 5v2" fill="none" stroke-width="2.4" stroke-linecap="round"/>`,
  cloud: () => `<path class="f-sky" d="M24 66a14 14 0 0 1 2-28 20 20 0 0 1 38-6 16 16 0 0 1 14 34Z"/>
      ${face(48, 50, 0.95, 'sad')}
      <path class="f-sky-d" d="M30 74c3 4 3 7 0 9-3-2-3-5 0-9ZM50 78c3 4 3 7 0 9-3-2-3-5 0-9ZM70 74c3 4 3 7 0 9-3-2-3-5 0-9Z"/>`,
  clock: () => `<circle class="f-lemon-d" cx="26" cy="24" r="10"/><circle class="f-lemon-d" cx="74" cy="24" r="10"/>
      <path class="s-soft" d="M30 84l-6 8M70 84l6 8" stroke-width="4" stroke-linecap="round"/>
      <circle class="f-pink" cx="50" cy="54" r="32"/><circle class="f-card-paper" cx="50" cy="54" r="24"/>
      ${face(50, 56, 0.9)}<path class="s-pink-d" d="M18 46a34 34 0 0 1 10-20" fill="none" stroke-width="4" stroke-linecap="round"/><path class="f-pink-d" d="M24 22l8 2-6 6Z"/>`,
  star: () => `<path class="f-lemon" d="${star5(50, 54, 38, 0.52)}" stroke-linejoin="round"/>${face(50, 58, 0.95)}
      ${sparkles([14, 18, 6, 'pink-d'], [86, 16, 5, 'mint-d'], [88, 80, 4, 'lilac-d'])}`,
  coffee: () => `<path class="s-soft" d="M38 26c-4-6 4-8 0-14M52 26c-4-6 4-8 0-14M66 26c-4-6 4-8 0-14" fill="none" stroke-width="3" stroke-linecap="round" opacity=".55"/>
      <path class="s-peach" d="M74 44c14 0 14 22-2 22" fill="none" stroke-width="6"/>
      <path class="f-peach" d="M20 34h56v28a20 20 0 0 1-20 20H40a20 20 0 0 1-20-20Z"/><ellipse class="f-peach-d" cx="48" cy="35" rx="28" ry="5"/>
      <ellipse class="f-sky" cx="48" cy="86" rx="36" ry="6"/>${face(48, 58, 0.95, 'content')}`,
  robot: () => `<g transform="translate(50 60) scale(.5)">${bot()}</g>`,
};

// Which drawing goes with which question or follow-up topic.
const BY_ID = {
  q1: 'sun', q2: 'sunrise', q3: 'suitcase', q4: 'mic', q5: 'group', q6: 'notebook', q7: 'clapper', q8: 'phone', q9: 'books', q10: 'moon',
  tool_boundary: 'cake', core_override: 'music', emotional_bond: 'chat', creative_loss: 'plug', stance_metaphor: 'kid',
  keeping_distance: 'pencil', authorship: 'trophy', strict_orders: 'envelope', judgment_clash: 'gradcap', trust_check: 'chart',
  blame: 'cloud', daily_trace: 'clock', memorable_moment: 'star', future_morning: 'coffee',
};
// The AI picks its own emoji for follow-ups; when it matches one of ours, use that drawing.
const BY_EMOJI = {
  '☀': 'sun', '🌞': 'sun', '🌅': 'sunrise', '🌄': 'sunrise', '🧳': 'suitcase', '✈': 'suitcase', '🎤': 'mic', '🎙': 'mic', '👥': 'group', '👫': 'group',
  '📝': 'notebook', '📓': 'notebook', '📖': 'notebook', '🎬': 'clapper', '🎥': 'clapper', '📱': 'phone', '📲': 'phone', '📚': 'books', '📘': 'books',
  '🌙': 'moon', '🌛': 'moon', '😴': 'moon', '🎂': 'cake', '🍰': 'cake', '🎵': 'music', '🎶': 'music', '🎧': 'music', '💬': 'chat', '🗨': 'chat',
  '🔌': 'plug', '🔋': 'plug', '🧒': 'kid', '👧': 'kid', '👦': 'kid', '✍': 'pencil', '✏': 'pencil', '🏆': 'trophy', '🥇': 'trophy', '✉': 'envelope',
  '📧': 'envelope', '💌': 'envelope', '🎓': 'gradcap', '🏫': 'gradcap', '📊': 'chart', '📈': 'chart', '📉': 'chart', '🌧': 'cloud', '⛈': 'cloud',
  '⏰': 'clock', '⏪': 'clock', '🕰': 'clock', '✨': 'star', '⭐': 'star', '🌟': 'star', '☕': 'coffee', '🍵': 'coffee', '🤖': 'robot',
};

// Badge color behind each drawing, picked so the drawing stands out.
const BG = {
  sun: 'sky', sunrise: 'lilac', suitcase: 'mint', mic: 'lemon', group: 'lemon', notebook: 'pink', clapper: 'mint', phone: 'peach',
  books: 'sky', moon: 'lilac', cake: 'mint', music: 'lemon', chat: 'lemon', plug: 'sky', kid: 'mint', pencil: 'lilac',
  trophy: 'sky', envelope: 'pink', gradcap: 'peach', chart: 'lilac', cloud: 'lemon', clock: 'mint', star: 'lilac', coffee: 'mint', robot: 'peach',
};
export const sceneHue = (key) => BG[key] || 'pink';

/** Picks the drawing for a core question (by id) or a follow-up (by its emoji, then its topic). */
export function sceneFor({ id, probeId, emoji } = {}) {
  const e = String(emoji || '').replace(/️/g, '');
  const key = BY_ID[id] || BY_EMOJI[[...e][0]] || BY_ID[probeId] || 'robot';
  return DRAW[key] ? key : 'robot';
}

/** Returns the SVG markup of one scene drawing. */
export function sceneArt(key) {
  const draw = DRAW[key] || DRAW.robot;
  return `<svg class="scene" viewBox="0 0 100 100" aria-hidden="true">${draw()}</svg>`;
}

export const SCENE_KEYS = Object.keys(DRAW);

