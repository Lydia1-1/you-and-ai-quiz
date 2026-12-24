// Hand-written answer sets for each type (q1..q10, scene version). Used to calibrate and test.
export const PERSONAS = {
  commander: [
    { q1: 'abf', q2: 'a', q3: 'b', q4: 'a', q5: 'b', q6: 'c', q7: 'c', q8: 'b', q9: 'b', q10: 'd' },
    { q1: 'af', q2: 'a', q3: 'c', q4: 'a', q5: 'b', q6: 'd', q7: 'e', q8: 'b', q9: 'b', q10: 'a' },
    { q1: 'abcf', q2: 'a', q3: 'b', q4: 'b', q5: 'ab', q6: 'c', q7: 'd', q8: 'a', q9: 'c', q10: 'd' },
  ],
  delegator: [
    { q1: 'abf', q2: 'a', q3: 'b', q4: 'd', q5: 'bd', q6: 'c', q7: 'a', q8: 'a', q9: 'd', q10: 'd' },
    { q1: 'abdf', q2: 'a', q3: 'b', q4: 'b', q5: 'd', q6: 'd', q7: 'd', q8: 'a', q9: 'c', q10: 'a' },
    { q1: 'bf', q2: 'e', q3: 'a', q4: 'b', q5: 'bd', q6: 'c', q7: 'a', q8: 'b', q9: 'd', q10: 'd' },
  ],
  cocreator: [
    { q1: 'acdf', q2: 'b', q3: 'c', q4: 'c', q5: 'ac', q6: 'c', q7: 'b', q8: 'a', q9: 'c', q10: 'a' },
    { q1: 'acf', q2: 'b', q3: 'c', q4: 'b', q5: 'c', q6: 'c', q7: 'b', q8: 'b', q9: 'b', q10: 'd' },
    { q1: 'abcdf', q2: 'b', q3: 'c', q4: 'c', q5: 'ac', q6: 'b', q7: 'c', q8: 'a', q9: 'c', q10: 'c' },
  ],
  explorer: [
    { q1: 'ac', q2: 'b', q3: 'b', q4: 'd', q5: 'a', q6: 'c', q7: 'b', q8: 'c', q9: 'b', q10: 'a' },
    { q1: 'acd', q2: 'b', q3: 'c', q4: 'd', q5: 'ad', q6: 'c', q7: 'a', q8: 'b', q9: 'b', q10: 'd' },
    { q1: 'c', q2: 'e', q3: 'b', q4: 'd', q5: 'a', q6: 'd', q7: 'b', q8: 'c', q9: 'a', q10: 'a' },
  ],
  reflector: [
    { q1: 'ad', q2: 'c', q3: 'c', q4: 'c', q5: 'c', q6: 'b', q7: 'e', q8: 'b', q9: 'b', q10: 'c' },
    { q1: 'acde', q2: 'c', q3: 'c', q4: 'a', q5: 'c', q6: 'c', q7: 'c', q8: 'b', q9: 'c', q10: 'c' },
    { q1: 'de', q2: 'c', q3: 'b', q4: 'c', q5: 'ac', q6: 'b', q7: 'b', q8: 'c', q9: 'b', q10: 'd' },
  ],
  confidant: [
    { q1: 'ade', q2: 'd', q3: 'a', q4: 'd', q5: 'c', q6: 'b', q7: 'b', q8: 'b', q9: 'e', q10: 'b' },
    { q1: 'e', q2: 'd', q3: 'a', q4: 'b', q5: 'c', q6: 'a', q7: 'c', q8: 'c', q9: 'e', q10: 'b' },
    { q1: 'ae', q2: 'c', q3: 'a', q4: 'b', q5: 'a', q6: 'b', q7: 'e', q8: 'c', q9: 'e', q10: 'c' },
  ],
  observer: [
    { q1: 'a', q2: 'a', q3: 'd', q4: 'a', q5: 'b', q6: 'd', q7: 'e', q8: 'd', q9: 'a', q10: 'a' },
    { q1: 'g', q2: 'e', q3: 'd', q4: 'b', q5: 'b', q6: 'c', q7: 'e', q8: 'd', q9: 'a', q10: 'd' },
    { q1: 'ab', q2: 'a', q3: 'b', q4: 'a', q5: 'b', q6: 'd', q7: 'c', q8: 'c', q9: 'a', q10: 'a' },
  ],
  symbiont: [
    { q1: 'abcdef', q2: 'b', q3: 'a', q4: 'd', q5: 'abcd', q6: 'b', q7: 'a', q8: 'a', q9: 'd', q10: 'b' },
    { q1: 'acdef', q2: 'd', q3: 'c', q4: 'b', q5: 'acd', q6: 'b', q7: 'b', q8: 'a', q9: 'e', q10: 'c' },
    { q1: 'abdef', q2: 'b', q3: 'a', q4: 'b', q5: 'acd', q6: 'a', q7: 'a', q8: 'a', q9: 'd', q10: 'b' },
  ],
};

export function toAnswers(p) {
  return Object.keys(p).map(q => ({ kind: 'fixed', questionId: q, optionIds: p[q].split('') }));
}

