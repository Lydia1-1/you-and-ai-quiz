// AI layer. Tries, in order:
//   1) Opened inside Claude (published as an Artifact): claude.use("sample"), on the viewer's own Claude account
//   2) Self-hosted: same-origin /api/ai (server.mjs calls SiliconFlow or the Claude API on the server)
//   3) Neither: null, and the UI shows "Fail to call API" (there are no built-in questions)
//
// Every backend exposes complete(task, payload, prompt, signal) -> raw model text.
// The model module parses that text, so both backends behave the same.

const PERMANENT = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'session_expired']);

// Per task: how hard the model should think. Follow-ups must feel quick; the closing reading can take longer.
const ARTIFACT_OPTS = {
  followup: { modelTier: 'default', effort: 'low' },
  scoring: { modelTier: 'default', effort: 'low' },
  insight: { modelTier: 'default', effort: 'medium' },
};

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

function artifactBackend(sample) {
  const b = {
    kind: 'artifact',
    assistant: 'Claude',
    vendor: 'Claude',
    disabled: false,
    async complete(task, _payload, prompt, signal) {
      if (b.disabled) throw { code: 'disabled' };
      try {
        const { text } = await sample(prompt, { ...(ARTIFACT_OPTS[task] || {}), cache: false, signal });
        return text;
      } catch (e) {
        if (e && PERMANENT.has(e.code)) b.disabled = true;
        throw e;
      }
    },
  };
  return b;
}

function serverBackend(info) {
  return {
    kind: 'server',
    model: info.model,
    assistant: info.assistant || 'the AI',
    vendor: info.vendor || 'the AI service',
    disabled: false,
    // The server rebuilds the prompt itself from the answers, so it never forwards arbitrary text to Claude.
    async complete(task, payload, _prompt, signal) {
      const res = await fetch('api/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ task, ...payload }),
        signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw { code: data.code || 'http_' + res.status, message: data.error || res.statusText };
      return data.text;
    },
  };
}

let detecting = null;
export function detectBackend() {
  if (!detecting) detecting = (async () => {
    if (inClaudeViewer() && typeof window.claude.use === 'function') {
      try {
        const sample = await withTimeout(window.claude.use('sample'), 12000);
        if (sample) return artifactBackend(sample);
      } catch { /* fall through */ }
    }
    try {
      const res = await withTimeout(fetch('api/health', { headers: { accept: 'application/json' } }), 5000);
      if (res && res.ok) {
        const info = await res.json();
        if (info && info.ok) return serverBackend(info);
      }
    } catch { /* fall through */ }
    return null;
  })();
  return detecting;
}

/** Forget the cached result and look for an AI backend again (used by "Try again"). */
export function redetectBackend() {
  detecting = null;
  return detectBackend();
}

export function inClaudeViewer() {
  return typeof window !== 'undefined' && !!window.claude;
}

