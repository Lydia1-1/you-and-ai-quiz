// Sketch -> picture (-> video). Draw or upload, describe, choose a style and how free the AI may be.
import { h, svg, choice, api, download, slug, sleep, apiError, toast } from './ui.js';
import { bot } from '../../src/art.js';

const COLORS = ['#3b3340', '#c07e8b', '#e0956a', '#d9b545', '#6e9a82', '#6d8db0', '#8b74ad', '#8a6a55', '#ffffff'];
const SIZES = [4, 10, 22];
const STYLES = [['auto', 'AI picks'], ['storybook', 'Storybook'], ['watercolor', 'Watercolor'], ['anime', 'Anime'], ['clay', '3D clay'], ['pixel', 'Pixel art'], ['oil', 'Oil paint'], ['crayon', 'Crayon'], ['photo', 'Photo']];
const FREEDOM = [['close', 'Stay close'], ['balanced', 'Balanced'], ['free', 'Surprise me']];
const EDITS = ['Make it night', 'Add a rainbow', 'More colorful', 'Make it snow', 'Add a friend'];

function drawingPad() {
  const SIZE = 768;
  const canvas = h('canvas.pad', { width: SIZE, height: SIZE, 'aria-label': 'Drawing canvas' });
  const ctx = canvas.getContext('2d');
  const items = []; // strokes and pictures, redrawn on undo
  let color = COLORS[0], size = SIZES[1], erase = false, cur = null, changed = () => {};

  const paintStroke = (s) => {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = s.erase ? '#ffffff' : s.color;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = s.size;
    const p = s.points;
    if (p.length === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], s.size / 2, 0, Math.PI * 2); ctx.fill(); }
    else {
      ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
      ctx.stroke();
    }
    ctx.restore();
  };
  const redraw = () => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (const it of items) {
      if (it.img) {
        const r = Math.min(SIZE / it.img.width, SIZE / it.img.height);
        const w = it.img.width * r, hh = it.img.height * r;
        ctx.drawImage(it.img, (SIZE - w) / 2, (SIZE - hh) / 2, w, hh);
      } else paintStroke(it);
    }
    changed();
  };
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE];
  };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    cur = { color, size: size * (e.pointerType === 'pen' && e.pressure ? 0.6 + e.pressure : 1), erase, points: [pos(e)] };
    items.push(cur);
    paintStroke(cur);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!cur) return;
    const p = pos(e), last = cur.points[cur.points.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2) return;
    cur.points.push(p);
    // draw only the newest segment for speed; the full smooth path is drawn on redraw
    ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = cur.erase ? '#ffffff' : cur.color; ctx.lineWidth = cur.size;
    ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.restore();
  });
  const end = () => { if (cur) { cur = null; redraw(); } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  redraw();

  const swatches = COLORS.map((c) => h('button.swatch', { type: 'button', style: { '--c': c }, 'aria-label': `Color ${c}`, onclick: () => { color = c; erase = false; sync(); } }));
  const sizeBtns = SIZES.map((s, i) => h('button.size', { type: 'button', 'aria-label': ['Thin', 'Medium', 'Thick'][i], onclick: () => { size = s; sync(); } }, h('i', { style: { width: 4 + i * 5 + 'px', height: 4 + i * 5 + 'px' } })));
  const eraser = h('button.tool', { type: 'button', 'aria-label': 'Eraser', title: 'Eraser', onclick: () => { erase = !erase; sync(); } },
    svg('<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 15l8-8 6 6-5 5H8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 20h11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => {
    const f = file.files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => { items.push({ img }); redraw(); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(f);
    file.value = '';
  } });
  const tools = h('div.tools',
    h('div.swatches', swatches),
    h('div.sizes', sizeBtns, eraser),
    h('div.tool-actions',
      h('button.tool', { type: 'button', title: 'Undo', 'aria-label': 'Undo', onclick: () => { items.pop(); redraw(); } }, svg('<svg viewBox="0 0 24 24" width="20" height="20"><path d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -3)"/></svg>')),
      h('button.tool', { type: 'button', title: 'Clear', 'aria-label': 'Clear', onclick: () => { items.length = 0; redraw(); } }, svg('<svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>')),
      h('button.tool', { type: 'button', title: 'Upload a photo of a drawing', 'aria-label': 'Upload a picture', onclick: () => file.click() }, svg('<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 16V5M7 9l5-5 5 5M5 15v4h14v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>')),
      file));
  function sync() {
    swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(!erase && COLORS[i] === color)));
    sizeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(SIZES[i] === size)));
    eraser.setAttribute('aria-pressed', String(erase));
  }
  sync();
  return {
    el: h('div.pad-wrap', h('div.pad-frame', canvas), tools),
    isEmpty: () => items.length === 0,
    hasPicture: () => items.some((i) => i.img),
    toDataURL: () => (items.some((i) => i.img) ? canvas.toDataURL('image/jpeg', 0.88) : canvas.toDataURL('image/png')),
    onChange(fn) { changed = fn; },
  };
}

function thinking(text) {
  return h('div.thinking',
    svg(`<svg class="orb think" viewBox="-80 -110 160 190" aria-hidden="true"><ellipse class="f-shade bot-shadow" cx="0" cy="72" rx="40" ry="6"/><g class="float">${bot('blink')}</g></svg>`),
    h('p.thinking-text', { 'aria-live': 'polite' }, text));
}

export function sketchPanel(health) {
  const pad = drawingPad();
  const words = h('textarea.words', { rows: 3, maxlength: 400, placeholder: 'What is it, and what should it become?' });
  const style = choice(STYLES, 'auto');
  const freedom = choice(FREEDOM, 'balanced', null, 'segs');
  const wantVideo = health?.video ? choice([['image', 'Picture'], ['video', 'Picture + video']], 'image', null, 'segs') : null;
  const go = h('button.btn.primary.big', { type: 'button' }, 'Create', h('span.arrow', '→'));
  const out = h('section.results', { 'aria-live': 'polite' });
  const gallery = [];
  let busy = false;

  const form = h('section.s-card.make',
    h('div.make-grid',
      h('div.col', h('h2.step', h('b', '1'), 'Draw'), pad.el),
      h('div.col',
        h('h2.step', h('b', '2'), 'Describe'), words,
        h('h3.label', 'Style'), style,
        h('h3.label', 'Creative freedom'), freedom,
        wantVideo ? [h('h3.label', 'Make'), wantVideo] : null,
        h('div.actions.go', go))));

  async function create() {
    if (busy) return;
    if (pad.isEmpty() && !words.value.trim()) { toast('Draw something or describe it first.'); return; }
    busy = true; go.disabled = true;
    const box = thinking('Looking at your sketch…');
    out.prepend(box);
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try {
      const plan = await api('api/studio/sketch/plan', {
        sketch: pad.isEmpty() ? null : pad.toDataURL(), description: words.value, style: style.get(), freedom: freedom.get(),
      });
      box.querySelector('.thinking-text').textContent = plan.seen ? `${plan.seen} Painting it now…` : 'Painting it now…';
      const pic = await renderWithRetry(plan.planId);
      box.replaceWith(resultCard(pic));
      if (wantVideo?.get() === 'video') out.firstElementChild.querySelector('[data-act="video"]')?.click();
    } catch (e) {
      box.replaceWith(apiError(e, () => { out.firstElementChild?.remove(); create(); }));
    } finally { busy = false; go.disabled = false; }
  }
  async function renderWithRetry(planId) {
    try { return await api('api/studio/sketch/render', { planId }); }
    catch (e) { if (e.code === 'upstream') { await sleep(800); return api('api/studio/sketch/render', { planId }); } throw e; }
  }
  go.addEventListener('click', create);

  function resultCard(pic) {
    gallery.push(pic);
    const img = h('img.art', { src: pic.image, alt: pic.title, width: 1024, height: 1024 });
    const note = h('p.ai-note', pic.note || '');
    const title = h('h2.art-title', pic.title);
    const media = h('div.media', img);
    const thumbs = h('div.thumbs');
    let current = pic;
    const show = (p) => {
      current = p; img.src = p.image; note.textContent = p.note || ''; title.textContent = p.title;
      for (const t of thumbs.children) t.setAttribute('aria-pressed', String(t.dataset.id === p.imageId));
    };
    const addThumb = (p) => {
      thumbs.append(h('button.thumb', { type: 'button', 'data-id': p.imageId, onclick: () => show(p) }, h('img', { src: p.image, alt: '' })));
      thumbs.hidden = thumbs.children.length < 2;
      show(p);
    };
    const editBox = h('input.edit-input', { type: 'text', maxlength: 300, placeholder: 'Change something… (e.g. make the cat wear a hat)' });
    const editBtn = h('button.btn.ghost', { type: 'button' }, 'Change');
    const status = h('div.card-status');
    const doEdit = async (text) => {
      text = (text ?? editBox.value).trim();
      if (!text || card.classList.contains('busy')) return;
      card.classList.add('busy');
      status.replaceChildren(thinking('Changing it…'));
      try {
        const p = await api('api/studio/sketch/refine', { imageId: current.imageId, instruction: text });
        editBox.value = '';
        status.replaceChildren();
        addThumb(p);
      } catch (e) { status.replaceChildren(apiError(e, () => doEdit(text))); }
      finally { card.classList.remove('busy'); }
    };
    editBtn.addEventListener('click', () => doEdit());
    editBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') doEdit(); });

    const videoBtn = health?.video ? h('button.btn.ghost', { type: 'button', 'data-act': 'video', onclick: () => makeVideo() }, '▶ Make it move') : null;
    async function makeVideo() {
      if (card.classList.contains('busy')) return;
      card.classList.add('busy');
      const started = Date.now();
      const bar = h('div.vprog', h('b'));
      const label = h('p.thinking-text', 'Animating… 0:00');
      status.replaceChildren(h('div.thinking', svg(`<svg class="orb think" viewBox="-80 -110 160 190" aria-hidden="true"><g class="float">${bot('blink')}</g></svg>`), label, bar));
      const timer = setInterval(() => {
        const s = Math.round((Date.now() - started) / 1000);
        label.textContent = `Animating… ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        bar.firstChild.style.width = Math.min(95, (s / 200) * 100) + '%';
      }, 1000);
      try {
        const { jobId } = await api('api/studio/video', { imageId: current.imageId });
        let job;
        for (;;) {
          await sleep(5000);
          job = await api(`api/studio/video/${jobId}`);
          if (job.status === 'done' || job.status === 'failed') break;
          if (Date.now() - started > 12 * 60 * 1000) throw new Error('The video took too long. Try again later.');
        }
        if (job.status === 'failed') throw new Error(job.error || 'The video service could not make this clip.');
        const v = h('video.art', { src: job.url, autoplay: true, loop: true, muted: true, playsInline: true, controls: true });
        v.muted = true;
        status.replaceChildren(h('div.video-out', v, h('div.actions', h('button.btn.ghost', { type: 'button', onclick: () => download(job.url, `${slug(current.title)}.mp4`) }, 'Download video'))));
      } catch (e) { status.replaceChildren(apiError(e, () => makeVideo())); }
      finally { clearInterval(timer); card.classList.remove('busy'); }
    }

    const card = h('article.s-card.s-result',
      h('div.result-grid',
        h('div', media, thumbs),
        h('div.result-side',
          title, note,
          h('div.actions',
            h('button.btn.ghost', { type: 'button', onclick: () => download(current.image, `${slug(current.title)}.${current.image.startsWith('data:image/png') ? 'png' : 'jpg'}`) }, 'Download'),
            videoBtn),
          h('div.edit', editBox, editBtn),
          h('div.choice.quick', EDITS.map((t) => h('button.chip', { type: 'button', onclick: () => doEdit(t) }, t))))),
      status);
    addThumb(pic);
    return card;
  }

  return h('div.s-panel.sketch', form, out);
}

