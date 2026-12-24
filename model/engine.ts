// Scoring, classification, insights and follow-up planning.
// Pure, synchronous, dependency-free.

import type {
  Answer, Condition, DimId, DimScore, FixedAnswer, FixedQuestion, FollowupAnswer, FollowupQuestion,
  Insight, Level, Option, Probe, Profile, QuizResult, RelationType, TypeMatch, Weights,
} from './types.js';
import {
  DIM_IDS, DIMENSIONS, FAMILIES, FIXED_QUESTIONS, INSIGHT_RULES, LEVEL_CUTS, PROBES, SIGNATURE_FACTOR, TYPES,
} from './data.js';

export const DEFAULT_ROUNDS = 5;
export const MIN_ROUNDS_FOR_RESULT = 2;
/** match = 100 − MATCH_SPREAD × distance. Spreads the percentages so types are easier to tell apart. */
export const MATCH_SPREAD = 1.5;
/** At most this many insights in a result (quadrant + care + the strongest others). */
export const MAX_INSIGHTS = 4;

// ---------------------------------------------------------------- accessors

export function getFixedQuestions(opts: { includeOptional?: boolean } = {}): FixedQuestion[] {
  return FIXED_QUESTIONS.filter(q => opts.includeOptional || !q.optional).slice(0, 7);
}
export function getDimensions() { return DIMENSIONS; }
export function getTypes() { return TYPES; }
export function getFamilies() { return FAMILIES; }
export function getProbes() { return PROBES; }

const questionById = (id: string) => FIXED_QUESTIONS.find(q => q.id === id);
const fixedAnswers = (answers: Answer[]) => answers.filter((a): a is FixedAnswer => a.kind === 'fixed');
const followupAnswers = (answers: Answer[]) => answers.filter((a): a is FollowupAnswer => a.kind === 'followup');

// ---------------------------------------------------------------- scoring

interface Acc { raw: number; min: number; max: number }

function emptyAcc(): Record<DimId, Acc> {
  const acc = {} as Record<DimId, Acc>;
  for (const d of DIM_IDS) acc[d] = { raw: 0, min: 0, max: 0 };
  return acc;
}

/** Adds one choice item. Single-select: range = lowest…highest option. Multi-select: range = sum of negatives…sum of positives. */
function addChoice(acc: Record<DimId, Acc>, options: Option[], selectedIds: string[], multi: boolean) {
  const selected = options.filter(o => selectedIds.includes(o.id));
  if (selected.length === 0) return;
  const chosen = multi ? selected : [selected[0]];
  for (const d of DIM_IDS) {
    const vals = options.map(o => o.weights[d] ?? 0);
    if (vals.every(v => v === 0)) continue;
    if (multi) {
      acc[d].min += vals.reduce((s, v) => s + Math.min(0, v), 0);
      acc[d].max += vals.reduce((s, v) => s + Math.max(0, v), 0);
    } else {
      acc[d].min += Math.min(0, ...vals);
      acc[d].max += Math.max(0, ...vals);
    }
    for (const o of chosen) acc[d].raw += o.weights[d] ?? 0;
  }
}

function clamp(x: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, x)); }

function levelOf(score: number): Level {
  if (score <= LEVEL_CUTS.lowMax) return 'low';
  if (score >= LEVEL_CUTS.highMin) return 'high';
  return 'mid';
}

/**
 * Turns answers into six 0–100 scores.
 * Each dimension: (raw − theoretical min) / (theoretical max − theoretical min), where min/max
 * only count items the user actually answered. A dimension with no evidence scores 50.
 * Free-text scores (−2…+2) are weighted by the AI's confidence, both in value and in range.
 */
export function computeProfile(answers: Answer[]): Profile {
  const acc = emptyAcc();
  for (const a of answers) {
    if (a.kind === 'fixed') {
      const q = questionById(a.questionId);
      if (q) addChoice(acc, q.options, a.optionIds, q.multi);
    } else {
      if (a.skipped) continue;
      const q = a.question;
      if (q.options && a.optionIds && a.optionIds.length) addChoice(acc, q.options, a.optionIds, false);
      const ts = a.textScore;
      if (ts) {
        const c = clamp(Number(ts.confidence) || 0, 0, 1);
        for (const d of DIM_IDS) {
          const s = ts.scores[d];
          if (typeof s !== 'number' || !isFinite(s) || c === 0) continue;
          acc[d].raw += clamp(s, -2, 2) * c;
          acc[d].min -= 2 * c;
          acc[d].max += 2 * c;
        }
      }
    }
  }
  const scores = {} as Record<DimId, number>;
  const dims: DimScore[] = DIMENSIONS.map(dim => {
    const { raw, min, max } = acc[dim.id];
    const width = max - min;
    const score = width > 0 ? Math.round(clamp((100 * (raw - min)) / width, 0, 100)) : 50;
    scores[dim.id] = score;
    const level = levelOf(score);
    return {
      id: dim.id, name: dim.name, low: dim.low, high: dim.high, desc: dim.desc,
      score, level, levelText: dim.levels[level],
      confidence: Math.round((1 - Math.exp(-width / 4)) * 100) / 100,
    };
  });
  return { scores, dims };
}

// ---------------------------------------------------------------- classification

/**
 * Weighted distance to every type's profile, closest first.
 * distance = sqrt( Σ w·(score − target)² / Σ w ), with w = profileWeight (default 1) × dimension confidence,
 * then × SIGNATURE_FACTOR if the type's signature answer matches (pass `answers` to enable this).
 */
export function classify(profile: Profile, answers: Answer[] = []): TypeMatch[] {
  const conf = Object.fromEntries(profile.dims.map(d => [d.id, Math.max(0.2, d.confidence)])) as Record<DimId, number>;
  return TYPES.map(type => {
    let num = 0, den = 0;
    for (const d of DIM_IDS) {
      const w = (type.profileWeights[d] ?? 1) * conf[d];
      num += w * (profile.scores[d] - type.profile[d]) ** 2;
      den += w;
    }
    let distance = Math.sqrt(num / den);
    if (type.signature && matchCondition(type.signature, profile.scores, answers)) distance *= SIGNATURE_FACTOR;
    return { type, distance: Math.round(distance * 10) / 10, match: Math.round(clamp(100 - MATCH_SPREAD * distance, 0, 100)) };
  }).sort((a, b) => a.distance - b.distance);
}

// ---------------------------------------------------------------- conditions & insights

function matchCondition(c: Condition, scores: Record<DimId, number>, answers: Answer[]): boolean {
  if (c.dims) {
    for (const [d, r] of Object.entries(c.dims) as [DimId, { min?: number; max?: number }][]) {
      const s = scores[d];
      if (r.min !== undefined && s < r.min) return false;
      if (r.max !== undefined && s > r.max) return false;
    }
  }
  if (c.anyAnswer && !firstAnswerMatch(c.anyAnswer, answers)) return false;
  if (c.unanswered) {
    const answered = new Set(fixedAnswers(answers).filter(a => a.optionIds.length).map(a => a.questionId));
    if (c.unanswered.some(q => answered.has(q))) return false;
  }
  return true;
}

/** Returns the first (questionId, optionId) the user picked from the listed options, or null. */
function firstAnswerMatch(spec: Record<string, string[]>, answers: Answer[]): { q: FixedQuestion; o: Option } | null {
  for (const [qid, optIds] of Object.entries(spec)) {
    const ans = fixedAnswers(answers).find(a => a.questionId === qid);
    const q = questionById(qid);
    if (!ans || !q) continue;
    const hit = optIds.find(id => ans.optionIds.includes(id));
    const o = hit ? q.options.find(x => x.id === hit) : undefined;
    if (o) return { q, o };
  }
  return null;
}

export function buildInsights(scores: Record<DimId, number>, answers: Answer[]): Insight[] {
  const fired = INSIGHT_RULES.filter(r => matchCondition(r.when, scores, answers));
  const quadrant = fired.filter(r => r.kind === 'quadrant').slice(0, 1);
  const care = fired.filter(r => r.kind === 'care');
  const others = fired.filter(r => r.kind === 'tension' || r.kind === 'note').sort((a, b) => b.priority - a.priority);
  const picked = [...care, ...quadrant, ...others].slice(0, MAX_INSIGHTS);
  return picked.map(({ id, kind, title, text, question }) => ({ id, kind, title, text, ...(question ? { question } : {}) }));
}

// ---------------------------------------------------------------- follow-up planning


/**
 * Text shown above a follow-up. Intentionally the probe's defaultWhy (empty in the current content):
 * the project owner wants no explanatory small print in the UI.
 */
export function whyFor(probe: Probe, _answers: Answer[]): string {
  return probe.defaultWhy;
}

function probeEligible(p: Probe, scores: Record<DimId, number>, answers: Answer[]) {
  return p.trigger.length === 0 || p.trigger.some(c => matchCondition(c, scores, answers));
}

/**
 * Remaining follow-up topics in the order they will be asked, best first.
 * Already-asked topics are skipped. Length = rounds left (totalRounds − rounds answered).
 */
export function planFollowups(answers: Answer[], opts: { totalRounds?: number } = {}): Probe[] {
  const total = opts.totalRounds ?? DEFAULT_ROUNDS;
  const asked = new Set(followupAnswers(answers).map(a => a.question.probeId));
  const left = Math.max(0, total - asked.size);
  const { scores } = computeProfile(answers.filter(a => a.kind === 'fixed'));
  return PROBES
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !asked.has(p.id) && probeEligible(p, scores, answers))
    .sort((a, b) => b.p.priority - a.p.priority || Number(b.p.fromBrief) - Number(a.p.fromBrief) || a.i - b.i)
    .slice(0, left)
    .map(({ p }) => p);
}

/** The ready-to-show question for a probe, with no AI involved. Always 'choice' so it can be scored offline. */
export function fallbackQuestion(probe: Probe, answers: Answer[], round: number): FollowupQuestion {
  return {
    id: `fu${round}`,
    probeId: probe.id,
    round,
    format: 'choice',
    text: probe.seed,
    why: whyFor(probe, answers),
    options: probe.fallbackOptions,
    voiceHint: probe.voiceHint,
    targets: probe.targets,
    source: 'fallback',
    ...(probe.emoji ? { emoji: probe.emoji } : {}),
  };
}

// ---------------------------------------------------------------- result

export function buildResult(answers: Answer[]): QuizResult {
  const profile = computeProfile(answers);
  const ranking = classify(profile, answers);
  const primary = ranking[0];
  const secondary = ranking[1];
  const family = FAMILIES.find(f => f.id === primary.type.family)!;
  const fus = followupAnswers(answers);
  const quotes = fus.map(a => a.textScore?.quote?.trim()).filter((q): q is string => !!q);
  return {
    primary, secondary, ranking, family,
    dimensions: profile.dims,
    insights: buildInsights(profile.scores, answers),
    quotes,
    wellbeingFlag: fus.some(a => a.textScore?.wellbeingFlag === true),
    answeredFollowups: fus.filter(a => !a.skipped && ((a.optionIds?.length ?? 0) > 0 || !!a.text?.trim())).length,
  };
}

// ---------------------------------------------------------------- helpers shared with prompts

export function cleanWeights(w: unknown): Weights {
  const out: Weights = {};
  if (!w || typeof w !== 'object') return out;
  for (const [k, v] of Object.entries(w as Record<string, unknown>)) {
    if ((DIM_IDS as string[]).includes(k) && typeof v === 'number' && isFinite(v)) {
      out[k as DimId] = Math.round(clamp(v, -2, 2) * 2) / 2;
    }
  }
  return out;
}

export function typeById(id: string): RelationType | undefined { return TYPES.find(t => t.id === id); }

