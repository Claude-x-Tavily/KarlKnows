"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import Shell from "./Shell";
import Bridge from "./Bridge";
import s from "./Redesign.module.css";

const VERDICT = { confirmed: "It’s true.", false: "Not true.", outdated: "Old news.", "partly-true": "Partly true.", unverified: "Can’t tell yet." };

// Anyone can post on these, so never call them official.
const SOCIAL = /(^|\.)(x|twitter|instagram|facebook|reddit|nextdoor|tiktok|youtube|threads)\.(com|net)$/;

// The pages Karl used, one line per site, official ones first.
function sourcesOf(r) {
  const seen = new Set();
  return [...(r.evidence || []), ...(r.officialLinks || []).map((l) => ({ ...l, official: true })), ...(r.sources || [])]
    .map((e) => { try { const u = new URL(e.url); return /^https?:$/.test(u.protocol) ? { url: u.href, site: u.hostname.replace(/^www\./, ""), official: !!e.official && !SOCIAL.test(u.hostname) } : null; } catch { return null; } })
    .filter((e) => e && !seen.has(e.site) && seen.add(e.site))
    .sort((a, b) => b.official - a.official)
    .slice(0, 4);
}

export default function IsItTrue() {
  const [claim, setClaim] = useState("");
  const [asked, setAsked] = useState(null); // the claim being checked or answered
  const [r, setR] = useState(null);
  const [empty, setEmpty] = useState(false);
  const run = useRef(0); // ignore answers to a check the person has left
  const title = useRef(null);
  const input = useRef(null);

  const reset = () => { run.current++; setAsked(null); setR(null); };
  useEffect(() => {
    window.addEventListener("popstate", reset);
    return () => { run.current++; window.removeEventListener("popstate", reset); };
  }, []);
  useEffect(() => { if (asked) title.current?.focus(); }, [asked, r]);

  async function ask(text) {
    const id = ++run.current;
    setAsked(text); setR(null);
    const out = await api("/api/rumor", { claim: text, lang: "English" }).catch(() => ({ error: true }));
    if (id === run.current) setR(out?.error || !out?.verdict ? { error: true } : out);
  }
  function submit(e) {
    e.preventDefault();
    const text = claim.trim();
    if (!text) { setEmpty(true); input.current?.focus(); return; }
    history.pushState({ answer: true }, ""); // so the phone's Back button returns to the question
    window.scrollTo(0, 0);
    ask(text);
  }

  if (!asked) return (
    <Shell on="/" tone="sky">
      <main className={s.ask}>
        <form className={s.askForm} onSubmit={submit} noValidate>
          <h1 className={s.big}>Is it true?</h1>
          <label htmlFor="claim" className={s.lead}>Type what you heard. Karl will check it.</label>
          <textarea id="claim" ref={input} className={s.claim} rows={3} maxLength={400} value={claim} placeholder="For example: 17th and Folsom is flooded"
            aria-invalid={empty || undefined} aria-describedby={empty ? "claim-err" : undefined}
            onChange={(e) => { setClaim(e.target.value); setEmpty(false); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(e); } }} />
          {empty && <p id="claim-err" role="alert" className={s.err}>Type what you heard first, then check it.</p>}
          <button className={s.btn}>Check it</button>
        </form>
        <div className={s.picture}><Bridge className={s.bridge} /></div>
      </main>
    </Shell>
  );

  const sources = r && !r.error ? sourcesOf(r) : [];
  return (
    <Shell on="/" tone="fog" onHome={reset}>
      <main className={s.split}>
        <div className={s.wide}>
          <p className={s.lead}>You asked: “{asked}”</p>
          <h1 ref={title} tabIndex={-1} className={`${s.verdict} ${r ? "" : s.waiting}`}>{!r ? "Checking…" : r.error ? "Karl got stuck." : VERDICT[r.verdict] || VERDICT.unverified}</h1>
          {!r && <p className={s.text} role="status">Karl is searching live news and official San Francisco sources, then comparing the dates. This can take about 20 seconds.</p>}
          {r?.error && <p className={s.text} role="alert">The check didn’t finish. Try again, or call 311 for city information.</p>}
          {r && !r.error && <><p className={s.text}>{r.explanation}</p>{r.whatToDo && <p className={s.text}><b>{r.whatToDo}</b></p>}</>}
          <div className={s.actions}>
            {r?.error && <button className={s.btn} onClick={() => ask(asked)}>Try again</button>}
            {r && !r.error && <Link href="/what-to-do" className={s.btn}>See what to do</Link>}
            <button className={s.quiet} onClick={() => history.back()}>{r ? "Check something else" : "Cancel"}</button>
          </div>
        </div>
        {sources.length > 0 && (
          <section className={s.side}>
            <h2 className={s.sideTitle}>What Karl read</h2>
            <ul className={s.sources}>{sources.map((x) => <li key={x.site}><a href={x.url} target="_blank" rel="noreferrer">{x.site}</a>{x.official && <span>Official</span>}</li>)}</ul>
            <p className={s.note}>Found with Tavily. Compared by Claude.</p>
          </section>
        )}
      </main>
    </Shell>
  );
}
