// End-to-end flow with a mocked AI: fixed answers → 4 follow-up rounds → batch scoring → result → insight prompt.
import * as M from '../dist/index.js';
import assert from 'node:assert/strict';
let answers = [
  { kind: 'fixed', questionId: 'q1', optionIds: ['a', 'c', 'e'] },
  { kind: 'fixed', questionId: 'q2', optionIds: ['a'] },
  { kind: 'fixed', questionId: 'q3', optionIds: ['a'] },
  { kind: 'fixed', questionId: 'q4', optionIds: ['c'] },
  { kind: 'fixed', questionId: 'q5', optionIds: ['a', 'c'] },
  { kind: 'fixed', questionId: 'q6', optionIds: ['b'] },
  { kind: 'fixed', questionId: 'q7', optionIds: ['b'] },
];
console.log('Plan:', M.planFollowups(answers).map(p => p.id).join(' → '));
const mockAI = (prompt, round) => {
  if (round === 2) return 'not json at all';                       // simulate a broken reply
  const ids = [...prompt.matchAll(/^\[(fu\d+)\] Question/gm)].map(m => m[1]);
  const scores = Object.fromEntries(ids.map(id => [id, { scores: { emotion: 1.5, stance: 1, usage: null }, confidence: 0.8, quote: 'it felt like being brushed off', summary: 'Emotionally invested.', wellbeingFlag: false }]));
  const isChoice = prompt.includes('Format: choice');
  return '```json\n' + JSON.stringify({
    question: `Personal question for round ${round}?`,
    ...(isChoice ? { options: [
      { id: 'a', text: 'Opt A', weights: { control: 2, process: 1 } },
      { id: 'b', text: 'Opt B', weights: { control: -2, bogus: 3 } },
      { id: 'c', text: 'Opt C', weights: { process: 7 } },
      { id: 'd', text: 'Opt D', weights: { emotion: 0.5 } }] } : {}),
    voiceHint: 'Just talk.', scores }) + '\n```';
};
for (let round = 1; round <= M.DEFAULT_ROUNDS; round++) {
  const step = M.prepareFollowup(answers, { round, totalRounds: M.DEFAULT_ROUNDS });
  assert.ok(step, 'step exists');
  assert.ok(!/\{\{\w+\}\}/.test(step.prompt), 'no unfilled placeholders');
  const parsed = M.parseFollowupResponse(mockAI(step.prompt, round), step);
  answers = M.applyTextScores(answers, parsed.scores);
  const q = parsed.question;
  console.log(`R${round} [${step.probe.id}] ok=${parsed.ok} src=${q.source} fmt=${q.format} scored=${Object.keys(parsed.scores).join(',') || '-'}\n   why: ${q.why}\n   q: ${q.text}`);
  if (q.options) assert.equal(q.options.length, 4);
  if (q.source === 'ai' && q.options) { assert.equal(q.options[1].weights.bogus, undefined); assert.equal(q.options[2].weights.process, 2); }
  // user answers: choice → tap option b; open → speaks
  answers.push(q.format === 'choice' && round !== 3
    ? { kind: 'followup', question: q, optionIds: ['b'] }
    : { kind: 'followup', question: q, text: 'Honestly I felt a bit hurt, like it did not care. Then I remembered it is a program.' });
}
assert.equal(M.prepareFollowup(answers, { round: 5, totalRounds: 4 }), null);
const s = M.buildScoringPrompt(answers);
console.log('Batch scoring ids:', s?.ids);
if (s) answers = M.applyTextScores(answers, M.parseScoringResponse(JSON.stringify({ scores: Object.fromEntries(s.ids.map(id => [id, { scores: { emotion: 2, stance: 0.5 }, confidence: 0.9, quote: 'like it did not care', summary: 'Hurt by it.', wellbeingFlag: false }])) }), s.ids));
assert.equal(M.buildScoringPrompt(answers), null, 'all scored');
const r = M.buildResult(answers);
console.log('Result:', r.primary.type.name, r.primary.match + '%', '| also', r.secondary.type.name, '| family', r.family.name);
console.log('Dims:', r.dimensions.map(d => `${d.name}=${d.score}(${d.level})`).join(', '));
console.log('Insights:', r.insights.map(i => i.id).join(', '));
console.log('Quotes:', r.quotes);
const ip = M.buildInsightPrompt(answers, r);
assert.ok(!/\{\{\w+\}\}/.test(ip));
console.log('Insight parse:', M.parseInsightResponse('Sure! {"paragraph": "You said \\"x\\"...", "questions": ["Q1?", "Q2?", "Q3?"]}'));
assert.equal(M.parseInsightResponse('nope'), null);
console.log('\n--- sample follow-up prompt (round 1) ---\n' + M.prepareFollowup(answers.slice(0, 7), { round: 1 }).prompt.slice(0, 1800));
console.log('\nALL ASSERTIONS PASSED');

// ---- skipped follow-ups, determinism, lenient parsing
{
  const base = answers.slice(0, 7);
  const s1 = M.prepareFollowup(base, { round: 1 });
  const s1b = M.prepareFollowup(base, { round: 1 });
  assert.equal(s1.prompt, s1b.prompt, 'prompt is deterministic');
  const withSkip = [...base, { kind: 'followup', question: s1.fallback, skipped: true, mode: 'choice' }];
  assert.deepEqual(M.computeProfile(withSkip).scores, M.computeProfile(base).scores, 'skip = no information');
  const s2 = M.prepareFollowup(withSkip, { round: 2 });
  assert.notEqual(s2.probe.id, s1.probe.id, 'skipped probe not repeated');
  assert.equal(M.buildResult(withSkip).answeredFollowups, 0);
  assert.ok(M.formatHistory(withSkip).includes('(skipped)'));
  const messy = 'Here you go {not json} — ```json\n{"question": "Why {really}?", "voiceHint": "Talk \\"freely\\"", "scores": {}}\n``` hope that helps }';
  assert.equal(M.extractJson(messy).question, 'Why {really}?');
  assert.equal(M.extractJson('no json'), null);
  console.log('SKIP / DETERMINISM / PARSING ASSERTIONS PASSED');
}

// ---- real-model quirks seen with DeepSeek on SiliconFlow (2026-10-31)
{
  // root object left open: "scores" closed one level short
  const short = '{"question": "Q?", "voiceHint": "Say it", "scores": {"fu1": {"scores": {"usage": null, "emotion": 1.5, "confidence": 0.75, "quote": "aren\'t mine", "summary": "s", "wellbeingFlag": true}}}';
  const j = M.extractJson(short);
  assert.equal(j.question, 'Q?', 'repairs a reply missing its last brace');
  const ts = M.parseScoringResponse(JSON.stringify({ scores: j.scores }), ['fu1']).fu1;
  assert.equal(ts.confidence, 0.75, 'reads confidence nested inside scores');
  assert.equal(ts.wellbeingFlag, true, 'reads wellbeingFlag nested inside scores');
  assert.equal(ts.quote, "aren't mine");
  const flat = M.parseScoringResponse('{"scores": {"fu1": {"usage": null, "emotion": 1.5, "confidence": 0.6, "quote": "q", "summary": "s", "wellbeingFlag": false}}}', ['fu1']).fu1;
  assert.equal(flat.scores.emotion, 1.5, 'accepts scores without the "scores" wrapper');
  assert.equal(flat.confidence, 0.6);
  assert.equal(M.extractJson('{"a": [1, 2').a.length, 2, 'closes an open array too');
  assert.equal(M.extractJson('{"a": "unterminated'), null, 'does not invent a closing quote');
  // care note only when the result is flagged
  const base = answers.slice(0, 7);
  const flagged = [...base, { kind: 'followup', question: M.prepareFollowup(base, { round: 1 }).fallback, text: 'I feel hopeless lately',
    textScore: { scores: { emotion: 2 }, confidence: 0.9, quote: 'I feel hopeless lately', summary: 's', wellbeingFlag: true } }];
  assert.ok(M.buildInsightPrompt(flagged, M.buildResult(flagged)).includes('## Care'));
  assert.ok(!M.buildInsightPrompt(base, M.buildResult(base)).includes('## Care'));
  console.log('REAL-MODEL QUIRK ASSERTIONS PASSED');
}

// ---- real-model quirks found in the v2 retest: padded placeholder option, emoji inside the question
{
  const ans = [{ kind: 'fixed', questionId: 'q2', optionIds: ['a'] }];
  const probe = M.getProbes().find(p => p.id === 'trust_check');
  const step = { probe, fallback: M.fallbackQuestion(probe, ans, 1), prompt: '', scoringIds: [] };
  const reply = JSON.stringify({
    question: 'The night before your talk 🎤, AI hands you a neat number. What do you do with it? 📊',
    options: [
      { text: 'Check it 🔍', weights: { control: 1.5 } },
      { text: 'Use it', weights: { control: -1 } },
      { text: 'Ask a friend', weights: { dependence: -1 } },
      { text: 'Drop it', weights: { emotion: -0.5 } },
      { text: 'placeholder', weights: {} },
    ],
    voiceHint: 'Just say it 🙂', emoji: '', scores: {},
  });
  const out = M.parseFollowupResponse(reply, step);
  assert.equal(out.ok, true, 'padded 5th option is dropped, not fatal');
  assert.equal(out.question.options.length, 4);
  assert.deepEqual(out.question.options.map(o => o.id), ['a', 'b', 'c', 'd']);
  assert.equal(out.question.text, 'The night before your talk, AI hands you a neat number. What do you do with it?');
  assert.equal(out.question.options[0].text, 'Check it');
  assert.equal(out.question.voiceHint, 'Just say it');
  assert.equal(out.question.emoji, '🎤', 'empty emoji field falls back to the first emoji in the text');
  const three = M.parseFollowupResponse(JSON.stringify({ question: 'Q?', emoji: '🌙', options: [
    { text: 'A', weights: { control: 1 } }, { text: 'a', weights: { control: 1 } }, { text: 'B', weights: { control: -1 } }, { text: '', weights: { control: 1 } }] }), step);
  assert.equal(three.ok, false, 'fewer than 3 usable options (after de-dup) is rejected');
  const flag = M.parseFollowupResponse(JSON.stringify({ question: '👋🏽 Hi there 🇬🇧!', emoji: '🌙', options: [
    { text: 'A', weights: { control: 1 } }, { text: 'B', weights: { control: -1 } }, { text: 'C', weights: { emotion: 1 } }] }), step);
  assert.equal(flag.ok, true); assert.equal(flag.question.text, 'Hi there!'); assert.equal(flag.question.emoji, '🌙');
  console.log('V2 RETEST QUIRK ASSERTIONS PASSED');
}

