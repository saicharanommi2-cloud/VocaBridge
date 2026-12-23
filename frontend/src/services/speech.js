// VocaBridge Text-to-Speech Service (Web Speech API)
// Works locally where device/browser voices are installed, with clear graceful fallbacks.

const LANG_CODES = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
};

const LANG_PREFIXES = {
  en: ['en-in', 'en-us', 'en-gb', 'en'],
  te: ['te-in', 'te'],
  hi: ['hi-in', 'hi'],
};

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

export function getAvailableVoices() {
  if (!isSpeechSupported()) return [];
  try {
    return window.speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

export function subscribeVoicesChanged(callback) {
  if (!isSpeechSupported()) return () => {};
  const synth = window.speechSynthesis;
  const handler = () => callback(getAvailableVoices());
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', handler);
    return () => synth.removeEventListener('voiceschanged', handler);
  }
  const prev = synth.onvoiceschanged;
  synth.onvoiceschanged = handler;
  return () => {
    synth.onvoiceschanged = prev || null;
  };
}

export function findBestVoice(language = 'en', preferredVoiceURI = '') {
  const voices = getAvailableVoices();
  if (!voices.length) return { voice: null, exactMatch: false };

  if (preferredVoiceURI) {
    const chosen = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (chosen) {
      const langPrefix = language.toLowerCase();
      return {
        voice: chosen,
        exactMatch: chosen.lang.toLowerCase().startsWith(langPrefix),
      };
    }
  }

  const prefixes = LANG_PREFIXES[language] || [language];
  for (const prefix of prefixes) {
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) return { voice: match, exactMatch: true };
  }

  // No matching language voice installed
  return { voice: null, exactMatch: false };
}

export function getVoicesForLanguage(language = 'en') {
  const voices = getAvailableVoices();
  const prefix = language.toLowerCase();
  return voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
}

export function stopSpeaking() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function pauseSpeaking() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.pause();
  } catch {
    // ignore
  }
}

export function resumeSpeaking() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.resume();
  } catch {
    // ignore
  }
}

/**
 * Play a gentle attention chime for emergency phrases using Web Audio API (100% offline)
 */
export function playEmergencyChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [660, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.2);
    });
  } catch {
    // audio context blocked or unsupported
  }
}

export function triggerHaptic(duration = 18) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(duration);
    }
  } catch {
    // ignore
  }
}

export function speakMessage(text, options = {}) {
  const {
    language = 'en',
    rate = 0.9,
    pitch = 1.0,
    voiceURI = '',
    onStart,
    onEnd,
    onError,
  } = options;

  const trimmed = (text || '').trim();
  if (!trimmed) {
    onEnd?.();
    return { supported: isSpeechSupported(), voiceMatched: true };
  }

  if (!isSpeechSupported()) {
    onError?.('Voice output is not supported in this browser. Message is displayed on screen.');
    onEnd?.();
    return { supported: false, voiceMatched: false };
  }

  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = LANG_CODES[language] || 'en-IN';
  utterance.rate = Math.min(2, Math.max(0.4, Number(rate) || 0.9));
  utterance.pitch = Math.min(1.6, Math.max(0.6, Number(pitch) || 1.0));

  const { voice, exactMatch } = findBestVoice(language, voiceURI);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }

  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = (event) => {
    if (event?.error !== 'canceled' && event?.error !== 'interrupted') {
      onError?.('Could not play voice on this device. Message is shown clearly on screen.');
    }
    onEnd?.();
  };

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    onError?.('Voice playback failed. Message is displayed on screen.');
    onEnd?.();
  }

  return {
    supported: true,
    voiceMatched: exactMatch || getAvailableVoices().length === 0,
    missingLanguageVoice: !exactMatch && getAvailableVoices().length > 0,
  };
}
