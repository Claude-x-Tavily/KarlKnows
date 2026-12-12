"use client";
import { useEffect, useState } from "react";

// Guided tour for the demo user: each step spotlights a feature and its button performs the action.
// Drives the page through the DOM (nav buttons, inputs) so it needs no wiring in other components.
const SKEY = "karl-tour-step";
const OKEY = "karl-tour-open";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function byText(re, sel = "button, a, [role=tab]") {
  return [...document.querySelectorAll(sel)].find((e) => re.test(e.textContent || "") && e.offsetParent !== null);
}
function smallestWith(re) {
  let best = null;
  for (const e of document.querySelectorAll("section, .card, div")) {
    if (e.offsetParent === null || !re.test(e.textContent || "")) continue;
    if (!best || e.textContent.length < best.textContent.length) best = e;
  }
  return best;
}
async function waitFor(fn, ms = 4000) { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(150); } return null; }
function spot(el) {
  document.querySelectorAll(".kk-spot").forEach((x) => x.classList.remove("kk-spot"));
  if (!el) return;
  el.classList.add("kk-spot");
  el.scrollIntoView({ behavior: "smooth", block: "center" });
}
const nav = async (re) => { const b = byText(re, ".topnav button, .topnav a"); if (b) { b.click(); await sleep(450); } };
function typeInto(input, text) {
  const proto = input.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const tabTo = async (re) => { const t = byText(re, ".tabs button, [role=tab]"); if (t) { t.click(); await sleep(450); } };
const card = (re) => [...document.querySelectorAll(".card")].find((e) => e.offsetParent !== null && re.test(e.textContent || ""));

const STEPS = [
  { title: "1 · Meet Alex", say: "You're Alex: Marina, 2 kids, no car, with Mom (82, on oxygen) and 4 others in your circle. Karl knows all of it and tailors everything.",
    show: async () => { await nav(/^Home$/); return document.querySelector(".home") || smallestWith(/Karl knows San Francisco/); } },
  { title: "2 · Fog-o-meter + quake drill", say: "A readiness score from what you've actually done. Drills like drop, cover, hold on clear the fog.", cta: "🫨 Start quake drill",
    show: async () => { await nav(/^Home$/); return smallestWith(/Fog-o-meter/); },
    act: async () => { (byText(/Practice: quake/) || byText(/Practice/))?.click(); } },
  { title: "3 · Right now: air, heat, Karl Watch", say: "Live air quality and heat for your block, and Karl Watch: Tavily checks the news every 10 minutes and pings you about anything new nearby.",
    show: async () => { await nav(/^Home$/); return card(/Karl Watch/) || smallestWith(/Karl Watch/); } },
  { title: "4 · Prepare: flood + do this today", say: "Official NWS forecast plus live city pages via Tavily, boiled down to one thing to do today (like free sandbags).",
    show: async () => { await nav(/Prepare/); await tabTo(/Flood & forecast/); return await waitFor(() => smallestWith(/Do this today/) || document.querySelector(".panel"), 6000); } },
  { title: "5 · Your Marina plan (cited, offline)", say: "Karl researches YOUR address: hazards, go-bag, nearest shelters on the map. Open “How Karl got this” to see every Tavily call. It's saved for offline use.", cta: "🧭 Build my plan",
    show: async () => { await nav(/Prepare/); await tabTo(/My plan/); return await waitFor(() => document.querySelector(".panel")); },
    act: async () => { byText(/Build my plan/)?.click(); } },
  { title: "6 · Live map: quakes + cams", say: "USGS quakes and live Caltrans cameras on one map of the city.",
    show: async () => { await nav(/Prepare/); await tabTo(/Map & cams/); return await waitFor(() => document.querySelector(".map, .leaflet-container")?.closest(".card") || document.querySelector(".panel")); } },
  { title: "7 · Ask Karl: is Mom okay?", say: "The agent. Claude plans, calls Tavily + live tools in parallel (watch the steps), remembers past questions, and answers for your family with sources.", cta: "▶ Ask “Is my mom okay?”",
    show: async () => { await nav(/^Home$/); return document.getElementById("ask-karl"); },
    act: async () => { byText(/Is my mom okay/)?.click(); } },
  { title: "8 · Rumor or real?", say: "“Folsom St is underwater”? Karl compares officials with what people post, and flags recycled storm videos as Outdated.", cta: "🕵️ Check the Folsom rumor",
    show: async () => { await nav(/Prepare/); await tabTo(/Rumor check/); return await waitFor(() => document.querySelector("input[placeholder^='Heard something']")?.closest(".panel, div")); },
    act: async () => {
      const i = await waitFor(() => document.querySelector("input[placeholder^='Heard something']"));
      if (!i) return;
      typeInto(i, "Folsom St is underwater, avoid the Mission!"); await sleep(150);
      byText(/Rumor or real/)?.click();
    } },
  { title: "9 · Act: flash flood → SOS", say: "Simulated emergency: SOS turns red, one tap texts your whole circle, My people checks on each of them, Get help finds aid you qualify for.", cta: "🌊 Simulate flood warning",
    show: async () => { await nav(/^Act/); return smallestWith(/TAP FOR HELP|Stay ready|Check on your people/i); },
    act: async () => { const b = byText(/Simulate flood warning/); b ? b.click() : (location.href = location.pathname + "?demo=flood"); } },
  { title: "10 · Neighbors", say: "Your neighborhood: alerts auto-post, safety check-ins, type @karl in any chat, ✨ Catch me up summarizes it, and verified help drives run on Karl Coins.",
    show: async () => { await nav(/Neighbors/); await sleep(400); return document.querySelector(".cm") || smallestWith(/Discover neighborhoods|Announcements/); } },
  { title: "11 · Talk to Karl, in your language", say: "Tap the mic and ask out loud. Karl answers by voice in your language. Change language and profile from the top bar.", cta: "🎙️ Start talking",
    show: async () => { await nav(/^Home$/); return document.getElementById("ask-karl"); },
    act: async () => { document.getElementById("ask-mic")?.click(); } },
];

export function startTour() { try { localStorage.setItem(SKEY, "0"); localStorage.setItem(OKEY, "1"); } catch {} window.dispatchEvent(new Event("karl-tour")); }

export function TourButton() {
  const [n, setN] = useState(null);
  useEffect(() => {
    const read = () => { try { setN(localStorage.getItem(OKEY) === "1" ? null : Number(localStorage.getItem(SKEY) || 0)); } catch {} };
    read(); window.addEventListener("karl-tour", read); return () => window.removeEventListener("karl-tour", read);
  }, []);
  if (n === null) return null;
  return <button onClick={() => { localStorage.setItem(OKEY, "1"); window.dispatchEvent(new Event("karl-tour")); }} style={{ background: "#1a1200", color: "#f5c542", border: 0, borderRadius: 999, padding: "4px 12px", fontWeight: 700, cursor: "pointer" }}>🧭 Tour · step {Math.min(n + 1, STEPS.length)} of {STEPS.length}</button>;
}

export function DemoTour() {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const read = () => { try { setOpen(localStorage.getItem(OKEY) === "1"); setI(Number(localStorage.getItem(SKEY) || 0)); } catch {} };
    read(); window.addEventListener("karl-tour", read); return () => window.removeEventListener("karl-tour", read);
  }, []);
  useEffect(() => {
    if (!open) { spot(null); return; }
    let live = true;
    (async () => { await sleep(300); const el = await STEPS[i].show(); if (live) spot(el); })();
    return () => { live = false; };
  }, [open, i]);
  if (!open) return null;
  const s = STEPS[i];
  const goTo = (k) => { const n = Math.max(0, Math.min(STEPS.length - 1, k)); localStorage.setItem(SKEY, String(n)); setI(n); };
  const close = () => { localStorage.setItem(OKEY, "0"); setOpen(false); spot(null); window.dispatchEvent(new Event("karl-tour")); };
  async function act() { setBusy(true); try { await s.act(); } finally { setBusy(false); } }
  return (
    <>
      <style>{`.kk-spot{outline:3px solid #f5c542 !important;outline-offset:4px;border-radius:14px;box-shadow:0 0 0 9999px rgba(10,20,35,.18),0 0 30px rgba(245,197,66,.7) !important;transition:box-shadow .3s;position:relative;z-index:5}`}</style>
      <div role="dialog" aria-label="Demo tour" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 14, zIndex: 3000, width: "min(560px, calc(100% - 20px))", background: "#141a26", color: "#fff", borderRadius: 16, padding: "12px 14px", boxShadow: "0 18px 50px rgba(0,0,0,.45)", border: "2px solid #f5c542" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#f5c542", fontWeight: 700 }}>
          <span>🧪 DEMO TOUR · STEP {i + 1} OF {STEPS.length}</span>
          <span style={{ flex: 1, display: "flex", gap: 3 }}>{STEPS.map((_, k) => <i key={k} onClick={() => goTo(k)} style={{ cursor: "pointer", flex: 1, height: 4, borderRadius: 4, background: k <= i ? "#f5c542" : "rgba(255,255,255,.2)" }} />)}</span>
          <button onClick={close} aria-label="Close tour" style={{ background: "none", border: 0, color: "#fff", fontSize: 16, cursor: "pointer" }}>✕</button>
        </div>
        <div style={{ fontSize: 17, fontWeight: 800, margin: "6px 0 2px" }}>{s.title}</div>
        <div style={{ fontSize: 14, opacity: .9, lineHeight: 1.4 }}>{s.say}</div>
        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          {s.act && <button disabled={busy} onClick={act} style={{ background: "#f5c542", color: "#1a1200", border: 0, borderRadius: 999, padding: "9px 16px", fontWeight: 800, cursor: "pointer" }}>{s.cta}</button>}
          <span style={{ flex: 1 }} />
          {i > 0 && <button onClick={() => goTo(i - 1)} style={{ background: "transparent", color: "#fff", border: "1px solid rgba(255,255,255,.35)", borderRadius: 999, padding: "8px 14px", cursor: "pointer" }}>Back</button>}
          {i < STEPS.length - 1
            ? <button onClick={() => goTo(i + 1)} style={{ background: "#fff", color: "#141a26", border: 0, borderRadius: 999, padding: "8px 16px", fontWeight: 700, cursor: "pointer" }}>Next →</button>
            : <button onClick={close} style={{ background: "#fff", color: "#141a26", border: 0, borderRadius: 999, padding: "8px 16px", fontWeight: 700, cursor: "pointer" }}>Done ✓</button>}
        </div>
      </div>
    </>
  );
}
