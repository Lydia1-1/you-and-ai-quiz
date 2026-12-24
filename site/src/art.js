// Hand-drawn SVG artwork: the cover scene and the little AI character used while it "thinks".
// Colors come from CSS classes (see styles.css), so both themes work.

export const star = (cx, cy, r) =>
  `M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z`;

/** The AI character, drawn around (0,0): head about 116 wide, antenna on top. */
export function bot(extra = '') {
  return `<g class="bot ${extra}">
    <line class="s-soft" x1="0" y1="-54" x2="0" y2="-78" stroke-width="4" stroke-linecap="round"/>
    <circle class="f-lemon glow" cx="0" cy="-86" r="15"/>
    <circle class="f-lemon" cx="0" cy="-86" r="8"/>
    <circle class="f-peach" cx="-61" cy="2" r="12"/>
    <circle class="f-peach" cx="61" cy="2" r="12"/>
    <rect class="f-lilac" x="-58" y="-55" width="116" height="110" rx="46"/>
    <ellipse class="f-white sheen" cx="-30" cy="-38" rx="13" ry="6" transform="rotate(-28 -30 -38)"/>
    <rect class="f-screen" x="-40" y="-33" width="80" height="62" rx="28"/>
    <g class="eyes"><rect class="f-glow" x="-21" y="-13" width="11" height="16" rx="5.5"/><rect class="f-glow" x="10" y="-13" width="11" height="16" rx="5.5"/></g>
    <path class="s-glow mouth" d="M-12 12q12 10 24 0" fill="none" stroke-width="4" stroke-linecap="round"/>
    <circle class="f-pink cheek" cx="-45" cy="31" r="6"/>
    <circle class="f-pink cheek" cx="45" cy="31" r="6"/>
  </g>`;
}

export function coverArt() {
  return `<svg class="cover-art" viewBox="0 0 480 340" role="img" aria-label="A person and a friendly AI talking to each other">
  <g class="drift">
    <circle class="f-pink" cx="240" cy="196" r="132"/>
    <circle class="f-lilac" cx="112" cy="104" r="58"/>
    <circle class="f-mint" cx="392" cy="114" r="46"/>
    <circle class="f-lemon" cx="410" cy="268" r="30"/>
    <circle class="f-sky" cx="66" cy="252" r="26"/>
    <circle class="f-peach" cx="300" cy="34" r="9"/>
    <circle class="f-mint" cx="176" cy="34" r="6"/>
    <circle class="f-sky" cx="446" cy="196" r="7"/>
  </g>
  <ellipse class="f-shade" cx="240" cy="322" rx="176" ry="12"/>

  <g class="person">
    <path class="f-sky" d="M103 324C103 272 132 248 165 248C198 248 227 272 227 324Z"/>
    <path class="f-white" d="M150 250l15 16 15-16Z" opacity=".75"/>
    <rect class="f-skin" x="155" y="226" width="20" height="28" rx="9"/>
    <g class="head">
      <circle class="f-skin" cx="165" cy="198" r="40"/>
      <path class="f-hair" d="M123 210C116 166 142 152 167 152C194 152 214 168 209 210L206 220C204 196 196 186 184 180C172 188 150 192 133 194L131 226C127 222 124 216 123 210Z"/>
      <circle class="f-face" cx="172" cy="206" r="3.6"/>
      <circle class="f-face" cx="193" cy="206" r="3.6"/>
      <ellipse class="f-pink-d cheek" cx="163" cy="219" rx="7" ry="4"/>
      <ellipse class="f-pink-d cheek" cx="200" cy="219" rx="5.5" ry="4"/>
      <path class="s-face" d="M177 220q6 6 12 0" fill="none" stroke-width="3" stroke-linecap="round"/>
    </g>
  </g>

  <ellipse class="f-shade bot-shadow" cx="330" cy="304" rx="44" ry="7"/>
  <g transform="translate(330 202)"><g class="float">${bot('blink')}</g></g>

  <g class="bubble b-you">
    <path class="f-card" d="M218 88h40a22 22 0 0 1 0 44h-30l-16 12 4-13a22 22 0 0 1 2-43Z"/>
    <path class="f-pink-d beat" d="M238 121c-10-7-14-12-14-17a6.5 6.5 0 0 1 14-3a6.5 6.5 0 0 1 14 3c0 5-4 10-14 17Z"/>
  </g>
  <g class="bubble b-ai">
    <path class="f-card" d="M262 36h46a20 20 0 0 1 3 39.8l9 14-17-14h-41a20 20 0 0 1 0-40Z"/>
    <g class="typing"><circle class="f-lilac-d" cx="268" cy="56" r="4.5"/><circle class="f-lilac-d" cx="285" cy="56" r="4.5"/><circle class="f-lilac-d" cx="302" cy="56" r="4.5"/></g>
  </g>

  <path class="f-lemon-d twinkle t1" d="${star(96, 58, 11)}"/>
  <path class="f-peach-d twinkle t2" d="${star(424, 52, 9)}"/>
  <path class="f-mint-d twinkle t3" d="${star(250, 214, 9)}"/>
  <path class="f-sky-d twinkle t4" d="${star(40, 168, 7)}"/>
  <path class="f-pink-d twinkle t5" d="${star(452, 150, 6)}"/>
</svg>`;
}

/** The AI character alone. mood: 'think' (looks around, dots orbit) | 'happy' | 'sad'. */
export function orbArt(mood = 'think') {
  const orbit = mood === 'think'
    ? `<g class="orbit"><circle class="f-pink-d" cx="0" cy="-104" r="7"/><circle class="f-mint-d" cx="90" cy="52" r="6"/><circle class="f-sky-d" cx="-90" cy="52" r="5"/></g>`
    : '';
  return `<svg class="orb ${mood}" viewBox="-115 -120 230 230" aria-hidden="true">
    <circle class="f-hue halo" cx="0" cy="-6" r="96"/>
    ${orbit}
    <ellipse class="f-shade bot-shadow" cx="0" cy="98" rx="40" ry="6"/>
    <g class="float">${bot('blink')}</g>
  </svg>`;
}

/** A small sparkle used next to questions the AI wrote. */
export function sparkle() {
  return `<svg class="spark" viewBox="-12 -12 24 24" aria-hidden="true"><path class="f-lemon-d" d="${star(0, 0, 11)}"/></svg>`;
}

/** Check mark drawn inside a selected option. */
export const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

