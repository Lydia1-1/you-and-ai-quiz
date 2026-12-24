import * as M from '../dist/index.js';
const Q = M.getFixedQuestions({ includeOptional: process.argv.includes('--optional') });
const N = Number(process.env.N || 200000);
const P_MULTI = Number(process.env.P || 0.4);
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const counts = {}, second = {}, insightCounts = {}, levelCounts = {};
let margins = [];
for (let i = 0; i < N; i++) {
  const answers = Q.map(q => {
    let ids;
    if (q.multi) { do { ids = q.options.filter(() => rnd() < P_MULTI).map(o => o.id); } while (!ids.length); }
    else ids = [q.options[Math.floor(rnd() * q.options.length)].id];
    return { kind: 'fixed', questionId: q.id, optionIds: ids };
  });
  const r = M.buildResult(answers);
  counts[r.primary.type.id] = (counts[r.primary.type.id] || 0) + 1;
  margins.push(r.secondary.distance - r.primary.distance);
  for (const ins of r.insights) insightCounts[ins.id] = (insightCounts[ins.id] || 0) + 1;
  for (const d of r.dimensions) { levelCounts[d.id] ??= { low: 0, mid: 0, high: 0 }; levelCounts[d.id][d.level]++; }
}
const pct = x => (100 * x / N).toFixed(1).padStart(5) + '%';
console.log('Primary type share:');
for (const t of M.TYPES) console.log('  ', t.id.padEnd(10), pct(counts[t.id] || 0));
margins.sort((a, b) => a - b);
console.log('Margin primary→secondary distance: median', margins[N >> 1].toFixed(1), ' p10', margins[Math.floor(N * .1)].toFixed(1));
console.log('Insight firing rate:');
for (const r of M.INSIGHT_RULES) console.log('  ', r.id.padEnd(26), pct(insightCounts[r.id] || 0));
console.log('Level bands (low/mid/high):');
for (const [d, c] of Object.entries(levelCounts)) console.log('  ', d.padEnd(10), pct(c.low), pct(c.mid), pct(c.high));

