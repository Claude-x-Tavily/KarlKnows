// Text-to-speech with the browser's built-in voices (no API, works offline with local voices).
export const VOICE = { English: "en-US", "Español": "es-US", "中文": "zh-CN", Tagalog: "fil-PH", "Tiếng Việt": "vi-VN", "Русский": "ru-RU" };
// BCP 47 tag for the `lang` attribute on text Karl wrote in the chosen language.
export const langCode = (lang) => VOICE[lang] || "en-US";

export const plain = (md) =>
  String(md || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*#_`>]/g, "")
    .replace(/^\s*Sources?:[\s\S]*$/im, "")
    .replace(/^\s*(?:\d+[.)]|[-•])\s+/gm, "");

// Some browsers cut off long utterances, so speak in sentence-sized pieces.
export function chunks(text, max = 180) {
  const out = [];
  // A Latin full stop ends a sentence only before a space, so "weather.gov" and "M3.4" stay whole.
  for (const sentence of plain(text).split(/(?<=[.!?])\s+|(?<=[。！？])|\n+/)) {
    let s = sentence.trim();
    while (s.length > max) {
      const cut = s.lastIndexOf(" ", max);
      const at = cut > 0 ? cut : max;
      out.push(s.slice(0, at));
      s = s.slice(at).trim();
    }
    if (s) out.push(s);
  }
  return out;
}

// Only one thing is read at a time. Buttons subscribe to know whether theirs is the one playing.
let active = 0;
let seq = 0;
let queue = []; // hold references: Chrome can drop the events of garbage-collected utterances
const listeners = new Set();
const setActive = (id) => { active = id; listeners.forEach((fn) => fn(id)); };

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const canSpeak = () => typeof window !== "undefined" && !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== "undefined";

export function stopSpeaking() {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();
  queue = [];
  setActive(0);
}

// Returns an id for this reading, or 0 if nothing could be spoken.
export function speak(text, lang) {
  try {
    if (!canSpeak()) return 0;
    stopSpeaking();
    const synth = window.speechSynthesis;
    const code = VOICE[lang] || "en-US";
    const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith(code.slice(0, 2)));
    const id = ++seq;
    queue = chunks(text).map((piece) => {
      const u = new SpeechSynthesisUtterance(piece);
      u.lang = code;
      u.rate = 1.02;
      if (voice) u.voice = voice;
      return u;
    });
    if (!queue.length) return 0;
    const done = () => { if (active === id) setActive(0); };
    queue[queue.length - 1].onend = done;
    queue.forEach((u) => { u.onerror = done; });
    setActive(id);
    queue.forEach((u) => synth.speak(u));
    return id;
  } catch {
    stopSpeaking();
    return 0;
  }
}
