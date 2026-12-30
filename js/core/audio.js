/* ==========================================================================
   TRIPLE 20 — Audio (Web Audio API), Vibrations & Synthèse vocale
   ========================================================================== */

let audioCtx = null;
let noiseBuffer = null;
let currentSettings = {
  soundEnabled: true,
  soundVolume: 0.7,
  hapticsEnabled: true,
  voiceEnabled: false,
  voiceLang: 'fr-FR',
  voiceURI: '',
  voiceRate: 1.05
};

let voiceListeners = [];

function getContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  noiseBuffer = buffer;
  return buffer;
}

export function updateAudioSettings(settings) {
  currentSettings = { ...currentSettings, ...settings };
  if (!currentSettings.voiceEnabled) {
    stopSpeech();
  }
}

function playTone(ctx, { freq, endFreq = null, type = 'sine', start = 0, duration = 0.1, gain = 0.25 }) {
  const now = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  const vol = Math.max(0.0001, gain * currentSettings.soundVolume);
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(vol, now + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playThud(ctx, { pitch = 175, filterFreq = 900, gain = 0.34, start = 0 } = {}) {
  const now = ctx.currentTime + start;

  // Corps de l'impact dans le sisal
  playTone(ctx, {
    freq: pitch,
    endFreq: Math.max(45, pitch * 0.36),
    type: 'triangle',
    start,
    duration: 0.075,
    gain
  });

  // Petite attaque sèche filtrée
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterFreq, now);

  const amp = ctx.createGain();
  const vol = Math.max(0.0001, gain * 0.45 * currentSettings.soundVolume);
  amp.gain.setValueAtTime(vol, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start(now);
  src.stop(now + 0.05);
}

export function playSound(kind) {
  if (!currentSettings.soundEnabled || currentSettings.soundVolume <= 0) return;
  const ctx = getContext();
  if (!ctx) return;

  switch (kind) {
    case 'single':
      playThud(ctx, { pitch: 185, filterFreq: 950, gain: 0.35 });
      break;

    case 'miss':
      playThud(ctx, { pitch: 96, filterFreq: 340, gain: 0.28 });
      break;

    case 'double':
      playThud(ctx, { pitch: 205, filterFreq: 1100, gain: 0.32 });
      playTone(ctx, { freq: 587.33, type: 'sine', start: 0.02, duration: 0.14, gain: 0.16 });
      break;

    case 'triple':
      playThud(ctx, { pitch: 220, filterFreq: 1250, gain: 0.34 });
      playTone(ctx, { freq: 587.33, type: 'sine', start: 0.015, duration: 0.12, gain: 0.15 });
      playTone(ctx, { freq: 880, type: 'sine', start: 0.065, duration: 0.18, gain: 0.18 });
      break;

    case 't20':
      playThud(ctx, { pitch: 232, filterFreq: 1350, gain: 0.36 });
      playTone(ctx, { freq: 587.33, type: 'triangle', start: 0.015, duration: 0.14, gain: 0.15 });
      playTone(ctx, { freq: 880, type: 'triangle', start: 0.06, duration: 0.18, gain: 0.17 });
      playTone(ctx, { freq: 1174.66, type: 'sine', start: 0.105, duration: 0.24, gain: 0.17 });
      break;

    case 't20Double':
      playThud(ctx, { pitch: 242, filterFreq: 1450, gain: 0.36 });
      playTone(ctx, { freq: 659.25, type: 'triangle', start: 0.015, duration: 0.14, gain: 0.16 });
      playTone(ctx, { freq: 987.77, type: 'triangle', start: 0.055, duration: 0.17, gain: 0.17 });
      playTone(ctx, { freq: 1318.5, type: 'sine', start: 0.095, duration: 0.22, gain: 0.18 });
      playTone(ctx, { freq: 1567.98, type: 'sine', start: 0.14, duration: 0.26, gain: 0.14 });
      break;

    case 'bull':
      playThud(ctx, { pitch: 210, filterFreq: 1050, gain: 0.34 });
      playTone(ctx, { freq: 523.25, type: 'triangle', start: 0.02, duration: 0.16, gain: 0.18 });
      playTone(ctx, { freq: 659.25, type: 'triangle', start: 0.075, duration: 0.18, gain: 0.16 });
      break;

    case 'bullseye':
      playThud(ctx, { pitch: 230, filterFreq: 1300, gain: 0.36 });
      playTone(ctx, { freq: 523.25, type: 'triangle', start: 0.02, duration: 0.18, gain: 0.18 });
      playTone(ctx, { freq: 659.25, type: 'triangle', start: 0.07, duration: 0.2, gain: 0.18 });
      playTone(ctx, { freq: 783.99, type: 'sine', start: 0.12, duration: 0.28, gain: 0.2 });
      break;

    case 'bust':
      playTone(ctx, { freq: 240, endFreq: 195, type: 'sawtooth', start: 0, duration: 0.14, gain: 0.12 });
      playTone(ctx, { freq: 185, endFreq: 120, type: 'sawtooth', start: 0.12, duration: 0.24, gain: 0.14 });
      break;

    case 'ton':
      playTone(ctx, { freq: 523.25, type: 'triangle', start: 0.02, duration: 0.14, gain: 0.16 });
      playTone(ctx, { freq: 659.25, type: 'triangle', start: 0.08, duration: 0.16, gain: 0.18 });
      playTone(ctx, { freq: 1046.5, type: 'sine', start: 0.14, duration: 0.26, gain: 0.18 });
      break;

    case 'max180':
      playThud(ctx, { pitch: 248, filterFreq: 1500, gain: 0.36 });
      // Arpège brillant
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((freq, i) => {
        playTone(ctx, {
          freq,
          type: i < 3 ? 'triangle' : 'sine',
          start: 0.02 + i * 0.052,
          duration: i === 5 ? 0.42 : 0.24,
          gain: i === 5 ? 0.16 : 0.17
        });
      });
      // Accord final chaleureux
      [523.25, 783.99, 1046.5].forEach((freq) => {
        playTone(ctx, { freq, type: 'triangle', start: 0.28, duration: 0.52, gain: 0.12 });
      });
      break;

    case 'win':
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        playTone(ctx, {
          freq,
          type: 'triangle',
          start: i * 0.09,
          duration: i === 3 ? 0.5 : 0.22,
          gain: 0.2
        });
      });
      break;

    case 'undo':
      playTone(ctx, { freq: 360, endFreq: 250, type: 'sine', start: 0, duration: 0.065, gain: 0.12 });
      break;

    case 'next':
      playTone(ctx, { freq: 440, endFreq: 560, type: 'sine', start: 0, duration: 0.06, gain: 0.11 });
      break;

    case 'tick':
      playTone(ctx, { freq: 720, type: 'sine', start: 0, duration: 0.03, gain: 0.06 });
      break;

    default:
      break;
  }
}

/* ---------- Retour haptique ---------- */
export function supportsHaptics() {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function vibrate(kind = 'tap') {
  if (!currentSettings.hapticsEnabled || !supportsHaptics()) return;
  try {
    switch (kind) {
      case 'tap': navigator.vibrate(10); break;
      case 'double': navigator.vibrate([12, 24, 14]); break;
      case 'triple': navigator.vibrate([16, 22, 20]); break;
      case 't20': navigator.vibrate([18, 22, 24, 18, 28]); break;
      case 't20Double': navigator.vibrate([20, 20, 26, 20, 34]); break;
      case 'max180': navigator.vibrate([24, 24, 30, 24, 42, 24, 65]); break;
      case 'bull': navigator.vibrate([18, 20, 26]); break;
      case 'miss': navigator.vibrate(6); break;
      case 'bust': navigator.vibrate([35, 30, 50]); break;
      case 'next': navigator.vibrate(14); break;
      case 'win': navigator.vibrate([25, 35, 25, 35, 65]); break;
      default: navigator.vibrate(10); break;
    }
  } catch {
    // Ignoré silencieusement sur les navigateurs qui bloquent la vibration
  }
}

/* ---------- Synthèse vocale (non-bloquante) ---------- */
export function supportsSpeech() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function stopSpeech() {
  if (!supportsSpeech()) return;
  try {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignoré
  }
}

export function getAvailableVoices() {
  if (!supportsSpeech()) return [];
  const voices = window.speechSynthesis.getVoices() || [];
  return voices
    .filter((v) => v.lang && (v.lang.toLowerCase().startsWith('fr') || v.lang.toLowerCase().startsWith('en')))
    .sort((a, b) => {
      const aFr = a.lang.toLowerCase().startsWith('fr') ? 0 : 1;
      const bFr = b.lang.toLowerCase().startsWith('fr') ? 0 : 1;
      if (aFr !== bFr) return aFr - bFr;
      return a.name.localeCompare(b.name);
    });
}

export function onVoicesChanged(callback) {
  if (!supportsSpeech()) return () => {};
  voiceListeners.push(callback);
  window.speechSynthesis.onvoiceschanged = () => {
    voiceListeners.forEach((fn) => {
      try { fn(); } catch { /* noop */ }
    });
  };
  return () => {
    voiceListeners = voiceListeners.filter((fn) => fn !== callback);
  };
}

export function speak(text, { force = false } = {}) {
  if (!supportsSpeech()) return;
  if (!force && !currentSettings.voiceEnabled) return;
  const clean = String(text || '').trim();
  if (!clean) return;

  stopSpeech();

  try {
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = currentSettings.voiceLang || 'fr-FR';
    utter.rate = Math.min(1.5, Math.max(0.7, Number(currentSettings.voiceRate) || 1.05));
    utter.volume = Math.min(1, Math.max(0, Number(currentSettings.soundVolume) || 0.8));

    const voices = window.speechSynthesis.getVoices() || [];
    if (currentSettings.voiceURI) {
      const exact = voices.find((v) => v.voiceURI === currentSettings.voiceURI);
      if (exact) {
        utter.voice = exact;
        utter.lang = exact.lang;
      }
    } else {
      const prefix = utter.lang.slice(0, 2).toLowerCase();
      const preferred =
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix) && /google|natural|enhanced|thomas|amelie|denise/i.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (preferred) utter.voice = preferred;
    }

    window.speechSynthesis.speak(utter);
  } catch {
    // Ignoré si le moteur vocal est indisponible
  }
}
