/**
 * Web Audio Synthesizer for Real-Time LAN Collaboration & Cursor Chat.
 * Zero external asset downloads; generates pleasant, latency-free acoustic feedback.
 */

export type CollabSoundKind = "pop" | "send" | "reaction" | "join" | "mute" | "unmute";

export type AcousticThemeId = "bubble" | "chime" | "glass" | "discreet";

export interface AcousticTheme {
  id: AcousticThemeId;
  name: string;
  description: string;
}

export const ACOUSTIC_THEMES: AcousticTheme[] = [
  {
    id: "bubble",
    name: "Bulles & Chaleur",
    description: "Sons ronds, doux et organiques basés sur des modulations sinusoïdales.",
  },
  {
    id: "chime",
    name: "Carillons Harmoniques",
    description: "Accords cristallins et harmoniques brillantes inspirées des cloches douces.",
  },
  {
    id: "glass",
    name: "Verre Aérien",
    description: "Micro-percussions nettes, claires et résonantes à haute fréquence.",
  },
  {
    id: "discreet",
    name: "Discret & Feutré",
    description: "Bips feutrés à basse amplitude idéaux pour les environnements calmes.",
  },
];

const STORAGE_KEY = "data-navigator:collab-sound-enabled";
const THEME_STORAGE_KEY = "data-navigator:acoustic-theme";

let soundEnabledCache: boolean | null = null;
let acousticThemeCache: AcousticThemeId | null = null;
const listeners = new Set<() => void>();
const themeListeners = new Set<() => void>();

export function getAcousticTheme(): AcousticThemeId {
  if (acousticThemeCache !== null) return acousticThemeCache;
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    acousticThemeCache = "bubble";
    return "bubble";
  }
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY) as AcousticThemeId | null;
    if (raw && (raw === "bubble" || raw === "chime" || raw === "glass" || raw === "discreet")) {
      acousticThemeCache = raw;
    } else {
      acousticThemeCache = "bubble";
    }
  } catch {
    acousticThemeCache = "bubble";
  }
  return acousticThemeCache;
}

export function setAcousticTheme(theme: AcousticThemeId): void {
  acousticThemeCache = theme;
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage issues
    }
  }
  themeListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener error
    }
  });
}

export function subscribeAcousticTheme(listener: () => void): () => void {
  themeListeners.add(listener);
  return () => {
    themeListeners.delete(listener);
  };
}

export function isCollabSoundEnabled(): boolean {
  if (soundEnabledCache !== null) return soundEnabledCache;
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    soundEnabledCache = true;
    return true;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    soundEnabledCache = raw === null ? true : raw === "true";
  } catch {
    soundEnabledCache = true;
  }
  return soundEnabledCache;
}

export function setCollabSoundEnabled(enabled: boolean): void {
  soundEnabledCache = enabled;
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // ignore storage quota issues
    }
  }
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore listener error
    }
  });
}

export function toggleCollabSound(): boolean {
  const next = !isCollabSoundEnabled();
  setCollabSoundEnabled(next);
  if (next) {
    playCollabSound("unmute");
  } else {
    // play soft mute tone before turning off
    playTone(280, 180, 0.08, "sine");
  }
  return next;
}

export function subscribeCollabSound(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioContext || sharedAudioContext.state === "closed") {
      sharedAudioContext = new AudioCtx();
    }
    if (sharedAudioContext.state === "suspended") {
      void sharedAudioContext.resume();
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function playTone(
  startFreq: number,
  endFreq: number,
  durationSec: number,
  type: OscillatorType = "sine",
  volume = 0.08,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec);
  } catch {
    // graceful fallback
  }
}

export function playCollabSound(kind: CollabSoundKind, themeOverride?: AcousticThemeId): void {
  if (!isCollabSoundEnabled() && kind !== "unmute") return;
  const theme = themeOverride || getAcousticTheme();

  if (kind === "mute") {
    playTone(280, 180, 0.08, "sine", 0.05);
    return;
  }
  if (kind === "unmute") {
    playTone(320, 520, 0.08, "sine", 0.06);
    return;
  }

  switch (theme) {
    case "chime": {
      switch (kind) {
        case "reaction":
        case "pop":
          playTone(880, 1174, 0.09, "triangle", 0.06);
          break;
        case "send":
          playTone(784, 1046, 0.07, "triangle", 0.06);
          setTimeout(() => {
            playTone(1046, 1318, 0.09, "sine", 0.06);
          }, 45);
          break;
        case "join":
          playTone(659, 880, 0.06, "triangle", 0.05);
          setTimeout(() => {
            playTone(880, 1174, 0.07, "triangle", 0.05);
            setTimeout(() => {
              playTone(1174, 1318, 0.08, "sine", 0.05);
            }, 50);
          }, 45);
          break;
      }
      break;
    }
    case "glass": {
      switch (kind) {
        case "reaction":
        case "pop":
          playTone(1320, 1760, 0.04, "sine", 0.05);
          break;
        case "send":
          playTone(1174, 1568, 0.04, "sine", 0.05);
          setTimeout(() => {
            playTone(1568, 2093, 0.05, "sine", 0.05);
          }, 35);
          break;
        case "join":
          playTone(1046, 1396, 0.04, "triangle", 0.04);
          setTimeout(() => {
            playTone(1396, 1760, 0.05, "triangle", 0.04);
          }, 40);
          break;
      }
      break;
    }
    case "discreet": {
      switch (kind) {
        case "reaction":
        case "pop":
          playTone(300, 240, 0.04, "sine", 0.03);
          break;
        case "send":
          playTone(280, 350, 0.04, "sine", 0.03);
          break;
        case "join":
          playTone(240, 300, 0.04, "sine", 0.03);
          setTimeout(() => {
            playTone(300, 360, 0.04, "sine", 0.03);
          }, 40);
          break;
      }
      break;
    }
    case "bubble":
    default: {
      switch (kind) {
        case "reaction":
        case "pop":
          playTone(540, 720, 0.07, "sine", 0.07);
          break;
        case "send":
          playTone(520, 680, 0.06, "sine", 0.06);
          setTimeout(() => {
            playTone(680, 880, 0.07, "sine", 0.06);
          }, 40);
          break;
        case "join":
          playTone(440, 554, 0.06, "triangle", 0.05);
          setTimeout(() => {
            playTone(554, 659, 0.07, "triangle", 0.05);
          }, 50);
          break;
      }
      break;
    }
  }
}

export function previewAcousticTheme(themeId: AcousticThemeId): void {
  playCollabSound("reaction", themeId);
}
