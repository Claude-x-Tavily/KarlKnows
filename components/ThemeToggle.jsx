"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";

const get = () => (typeof document !== "undefined" && document.documentElement.dataset.theme) || "light";

// Current theme ("light" | "dark"); re-renders when the toggle changes it.
export function useTheme() {
  const [t, setT] = useState("light");
  useEffect(() => {
    setT(get());
    const on = () => setT(get());
    window.addEventListener("kk-theme", on);
    return () => window.removeEventListener("kk-theme", on);
  }, []);
  return t;
}

export default function ThemeToggle() {
  const t = useTheme();
  const next = t === "dark" ? "light" : "dark";
  function flip() {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("kk-theme", next); } catch {}
    window.dispatchEvent(new Event("kk-theme"));
  }
  return (
    <button type="button" className="rowlink" onClick={flip}>
      <Icon name={t === "dark" ? "sun" : "moon"} size={24} />
      <span><b>{next === "dark" ? "Dark mode" : "Light mode"}</b><small>Switch to {next} colours</small></span>
    </button>
  );
}
