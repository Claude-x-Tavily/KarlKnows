"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useAccount } from "@/components/Account";
import { notify } from "@/components/DemoAlert";
import { Capped, Steps, sentences, useTask } from "@/components/Steps";
import { Empty, ErrorNote, Field, PhoneText, Src, clock, count } from "@/components/ui";
import { VOICE } from "@/lib/speech";

const RISK = { low: "confirmed", moderate: "warning", high: "emergency" };

// "How Karl checked this": what was looked at to produce an answer, in plain words.
const DID = {
  search: (n) => `Ran ${count(n, "web search", "web searches")}`,
  extract: () => "Read the most useful pages in full",
  map: () => "Looked for the right official pages",
  crawl: () => "Read those official pages",
  research: () => "Compared many sources",
};
export function Via({ t }) {
  if (!t?.length) return null;
  const kinds = t.reduce((m, x) => m.set(x.api, (m.get(x.api) || 0) + 1), new Map());
  return (
    <details className="via">
      <summary>How Karl checked this</summary>
      <ul>{[...kinds].map(([k, n]) => <li key={k}>{DID[k] ? DID[k](n) : "Checked other sources"}</li>)}</ul>
      <p className="muted">Open the source links to check for yourself.</p>
    </details>
  );
}

export function Playbook({ lang }) {
  const { busy, data: d, cancelled, run, cancel } = useTask();
  const load = useCallback(() => run("/api/playbook?lang=" + encodeURIComponent(lang), undefined, { timeout: 100000 }), [lang, run]);
  useEffect(() => { load(); }, [load]);

  if (busy) return <div className="prep"><Steps label="Reading San Francisco's emergency pages" about="up to a minute" onCancel={cancel} /></div>;
  if (cancelled || d?.error) return <div className="prep"><ErrorNote onRetry={load}>{cancelled ? "You cancelled. The playbook wasn't loaded." : d.error}</ErrorNote></div>;
  if (!d) return null;

  const sections = d.sections || [];
  if (!sections.length) return <div className="prep"><Empty action={<button type="button" className="btn" onClick={load}>Try again</button>}>No playbook pages came back. You can read SF72 directly: <Src url="https://www.sf72.org" /></Empty></div>;
  return (
    <div className="prep stack">
      <p>
        Open the topic you need. Every item links to the city page it came from.
        {d.crawledAt && <span className="muted"> Read on {new Date(d.crawledAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.</span>}
      </p>
      <div className="list" lang={VOICE[lang]}>
        {sections.map((s, i) => (
          <details className="pb" key={i}>
            <summary><h3>{s.title}</h3><span className="muted" lang="en">{count(s.items.length, "item")}</span></summary>
            <Capped items={s.items} render={(x) => <><b>{x.name}.</b> <PhoneText>{x.detail}</PhoneText> <Src url={x.url} /></>} />
          </details>
        ))}
      </div>
      <Via t={d.tavily} />
    </div>
  );
}

export function Report({ lang }) {
  const acct = useAccount();
  const home = acct?.profile?.neighborhood || "";
  const [area, setArea] = useState(home);
  const [asked, setAsked] = useState("");
  useEffect(() => { if (home && !area) setArea(home); }, [home]); // eslint-disable-line
  const { busy, data: d, cancelled, run, cancel } = useTask();
  function go(e) {
    e?.preventDefault();
    const a = area.trim();
    if (!a || busy) return;
    setAsked(a);
    run("/api/report", { area: a, lang }, { timeout: 100000 });
  }
  const summary = sentences(d?.summary);
  return (
    <div className="prep stack">
      <form className="ask" onSubmit={go}>
        <Field label="Neighborhood" hint="For example Sunset, Mission or Bayview.">
          <input value={area} onChange={(e) => setArea(e.target.value)} />
        </Field>
        <button className="btn primary" disabled={busy || !area.trim()}>Build risk report</button>
      </form>
      {busy && <Steps label="Karl is researching your neighborhood" about="about a minute" onCancel={cancel} />}
      {cancelled && <p role="status">Cancelled. No report was made.</p>}
      {d?.error && <ErrorNote onRetry={go}>{d.error}</ErrorNote>}
      {!busy && !d && !cancelled && <Empty>Enter a neighborhood to see its main flood, quake, fire and outage risks.</Empty>}
      {d && !d.error && (
        <div className="stack" lang={VOICE[lang]}>
          <h3 role="status" lang="en">Risk report for {asked}</h3>
          <section className="card">
            <h4>Do this</h4>
            <Capped as="ol" items={d.actions || []} render={(a) => <PhoneText>{a}</PhoneText>} />
          </section>
          <section>
            <h4>Risks</h4>
            {summary.length > 0 && <p>{summary.slice(0, 2).join(" ")}</p>}
            <Capped className="plain" items={d.risks || []} render={(r) => (
              <>
                {r.level && <span className={"pill " + (RISK[String(r.level).toLowerCase()] || "info")}>{r.level}</span>} <b>{r.hazard}.</b> {r.why}
                {r.history && <div className="muted">{r.history}</div>}
              </>
            )} />
          </section>
          {(d.history || []).length > 0 && <details><summary>Past events</summary><Capped items={d.history} /></details>}
          {(d.sources || []).length > 0 && <details><summary>Sources</summary><Capped className="plain" items={d.sources} render={(s) => <Src url={s.url} label={s.title} />} /></details>}
          <Via t={d.tavily} />
        </div>
      )}
    </div>
  );
}

// Karl Watch: while the app is open, check local news for the chosen topics and notify on anything new.
// Topics are fixed choices; the request is a POST, so the neighborhood never appears in a URL.
const WATCH_EVERY = 10 * 60 * 1000;
const TOPICS = [["flood", "Flooding"], ["outage", "Power outages"], ["evacuation", "Evacuations"], ["closure", "Closures"], ["earthquake", "Earthquakes"], ["fire", "Fires"]];
const DEFAULT_TOPICS = ["flood", "outage", "evacuation", "closure"];
export function KarlWatch() {
  const acct = useAccount();
  const area = acct?.profile?.neighborhood || "";
  const [on, setOn] = useState(false);
  const [topics, setTopics] = useState(DEFAULT_TOPICS);
  const [found, setFound] = useState([]);
  const [last, setLast] = useState(null);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    try {
      const w = JSON.parse(localStorage.getItem("kk-watch") || "{}");
      const saved = w.terms ? TOPICS.map(([k]) => k).filter((k) => w.terms.includes(k)) : [];
      if (saved.length) setTopics(saved);
      setOn(!!w.on);
      setBlocked(typeof Notification !== "undefined" && Notification.permission === "denied");
    } catch {}
  }, []);
  const save = (o, t) => { try { localStorage.setItem("kk-watch", JSON.stringify({ on: o, terms: t.join(" OR ") })); } catch {} };
  const terms = topics.join(" OR ");

  useEffect(() => {
    if (!on || !terms) return;
    let dead = false;
    async function check() {
      const j = await api("/api/watch", { area, terms });
      if (dead) return;
      if (j.error) return setError(j.error);
      let seen = new Set();
      try { seen = new Set(JSON.parse(localStorage.getItem("kk-watch-seen") || "[]")); } catch {}
      const fresh = (j.items || []).filter((x) => !seen.has(x.url));
      if (seen.size && fresh.length) notify(`Karl Watch: ${fresh[0].title}`, fresh.length > 1 ? `${fresh.length - 1} more near ${area || "SF"}` : `New near ${area || "SF"}`);
      try { localStorage.setItem("kk-watch-seen", JSON.stringify([...seen, ...fresh.map((x) => x.url)].slice(-100))); } catch {}
      setError(""); setFound(j.items || []); setLast(Date.now());
    }
    check(); const t = setInterval(check, WATCH_EVERY);
    return () => { dead = true; clearInterval(t); };
  }, [on, terms, area, tries]);

  async function toggle() {
    const n = !on;
    setOn(n); save(n, topics);
    if (!n) { setError(""); setLast(null); return; }
    if (typeof Notification === "undefined") return setBlocked(true);
    const p = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    setBlocked(p !== "granted");
  }
  function flip(k) {
    const next = topics.includes(k) ? topics.filter((x) => x !== k) : [...topics, k];
    const stay = on && next.length > 0;
    setTopics(next); setOn(stay); save(stay, next); setLast(null);
  }

  return (
    <section className="card prep watch">
      <h3>Karl Watch</h3>
      <p>Karl looks for new local news about {area || "San Francisco"} every 10 minutes while this app is open. It stops when you close the app.</p>
      <div className="topics" role="group" aria-label="Topics to watch">
        {TOPICS.map(([k, label]) => <button key={k} type="button" className="tab" aria-pressed={topics.includes(k)} onClick={() => flip(k)}>{label}</button>)}
      </div>
      <button type="button" className={on ? "btn" : "btn primary"} disabled={!topics.length} onClick={toggle}>{on ? "Stop watching" : "Start watching"}</button>
      {!topics.length && <p className="muted">Pick at least one topic to start.</p>}
      {on && <p className="muted" role="status">{last ? `Watching. Last checked ${clock(last)}.` : error ? "" : "Checking now…"}</p>}
      {on && blocked && <p className="muted">Notifications are off, so new items only show here.</p>}
      {on && error && <ErrorNote onRetry={() => { setError(""); setTries(tries + 1); }}>{error}</ErrorNote>}
      {on && last && !found.length && <p className="muted">Nothing new on these topics in the last day. Try adding a topic.</p>}
      {on && <Capped className="plain" items={found} render={(x) => <>{x.title} <Src url={x.url} /></>} />}
    </section>
  );
}
