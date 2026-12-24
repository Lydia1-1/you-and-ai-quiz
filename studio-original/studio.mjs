// Optional AI creative studio: the /studio page and its /api/studio/* endpoints.
// server.mjs loads this file ONLY when STUDIO=on, so the questionnaire never depends on it.
//
//   Sketch -> picture   a vision model looks at the sketch and writes an image prompt, then FLUX draws it
//                       with the sketch as a reference; pictures can be changed by text and turned into a short video.
//   Idea -> music       a text model writes a short arrangement (melody, chords, drums) from the notes the person
//                       played, hummed or typed; the browser plays it with sampled instruments. Changes go back to the model.
//
// Needs SILICONFLOW_API_KEY (the same key the questionnaire uses). Settings: see studio/README.md.
import { readFile, writeFile, mkdir, readdir, stat, unlink } from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { normalizePiece, INSTRUMENTS, STYLES, MOODS, serializeMelody, parseMelody } from './src/music/score.js';

const on = (v, d) => (v == null || v === '' ? d : /^(1|on|true|yes)$/i.test(String(v)));
const list = (v, d) => (v ? String(v) : d).split(',').map((x) => x.trim()).filter(Boolean);
const id = (p) => p + randomBytes(9).toString('base64url');
const cut = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

const SYSTEM = 'You work in an English-language creative studio for students. Every word you output must be in English, even when the student writes in another language: translate what they say. Output only the JSON object you are asked for.';

const FREEDOM_ART = {
  close: 'Stay close: keep the student\'s layout, shapes, proportions and subjects where they drew them. Only turn the lines into a finished artwork in the chosen style. Do not add new main subjects.',
  balanced: 'Balanced: keep their main subjects and rough layout. You may add a background, small details, light and atmosphere that fit their idea.',
  free: 'Surprise me: treat the sketch as inspiration. You may reinterpret the scene, change the viewpoint or setting, and add one surprising, delightful idea of your own, as long as their main subject and idea are still recognisable.',
};
const ART_STYLES = {
  auto: 'your choice: pick the style that suits their idea best',
  storybook: 'soft storybook illustration, gentle pastel colors', watercolor: 'loose watercolor painting on textured paper',
  anime: 'bright anime illustration, clean line art and cel shading', clay: 'cute 3D clay render, soft studio light',
  pixel: 'detailed pixel art', oil: 'impressionist oil painting with visible brush strokes', photo: 'realistic photograph, natural light',
  crayon: 'child-like crayon and colored pencil drawing',
};
const FREEDOM_MUSIC = {
  close: 'Stay close: the melody must begin with their idea exactly (same notes and rhythm) and keep returning to it. Mostly add harmony, bass, drums and a short continuation.',
  balanced: 'Balanced: begin with their idea as the hook, then develop it (repeat, vary, answer it). You may adjust a note or rhythm where it helps the music.',
  free: 'Surprise me: use their idea as inspiration. You may change its rhythm, key or feel and add a contrasting section, but a listener should still hear where it came from.',
};

const MUSIC_RULES = (bars) => `Rules:
- 4/4 time, exactly ${bars} bars.
- "melody": bars separated by " | ". Tokens are NOTE:BEATS, for example E5:0.5, F#4:1, Bb4:1.5; rests are R:1. The beats in every bar add up to exactly 4. Use durations 0.25, 0.5, 0.75, 1, 1.5, 2, 3 or 4. Keep the melody between C4 and C6.
- "chords": an array with one string per bar; each string holds one chord, or two chords separated by a space (for example "Am7" or "F G"). Use symbols like C, Am, F#m7, Bbmaj7, G7, Dsus4, E/G#.
- "drums": one bar of 16 steps for each of kick, snare, hat and clap, written with x for a hit and . for silence. "fill": the same shape, used on every 4th bar, or null. If the style should have no drums, use only dots.
- "accomp": one of block, arp, strum, pad, none. "bass": one of root, pulse, walk, octave, none.
- "instruments": melody, chords and bass, each one of ${INSTRUMENTS.join(', ')}.
- Make the melody memorable and singable: repeat and vary a short motif, leave small breaths, and end on a stable note of the key.`;
const MUSIC_SHAPE = '{"title": "short title", "bpm": 96, "key": "e.g. A minor", "melody": "...", "chords": ["..."], "accomp": "...", "bass": "...", "drums": {"kick": "................", "snare": "................", "hat": "................", "clap": "................"}, "fill": null, "instruments": {"melody": "...", "chords": "...", "bass": "..."}, "note": "..."}';

export async function createStudio({ baseDir, env = process.env } = {}) {
  const key = env.SILICONFLOW_API_KEY || '';
  const base = (env.SILICONFLOW_BASE_URL || 'https://api.siliconflow.com/v1').replace(/\/+$/, '');
  const cfg = {
    vision: list(env.STUDIO_VISION_MODEL, 'deepseek-ai/DeepSeek-V4-Flash-Vision-Exp,Qwen/Qwen3-VL-32B-Instruct'),
    text: list(env.STUDIO_TEXT_MODEL, 'deepseek-ai/DeepSeek-V4.1-Flash,deepseek-ai/DeepSeek-V3.2'),
    // pictures that must follow the sketch (and edits) use an image-editing model; "Surprise me" and text-only use text-to-image
    edit: list(env.STUDIO_EDIT_MODEL, 'black-forest-labs/FLUX.1-Kontext-pro,black-forest-labs/FLUX.1-Kontext-max'),
    image: list(env.STUDIO_IMAGE_MODEL, 'black-forest-labs/FLUX.2-pro,black-forest-labs/FLUX.1-dev'),
    video: env.STUDIO_VIDEO_MODEL || 'Wan-AI/Wan2.2-I2V-A14B',
    videoOn: on(env.STUDIO_VIDEO, true),
    rate: Number(env.STUDIO_RATE_LIMIT) || 60,
    dailyImages: Number(env.STUDIO_DAILY_IMAGES) || 200,
    dailyVideos: Number(env.STUDIO_DAILY_VIDEOS) || 15,
  };
  const pagePath = path.join(baseDir, 'studio/dist/studio.html');
  const samplesDir = path.join(baseDir, 'studio/samples');
  const mediaDir = path.join(os.tmpdir(), 'you-and-ai-studio');
  await mkdir(mediaDir, { recursive: true });
  let page = null, pageTime = 0;

  // ---------- memory stores (cleared after 2 hours) ----------
  const plans = new Map(); // planId -> { sketch, plan, created }
  const images = new Map(); // imageId -> { buf, mime, plan, created }
  const videos = new Map(); // jobId -> { requestId, status, file, error, created, checked }
  const TTL = 2 * 60 * 60 * 1000;
  const sweep = async () => {
    const now = Date.now();
    for (const m of [plans, images, videos]) for (const [k, v] of m) if (now - v.created > TTL) m.delete(k);
    while (images.size > 300) images.delete(images.keys().next().value);
    try {
      for (const f of await readdir(mediaDir)) {
        const p = path.join(mediaDir, f);
        if (now - (await stat(p)).mtimeMs > 6 * TTL) await unlink(p).catch(() => {});
      }
    } catch { /* ignore */ }
  };
  setInterval(sweep, 10 * 60 * 1000).unref();

  // ---------- limits ----------
  const hits = new Map();
  const allowed = (ip, cost = 1) => {
    const now = Date.now();
    const l = (hits.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
    if (l.length + cost > cfg.rate) { hits.set(ip, l); return false; }
    for (let i = 0; i < cost; i++) l.push(now);
    hits.set(ip, l);
    return true;
  };
  const daily = { day: '', images: 0, videos: 0 };
  const budget = (kind) => {
    const today = new Date().toISOString().slice(0, 10);
    if (daily.day !== today) Object.assign(daily, { day: today, images: 0, videos: 0 });
    const cap = kind === 'videos' ? cfg.dailyVideos : cfg.dailyImages;
    if (daily[kind] >= cap) return false;
    daily[kind]++;
    return true;
  };

  // ---------- SiliconFlow ----------
  const H = () => ({ authorization: `Bearer ${key}`, 'content-type': 'application/json' });
  const fail = (msg, code = 'upstream') => Object.assign(new Error(msg), { code });
  async function post(pathname, body, ms) {
    const res = await fetch(base + pathname, { method: 'POST', headers: H(), body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.message || data?.error?.message || res.statusText;
      throw Object.assign(fail(`HTTP ${res.status}: ${msg}`, res.status === 401 || res.status === 403 ? 'auth' : res.status === 429 ? 'rate_limited' : 'upstream'), { status: res.status });
    }
    return data;
  }
  const quirks = new Map(); // model -> { noThinking, noJson }
  async function chat(models, content, { json = true, temperature = 0.7, maxTokens = 3000 } = {}) {
    let last;
    for (const model of models) {
      const qk = quirks.get(model) || {};
      for (let attempt = 0; attempt < 3; attempt++) {
        const body = { model, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content }], max_tokens: maxTokens, temperature, stream: false };
        if (!qk.noThinking) body.enable_thinking = false;
        if (json && !qk.noJson) body.response_format = { type: 'json_object' };
        try {
          const d = await post('/chat/completions', body, 60000);
          const text = (d?.choices?.[0]?.message?.content || '').trim();
          if (!text) throw fail('empty reply', 'empty');
          return { text, model };
        } catch (e) {
          last = e;
          const m = String(e.message);
          if (e.status === 400 && /enable_thinking/i.test(m) && !qk.noThinking) { qk.noThinking = true; quirks.set(model, qk); continue; }
          if (e.status === 400 && /json/i.test(m) && !qk.noJson) { qk.noJson = true; quirks.set(model, qk); continue; }
          break; // try the next model
        }
      }
      if (last?.code === 'auth') break;
    }
    throw last || fail('no model');
  }
  const parseJson = (text) => {
    const s = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b < a) throw fail('reply was not JSON', 'parse');
    return JSON.parse(s.slice(a, b + 1));
  };
  // Each model family names its reference-image field differently (SiliconFlow API reference, 2026-11).
  function imageBody(model, prompt, ref) {
    const body = { model, prompt };
    if (/Kontext-(pro|max)/i.test(model)) body.input_image = ref;
    else if (/Kontext-dev|Image-Edit/i.test(model)) { body.image = ref; if (/Image-Edit/i.test(model)) body.image_size = '1024x1024'; }
    if (/FLUX\.1-dev|FLUX\.1-schnell|Qwen-Image$/i.test(model)) body.image_size = '1024x1024';
    if (/FLUX\.1-dev/i.test(model)) body.num_inference_steps = 28;
    body.seed = Math.floor(Math.random() * 2 ** 31);
    return body;
  }
  async function draw(prompt, refDataUrl) {
    let last;
    for (const model of refDataUrl ? cfg.edit : cfg.image) {
      try {
        const d = await post('/images/generations', imageBody(model, prompt, refDataUrl), 90000);
        const url = d?.images?.[0]?.url || d?.data?.[0]?.url;
        if (!url) throw fail('no image in reply');
        const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
        if (!r.ok) throw fail('could not download the picture');
        const buf = Buffer.from(await r.arrayBuffer());
        const mime = buf[0] === 0x89 ? 'image/png' : 'image/jpeg';
        return { buf, mime, model };
      } catch (e) { last = e; if (e.code === 'auth') break; }
    }
    throw last;
  }
  const dataUrl = (buf, mime) => `data:${mime};base64,${buf.toString('base64')}`;
  const IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

  // ---------- tasks ----------
  async function planSketch(body) {
    const sketch = typeof body.sketch === 'string' && IMG_RE.test(body.sketch) && body.sketch.length < 3_000_000 ? body.sketch : null;
    const words = cut(body.description, 400).trim();
    if (!sketch && !words) throw fail('Draw something or describe it first.', 'bad_request');
    const freedom = FREEDOM_ART[body.freedom] ? body.freedom : 'balanced';
    const style = ART_STYLES[body.style] ? body.style : 'auto';
    const followSketch = !!sketch && freedom !== 'free'; // the picture model sees the sketch only when it must follow it
    const ask = `You are the art partner in a student's creative studio.${sketch ? ' Look at the student\'s sketch (the image).' : ' The student did not draw anything, so work from their words alone.'}
Student's words: ${words ? JSON.stringify(words) : '(none: work from the sketch)'}
Style: ${ART_STYLES[style]}
Creative freedom: ${FREEDOM_ART[freedom]}

Reply with JSON only:
{"seen": "one short sentence on what you see in the sketch${sketch ? '' : ' (say what you imagine from their words)'}",
 "title": "a short artwork title",
 "prompt": ${followSketch
    ? '"an English instruction of 50-100 words for an image-editing model that receives the sketch. Start with: Turn this sketch into. Say what to keep from the sketch (following the creative freedom), name the subjects, then the style, palette and light. End with: no text, no letters, no watermark"'
    : `"an English prompt of 60-110 words for a text-to-image model that will NOT see the sketch: ${sketch ? 'describe your reinterpretation of their sketch and idea, ' : ''}the subjects and composition, the style, palette and light. End with: no text, no letters, no watermark"`},
 "note": "one or two warm sentences to the student about what you kept from their idea and the creative choice you made",
 "motion": "one sentence describing gentle subject and camera motion if this picture were animated into a 5-second clip"}`;
    const content = sketch ? [{ type: 'image_url', image_url: { url: sketch } }, { type: 'text', text: ask }] : ask;
    const { text, model } = await chat(sketch ? cfg.vision : cfg.text, content, { temperature: freedom === 'free' ? 0.9 : 0.6, maxTokens: 1500 });
    const p = parseJson(text);
    const plan = {
      seen: cut(p.seen, 300), title: cut(p.title, 80) || 'Untitled', note: cut(p.note, 500), motion: cut(p.motion, 400),
      prompt: cut(p.prompt, 1500) || words, freedom, style,
    };
    if (!plan.prompt) throw fail('the plan had no prompt', 'parse');
    const planId = id('p_');
    plans.set(planId, { sketch: followSketch ? sketch : null, plan, created: Date.now() });
    return { planId, seen: plan.seen, title: plan.title, note: plan.note, model };
  }

  async function renderPlan(body) {
    const entry = plans.get(String(body.planId || ''));
    if (!entry) throw fail('This sketch expired. Press Create again.', 'expired');
    const { buf, mime, model } = await draw(entry.plan.prompt, entry.sketch);
    const imageId = id('i_');
    images.set(imageId, { buf, mime, plan: entry.plan, created: Date.now() });
    return { imageId, image: dataUrl(buf, mime), title: entry.plan.title, note: entry.plan.note, model };
  }

  async function refineImage(body) {
    const src = images.get(String(body.imageId || ''));
    if (!src) throw fail('This picture expired. Create it again.', 'expired');
    const ask = cut(body.instruction, 300).trim();
    if (!ask) throw fail('Say what to change.', 'bad_request');
    const { text } = await chat(cfg.text, `A student wants to change an AI-made picture titled ${JSON.stringify(src.plan.title)}. Their request: ${JSON.stringify(ask)}
Rewrite it as one clear English instruction for an image-editing model that receives the current picture. Keep everything they did not mention the same.
Reply with JSON only: {"edit": "the instruction, ending with: keep the same art style and composition otherwise, no text, no letters", "note": "one short warm sentence to the student about the change"}`, { temperature: 0.3, maxTokens: 600 });
    const p = parseJson(text);
    const { buf, mime, model } = await draw(cut(p.edit, 1000) || ask, dataUrl(src.buf, src.mime));
    const imageId = id('i_');
    images.set(imageId, { buf, mime, plan: { ...src.plan, note: cut(p.note, 300) }, created: Date.now() });
    return { imageId, image: dataUrl(buf, mime), title: src.plan.title, note: cut(p.note, 300), model };
  }

  async function startVideo(body) {
    const src = images.get(String(body.imageId || ''));
    if (!src) throw fail('This picture expired. Create it again.', 'expired');
    const wish = cut(body.motion, 300).trim();
    const prompt = `${wish || src.plan.motion || 'Gentle, lively motion of the main subject, soft slow camera push-in.'} Keep the exact art style, colors and characters of the picture. Smooth, gentle animation, no text.`;
    const d = await post('/video/submit', { model: cfg.video, prompt, image_size: '960x960', image: dataUrl(src.buf, src.mime) }, 60000);
    if (!d?.requestId) throw fail('the video service did not accept the job');
    const jobId = id('v_');
    videos.set(jobId, { requestId: d.requestId, status: 'queued', created: Date.now(), checked: 0 });
    return { jobId };
  }

  async function videoStatus(jobId) {
    const job = videos.get(jobId);
    if (!job) throw fail('Unknown video.', 'expired');
    if (job.status === 'done' || job.status === 'failed') return job;
    if (Date.now() - job.checked < 4000) return job;
    job.checked = Date.now();
    const d = await post('/video/status', { requestId: job.requestId }, 30000);
    if (d.status === 'Succeed') {
      const url = d?.results?.videos?.[0]?.url;
      const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw fail('could not download the video');
      job.file = jobId + '.mp4';
      await writeFile(path.join(mediaDir, job.file), Buffer.from(await r.arrayBuffer()));
      job.status = 'done';
      console.log(`studio video ${jobId} done in ${Math.round((Date.now() - job.created) / 1000)} s`);
    } else if (d.status === 'Failed') {
      job.status = 'failed';
      job.error = cut(d.reason, 200) || 'The video service could not make this clip.';
    } else {
      job.status = d.status === 'InProgress' ? 'working' : 'queued';
    }
    return job;
  }

  function ideaText(idea) {
    const ev = parseMelody(cut(idea?.melody, 2000), 16).events;
    return ev.length ? serializeMelody(ev) : '';
  }
  function drumsText(d) {
    if (!d || typeof d !== 'object') return '';
    const rows = ['kick', 'snare', 'hat', 'clap'].map((k) => [k, cut(d[k], 16)]).filter(([, s]) => /^[x.]{16}$/.test(s) && s.includes('x'));
    return rows.map(([k, s]) => `${k} ${s}`).join(', ');
  }
  async function music(body) {
    const prefs = body.prefs || {};
    const freedom = FREEDOM_MUSIC[prefs.freedom] ? prefs.freedom : 'balanced';
    const lead = INSTRUMENTS.includes(prefs.instrument) ? prefs.instrument : 'piano';
    const style = STYLES.includes(prefs.style) ? prefs.style : 'your choice';
    const mood = MOODS.includes(prefs.mood) ? prefs.mood : 'your choice';
    const bars = [4, 8, 12, 16].includes(Number(prefs.bars)) ? Number(prefs.bars) : 8;
    const bpm = Math.min(180, Math.max(50, Math.round(Number(prefs.bpm) || 0))) || null;
    const wish = cut(prefs.wish, 300).trim();
    let prompt;
    let wantBars = bars;
    if (body.action === 'revise') {
      const cur = normalizePiece(body.current || {}, {});
      const fb = cut(body.feedback, 300).trim();
      if (!fb) throw fail('Say what to change.', 'bad_request');
      wantBars = cur.bars;
      const { problems, ...shown } = cur;
      prompt = `You are a friendly composer in a student's music studio. This is the current piece (JSON):
${JSON.stringify(shown)}

The student asks: ${JSON.stringify(fb)}
Change the piece to do what they ask. Keep everything they did not ask to change, especially the main melodic motif. If they ask for a longer or shorter piece you may change the number of bars (between 4 and 32); otherwise keep ${cur.bars} bars.

${MUSIC_RULES(cur.bars + ' (unless they asked for another length)')}

Reply with JSON only, in this shape: ${MUSIC_SHAPE}
"note" is one or two warm sentences to the student saying what you changed.`;
    } else {
      const mel = ideaText(body.idea);
      const drums = drumsText(body.idea?.drums);
      prompt = `You are a friendly composer in a student's music studio. Turn the student's idea into a short, catchy piece.

Student's idea:
- Melody (NOTE:BEATS, R = rest): ${mel || 'none given; write an original melody'}
- Their drum groove (16 steps per bar): ${drums || 'none given'}
- The instrument they chose: ${lead}

Preferences:
- Style: ${style}
- Mood: ${mood}
- Tempo: ${bpm ? `about ${bpm} BPM` : 'your choice'}
- Length: ${bars} bars
- Extra wishes: ${wish ? JSON.stringify(wish) : 'none'}
- Creative freedom: ${FREEDOM_MUSIC[freedom]}
${drums ? '- Keep their drum groove as the main beat (you may add a fill).\n' : ''}- Use ${lead} for the melody${freedom === 'free' ? ' unless another instrument clearly suits the piece better' : ''}.

${MUSIC_RULES(bars)}

Reply with JSON only, in this shape: ${MUSIC_SHAPE}
"note" is one or two warm sentences to the student: what you kept from their idea and the creative choice you made.`;
    }
    let lastErr;
    let msg = prompt;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { text, model } = await chat(cfg.text, msg, { temperature: freedom === 'free' ? 0.95 : 0.75, maxTokens: 4000 });
      try {
        const piece = normalizePiece(parseJson(text), { bpm: bpm || 96, melody: lead });
        if (piece.problems.length > 3 && attempt === 0) throw fail(piece.problems.join('; '), 'parse');
        if (body.action !== 'revise' && Math.abs(piece.bars - wantBars) > 0 && piece.bars < wantBars) piece.problems.push(`asked for ${wantBars} bars`);
        return { piece, model };
      } catch (e) {
        lastErr = e;
        msg = `${prompt}\n\nYour previous reply could not be used (${String(e.message).slice(0, 300)}). Follow the rules exactly and reply with the JSON object only.`;
      }
    }
    throw Object.assign(lastErr, { code: 'parse' });
  }

  // ---------- http ----------
  function send(res, status, data, headers = {}) {
    const isBuf = Buffer.isBuffer(data);
    res.writeHead(status, {
      'content-type': isBuf || typeof data === 'string' ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'permissions-policy': 'microphone=(self)',
      ...headers,
    });
    res.end(isBuf || typeof data === 'string' ? data : JSON.stringify(data));
  }
  function readJson(req, limit) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(Object.assign(new Error('bad json'), { status: 400 })); } });
      req.on('error', reject);
    });
  }
  const friendly = (e) => ({
    auth: 'The server’s AI key was rejected.', rate_limited: 'The AI service is busy. Try again in a minute.',
    parse: 'The AI’s answer could not be used.', empty: 'The AI returned nothing.',
  })[e.code] || (e.code === 'bad_request' || e.code === 'expired' ? e.message : 'The AI service returned an error.');

  async function serveFile(req, res, file, type, cache) {
    const st = await stat(file);
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range) {
      const start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      if (start >= st.size || start > end) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { 'content-type': type, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${st.size}`, 'accept-ranges': 'bytes', 'cache-control': cache });
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'accept-ranges': 'bytes', 'cache-control': cache, 'x-content-type-options': 'nosniff' });
    createReadStream(file).pipe(res);
  }

  const routes = {
    'POST /api/studio/sketch/plan': { cost: 1, limit: 3_200_000, run: planSketch },
    'POST /api/studio/sketch/render': { cost: 1, image: true, run: renderPlan },
    'POST /api/studio/sketch/refine': { cost: 2, image: true, run: refineImage },
    'POST /api/studio/video': { cost: 3, video: true, run: startVideo },
    'POST /api/studio/music': { cost: 1, limit: 64 * 1024, run: music },
  };

  async function handle(req, res, url, { ip = '?' } = {}) {
    const p = url.pathname;
    if (p !== '/studio' && !p.startsWith('/studio/') && !p.startsWith('/api/studio/')) return false;
    if (req.method === 'GET' && p === '/studio/') { res.writeHead(301, { location: '/studio' }); res.end(); return true; }
    if (req.method === 'GET' && p === '/studio') {
      if (existsSync(pagePath)) { const m = (await stat(pagePath)).mtimeMs; if (!page || m !== pageTime) { page = await readFile(pagePath); pageTime = m; } }
      if (!page) send(res, 503, 'The studio page is not built yet. Run: npm run build:studio');
      else send(res, 200, page, { 'cache-control': 'no-cache' });
      return true;
    }
    let m;
    if (req.method === 'GET' && (m = /^\/studio\/samples\/([a-z]+)\/([A-G]b?\d)\.mp3$/.exec(p))) {
      const file = path.join(samplesDir, m[1], m[2] + '.mp3');
      if (!existsSync(file)) { send(res, 404, { code: 'not_found' }); return true; }
      await serveFile(req, res, file, 'audio/mpeg', 'public, max-age=604800');
      return true;
    }
    if (req.method === 'GET' && (m = /^\/api\/studio\/media\/(v_[A-Za-z0-9_-]+\.mp4)$/.exec(p))) {
      const file = path.join(mediaDir, m[1]);
      if (!existsSync(file)) { send(res, 404, { code: 'not_found', error: 'This video expired.' }); return true; }
      await serveFile(req, res, file, 'video/mp4', 'private, max-age=3600');
      return true;
    }
    if (req.method === 'GET' && p === '/api/studio/health') {
      send(res, 200, key ? { ok: true, sketch: true, video: cfg.videoOn, music: true } : { ok: false });
      return true;
    }
    if (req.method === 'GET' && (m = /^\/api\/studio\/video\/(v_[A-Za-z0-9_-]+)$/.exec(p))) {
      try {
        const job = await videoStatus(m[1]);
        send(res, 200, { status: job.status, url: job.file ? `api/studio/media/${job.file}` : undefined, error: job.error });
      } catch (e) {
        send(res, e.code === 'expired' ? 404 : 502, { code: e.code || 'upstream', error: friendly(e) });
      }
      return true;
    }
    const route = routes[`${req.method} ${p}`];
    if (!route) { send(res, 404, { code: 'not_found', error: 'Not found' }); return true; }
    if (!key) { send(res, 503, { code: 'no_key', error: 'AI is not configured on this server.' }); return true; }
    if (route.video && !cfg.videoOn) { send(res, 403, { code: 'video_off', error: 'Video is turned off on this server.' }); return true; }
    if (!allowed(ip, route.cost)) { send(res, 429, { code: 'rate_limited', error: 'Too many requests. Try again in a few minutes.' }); return true; }
    let body;
    try { body = await readJson(req, route.limit || 16 * 1024); } catch (e) { send(res, e.status || 400, { code: 'bad_request', error: e.message }); return true; }
    if (route.image && !budget('images')) { send(res, 429, { code: 'daily_cap', error: 'Today’s picture budget is used up.' }); return true; }
    if (route.video && !budget('videos')) { send(res, 429, { code: 'daily_cap', error: 'Today’s video budget is used up.' }); return true; }
    const started = Date.now();
    try {
      const out = await route.run(body);
      console.log(`studio ${p.slice(12)} ok in ${Date.now() - started} ms${out.model ? ` (${out.model.split('/').pop()})` : ''}`);
      send(res, 200, { ...out, ms: Date.now() - started });
    } catch (e) {
      console.error(`studio ${p.slice(12)} failed after ${Date.now() - started} ms:`, e.message);
      const status = e.code === 'bad_request' ? 400 : e.code === 'expired' ? 410 : e.code === 'rate_limited' ? 429 : 502;
      send(res, status, { code: e.code || 'upstream', error: friendly(e) });
    }
    return true;
  }

  return {
    handle,
    describe: (port) => `Studio: on at http://localhost:${port}/studio (${key ? `pictures ${cfg.edit[0].split('/').pop()} + ${cfg.image[0].split('/').pop()}, video ${cfg.videoOn ? 'on' : 'off'}, music ${cfg.text[0].split('/').pop()}` : 'no SILICONFLOW_API_KEY, so it will show Fail to call API'})`,
  };
}

// Run on its own for development: node studio/studio.mjs  (port STUDIO_PORT or 3100)
if (import.meta.url === `file://${process.argv[1]}`) {
  const http = await import('node:http');
  const baseDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  if (existsSync(path.join(baseDir, '.env'))) process.loadEnvFile(path.join(baseDir, '.env'));
  const studio = await createStudio({ baseDir });
  const port = Number(process.env.STUDIO_PORT) || 3100;
  http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/') { res.writeHead(302, { location: '/studio' }); return res.end(); }
    if (!(await studio.handle(req, res, url, { ip: req.socket.remoteAddress }))) { res.writeHead(404); res.end(); }
  }).listen(port, () => console.log(studio.describe(port)));
}

