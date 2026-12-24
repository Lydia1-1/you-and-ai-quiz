const MODEL = 'deepseek-ai/DeepSeek-V4.1-Flash';
const SYSTEM = "You write for an English-language website. Every word you output must be in English, even when the user's answers are in another language: translate anything you quote. Output only the JSON object you are asked for.";
const hits = new Map();
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const cut = (x, n) => typeof x === 'string' ? x.slice(0, n) : undefined;

function cleanAnswers(raw) {
  if (!Array.isArray(raw)) throw new Error('answers must be an array');
  return raw.slice(0, 30).map((a) => {
    if (a?.kind === 'fixed') return { kind: 'fixed', questionId: cut(a.questionId, 8), optionIds: (a.optionIds || []).slice(0, 10).map((x) => cut(String(x), 4)) };
    if (a?.kind === 'followup' && a.question) {
      const q = a.question;
      return { kind: 'followup', question: { id: cut(q.id, 16), probeId: cut(q.probeId, 64), round: Number(q.round) || 0, format: q.format === 'open' ? 'open' : 'choice', text: cut(q.text, 500), why: cut(q.why, 300), voiceHint: cut(q.voiceHint, 300), source: q.source === 'ai' ? 'ai' : 'fallback', targets: Array.isArray(q.targets) ? q.targets.slice(0, 6).map((t) => cut(String(t), 16)) : [], options: Array.isArray(q.options) ? q.options.slice(0, 6).map((o) => ({ id: cut(o?.id, 4), text: cut(o?.text, 300), weights: o?.weights && typeof o.weights === 'object' ? o.weights : {} })) : undefined }, optionIds: Array.isArray(a.optionIds) ? a.optionIds.slice(0, 6).map((x) => cut(String(x), 4)) : undefined, text: cut(a.text, 2000), textScore: a.textScore && typeof a.textScore === 'object' ? a.textScore : undefined, skipped: a.skipped === true || undefined, mode: cut(a.mode, 8) };
    }
    throw new Error('bad answer');
  });
}

function promptFor(task, body) {
  const answers = cleanAnswers(body.answers);
  if (task === 'followup') {
    const total = Math.min(8, Math.max(1, Number(body.totalRounds) || DEFAULT_ROUNDS));
    const round = Math.min(total, Math.max(1, Number(body.round) || 1));
    return prepareFollowup(answers, { round, totalRounds: total })?.prompt;
  }
  if (task === 'scoring') return buildScoringPrompt(answers)?.prompt;
  if (task === 'insight') return buildInsightPrompt(answers, buildResult(answers));
  return null;
}

function allowed(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 900000);
  if (list.length >= 40) return false;
  list.push(now);
  hits.set(ip, list);
  return true;
}

async function classSummary(env) {
  const countRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM class_responses').first();
  const count = Number(countRow?.n || 0);
  const rows = (await env.DB.prepare('SELECT fixed_json, type_id FROM class_responses LIMIT 1000').all()).results || [];
  const questions = getFixedQuestions().map((q) => ({ id: q.id, text: q.text, options: q.options.map((o) => ({ id: o.id, text: o.text, count: 0 })) }));
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  const typeCounts = new Map();
  for (const row of rows) {
    typeCounts.set(row.type_id, (typeCounts.get(row.type_id) || 0) + 1);
    let fixed;
    try { fixed = JSON.parse(row.fixed_json); } catch { continue; }
    for (const a of fixed) {
      const q = byId[a.questionId];
      if (!q) continue;
      for (const id of a.optionIds || []) {
        const option = q.options.find((o) => o.id === id);
        if (option) option.count++;
      }
    }
  }
  const types = getTypes().map((t) => ({ id: t.id, name: t.name, count: typeCounts.get(t.id) || 0 })).filter((t) => t.count).sort((a, b) => b.count - a.count);
  return { count, ready: true, questions, types };
}

function isClassAdmin(request, env) {
  return !!env.CLASS_ADMIN_KEY && request.headers.get('x-class-admin-key') === env.CLASS_ADMIN_KEY;
}

const DASHBOARD = `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>You & AI · Class results</title><style>
  @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Nunito:wght@400;600;700;800&display=swap');
  body{font-size:1.05rem}button,input{font-family:Nunito,Arial,sans-serif}.label{font-size:1.05rem}.response small{font-size:.92rem}[hidden]{display:none!important}
  :root{font-family:Nunito,Arial,sans-serif;color:#4a3d49;background:#f7f0ef;color-scheme:light}body{margin:0;padding:2rem 1rem;background:radial-gradient(circle at top left,#d9e7f5,transparent 40%),radial-gradient(circle at top right,#f5dce5,transparent 40%),#f7f0ef}main{max-width:850px;margin:auto}h1,h2{font-family:Fraunces,Georgia,serif}h1{font-size:clamp(2rem,6vw,3.5rem)}h2{font-size:1.4rem}.card{background:#fffaf9;border:1px solid #ecdfe0;border-radius:22px;padding:1.2rem;margin:1rem 0;box-shadow:0 8px 24px #60425812}.count{font-size:3rem;font-weight:800;color:#7a5c86}.bar{height:12px;background:#f1e7e7;border-radius:99px;overflow:hidden}.fill{height:100%;background:linear-gradient(90deg,#c5dbf0,#dccff0,#f5c9d1)}.row{margin:.8rem 0}.label{display:flex;justify-content:space-between;gap:1rem;margin-bottom:.25rem}button{background:#7a5c86;color:white;border:0;border-radius:99px;padding:.8rem 1.2rem;font:700 1rem Nunito,Arial,sans-serif;cursor:pointer}button:disabled{opacity:.5;cursor:not-allowed}input[type=password]{font:inherit;padding:.7rem;border:1px solid #d9c8d1;border-radius:12px;max-width:100%}.response{display:flex;gap:.75rem;align-items:flex-start;border-top:1px solid #ecdfe0;padding:.8rem 0}.response small{display:block;color:#776d77;margin-top:.2rem}a{color:#694d7b}p{line-height:1.55}
</style></head><body><main><a href="/">You & AI questionnaire</a><h1>Class results</h1><p>Anonymous choices and relationship types. No names or written answers are stored.</p><section class="card"><h2>People who finished</h2><div id="count" class="count">…</div></section><div id="charts"></div><section class="card"><h2>AI reading of the class</h2><p>This reading uses only the totals above, not anyone's written answers.</p><button id="analyze" type="button">Analyze class results</button><p id="analysis" aria-live="polite"></p></section><section id="management" class="card"><h2>Delete saved answers</h2><p>Use your management password to review and remove test responses.</p><input id="admin-key" type="password" autocomplete="off" placeholder="Management password" aria-label="Management password"> <button id="unlock" type="button">View answers</button><p id="admin-status" aria-live="polite"></p><div id="responses"></div><button id="delete" type="button" disabled hidden>Delete selected</button> <button id="delete-all" type="button" hidden>Delete all answers</button></section></main><script>
  const el=(tag,text,cls)=>{const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;return x};
  const card=(title,items,total)=>{const box=el('section','','card');box.append(el('h2',title));for(const item of items){const row=el('div','','row'),label=el('div','','label'),bar=el('div','','bar'),fill=el('div','','fill');label.append(el('span',item.text||item.name),el('b',String(item.count)));fill.style.width=(total?Math.min(100,item.count/total*100):0)+'%';bar.append(fill);row.append(label,bar);box.append(row)}return box};
  async function load(){const r=await fetch('/api/class-results');const d=await r.json();document.getElementById('count').textContent=d.count;const charts=document.getElementById('charts');charts.replaceChildren();if(!d.count){charts.append(el('p','No completed questionnaires yet.'));return}charts.append(card('Relationship types',d.types,d.count));for(const q of d.questions)charts.append(card(q.text,q.options,d.count))}
  let adminKey='';
  async function loadResponses(){const status=document.getElementById('admin-status'),box=document.getElementById('responses'),del=document.getElementById('delete'),all=document.getElementById('delete-all');status.textContent='Loading answers…';const r=await fetch('/api/class-responses',{headers:{'x-class-admin-key':adminKey}});if(!r.ok){status.textContent=r.status===401?'Incorrect management password.':'Could not load answers.';box.replaceChildren();del.hidden=true;all.hidden=true;return}const d=await r.json();box.replaceChildren();status.textContent=d.responses.length+' saved responses';del.hidden=!d.responses.length;all.hidden=!d.responses.length;del.disabled=true;for(const response of d.responses){const row=el('label','','response'),check=document.createElement('input'),detail=el('span','Response '+response.id.slice(0,8)+' · '+response.type);check.type='checkbox';check.value=response.id;check.onchange=()=>{del.disabled=!box.querySelector('input:checked')};detail.append(el('small',response.createdAt+' · '+response.choices.map(a=>a.question+' '+a.options.join(', ')).join(' · ')));row.append(check,detail);box.append(row)}}
  document.getElementById('unlock').onclick=()=>{adminKey=document.getElementById('admin-key').value.trim();loadResponses().catch(()=>document.getElementById('admin-status').textContent='Could not connect.');};
  document.getElementById('delete').onclick=async()=>{const ids=[...document.querySelectorAll('#responses input:checked')].map(x=>x.value);if(!ids.length||!confirm('Permanently delete '+ids.length+' selected response(s)?'))return;const r=await fetch('/api/class-responses',{method:'DELETE',headers:{'content-type':'application/json','x-class-admin-key':adminKey},body:JSON.stringify({ids})});if(!r.ok){document.getElementById('admin-status').textContent='Could not delete responses.';return}document.getElementById('analysis').textContent='';await Promise.all([load(),loadResponses()])};
  document.getElementById('delete-all').onclick=async()=>{if(!confirm('Permanently delete ALL saved class answers?'))return;const r=await fetch('/api/class-responses',{method:'DELETE',headers:{'content-type':'application/json','x-class-admin-key':adminKey},body:JSON.stringify({all:true})});if(!r.ok){document.getElementById('admin-status').textContent='Could not delete responses.';return}document.getElementById('analysis').textContent='';await Promise.all([load(),loadResponses()])};
  document.getElementById('analyze').onclick=async()=>{const p=document.getElementById('analysis');p.textContent='Reading the class totals…';try{const r=await fetch('/api/class-analysis',{method:'POST'}),d=await r.json();p.textContent=r.ok?d.text:(d.error||'Could not analyze yet.')}catch{p.textContent='Could not connect. Try again.'}};
  load().catch(()=>document.getElementById('count').textContent='Unavailable');
</script></body></html>`;

async function complete(env, task, prompt) {
  const base = (env.SILICONFLOW_BASE_URL || 'https://api.siliconflow.com/v1').replace(/\/+$/, '');
  const body = { model: env.SILICONFLOW_MODEL || MODEL, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }], max_tokens: 5000, temperature: task === 'scoring' ? 0.2 : 0.7, stream: false, enable_thinking: false };
  const post = (payload) => fetch(`${base}/chat/completions`, { method: 'POST', headers: { authorization: `Bearer ${env.SILICONFLOW_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(60000) });
  let res = await post({ ...body, response_format: { type: 'json_object' } });
  if (res.status === 400) res = await post(body);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`AI HTTP ${res.status}`);
  const text = (data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('empty AI reply');
  return text;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return new Response(PAGE_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'permissions-policy': 'microphone=(self)' } });
    if (request.method === 'GET' && url.pathname === '/api/health') return json(env.SILICONFLOW_API_KEY ? { ok: true, provider: 'siliconflow', model: env.SILICONFLOW_MODEL || MODEL, assistant: 'DeepSeek', vendor: 'SiliconFlow' } : { ok: false });
    if (request.method === 'GET' && (url.pathname === '/class-results' || url.pathname === '/class-results/manage')) return new Response(url.pathname.endsWith('/manage') ? DASHBOARD : DASHBOARD.replace('<section id="management"', '<section id="management" hidden'), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    if (request.method === 'GET' && url.pathname === '/api/class-results') {
      if (!env.DB) return json({ code: 'storage_unavailable' }, 503);
      try { return json(await classSummary(env)); } catch { return json({ code: 'storage_error' }, 503); }
    }
    if (url.pathname === '/api/class-responses' && (request.method === 'GET' || request.method === 'DELETE')) {
      if (!env.DB || !env.CLASS_ADMIN_KEY) return json({ code: 'unavailable' }, 503);
      if (!isClassAdmin(request, env)) return json({ code: 'unauthorized' }, 401);
      try {
        if (request.method === 'GET') {
          const rows = (await env.DB.prepare('SELECT id, fixed_json, type_id, created_at FROM class_responses ORDER BY created_at DESC LIMIT 1000').all()).results || [];
          const responses = rows.map((row) => ({
            id: row.id,
            type: getTypes().find((t) => t.id === row.type_id)?.name || row.type_id,
            createdAt: row.created_at,
            choices: JSON.parse(row.fixed_json).map((a) => ({ question: a.questionId.toUpperCase(), options: a.optionIds.map((id) => id.toUpperCase()) })),
          }));
          return json({ responses });
        }
        const body = await request.json();
        if (body?.all === true) {
          const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM class_responses').first();
          await env.DB.prepare('DELETE FROM class_responses').run();
          await env.DB.prepare('DELETE FROM class_analysis WHERE id = 1').run();
          return json({ deleted: Number(row?.n || 0) });
        }
        const ids = body?.ids;
        if (!Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every((id) => typeof id === 'string' && /^[a-f0-9-]{32,36}$/i.test(id))) return json({ code: 'bad_request' }, 400);
        const marks = ids.map(() => '?').join(',');
        await env.DB.prepare(`DELETE FROM class_responses WHERE id IN (${marks})`).bind(...ids).run();
        await env.DB.prepare('DELETE FROM class_analysis WHERE id = 1').run();
        return json({ deleted: ids.length });
      } catch { return json({ code: 'storage_error' }, 503); }
    }
    if (request.method === 'POST' && url.pathname === '/api/record') {
      if (!env.DB) return json({ code: 'storage_unavailable' }, 503);
      if (Number(request.headers.get('content-length')) > 96000) return json({ code: 'too_large' }, 413);
      try {
        const body = await request.json();
        if (typeof body.id !== 'string' || !/^[a-f0-9-]{32,36}$/i.test(body.id)) return json({ code: 'bad_request' }, 400);
        const answers = cleanAnswers(body.answers);
        const fixed = answers.filter((a) => a.kind === 'fixed' && getFixedQuestions().some((q) => q.id === a.questionId)).map((a) => ({ questionId: a.questionId, optionIds: a.optionIds }));
        if (fixed.length < 3) return json({ code: 'bad_request' }, 400);
        const typeId = buildResult(answers).primary.type.id;
        await env.DB.prepare('INSERT OR REPLACE INTO class_responses (id, fixed_json, type_id) VALUES (?, ?, ?)').bind(body.id, JSON.stringify(fixed), typeId).run();
        return new Response(null, { status: 204 });
      } catch { return json({ code: 'bad_request' }, 400); }
    }
    if (request.method === 'POST' && url.pathname === '/api/class-analysis') {
      if (!env.DB || !env.SILICONFLOW_API_KEY) return json({ code: 'unavailable' }, 503);
      try {
        const summary = await classSummary(env);
        if (!summary.count) return json({ error: 'No responses yet.' }, 400);
        const cached = await env.DB.prepare('SELECT response_count, analysis FROM class_analysis WHERE id = 1').first();
        if (cached?.response_count === summary.count && cached?.analysis?.startsWith('v2:')) return json({ text: cached.analysis.slice(3), count: summary.count });
        const prompt = `Write a warm, perceptive English reading of these classroom questionnaire totals for students to read aloud and discuss. Use only the aggregate counts below. In 80 to 110 plain, conversational words, point to one or two specific answer patterns and say what is interesting about them without claiming to know anyone's motives. If there are fewer than five responses, say gently that it is too early to see a class pattern. End with one inviting question for the class. Avoid diagnosis, personality judgments, jargon, percentages, generic praise, and claims that this small class represents anyone else. Return JSON only: {"analysis":"your text"}. Data: ${JSON.stringify(summary)}`;
        const raw = await complete(env, 'insight', prompt);
        const text = JSON.parse(raw).analysis;
        if (typeof text !== 'string' || !text.trim()) throw new Error('bad analysis');
        await env.DB.prepare('INSERT OR REPLACE INTO class_analysis (id, response_count, analysis) VALUES (1, ?, ?)').bind(summary.count, 'v2:' + text).run();
        return json({ text, count: summary.count });
      } catch { return json({ error: 'The class analysis could not be written right now.' }, 502); }
    }
    if (request.method === 'POST' && url.pathname === '/api/ai') {
      if (!env.SILICONFLOW_API_KEY) return json({ code: 'no_key', error: 'AI is not configured.' }, 503);
      if (Number(request.headers.get('content-length')) > 96000) return json({ code: 'too_large' }, 413);
      const ip = request.headers.get('cf-connecting-ip') || 'unknown';
      if (!allowed(ip)) return json({ code: 'rate_limited', error: 'Please try again later.' }, 429);
      let body, prompt;
      try { body = await request.json(); prompt = promptFor(body.task, body); } catch { return json({ code: 'bad_request' }, 400); }
      if (!prompt) return json({ code: 'nothing_to_do' }, 400);
      try { return json({ text: await complete(env, body.task, prompt) }); }
      catch { return json({ code: 'upstream', error: 'The AI service returned an error.' }, 502); }
    }
    return json({ code: 'not_found' }, 404);
  },
};

