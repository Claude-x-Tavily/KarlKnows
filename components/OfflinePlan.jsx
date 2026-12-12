"use client";
import { useEffect, useState } from "react";
import { GoBag } from "@/components/Readiness";
import { Capped } from "@/components/Steps";
import { Empty, Icon, PhoneText, setTool } from "@/components/ui";

export function saveOffline(plan, address) {
  try { localStorage.setItem("karl-plan", JSON.stringify({ plan, address, savedAt: new Date().toISOString() })); window.dispatchEvent(new Event("karl-plan-saved")); return true; } catch { return false; }
}

// My plan says when it is showing a fresh plan, so the same plan isn't printed twice on one screen.
let onScreen = false;
export function setPlanOnScreen(v) {
  onScreen = v;
  if (typeof window !== "undefined") window.dispatchEvent(new Event("kk-plan-on-screen"));
}

function buildPlan() {
  setTool("before", "plan");
  setTimeout(() => document.getElementById("kk-plan-address")?.focus(), 100);
}

export function OfflinePlan() {
  const [p, setP] = useState(null);
  const [online, setOnline] = useState(true);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const read = () => { try { setP(JSON.parse(localStorage.getItem("karl-plan") || "null")); } catch {} };
    const u = () => setOnline(navigator.onLine);
    const s = () => setHidden(onScreen);
    read(); u(); s();
    window.addEventListener("karl-plan-saved", read);
    window.addEventListener("kk-plan-on-screen", s);
    window.addEventListener("online", u); window.addEventListener("offline", u);
    return () => {
      window.removeEventListener("karl-plan-saved", read);
      window.removeEventListener("kk-plan-on-screen", s);
      window.removeEventListener("online", u); window.removeEventListener("offline", u);
    };
  }, []);
  if (hidden) return null;
  const numbers = (
    <>
      <h4>Emergency numbers</h4>
      <ul>
        <li><PhoneText>911 for life-threatening emergencies</PhoneText></li>
        <li><PhoneText>311 for SF city services</PhoneText></li>
        <li><PhoneText>PG&E outages: 1-800-743-5002</PhoneText></li>
      </ul>
    </>
  );
  if (!p) return (
    <section className="prep stack">
      <Empty action={<button type="button" className="btn" onClick={buildPlan}>Enter my address</button>}>
        No saved plan yet. Enter your address and build one; it saves on this device by itself.
      </Empty>
      {!online && <div>{numbers}</div>}
    </section>
  );
  const pl = p.plan || {};
  return (
    <section className="card prep">
      {!online && <div className="note warn" role="status"><Icon name="alert" /><div>You're offline. Here is the plan Karl saved for you.</div></div>}
      <h3>Saved plan for {p.address}</h3>
      <p className="muted">Saved {new Date(p.savedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
      {pl.summary && <p lang={pl.lang}>{pl.summary}</p>}
      <GoBag plan={pl} />
      <h4>Where to go</h4>
      {pl.places?.length
        ? <div lang={pl.lang}><Capped items={pl.places} render={(x) => <><b>{x.name}</b> {x.address}</>} /></div>
        : <p><PhoneText>No confirmed shelter found nearby. Call 311 for open shelters.</PhoneText></p>}
      {numbers}
    </section>
  );
}
