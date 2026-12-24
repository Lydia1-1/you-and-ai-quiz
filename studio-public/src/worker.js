const BASE = 'https://api.siliconflow.com/v1';
const LIMITS = { image: 4, music: 10 };
const TOTAL_LIMITS = { image: 60, music: 200 };
const IMAGE_MODEL = 'black-forest-labs/FLUX.2-pro';
const SKETCH_MODEL = 'black-forest-labs/FLUX.1-Kontext-pro';
const MUSIC_MODEL = 'deepseek-ai/DeepSeek-V4.1-Flash';
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const cut = (value, size) => String(value || '').slice(0, size).trim();

function visitorFrom(request) {
  return request.headers.get('cookie')?.match(/(?:^|;\s*)studio_visitor=([a-f0-9-]{36})(?:;|$)/i)?.[1] || null;
}

async function count(env, visitor, kind) {
  const row = await env.DB.prepare('SELECT count FROM total_usage WHERE visitor = ? AND kind = ?').bind(visitor, kind).first();
  return Number(row?.count || 0);
}

async function status(env, visitor) {
  const [images, music] = await Promise.all([count(env, visitor, 'image'), count(env, visitor, 'music')]);
  return { image: { used: images, limit: LIMITS.image }, music: { used: music, limit: LIMITS.music } };
}

async function take(env, visitor, kind) {
  // Both updates are atomic at the row level. The global row also caps total spending.
  const claim = async (who, limit) => env.DB.prepare('INSERT INTO total_usage (visitor, kind, count) VALUES (?, ?, 1) ON CONFLICT(visitor, kind) DO UPDATE SET count = count + 1 WHERE count < ? RETURNING count').bind(who, kind, limit).first();
  const personal = await claim(visitor, LIMITS[kind]);
  if (!personal) return false;
  const global = await claim('*', TOTAL_LIMITS[kind]);
  if (!global) {
    await giveBack(env, visitor, kind);
    return false;
  }
  return true;
}

async function giveBack(env, visitor, kind) {
  await env.DB.prepare('UPDATE total_usage SET count = MAX(0, count - 1) WHERE visitor = ? AND kind = ?').bind(visitor, kind).run();
}

async function postAI(env, path, body, timeout) {
  const response = await fetch(BASE + path, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.SILICONFLOW_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error('AI HTTP ' + response.status);
  return data;
}

function parseObject(text) {
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('AI returned no JSON');
  return JSON.parse(text.slice(start, end + 1));
}

async function compose(env, body) {
  const idea = cut(body.idea, 300);
  const notes = Array.isArray(body.notes) ? body.notes.slice(0, 24).filter((n) => /^[A-G]$/.test(n)) : [];
  const mood = ['dreamy', 'bright', 'calm', 'playful'].includes(body.mood) ? body.mood : 'dreamy';
  if (!idea && !notes.length) throw new Error('Add a few notes or describe your idea.');
  const prompt = `Write a short, catchy 4-bar instrumental song from this student's idea. Mood: ${mood}. Their words: ${JSON.stringify(idea || 'none')}. Notes they played, in order: ${notes.join(' ') || 'none'}. Keep a recognizable part of their idea. Return JSON only: {"title":"short title","bpm":100,"notes":[{"pitch":"C4","beats":1}],"note":"one friendly sentence about what you kept and added"}. Use 16 to 32 notes, pitches C4 to B5 or REST, beats 0.5, 1, or 2. Aim for 16 total beats. Do not include other fields.`;
  const reply = await postAI(env, '/chat/completions', {
    model: MUSIC_MODEL,
    messages: [{ role: 'system', content: 'You are a friendly composer for a student creative studio. Reply in English with valid JSON only.' }, { role: 'user', content: prompt }],
    response_format: { type: 'json_object' },
    max_tokens: 1800,
    temperature: 0.8,
    enable_thinking: false,
  }, 60000);
  const raw = parseObject(reply?.choices?.[0]?.message?.content || '');
  const melody = Array.isArray(raw.notes) ? raw.notes.slice(0, 48).map((n) => ({ pitch: cut(n.pitch, 5).toUpperCase(), beats: Number(n.beats) })).filter((n) => /^(?:[A-G][#B]?[3-6]|REST)$/.test(n.pitch) && [0.5, 1, 2].includes(n.beats)) : [];
  if (melody.length < 8) throw new Error('The song needs another try.');
  return { title: cut(raw.title, 60) || 'Your song', bpm: Math.min(160, Math.max(60, Number(raw.bpm) || 100)), notes: melody, note: cut(raw.note, 250) };
}

async function draw(env, body) {
  const description = cut(body.description, 400);
  const sketch = typeof body.sketch === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(body.sketch) && body.sketch.length < 1_200_000 ? body.sketch : null;
  if (!description && !sketch) throw new Error('Draw something or describe it first.');
  const style = ['storybook', 'watercolor', 'cartoon', 'dreamy'].includes(body.style) ? body.style : 'storybook';
  const freedom = body.freedom === 'surprise' ? 'surprise' : 'close';
  const keepSketch = !!sketch;
  const prompt = keepSketch
    ? freedom === 'close'
      ? `Turn this student sketch into a polished ${style} illustration. Keep its main subject, layout, shapes and composition. The student's description is: ${description || 'follow the sketch'}. Add appealing color, light and detail. Family-friendly. No text, letters or watermark.`
      : `Use this student sketch as inspiration for a playful ${style} illustration. Keep the main idea recognizable but surprise the student with imaginative details and a fresh composition. The student's description is: ${description || 'follow the sketch'}. Family-friendly. No text, letters or watermark.`
    : `Create a polished ${style} illustration of ${description || 'a playful reinterpretation of the student sketch'}. Rich color, thoughtful composition and light. Family-friendly. No text, letters or watermark.`;
  const request = { model: keepSketch ? SKETCH_MODEL : IMAGE_MODEL, prompt, seed: Math.floor(Math.random() * 2 ** 31) };
  if (keepSketch) request.input_image = sketch;
  const result = await postAI(env, '/images/generations', request, 90000);
  const url = result?.images?.[0]?.url || result?.data?.[0]?.url;
  if (!url || !/^https:\/\//.test(url)) throw new Error('The image service did not return a picture.');
  const image = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!image.ok) throw new Error('Could not load the picture.');
  const bytes = new Uint8Array(await image.arrayBuffer());
  if (bytes.length > 5_000_000) throw new Error('The picture is too large.');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const mime = image.headers.get('content-type')?.startsWith('image/png') ? 'image/png' : 'image/jpeg';
  return { image: `data:${mime};base64,${btoa(binary)}`, note: keepSketch ? (freedom === 'close' ? 'I kept the main shapes in your sketch and added color and detail.' : 'I took your sketch in a new direction while keeping its idea.') : 'I made a new picture from your idea.' };
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (request.method === 'GET' && path === '/') {
      const visitor = visitorFrom(request) || crypto.randomUUID();
      return new Response(PAGE_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': `studio_visitor=${visitor}; Path=/; Max-Age=31536000; SameSite=Lax; Secure; HttpOnly` } });
    }
    if (request.method === 'GET' && path === '/api/status') {
      const visitor = visitorFrom(request);
      if (!visitor || !env.DB) return json({ error: 'Please reload the page.' }, 400);
      try { return json(await status(env, visitor)); } catch { return json({ error: 'Could not load the limits.' }, 503); }
    }
    if (request.method === 'POST' && (path === '/api/image' || path === '/api/music')) {
      if (!env.DB || !env.SILICONFLOW_API_KEY) return json({ error: 'The studio is unavailable right now.' }, 503);
      const visitor = visitorFrom(request);
      if (!visitor) return json({ error: 'Please reload the page.' }, 400);
      if (Number(request.headers.get('content-length') || 0) > 1_400_000) return json({ error: 'The sketch is too large.' }, 413);
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Could not read your idea.' }, 400); }
      const kind = path === '/api/image' ? 'image' : 'music';
      try {
        if (kind === 'image' && !cut(body.description, 400) && !body.sketch) return json({ error: 'Draw or describe something first.' }, 400);
        if (kind === 'music' && !cut(body.idea, 300) && !body.notes?.length) return json({ error: 'Add a few notes or describe your idea.' }, 400);
        if (!await take(env, visitor, kind)) return json({ error: `This device has reached its ${kind} limit for the class demo.` }, 429);
      } catch { return json({ error: 'Could not check the generation limit.' }, 503); }
      try {
        const result = kind === 'image' ? await draw(env, body) : await compose(env, body);
        return json({ ...result, usage: await status(env, visitor) });
      } catch (error) {
        await Promise.allSettled([giveBack(env, visitor, kind), giveBack(env, '*', kind)]);
        return json({ error: error.message?.startsWith('AI HTTP') ? 'The AI service could not finish this. Please try again.' : (error.message || 'Please try again.') }, 502);
      }
    }
    return json({ error: 'Not found' }, 404);
  },
};

