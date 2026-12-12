"use client";
import { useEffect, useState } from "react";
import { canSpeak, speak, stopSpeaking, subscribe } from "@/lib/speech";
import { Icon } from "@/components/ui";

// `parts` is a list of strings; empty ones are skipped. Hidden where the browser can't speak.
export function ReadAloud({ parts, lang, style, className = "" }) {
  const [ready, setReady] = useState(false);
  const [mine, setMine] = useState(0);
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (!canSpeak()) return;
    setReady(true);
    window.speechSynthesis.getVoices(); // voices load lazily; ask early
    return subscribe(setActive);
  }, []);
  if (!ready) return null;
  const playing = mine !== 0 && mine === active;
  const toggle = () => {
    if (playing) return stopSpeaking();
    // Ending each part with punctuation makes the voice pause between them.
    const text = parts.filter(Boolean).map((p) => (/[.!?。！？]\s*$/.test(p) ? p : p + ".")).join("\n");
    setMine(speak(text, lang));
  };
  return (
    <button type="button" className={("btn read-aloud " + className).trim()} onClick={toggle} style={style}>
      <Icon name={playing ? "stop" : "sound"} />{playing ? "Stop reading" : "Read aloud"}
    </button>
  );
}
