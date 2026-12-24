// Noisy-respondent test: start from a persona, re-answer each question at random with probability NOISE.
import * as M from '../dist/index.js';
import { PERSONAS, toAnswers } from './personas.mjs';
const NOISE = Number(process.env.NOISE || 0.25), N = 4000;
const optional = false;
const Q = M.getFixedQuestions({ includeOptional: optional });
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const ids = M.TYPES.map(t => t.id);
console.log(`noise=${NOISE} ${Q.length}q — rows: true type, cols: predicted (%)`);
console.log(' '.repeat(11) + ids.map(i => i.slice(0, 5).padStart(6)).join(''));
for (const tid of ids) {
  const row = Object.fromEntries(ids.map(i => [i, 0]));
  for (let n = 0; n < N; n++) {
    const p = PERSONAS[tid][n % 3];
    const answers = toAnswers(p).map(a => {
      if (rnd() >= NOISE) return a;
      const q = Q.find(x => x.id === a.questionId);
      let o; if (q.multi) { do { o = q.options.filter(() => rnd() < 0.4).map(x => x.id); } while (!o.length); }
      else o = [q.options[Math.floor(rnd() * q.options.length)].id];
      return { ...a, optionIds: o };
    });
    row[M.buildResult(answers).primary.type.id]++;
  }
  console.log(tid.padEnd(11) + ids.map(i => String(Math.round(100 * row[i] / N)).padStart(6)).join(''));
}

