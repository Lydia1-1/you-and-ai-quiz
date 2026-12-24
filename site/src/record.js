// Saves a finished questionnaire to the self-hosted server (POST api/record) for the research dashboard.
// It is sent when the result appears and again once the personal note has loaded or failed (same id, so the
// server keeps one record per response). Saving never shows anything to the respondent: failures are only logged.
// Inside Claude (the Artifact version) there is no server to save to, so nothing is sent.
import { inClaudeViewer } from './ai.js';

export function newResponseId() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch { /* older browsers */ }
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function recordResponse(state) {
  if (inClaudeViewer() || !state || !state.rid || typeof fetch !== 'function') return Promise.resolve(false);
  const body = JSON.stringify({
    id: state.rid,
    startedAt: state.startedAt || null,
    answers: state.answers,
    insight: state.insightState === 'done' ? state.insight : null,
    insightState: state.insightState,
  });
  return fetch('api/record', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    keepalive: body.length < 60000, // lets the save finish if the tab closes right away
  }).then((res) => {
    if (!res.ok && res.status !== 404) console.info(`[record] not saved (HTTP ${res.status})`);
    return res.ok;
  }).catch(() => false);
}

