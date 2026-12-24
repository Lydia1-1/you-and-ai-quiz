// Voice input via the browser's built-in Web Speech API (Chrome, Edge, Safari).
// When it is missing or refused, the UI falls back to typing and suggests the keyboard's dictation key.

const Recognition = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export const voiceSupported = !!Recognition;

const ERROR_TEXT = {
  'not-allowed': 'Microphone access was blocked. Allow the microphone in your browser\u2019s address bar, or type your answer.',
  'service-not-allowed': 'This browser does not allow speech recognition here. Type your answer, or use your keyboard\u2019s dictation key.',
  'audio-capture': 'No microphone was found.',
  network: 'The speech recognition service could not be reached. Try Edge or Safari, or type your answer.',
  'no-speech': 'No speech was detected. Try again?',
  'language-not-supported': 'This browser cannot recognize speech in the selected language.',
};

/**
 * Create a voice session. onText(finalText, interimText) fires as speech is recognized;
 * onState('listening' | 'idle' | 'error', message) reports state changes.
 */
export function createVoiceSession({ onText, onState, lang = 'en-US' }) {
  if (!Recognition) return null;
  let rec = null;
  let finalText = '';
  let listening = false;
  let stoppedByUser = false;

  function start(seed = '') {
    if (listening) return;
    finalText = seed;
    stoppedByUser = false;
    rec = new Recognition();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      onText(finalText, interim);
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted') return;
      listening = false;
      onState('error', ERROR_TEXT[e.error] || 'Speech recognition ran into a problem. You can type your answer instead.');
    };
    rec.onend = () => {
      // Some browsers stop after a pause; keep listening until the user presses Stop
      if (listening && !stoppedByUser) {
        try { rec.start(); return; } catch { /* ignore */ }
      }
      listening = false;
      onText(finalText, '');
      onState('idle');
    };
    try {
      rec.start();
      listening = true;
      onState('listening');
    } catch {
      onState('error', 'Speech recognition could not start. You can type your answer instead.');
    }
  }

  function stop() {
    stoppedByUser = true;
    if (rec) try { rec.stop(); } catch { /* ignore */ }
  }

  return { start, stop, get listening() { return listening; } };
}

