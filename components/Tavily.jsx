"use client";
import { api } from "@/lib/client";
import { useEffect, useState } from "react";
import { useAccount } from "@/components/Account";
import { notify } from "@/components/DemoAlert";
import { Steps } from "@/components/Features";

const Src = ({ url }) => {
  try { return <a className="src" href={url} target="_blank" rel="noreferrer">↗ {new URL(url).hostname.replace("www.", "")}</a>; } catch { return null; }
};
const RISK = { low: "confirmed", moderate: "warning", high: "emergency" };

// "How Karl got this": every Tavily call behind an answer.
export function Via({ t }) {
  if (!t?.length) return null;
  return (
    <details className="muted" style={{ fontSize: 13, margin: "10px 0 0" }}>
      <summary>⚡ Powered by Tavily · {t.length} calls</summary>
      <ul style={{ margin: "6px 0 0" }}>{t.map((x, i) => <li key={i}><b>{x.api}</b> · {x.what}{x.n != null ? ` · ${x.n} results` : ""}</li>)}</ul>
    </details>
  );
}

export function Playbook({ lang }) {
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); api("/api/playbook?lang=" + encodeURIComponent(lang)).then(setD).catch((e) => setD({ error: String(e) })); }, [lang]);
  if (!d) return <Steps steps={["Tavily map: finding emergency pages on sf72.org and sf.gov", "Tavily crawl: reading the most relevant ones", "Claude: organizing them into your playbook"]} />;
  if (d.error) return <><p>Error: {d.error}</p><Via t={d.tavily} /></>;
  return (
    <div>
      <p className="muted">Karl crawled San Francisco's own emergency sites{d.crawledAt ? ` on ${new Date(d.crawledAt).toLocaleString()}` : ""}. Every item links to the page it came from.</p>
      <div className="grid">
        {(d.sections || []).map((s, i) => (
          <div className="card" key={i}><h3>{s.title}</h3>
            {s.items.map((x, j) => <div key={j} style={{ margin: "8px 0" }}><b>{x.name}</b> — {x.detail} <Src url={x.url} /></div>)}
          </div>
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
  useEffect(() => { if (home && !area) setArea(home); }, [home]); // eslint-disable-line
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  async function go() { setBusy(true); setD(null); setD(await api("/api/report", { area, lang }).catch((e) => ({ error: String(e) }))); setBusy(false); }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="SF neighborhood, e.g. Sunset, Mission, Bayview" value={area} onChange={(e) => setArea(e.target.value)} onKeyDown={(e) => e.key === "Enter" && area && go()} />
        <button className="go" disabled={busy || !area} onClick={go}>{busy ? "Researching…" : "Build risk report"}</button>
      </div>
      {busy && <Steps steps={["Tavily research: planning sub-questions", "Tavily research: reading many sources", "Structuring the report", "Done in about a minute"]} />}
      {d?.error && <p>Error: {d.error}</p>}
      {d && !d.error && (
        <div>
          <div className="card" style={{ marginBottom: 14 }}><h3>{area}</h3><p>{d.summary}</p></div>
          <div className="grid">
            <div className="card"><h3>Risks</h3>
              {(d.risks || []).map((r, i) => <div key={i} style={{ margin: "8px 0" }}><span className={"pill " + (RISK[r.level] || "info")}>{r.level}</span> <b>{r.hazard}</b> — {r.why}{r.history && <div className="muted">{r.history}</div>}</div>)}
            </div>
            <div className="card"><h3>Do this</h3><ol>{(d.actions || []).map((a, i) => <li key={i}>{a}</li>)}</ol>
              {(d.history || []).length > 0 && <><h3 style={{ marginTop: 14 }}>Past events</h3><ul>{d.history.map((h, i) => <li key={i}>{h}</li>)}</ul></>}
              <h3 style={{ marginTop: 14 }}>Sources</h3>{(d.sources || []).map((s, i) => <div key={i}><Src url={s.url} /> <span className="muted">{s.title}</span></div>)}
            </div>
          </div>
          <Via t={d.tavily} />
        </div>
      )}
    </div>
  );
}

// Karl Watch: while the app is open, check Tavily news for the user's watch terms and notify on anything new.
const WATCH_EVERY = 10 * 60 * 1000;
export function KarlWatch() {
  const acct = useAccount();
  const area = acct?.profile?.neighborhood || "";
  const [on, setOn] = useState(false);
  const [terms, setTerms] = useState("flood OR outage OR evacuation OR closure");
  const [found, setFound] = useState([]);
  const [last, setLast] = useState(null);
  useEffect(() => { try { const w = JSON.parse(localStorage.getItem("kk-watch") || "{}"); if (w.terms) setTerms(w.terms); setOn(!!w.on); } catch {} }, []);
  const save = (o, t) => { try { localStorage.setItem("kk-watch", JSON.stringify({ on: o, terms: t })); } catch {} };
  useEffect(() => {
    if (!on) return;
    let dead = false;
    async function check() {
      const j = await fetch(`/api/watch?area=${encodeURIComponent(area)}&terms=${encodeURIComponent(terms)}`).then((r) => r.json()).catch(() => null);
      if (dead || !j) return;
      const seen = new Set(JSON.parse(localStorage.getItem("kk-watch-seen") || "[]"));
      const fresh = (j.items || []).filter((x) => !seen.has(x.url));
      if (seen.size && fresh.length) notify(`👀 Karl Watch: ${fresh[0].title}`, fresh.length > 1 ? `+${fresh.length - 1} more near ${area || "SF"}` : `New near ${area || "SF"}`);
      localStorage.setItem("kk-watch-seen", JSON.stringify([...seen, ...fresh.map((x) => x.url)].slice(-100)));
      setFound(j.items || []); setLast(new Date());
    }
    check(); const t = setInterval(check, WATCH_EVERY);
    return () => { dead = true; clearInterval(t); };
  }, [on, terms, area]);
  async function toggle() {
    const n = !on;
    if (n && typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
    setOn(n); save(n, terms);
  }
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3>👀 Karl Watch</h3>
      <p className="muted">Karl checks Tavily news every 10 minutes for {area || "San Francisco"} and notifies you about anything new. Keep the app open.</p>
      <div className="row">
        <input value={terms} onChange={(e) => { setTerms(e.target.value); save(on, e.target.value); }} aria-label="Watch terms" />
        <button className="go" onClick={toggle}>{on ? "Stop watching" : "Start watching"}</button>
      </div>
      {on && <p className="muted">Watching{last ? ` · last checked ${last.toLocaleTimeString()}` : "…"}</p>}
      {on && found.map((x, i) => <div key={i} style={{ margin: "6px 0" }}>{x.title} <Src url={x.url} /></div>)}
    </div>
  );
}
