// Builds studio/dist/studio.html (the optional /studio page). Run from site/: node studio/build.mjs
// It reuses the questionnaire's styles.css and drawings read-only; nothing here changes dist/index.html.
import { build, transform } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, '..');
const FONTS = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,400..700,100,0;1,9..144,400..700,100,1&family=Nunito:wght@400;600;700;800&display=swap';

await mkdir(path.join(here, 'dist'), { recursive: true });
const js = await build({
  entryPoints: [path.join(here, 'src/main.js')],
  bundle: true, format: 'iife', target: ['es2020'], minify: true, write: false, legalComments: 'none',
});
const script = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const cssSrc = (await readFile(path.join(site, 'src/styles.css'), 'utf8')) + '\n' + (await readFile(path.join(here, 'src/studio.css'), 'utf8'));
const css = (await transform(cssSrc, { loader: 'css', minify: true })).code;
const reset = ':root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}img{max-width:100%}[hidden]{display:none!important}';

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>You & AI · Studio</title>
<meta name="description" content="Turn a sketch into a picture or a short video, and a hummed or played idea into music, together with AI.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${FONTS}">
<style>${reset}${css}</style>
</head>
<body>
<div class="page" id="app"><noscript><p style="padding:2rem 0">The studio needs JavaScript.</p></noscript></div>
<p class="credit">Instrument sounds: FluidR3 GM soundfont (CC BY 3.0)</p>
<script>${script}</script>
</body>
</html>
`;
await writeFile(path.join(here, 'dist/studio.html'), html);
console.log(`built studio/dist/studio.html (${(html.length / 1024).toFixed(1)} KB)`);

