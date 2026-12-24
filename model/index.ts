// "You & AI" questionnaire model — entry point.
// Pure ESM, zero dependencies, synchronous, no Node/DOM APIs, no network.
//
// Typical flow:
//   1. getFixedQuestions()                         → show Q1–Q7 (Q8/Q9 with includeOptional)
//   2. for round = 1..totalRounds:
//        step = prepareFollowup(answers, { round, totalRounds })
//        reply = await callAI(step.prompt)          // on failure: question = step.fallback
//        { question, scores } = parseFollowupResponse(reply, step)
//        answers = applyTextScores(answers, scores)
//        show question → push { kind: 'followup', question, optionIds?, text? }
//   3. s = buildScoringPrompt(answers); if (s) answers = applyTextScores(answers, parseScoringResponse(await callAI(s.prompt), s.ids))
//   4. result = buildResult(answers)
//   5. optional: parseInsightResponse(await callAI(buildInsightPrompt(answers, result)))

export * from './types.js';
export const MODEL_VERSION = '1.0.0';
export {
  DIM_IDS, DIMENSIONS, FIXED_QUESTIONS, FAMILIES, TYPES, INSIGHT_RULES, PROBES, LEVEL_CUTS, SIGNATURE_FACTOR,
} from './data.js';
export {
  DEFAULT_ROUNDS, MIN_ROUNDS_FOR_RESULT, MAX_INSIGHTS, MATCH_SPREAD,
  getFixedQuestions, getDimensions, getTypes, getFamilies, getProbes,
  computeProfile, classify, buildInsights, planFollowups, fallbackQuestion, whyFor, buildResult,
} from './engine.js';
export {
  FOLLOWUP_TEMPLATE, SCORING_TEMPLATE, INSIGHT_TEMPLATE, SCORING_RUBRIC, CARE_NOTE,
  prepareFollowup, parseFollowupResponse, applyTextScores, pendingTextAnswers,
  buildScoringPrompt, parseScoringResponse, buildInsightPrompt, parseInsightResponse,
  formatHistory, dimensionGuide, extractJson,
} from './prompts.js';

