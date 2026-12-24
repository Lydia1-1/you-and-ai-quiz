import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);
const file = (p) => new URL(p, root);
let page = await readFile(file('source/index.html'), 'utf8');
const app = await readFile(file('source/app.js'), 'utf8');
page = page.replace(/<script>[\s\S]*?<\/script>/, `<script>${app}</script>`);
page = page.replace('<html lang="en">', '<html lang="en" data-theme="light">');
page = page.replace('</head>', `<style>
  :root { color-scheme: light; }
  .options { counter-reset: answer; }
  .options .opt::before { counter-increment: answer; content: counter(answer, upper-alpha); flex: 0 0 1.8rem; display: grid; place-items: center; align-self: center; height: 1.8rem; border-radius: 50%; background: var(--o); color: var(--ink); font-weight: 800; font-size: .9rem; }
  .classroom-notice { max-width: 60rem; margin: 1rem auto 0; padding: .75rem 1rem; border: 1px solid var(--line); border-radius: 1rem; background: var(--card); color: var(--ink-2); font: 600 .9rem/1.4 Nunito, sans-serif; text-align: center; }
  .home-link { border: 1px solid var(--line); border-radius: 999px; padding: .45rem .8rem; background: var(--glass); color: var(--ink); font: 700 .9rem Nunito, sans-serif; cursor: pointer; white-space: nowrap; }
  .home-link:hover { background: var(--card); }
</style></head>`);
page = page.replace('<body>', '<body><div class="classroom-notice">Classroom version: your choices and relationship type are saved without your name for a class summary. Written answers are not saved.</div>');
const model = (await readFile(file('source/model.mjs'), 'utf8')).replace(/export\s*\{[\s\S]*?\};\s*$/, '');
const handler = await readFile(file('worker/handler.js'), 'utf8');
if (/\bexport\s*\{/.test(model)) throw new Error('Model export block was not removed');
for (const name of ['getFixedQuestions', 'buildResult', 'prepareFollowup', 'buildScoringPrompt', 'buildInsightPrompt', 'getTypes']) {
  if (!new RegExp(`\\bfunction ${name}\\b`).test(model)) throw new Error(`Model bundle is missing ${name}; build it without minifying names`);
}
const output = `const PAGE_HTML = ${JSON.stringify(page)};\n${model}\n${handler}`;
await mkdir(file('dist/server'), { recursive: true });
await mkdir(file('dist/.openai'), { recursive: true });
await writeFile(file('dist/server/index.js'), output);
await writeFile(file('dist/.openai/hosting.json'), await readFile(file('.openai/hosting.json')));
console.log(`Built public questionnaire (${Math.round(output.length / 1024)} KB)`);

