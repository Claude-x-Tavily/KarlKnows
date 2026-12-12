"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui";

// Guided tour for the demo user: each step opens a screen, outlines a feature, and its button performs the
// action. Screens are opened with the "kk:go" event; things are then found in the page content.
const SKEY = "karl-tour-step";
const OKEY = "karl-tour-open"; // "1" open, "min" collapsed, "0" ended

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const visible = (e) => e.getClientRects().length > 0;
const find = (selector) => [...document.querySelectorAll(selector)].find(visible) || null;
const button = (re, root) => [...(root?.querySelectorAll("button") || [])].find((b) => visible(b) && re.test(`${b.textContent} ${b.getAttribute("aria-label") || ""}`)) || null;
// The first pause lets a screen change render before looking for it.
async function waitFor(fn, ms = 5000) { await sleep(150); const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(150); } return null; }
const open = (view, tool, sub) => window.dispatchEvent(new CustomEvent("kk:go", { detail: { view, tool, sub } }));
const TOOL = "#main .tool:not([hidden])";
const tool = () => find(TOOL);
const main = () => document.getElementById("main");

function spot(el) {
  // An attribute, not a class: React rewrites className when the element re-renders.
  document.querySelectorAll("[data-kk-spot]").forEach((x) => x.removeAttribute("data-kk-spot"));
  if (!el) return;
  el.setAttribute("data-kk-spot", "");
  el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
function typeInto(input, text) {
  const proto = input.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
const press = (el) => { if (!el || el.disabled) return false; el.click(); return true; };

// show() returns the element to outline. act() returns false if it couldn't find what it needs.
const STEPS = [
  { title: "Meet Alex", say: "You're Alex: Marina, 2 kids, no car, with Mom (82, on oxygen) and 4 others in My people. Karl tailors everything to that.",
    show: async () => { open("home"); return waitFor(() => find("#main .status")); } },
  { title: "Readiness and a quake drill", say: "A readiness score from what you've actually done. Practice drills clear the fog.", cta: "Start the quake drill",
    show: async () => { open("before"); const b = await waitFor(() => button(/quake/i, find("#main .view-top"))); return b?.closest("section, .card") || find("#main .view-top"); },
    act: async () => press(button(/quake/i, find("#main .view-top"))) },
  { title: "Conditions now", say: "Quakes, tides, air and heat for your area. Karl can also watch the news while the app is open.",
    show: async () => { open("before", "conditions"); return waitFor(tool); } },
  { title: "Flood risk and what to do today", say: "The official forecast and city pages, boiled down to something you can do today.",
    show: async () => { open("before", "risk", "forecast"); return waitFor(tool); } },
  { title: "Your Marina plan", say: "Karl researches your address: hazards, a go-bag list and places to go, with sources. It is saved for offline use.", cta: "Build my plan",
    show: async () => { open("before", "plan"); return waitFor(tool); },
    act: async () => press(button(/build (my )?plan/i, tool())) },
  { title: "Map and cameras", say: "Your people, places to go, recent quakes and live traffic cameras.",
    show: async () => { open("map"); return waitFor(() => find("#main .map-page")); } },
  { title: "Ask Karl: is Mom okay?", say: "Karl looks things up, answers for your family and shows his sources.", cta: "Ask about Mom",
    show: async () => { open("home"); return waitFor(() => find("#ask-karl")); },
    act: async () => {
      const box = find("#ask-karl");
      if (press(button(/\bmom\b/i, box))) return true;
      const input = box?.querySelector("textarea, input:not([type=checkbox])");
      if (!input) return false;
      typeInto(input, "Is my mom okay right now?"); await sleep(150);
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      return true;
    } },
  { title: "Rumor or real?", say: "“Folsom St is underwater”? Karl compares officials with what people post, and flags old storm videos.", cta: "Check the Folsom rumor",
    show: async () => { open("before", "check", "rumor"); return waitFor(tool); },
    act: async () => {
      const input = await waitFor(() => find(`${TOOL} textarea, ${TOOL} input`));
      if (!input) return false;
      typeInto(input, "Folsom St is underwater, avoid the Mission!"); await sleep(150);
      return press(find(`${TOOL} .btn.primary, ${TOOL} .go`) || button(/rumor|check/i, tool()));
    } },
  { title: "A flash flood hits", say: "A simulated emergency: see what to do, check on My people, and get help.", cta: "Simulate flood warning",
    show: async () => { open("home"); return waitFor(() => find("#main .alert-controls")); },
    act: async () => {
      // AlertControls cancels the event when it handles it; it then opens the alerts screen.
      if (window.dispatchEvent(new CustomEvent("kk:demo-flood", { cancelable: true }))) { location.href = location.pathname + "?demo=flood"; return true; }
      await sleep(600);
      spot(tool());
      return true;
    } },
  { title: "Neighbors", say: "Your neighborhood: alerts, safety check-ins, chat with Karl in it, and help drives that use practice points.",
    show: async () => { open("neighbors"); return waitFor(() => find("#main .view")); } },
  { title: "Talk to Karl", say: "Tap the mic and ask out loud. Karl can answer in your language. Change language in the menu.", cta: "Start talking",
    show: async () => { open("home"); return waitFor(() => find("#ask-karl")); },
    act: async () => press(document.getElementById("ask-mic")) },
];

const read = () => { try { return { mode: localStorage.getItem(OKEY) || "0", i: Math.min(STEPS.length - 1, Number(localStorage.getItem(SKEY)) || 0) }; } catch { return { mode: "0", i: 0 }; } };
export function startTourState() { localStorage.setItem(SKEY, "0"); localStorage.setItem(OKEY, "1"); }
const setMode = (mode) => { try { localStorage.setItem(OKEY, mode); } catch {} window.dispatchEvent(new Event("karl-tour")); };
export function startTour() { try { startTourState(); } catch {} window.dispatchEvent(new Event("karl-tour")); }

function useTour() {
  const [t, setT] = useState({ mode: null, i: 0 });
  useEffect(() => {
    const on = () => setT(read());
    on(); window.addEventListener("karl-tour", on);
    return () => window.removeEventListener("karl-tour", on);
  }, []);
  return t;
}

// Brings the tour back after it has been ended.
export function TourButton() {
  const { mode } = useTour();
  if (mode !== "0") return null;
  return <button type="button" className="btn quiet" onClick={() => setMode("1")}>Tour</button>;
}

export function DemoTour() {
  const { mode, i } = useTour();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const card = useRef(null);
  useEffect(() => {
    setNote("");
    if (mode !== "1") { spot(null); return; }
    let live = true;
    const focused = card.current?.contains(document.activeElement) ? document.activeElement : null;
    (async () => {
      await sleep(300);
      if (!live) return;
      const el = await STEPS[i].show();
      if (!live) return;
      spot(el);
      // Opening a screen moves focus to it; give it back to whoever was using the tour.
      if (focused?.isConnected) focused.focus({ preventScroll: true });
    })();
    return () => { live = false; };
  }, [mode, i]);
  if (mode !== "1" && mode !== "min") return null;
  const s = STEPS[i];
  const goTo = (k) => { try { localStorage.setItem(SKEY, String(Math.max(0, Math.min(STEPS.length - 1, k)))); } catch {} window.dispatchEvent(new Event("karl-tour")); };
  async function act() {
    setBusy(true); setNote("");
    try { if ((await s.act()) === false) setNote("That isn't ready on this screen. Try it there, or go to the next step."); }
    finally { setBusy(false); }
  }
  const count = `${i + 1} of ${STEPS.length}`;
  return (
    <section ref={card} className="tour" aria-label="Demo tour">
      <div className="tour-head">
        <span>Demo tour, step {count}</span>
        <button type="button" className="btn quiet" aria-expanded={mode === "1"} onClick={() => setMode(mode === "1" ? "min" : "1")}>{mode === "1" ? "Hide" : "Show"}</button>
        <button type="button" className="btn quiet icon-only" aria-label="End tour" onClick={() => { spot(null); setMode("0"); }}><Icon name="close" /></button>
      </div>
      {mode === "1" && <>
        <progress value={i + 1} max={STEPS.length} aria-hidden="true" />
        <div role="status">
          <h3>{s.title}</h3>
          <p>{s.say}</p>
          {note && <p className="field-e">{note}</p>}
        </div>
        <div className="cluster">
          {s.act && <button type="button" className="btn primary" disabled={busy} onClick={act}>{s.cta}</button>}
          <span className="tour-gap" />
          {i > 0 && <button type="button" className="btn" onClick={() => goTo(i - 1)}>Back</button>}
          {i < STEPS.length - 1
            ? <button type="button" className="btn" onClick={() => goTo(i + 1)}>Next</button>
            : <button type="button" className="btn" onClick={() => { spot(null); setMode("0"); }}>Done</button>}
        </div>
      </>}
    </section>
  );
}
