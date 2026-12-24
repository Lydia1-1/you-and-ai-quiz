// Prints each type's average profile over its hand-written personas, and how each persona classifies.
import * as M from '../dist/index.js';
import { PERSONAS, toAnswers } from './personas.mjs';
const D = M.DIM_IDS;
console.log(`=== persona profiles (${M.getFixedQuestions().length} questions) ===`);
for (const [tid, list] of Object.entries(PERSONAS)) {
  const profs = list.map(p => M.computeProfile(toAnswers(p)).scores);
  const mean = Object.fromEntries(D.map(d => [d, Math.round(profs.reduce((s, p) => s + p[d], 0) / profs.length)]));
  const res = list.map(p => { const a = toAnswers(p); return M.classify(M.computeProfile(a), a)[0].type.id; });
  console.log(tid.padEnd(10), D.map(d => `${d.slice(0, 4)}=${String(mean[d]).padStart(3)}`).join(' '), ' → ', res.join(','));
}

