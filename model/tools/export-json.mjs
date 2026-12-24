// Writes scoring.json — a read-only snapshot of model/data.ts and the prompt templates.
// Usage (from the ai-relationship-quiz folder, after compiling model/ to dist/): node model/tools/export-json.mjs <dist-dir> <out-file>
import * as M from '../dist/index.js';
import { writeFileSync } from 'node:fs';
const out = process.argv[2] || 'scoring.json';
const json = {
  meta: {
    name: 'You & AI — scoring model',
    note: 'Snapshot of model/data.ts. Edit data.ts (the source of truth) and re-export; the website imports model/index.ts.',
    scale: 'Option weights are -2…+2 per dimension. Scores are normalized to 0–100.',
    normalization: 'For each dimension: score = 100 × (raw − min) / (max − min). raw = sum of the chosen options\' weights. min/max sum only the items the user answered: single-select adds the lowest/highest option weight (0 if no option touches the dimension, and never above 0 / below 0); multi-select adds the sum of negative / positive weights. An AI-scored text answer with score s and confidence c adds s·c to raw and ±2c to min/max. No evidence → 50.',
    classification: 'distance(type) = sqrt(Σ w·(score − profile)² / Σ w), w = profileWeights[d] (default 1) × max(0.2, confidence[d]), confidence[d] = 1 − exp(−(max − min)/4). If the type\'s signature condition matches, distance × SIGNATURE_FACTOR. Closest = primary type, second = secondary. match = round(100 − MATCH_SPREAD × distance), clamped to 0–100.',
    levels: M.LEVEL_CUTS,
    signatureFactor: M.SIGNATURE_FACTOR,
    rounds: { default: M.DEFAULT_ROUNDS, minForResult: M.MIN_ROUNDS_FOR_RESULT },
    maxInsights: M.MAX_INSIGHTS,
    matchSpread: M.MATCH_SPREAD,
    version: M.MODEL_VERSION,
    probeSelection: 'Eligible = trigger empty or any trigger condition holds, and not yet asked. Order: priority desc, then fromBrief first, then file order.',
  },
  dimensions: M.DIMENSIONS,
  questions: M.FIXED_QUESTIONS,
  families: M.FAMILIES,
  types: M.TYPES,
  insights: M.INSIGHT_RULES,
  followups: M.PROBES,
  prompts: {
    followup: M.FOLLOWUP_TEMPLATE,
    scoring: M.SCORING_TEMPLATE,
    insight: M.INSIGHT_TEMPLATE,
    scoringRubric: M.SCORING_RUBRIC,
  },
};
writeFileSync(out, JSON.stringify(json, null, 2) + '\n');
console.log('wrote', out, (JSON.stringify(json).length / 1024).toFixed(1) + ' KB');

