// AI prompts (as single strings) and tolerant parsers for the model's JSON replies.
// Templates use {{placeholders}}; the build* functions fill them for you.

import type {
  Answer, FollowupAnswer, FollowupParse, FollowupQuestion, FollowupStep, Option, PersonalInsight,
  QuizResult, TextScore,
} from './types.js';
import { DIM_IDS, DIMENSIONS, FIXED_QUESTIONS } from './data.js';
import { DEFAULT_ROUNDS, cleanWeights, fallbackQuestion, planFollowups } from './engine.js';

// ---------------------------------------------------------------- templates

/** Shared rubric for scoring free-text / voice answers. Placeholder-free. */
export const SCORING_RUBRIC = `## How to score a free-text answer
The text may be a voice transcript with recognition errors, and may be in any language; read for meaning. For each dimension give a number from -2 to 2 (steps of 0.5) ONLY when the answer gives real evidence; otherwise null. Most answers touch 1–3 dimensions.
- usage: +2 uses AI constantly across many areas; -2 barely uses it.
- dependence: +2 could not manage without AI, it is irreplaceable; -2 would be unaffected without it.
- control: +2 insists on deciding everything, AI must obey; -2 happily lets AI lead or decide.
- emotion: +2 AI strongly affects their feelings or they confide in it; -2 completely emotionally detached.
- stance: +2 treats AI as a someone (partner, friend, companion); 0 a mirror or undecided; -2 purely an object or tool.
- process: +2 cares most about thinking together and keeping their own ideas; -2 only the final result matters.
confidence: 0–1, how clearly the answer reveals the user's attitude. Short, vague, joking or off-topic answers get 0.3 or less.
quote: the most telling phrase from the answer, max 20 words, verbatim (fix obvious transcription errors only; if the answer is not in English, give a faithful English translation). Empty string if nothing usable.
summary: one neutral English sentence (max 20 words) describing the user's attitude.
wellbeingFlag: true if the answer suggests the person may be struggling: hopelessness, feeling worthless or unable to cope, having no one else at all, self-harm or crisis. Ordinary sadness, stress, frustration or mild loneliness is not enough. Otherwise false.
Score the attitude, never the quality of the user's language.`;

const SCORE_OBJECT_SHAPE =
  '{"scores": {"usage": null, "dependence": 1, "control": null, "emotion": 1.5, "stance": 0.5, "process": null}, "confidence": 0.7, "quote": "...", "summary": "...", "wellbeingFlag": false}';

/**
 * Placeholders:
 *  {{dimension_guide}}   one line per dimension (filled from DIMENSIONS)
 *  {{history}}           every answer so far, one per line
 *  {{round}} / {{total_rounds}}
 *  {{probe_title}} {{probe_intent}} {{probe_seed}} {{targets}}
 *  {{format}}            "choice" or "open"
 *  {{format_rules}}      rules specific to the format
 *  {{answers_to_score}}  earlier free-text answers to score, or "(none)"
 *  {{scoring_rubric}}    SCORING_RUBRIC
 *  {{output_shape}}      the JSON shape to return
 */
export const FOLLOWUP_TEMPLATE = `You are the interviewer for "You & AI", an interactive questionnaire about people's relationship with AI. In this call you do two things: write ONE follow-up question for this round, and score the earlier free-text answers listed below.

## The six dimensions
{{dimension_guide}}

## What the user has answered so far
{{history}}

## This round
Round {{round}} of {{total_rounds}}. Topic: {{probe_title}}
What we want to learn: {{probe_intent}}
Reference question (rewrite it, do not copy it): {{probe_seed}}
Dimensions this question should reveal: {{targets}}
Format: {{format}}
{{format_rules}}

## Rules for the question
- Write a SCENE, not a survey item. Put the user in a concrete everyday moment involving AI (a class, a project, a late night, a group chat, a trip) and ask what they would do, say or feel right then. We infer their attitudes from their reactions; we never ask them to rate, describe or explain their relationship with AI, or how much they use, trust or depend on it.
- English only. Scene plus question in at most 50 words, second person, vivid but plain, warm and neutral.
- Make the scene more personal than the reference by building on something the user actually chose or said above (a situation, a choice, a phrase). Keep the reference scene's tension, but never repeat a scene already used, and never reuse the same kind of situation as an earlier follow-up (e.g. two scenes about AI giving a wrong number or fact). Vary the time and place too: if an earlier question or follow-up was set at night, late at night or after midnight, set this one at another time of day (a morning, a lunch break, on the bus, in class, a weekend afternoon).
- The user may answer in another language. When you build on their words, translate or paraphrase them into English; never copy non-English text into the question or options.
- No leading wording, no moral judgement, no "right" answer. Do not diagnose or label the user.
- Never mention dimensions, scores, earlier question numbers or how this questionnaire works. No preamble such as "Because you said…"; just the scene.
- voiceHint: max 8 words, casual, inviting a spoken answer (e.g. "Just say it out loud.").
- emoji: exactly one emoji that illustrates the scene (e.g. 🌙 for a late night, 🎬 for a film project). Put it ONLY in the "emoji" field: no emoji anywhere in the question, options or voiceHint.

## Free-text answers to score
{{answers_to_score}}

{{scoring_rubric}}

## Output
Return ONLY one JSON object, no markdown fences, no commentary, in exactly this shape:
{{output_shape}}`;

const CHOICE_RULES = `- Write exactly 4 options, max 14 words each, each one a concrete reaction in the scene (what they'd do, say or feel), spanning genuinely different attitudes (not four shades of one view). No option should sound like the 'right' one.
- Give each option a "weights" object: keys from the target dimensions (others only if clearly implied), values from -2 to 2 in steps of 0.5. Across the 4 options, cover both directions of each target dimension.`;

const OPEN_RULES = `- This is an open question meant to be answered by voice. End the scene with an easy spoken prompt such as "What goes through your head?" or "What do you do next?", or ask for a real moment from their own life. Do not write options.`;

/**
 * Placeholders: {{dimension_guide}} {{history}} {{answers_to_score}} {{scoring_rubric}} {{output_shape}}
 */
export const SCORING_TEMPLATE = `You are scoring free-text answers for "You & AI", an interactive questionnaire about people's relationship with AI.

## The six dimensions
{{dimension_guide}}

## Context: the user's other answers
{{history}}

## Answers to score
{{answers_to_score}}

{{scoring_rubric}}

## Output
Return ONLY one JSON object, no markdown fences, no commentary, in exactly this shape:
{{output_shape}}`;

/**
 * Placeholders:
 *  {{type_name}} {{type_tagline}} {{type_description}} {{secondary_name}}
 *  {{dimension_scores}}  "Usage 62/100 (Occasional ↔ Everywhere)" lines
 *  {{insights}}          titles + texts of detected patterns, or "(none)"
 *  {{quotes}}            the user's own words from voice/text answers, or "(none)"
 *  {{history}}           every answer
 *  {{care_note}}         CARE_NOTE when result.wellbeingFlag is true, otherwise empty
 */
export const INSIGHT_TEMPLATE = `You are writing the personal reading at the end of "You & AI", a questionnaire that helps people reflect critically on their relationship with AI.

## The user's result
Type: {{type_name}} ("{{type_tagline}}")
Type description: {{type_description}}
Also shows traces of: {{secondary_name}}
Dimension scores (0–100):
{{dimension_scores}}
Patterns detected:
{{insights}}

## The user's own words (from voice or typed answers)
{{quotes}}

## All their answers
{{history}}

## Write
1. "paragraph": 120–200 words, English, second person. Quote 1–2 of the user's own words above in quotation marks (if there are none, refer to specific choices they made). If their words are not in English, quote them in English translation; never include non-English text. Describe their relationship with AI as it shows in their answers, including any tension or contradiction, and end with a gentle challenge. Be honest rather than flattering, curious rather than preachy. Do not diagnose, do not moralize, do not contradict the type.
2. "questions": 1–2 thinking questions tailored to this person, max 30 words each, open-ended, that push them to examine their relationship with AI critically.
{{care_note}}
Return ONLY one JSON object, no markdown fences, no commentary:
{"paragraph": "...", "questions": ["..."]}`;

/** Added to the insight prompt when an answer suggested serious distress (result.wellbeingFlag). */
export const CARE_NOTE = `
## Care
Some answers suggest this person may be going through a hard time. This overrides the instructions above: write with extra warmth, acknowledge what they shared without analysing or dramatising it, replace the challenge with gentle encouragement to lean on people they trust as well as AI, and make the questions supportive rather than probing. Do not diagnose and do not mention hotlines (the page already shows support information).
`;

// ---------------------------------------------------------------- formatting helpers

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in values ? values[k] : m));
}

export function dimensionGuide(): string {
  return DIMENSIONS.map(d => `- ${d.id} (${d.name}; low = ${d.low}, high = ${d.high}): ${d.desc}`).join('\n');
}

/** One line per answer, readable by the model. */
export function formatHistory(answers: Answer[]): string {
  const lines: string[] = [];
  for (const a of answers) {
    if (a.kind === 'fixed') {
      const q = FIXED_QUESTIONS.find(x => x.id === a.questionId);
      if (!q) continue;
      const picked = q.options.filter(o => a.optionIds.includes(o.id)).map(o => o.text);
      if (picked.length) lines.push(`Q${q.id.slice(1)}. ${q.text} → ${picked.join('; ')}`);
    } else {
      const q = a.question;
      const parts: string[] = [];
      const picked = (q.options ?? []).filter(o => a.optionIds?.includes(o.id)).map(o => `"${o.text}"`);
      if (picked.length) parts.push(`chose ${picked.join('; ')}`);
      if (a.text && a.text.trim()) parts.push(`said: "${a.text.trim()}"`);
      lines.push(`Follow-up ${q.round} [${q.id}]. ${q.text} → ${a.skipped ? '(skipped)' : parts.join(' / ') || '(skipped)'}`);
    }
  }
  return lines.join('\n') || '(nothing yet)';
}

/** Follow-up answers that have text but no score yet. */
export function pendingTextAnswers(answers: Answer[]): FollowupAnswer[] {
  return answers.filter((a): a is FollowupAnswer =>
    a.kind === 'followup' && !a.skipped && !!a.text && a.text.trim().length > 0 && !a.textScore);
}

function formatToScore(pending: FollowupAnswer[]): string {
  if (!pending.length) return '(none)';
  return pending.map(a => `[${a.question.id}] Question: ${a.question.text}\nAnswer: "${a.text!.trim()}"`).join('\n\n');
}

function scoresShape(ids: string[]): string {
  if (!ids.length) return '{}';
  return '{' + ids.map(id => `"${id}": ${SCORE_OBJECT_SHAPE}`).join(', ') + '}';
}

// ---------------------------------------------------------------- follow-up step

/**
 * Everything the UI needs for one follow-up round, or null when there is nothing left to ask.
 * Send `prompt` to the AI, then pass the reply to parseFollowupResponse. If the call fails, show `fallback`.
 */
export function prepareFollowup(answers: Answer[], opts: { round: number; totalRounds?: number }): FollowupStep | null {
  const total = opts.totalRounds ?? DEFAULT_ROUNDS;
  if (opts.round < 1 || opts.round > total) return null;
  const probe = planFollowups(answers, { totalRounds: total })[0];
  if (!probe) return null;
  const fallback = fallbackQuestion(probe, answers, opts.round);
  const pending = pendingTextAnswers(answers);
  const scoringIds = pending.map(a => a.question.id);
  const optionsShape = probe.format === 'choice'
    ? ', "options": [{"id": "a", "text": "...", "weights": {"control": 1.5, "process": -1}}, {"id": "b", ...}, {"id": "c", ...}, {"id": "d", ...}]'
    : '';
  const outputShape = `{"question": "..."${optionsShape}, "voiceHint": "...", "emoji": "one emoji for the scene", "scores": ${scoresShape(scoringIds)}}`;
  const prompt = fill(FOLLOWUP_TEMPLATE, {
    dimension_guide: dimensionGuide(),
    history: formatHistory(answers),
    round: String(opts.round),
    total_rounds: String(total),
    probe_title: probe.title,
    probe_intent: probe.intent,
    probe_seed: probe.seed,
    targets: probe.targets.join(', '),
    format: probe.format,
    format_rules: probe.format === 'choice' ? CHOICE_RULES : OPEN_RULES,
    answers_to_score: formatToScore(pending),
    scoring_rubric: SCORING_RUBRIC,
    output_shape: outputShape,
  });
  return { probe, fallback, prompt, scoringIds };
}

// ---------------------------------------------------------------- parsing

/**
 * Pulls the first parseable JSON object out of a model reply.
 * Tolerates code fences, text before/after, stray braces in that text, and a reply
 * that stops before its last closing brackets (e.g. a nested object closed one level short).
 */
export function extractJson(text: string): any | null {
  if (typeof text !== 'string') return null;
  const t = text.replace(/```(?:json|JSON)?/g, '');
  const asObject = (s: string): any | null => {
    try {
      const v = JSON.parse(s);
      return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    } catch { return null; }
  };
  for (let start = t.indexOf('{'); start >= 0; start = t.indexOf('{', start + 1)) {
    const stack: string[] = [];
    let inStr = false, esc = false, closed = false;
    for (let i = start; i < t.length; i++) {
      const ch = t[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']');
      else if (ch === '}' || ch === ']') {
        if (stack.pop() !== ch) break; // mismatched bracket: not this start
        if (stack.length === 0) {
          closed = true;
          const v = asObject(t.slice(start, i + 1));
          if (v) return v;
          break;
        }
      }
    }
    if (!closed && !inStr && stack.length) {
      const v = asObject(t.slice(start).trimEnd().replace(/,$/, '') + stack.reverse().join(''));
      if (v) return v;
    }
  }
  return null;
}

function str(x: unknown, max: number): string {
  return typeof x === 'string' ? x.trim().slice(0, max) : '';
}

export function cleanTextScore(x: any): TextScore | null {
  if (!x || typeof x !== 'object') return null;
  // Expected shape is { scores: {...dims}, confidence, ... }. Real models sometimes drop the "scores"
  // wrapper (dims at the top level) or put the other fields inside "scores"; accept both.
  const raw = x.scores && typeof x.scores === 'object' ? x.scores : DIM_IDS.some(d => d in x) ? x : null;
  if (!raw) return null;
  const scores: TextScore['scores'] = {};
  for (const d of DIM_IDS) {
    const v = raw[d];
    scores[d] = typeof v === 'number' && isFinite(v) ? Math.max(-2, Math.min(2, v)) : null;
  }
  const meta = (k: string) => (x[k] !== undefined ? x[k] : raw[k]);
  const conf = Number(meta('confidence'));
  return {
    scores,
    confidence: isFinite(conf) ? Math.max(0, Math.min(1, conf)) : 0.5,
    quote: str(meta('quote'), 200),
    summary: str(meta('summary'), 200),
    wellbeingFlag: meta('wellbeingFlag') === true,
  };
}

function cleanScoreMap(raw: any, ids: string[]): Record<string, TextScore> {
  const out: Record<string, TextScore> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of ids) {
    const s = cleanTextScore(raw[id]);
    if (s) out[id] = s;
  }
  return out;
}

// Emoji and their joiners/modifiers. Stripped from question and option text: the scene emoji has its own field.
const EMOJI_RE = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}\u20E3\uFE0F\u200D])+/gu;
const PLACEHOLDER_RE = /^(?:placeholder|tbd|todo|n\/?a|none|null|undefined|option(?:\s*[a-e1-5])?|\.{2,}|…|-+)$/i;

/** First emoji found in a string, or ''. */
function firstEmoji(x: string): string {
  const m = x.match(EMOJI_RE);
  return m ? m[0].slice(0, 8) : '';
}

/** Removes emoji, then tidies the spaces they leave behind (also before punctuation). */
function stripEmoji(x: string): string {
  return x.replace(EMOJI_RE, ' ').replace(/[ \t]{2,}/g, ' ').replace(/ +([?.!,;:])/g, '$1').trim();
}

/**
 * Keeps the usable options: drops ones with empty or placeholder text, no valid weights, or a
 * duplicate text. Accepts 3–5 survivors (the prompt asks for 4; real models sometimes pad a 5th).
 */
function cleanOptions(raw: any): Option[] | null {
  if (!Array.isArray(raw)) return null;
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const seen = new Set<string>();
  const kept: { text: string; weights: ReturnType<typeof cleanWeights> }[] = [];
  for (const o of raw.slice(0, 8)) {
    const text = stripEmoji(str(o?.text, 120));
    const weights = cleanWeights(o?.weights);
    const key = text.toLowerCase();
    if (!text || PLACEHOLDER_RE.test(text) || Object.keys(weights).length === 0 || seen.has(key)) continue;
    seen.add(key);
    kept.push({ text, weights });
  }
  if (kept.length < 3) return null;
  return kept.slice(0, 5).map((o, i) => ({ id: ids[i], ...o }));
}

/** First emoji-like grapheme of a string (max 8 UTF-16 units), or '' if it contains letters or digits. */
function pickEmoji(x: unknown): string {
  if (typeof x !== 'string') return '';
  const t = x.trim();
  if (!t || /[A-Za-z0-9]/.test(t)) return '';
  return Array.from(t).slice(0, 2).join('').slice(0, 8);
}

/** Turns the AI reply into a question to show plus scores for earlier text answers. Never throws. */
export function parseFollowupResponse(aiText: string, step: FollowupStep): FollowupParse {
  const j = extractJson(aiText);
  const scores = cleanScoreMap(j?.scores, step.scoringIds);
  const rawText = str(j?.question, 400);
  const text = stripEmoji(rawText);
  if (!text) return { question: step.fallback, scores, ok: false };
  const base: FollowupQuestion = {
    ...step.fallback,
    text,
    format: step.probe.format,
    voiceHint: stripEmoji(str(j?.voiceHint, 120)) || step.probe.voiceHint,
    emoji: pickEmoji(j?.emoji) || firstEmoji(rawText) || step.probe.emoji,
    source: 'ai',
  };
  if (step.probe.format === 'choice') {
    const options = cleanOptions(j?.options);
    if (!options) return { question: step.fallback, scores, ok: false };
    return { question: { ...base, options }, scores, ok: true };
  }
  const { options: _drop, ...open } = base;
  return { question: open, scores, ok: true };
}

/** Returns a new answers array with text scores attached (keyed by FollowupQuestion.id). */
export function applyTextScores(answers: Answer[], scores: Record<string, TextScore>): Answer[] {
  return answers.map(a => (a.kind === 'followup' && scores[a.question.id] ? { ...a, textScore: scores[a.question.id] } : a));
}

// ---------------------------------------------------------------- batch scoring

/** One call that scores every unscored text answer. Returns null when there is nothing to score. */
export function buildScoringPrompt(answers: Answer[]): { prompt: string; ids: string[] } | null {
  const pending = pendingTextAnswers(answers);
  if (!pending.length) return null;
  const ids = pending.map(a => a.question.id);
  const prompt = fill(SCORING_TEMPLATE, {
    dimension_guide: dimensionGuide(),
    history: formatHistory(answers.filter(a => !pending.includes(a as FollowupAnswer))),
    answers_to_score: formatToScore(pending),
    scoring_rubric: SCORING_RUBRIC,
    output_shape: `{"scores": ${scoresShape(ids)}}`,
  });
  return { prompt, ids };
}

export function parseScoringResponse(aiText: string, ids: string[]): Record<string, TextScore> {
  return cleanScoreMap(extractJson(aiText)?.scores, ids);
}

// ---------------------------------------------------------------- personal reading

export function buildInsightPrompt(answers: Answer[], result: QuizResult): string {
  const t = result.primary.type;
  return fill(INSIGHT_TEMPLATE, {
    type_name: t.name,
    type_tagline: t.tagline,
    type_description: t.description,
    secondary_name: result.secondary.type.name,
    dimension_scores: result.dimensions.map(d => `- ${d.name} ${d.score}/100 (${d.low} ↔ ${d.high})`).join('\n'),
    insights: result.insights.map(i => `- ${i.title}: ${i.text}`).join('\n') || '(none)',
    quotes: result.quotes.map(q => `- "${q}"`).join('\n')
      || answers.filter((a): a is FollowupAnswer => a.kind === 'followup' && !!a.text?.trim())
        .map(a => `- "${a.text!.trim().slice(0, 300)}"`).join('\n')
      || '(none)',
    history: formatHistory(answers),
    care_note: result.wellbeingFlag ? CARE_NOTE : '',
  });
}

export function parseInsightResponse(aiText: string): PersonalInsight | null {
  const j = extractJson(aiText);
  const paragraph = str(j?.paragraph, 2000);
  if (!paragraph) return null;
  const questions = Array.isArray(j?.questions)
    ? j.questions.map((q: unknown) => str(q, 300)).filter(Boolean).slice(0, 2)
    : [];
  return { paragraph, questions };
}

