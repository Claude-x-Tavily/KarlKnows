"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { demoFloodAlert } from "@/components/DemoAlert";
import Shell from "./Shell";
import s from "./Redesign.module.css";

const PEOPLE = { title: "Check on your people.", detail: "Start with anyone who lives alone or needs power for medical gear." };
const FLOOD = [
  { title: "Leave the basement.", detail: "Go to a higher floor now. Don’t stop to pack." },
  { title: "Stay out of the water.", detail: "Never walk or drive through a flooded street or underpass." },
  { title: "Charge what you need.", detail: "Phones and medical devices first. The power may go out." },
  PEOPLE,
];
const READY = [
  { title: "Sign up for alerts.", detail: "Text your ZIP code to 888-777. The city will text you when there’s an emergency." },
  { title: "Pack one bag.", detail: "Water, medicine, a flashlight, a phone charger and copies of your papers." },
  { title: "Plan where to go.", detail: "Pick a place on higher ground, and a way to get there without driving through water." },
  { title: "List your people.", detail: "Add anyone you’d want to check on, so you can text them all at once." },
];

// Flood advice only for a flood warning. Any other warning shows that warning's own instructions.
function plan(a) {
  const urgent = a && !a.error && (a.status === "warning" || a.status === "emergency");
  if (!urgent) return { steps: READY, active: false };
  const top = (a.alerts || []).filter((x) => ["warning", "emergency"].includes(x.severity));
  if (top.some((x) => /flood/i.test(x.title || ""))) return { steps: FLOOD, active: true };
  return { steps: [...top.slice(0, 3).map((x) => ({ title: x.title, detail: x.action || x.what, source: x.source })), PEOPLE], active: true };
}

export default function WhatToDo() {
  const [a, setA] = useState(null);
  const [demo, setDemo] = useState(false);
  const [i, setI] = useState(0);
  const title = useRef(null);
  const moved = useRef(false);

  useEffect(() => {
    if (new URLSearchParams(location.search).get("demo") === "flood") { setDemo(true); setA(demoFloodAlert()); return; }
    let off = false;
    api("/api/alerts?" + new URLSearchParams({ lang: "English", area: "", needs: "" })).catch(() => ({ error: true })).then((x) => { if (!off) { setA(x); setI(0); } });
    return () => { off = true; };
  }, []);
  useEffect(() => { if (moved.current) title.current?.focus(); }, [i]);

  const { steps, active } = plan(a);
  const go = (n) => { moved.current = true; setI(n); };
  const practice = (on) => { location.href = on ? "/what-to-do?demo=flood" : "/what-to-do"; };
  const step = steps[i];
  const last = i === steps.length - 1;
  const status = !a ? "Checking for warnings…"
    : demo ? <><b>Practice flash flood warning.</b> This isn’t real.</>
    : a.error || a.nwsUnavailable ? <><b>Karl couldn’t check for warnings.</b> Look at <a href="https://www.weather.gov/mtr/" target="_blank" rel="noreferrer">weather.gov</a>.{active && " " + (a.headline || "")}</>
    : active ? <b>{a.headline}</b>
    : <><b>No emergency warning found.</b> {a.status === "advisory" && a.headline ? a.headline : "It’s a good day to get ready."}</>;

  return (
    <Shell on="/what-to-do" tone={active ? "act" : "calm"}>
      <main className={s.todo}>
        <div className={s.bar}>
          <p role="status">{status}</p>
          <a href="tel:911" className={s.quiet}>In danger? Call 911</a>
        </div>
        <div className={s.split}>
          <div className={s.wide}>
            <div className={s.step}>
              <p className={s.count}>Step {i + 1} of {steps.length}</p>
              <h1 ref={title} tabIndex={-1} className={step.title.length > 34 ? s.long : s.big}>{step.title}</h1>
              <p className={s.text}>{step.detail}</p>
              {/^https?:/.test(step.source || "") && <a className={s.quiet} href={step.source} target="_blank" rel="noreferrer">Read the source</a>}
            </div>
            <div className={s.actions}>
              {last ? <Link href="/my-people" className={s.btn}>Check on my people</Link> : <button className={s.btn} onClick={() => go(i + 1)}>Done, next step</button>}
              {i > 0 && <button className={s.quiet} onClick={() => go(i - 1)}>Go back</button>}
            </div>
          </div>
          <ol className={`${s.side} ${s.steps}`}>
            {steps.map((x, n) => <li key={x.title}><button onClick={() => go(n)} aria-current={n === i ? "step" : undefined}><span>{n + 1}</span>{x.title.replace(/\.$/, "")}</button></li>)}
          </ol>
        </div>
        {a && (demo || !active) && <button className={`${s.quiet} ${s.practice}`} onClick={() => practice(!demo)}>{demo ? "End practice" : "Practice a flood warning"}</button>}
      </main>
    </Shell>
  );
}
