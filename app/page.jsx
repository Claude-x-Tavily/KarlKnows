"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { CAMS } from "@/lib/cams";
import { Flood, Power, CheckOn, OfflinePlan, saveOffline } from "@/components/Features";
import { People, TapForHelp } from "@/components/People";

const SFMap = dynamic(() => import("@/components/SFMap"), { ssr: false });
const LANGS = ["English", "Español", "中文", "Tagalog", "Tiếng Việt", "Русский"];

async function api(path, body) {
  try {
    const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
    const j = await r.json();
    if (!body && r.ok) localStorage["karl:" + path] = JSON.stringify({ ...j, _cachedAt: Date.now() }); // last good copy for bad connections
    return j;
  } catch (e) {
    const c = !body && localStorage["karl:" + path];
    if (c) return { ...JSON.parse(c), _stale: true };
    throw e;
  }
}
const mins = (t) => Math.max(0, Math.round((Date.now() - t) / 60000));

function PowerCard() {
  const [o, setO] = useState(null);
  useEffect(() => { api("/api/outages").then(setO).catch((e) => setO({ error: String(e) })); }, []);
  if (!o) return <div className="card"><h3>⚡ Power outages</h3><p className="spin">Reading PG&amp;E + PowerOutage.us…</p></div>;
  const when = o._stale ? `⚠ offline, saved ${mins(o._cachedAt)} min ago` : "just now";
  return (
    <div className="card">
      <h3>⚡ Power outages</h3>
      {o.error ? <p className="muted">Unavailable: {o.error}</p> : <>
        {o.city && <div><b>{o.city.customersOut}</b> customers out in San Francisco <span className="muted">({o.city.updated})</span></div>}
        {o.county && <div><b>{o.county.customersOut}</b> in SF County <span className="muted">({o.county.updated})</span></div>}
        {o.pge && <div><b>{o.pge.customers?.toLocaleString()}</b> affected across PG&amp;E's whole system, {o.pge.outages} outages <span className="muted">(as of {o.pge.asOf})</span></div>}
        {!o.city && !o.county && !o.pge && <p className="muted">Couldn't read the outage pages. Use the links below.</p>}
        <p className="muted">Scopes differ: city/county from PowerOutage.us, system-wide from PG&amp;E. Not a restoration estimate. Fetched {when}.</p>
        <Src url={o.sources?.pge} /> <Src url={o.sources?.county} />
      </>}
    </div>
  );
}
const Src = ({ url }) => url ? <a className="src" href={url} target="_blank" rel="noreferrer">↗ {new URL(url).hostname.replace("www.", "")}</a> : null;

function AlertsBanner({ alerts }) {
  if (!alerts) return <div className="banner"><span className="dot" /> <span className="spin">Karl is checking NWS + live news for San Francisco…</span></div>;
  if (alerts.error) return <div className="banner">Alerts unavailable: {alerts.error}</div>;
  const st = alerts.status || "advisory";
  return <div className={"banner " + st}><span className="dot" style={{ background: st === "all-clear" ? "var(--ok)" : st === "emergency" ? "var(--bad)" : "var(--warn)" }} /><b>{st.toUpperCase()}</b>&nbsp;{alerts.headline || alerts.digest}</div>;
}

function Alerts({ alerts }) {
  if (!alerts) return <p className="spin">Loading live alerts…</p>;
  const list = alerts.alerts || (alerts.items || []).map((i) => ({ title: i.title, what: i.content, source: i.url, severity: "info" }));
  return (
    <div className="grid">
      <PowerCard />
      <div className="card">
        <h3>What's happening in SF now</h3>
        {list.length === 0 && <p className="muted">No active alerts found.</p>}
        {list.map((a, i) => (
          <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <span className={"pill " + a.severity}>{a.severity}</span> <b>{a.title}</b>
            <div>{a.what}</div>
            {a.action && <div className="muted">→ {a.action}</div>}
            <Src url={a.source} />
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Official NWS alerts (api.weather.gov)</h3>
        {(alerts.nws || []).length === 0 ? <p className="muted">No active National Weather Service alerts for San Francisco.</p> :
          alerts.nws.map((n, i) => <div key={i} style={{ marginBottom: 10 }}><span className="pill warning">{n.event}</span> {n.headline}</div>)}
      </div>
    </div>
  );
}

function Prepare({ lang, setPoints }) {
  const [addr, setAddr] = useState("");
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(null);
  async function go() {
    setBusy(true); setPlan(null);
    const p = await api("/api/briefing", { address: addr || "Mission District", lang });
    setPlan(p); setBusy(false);
    if (!p.error) saveOffline(p, addr || "Mission District");
    const pts = [];
    if (p.home) pts.push({ ...p.home, name: addr || "You", type: "home" });
    (p.places || []).forEach((pl) => pl.geo && pts.push({ ...pl.geo, name: pl.name, type: pl.type, note: pl.address }));
    setPoints(pts);
  }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="Your SF address or neighborhood (e.g. 2400 Mission St, Marina, Sunset)" value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
        <button className="go" disabled={busy} onClick={go}>{busy ? "Karl is researching…" : "Build my plan"}</button>
      </div>
      {busy && <p className="spin">Searching hazard maps, SF72 and DEM pages with Tavily, then reading them…</p>}
      {plan?.error && <p>Error: {plan.error}</p>}
      {plan && !plan.error && (
        <div className="grid">
          <div className="card">
            <h3>Your risk briefing <span className="pill confirmed" style={{ float: "right" }}>✓ saved offline</span></h3>
            <p>{plan.summary}</p>
            {(plan.hazards || []).map((h, i) => <div key={i} style={{ margin: "6px 0" }}><span className={"pill " + h.level}>{h.level}</span> <b>{h.name}</b> — {h.why} <Src url={h.source} /></div>)}
            <h3 style={{ marginTop: 14 }}>Check on</h3>
            <ul>{(plan.checkOn || []).map((c, i) => <li key={i}>{c}</li>)}</ul>
          </div>
          <div className="card">
            <h3>Go-bag checklist</h3>
            <ul>{(plan.checklist || []).map((c, i) => <li key={i}><label><input type="checkbox" style={{ minWidth: 0, flex: "none" }} /> {c}</label></li>)}</ul>
            <h3 style={{ marginTop: 14 }}>Nearest help</h3>
            <ul>{(plan.places || []).map((p, i) => <li key={i}><b>{p.name}</b> <span className="muted">{p.type}{p.address ? " · " + p.address : ""}</span> <Src url={p.source} /></li>)}</ul>
            <h3 style={{ marginTop: 14 }}>Sources</h3>
            <ul>{(plan.sources || []).map((s, i) => <li key={i}><a className="src" href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a></li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}

function Rumor({ lang }) {
  const [claim, setClaim] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  const [recent, setRecent] = useState([]);
  const load = () => api("/api/recent").then((j) => setRecent(j.rumors || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  async function go() { setBusy(true); setR(null); setR(await api("/api/rumor", { claim, lang })); setBusy(false); load(); }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder='Heard something? e.g. "BART is shut down after the quake"' value={claim} onChange={(e) => setClaim(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
        <button className="go" disabled={busy || !claim} onClick={go}>{busy ? "Checking…" : "Rumor or real?"}</button>
      </div>
      {r?.error && <p>Error: {r.error}</p>}
      {r && !r.error && (
        <div className="card">
          <span className={"pill verdict " + r.verdict}>{r.verdict}</span>
          <p>{r.explanation}</p>
          {r.whatToDo && <p><b>What to do:</b> {r.whatToDo}</p>}
          {(r.evidence || r.sources || []).map((e, i) => <div key={i} style={{ margin: "6px 0" }}>{e.official && <span className="pill confirmed">official</span>} “{e.quote || e.title}” <Src url={e.url} /></div>)}
        </div>
      )}
      {recent.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3>What SF is asking right now</h3>
          {recent.map((x) => <div key={x.id} style={{ margin: "6px 0" }}><span className={"pill " + x.verdict}>{x.verdict}</span> {x.claim}</div>)}
        </div>
      )}
    </div>
  );
}

function Aftermath({ lang }) {
  const [s, setS] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  async function go() { setBusy(true); setR(null); setR(await api("/api/aftermath", { situation: s, lang })); setBusy(false); }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <textarea rows={2} placeholder="What happened to you? e.g. renter in the Sunset, apartment damaged in earthquake, lost wages, 2 kids" value={s} onChange={(e) => setS(e.target.value)} />
        <button className="go" disabled={busy || !s} onClick={go}>{busy ? "Finding help…" : "What help can I get?"}</button>
      </div>
      {r?.error && <p>Error: {r.error}</p>}
      {r && !r.error && (
        <div className="grid">
          <div className="card"><h3>Your first 3 steps</h3><p>{r.summary}</p><ol>{(r.firstThreeSteps || []).map((x, i) => <li key={i}>{x}</li>)}</ol></div>
          <div className="card"><h3>Programs you may qualify for</h3>
            {(r.programs || []).map((p, i) => <div key={i} style={{ marginBottom: 10 }}><b>{p.name}</b><div className="muted">Who: {p.whoQualifies}</div><div>How: {p.howToApply}</div><Src url={p.source} /></div>)}
            {(r.sources || []).map((p, i) => <div key={i}><a className="src" href={p.url}>{p.title}</a></div>)}
          </div>
        </div>
      )}
    </div>
  );
}

function Cams() {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 15000); return () => clearInterval(i); }, []);
  return (
    <div className="cams">
      {CAMS.map((c) => (
        <div key={c.img} className="card" style={{ padding: 8 }}>
          <img src={`${c.img}?t=${t}`} alt={c.name} />
          <div className="src"><span className="dot" style={{ display: "inline-block", background: "var(--bad)", width: 8, height: 8 }} /> LIVE · {c.name} · Caltrans</div>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState("prepare");
  const [lang, setLang] = useState("English");
  const [alerts, setAlerts] = useState(null);
  const [points, setPoints] = useState([]);
  useEffect(() => { api("/api/alerts?lang=" + encodeURIComponent(lang)).then(setAlerts).catch((e) => setAlerts({ error: String(e) })); }, [lang]);
  const camPts = CAMS.map((c) => ({ lat: c.lat, lng: c.lng, name: "📹 " + c.name, type: "alert", note: "Caltrans live cam" }));
  const TABS = [["prepare", "🧭 Prepare"], ["flood", "🌊 Flood watch"], ["alerts", "🚨 Live alerts"], ["power", "⚡ Power"], ["rumor", "🔎 Rumor vs real"], ["people", "👥 My people"], ["checkon", "💛 Check on mom"], ["aftermath", "🤝 Get help"], ["map", "🗺️ Map & cams"], ["offline", "📴 Offline plan"]];
  return (
    <div className="wrap">
      <header>
        <div className="brand"><div className="logo">K</div><div><h1>Karl Knows</h1><p>Your SF disaster sidekick · Prepared before. Helped after.</p></div></div>
        <select value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
      </header>
      <AlertsBanner alerts={alerts} />
      <TapForHelp alerts={alerts} onGoPeople={() => setTab("people")} />
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div style={{ display: tab === "prepare" ? "block" : "none" }}><Prepare lang={lang} setPoints={setPoints} /></div>
      {tab === "alerts" && <Alerts alerts={alerts} />}
      {tab === "rumor" && <Rumor lang={lang} />}
      {tab === "aftermath" && <Aftermath lang={lang} />}
      {tab === "flood" && <Flood lang={lang} />}
      {tab === "power" && <Power lang={lang} />}
      {tab === "checkon" && <CheckOn lang={lang} setPoints={setPoints} />}
      {tab === "offline" && <OfflinePlan />}
      {tab === "people" && <People lang={lang} setPoints={setPoints} />}
      {(tab === "map" || tab === "prepare" || tab === "checkon" || tab === "people") && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3>Map</h3>
          <SFMap points={[...points, ...(tab === "map" ? camPts : [])]} />
        </div>
      )}
      {tab === "map" && <div style={{ marginTop: 14 }}><h3 className="muted">Live Caltrans cameras</h3><Cams /></div>}
      <footer>Every claim is cited. Powered by Claude + Tavily (search · extract · research). Not a replacement for 911 or official alerts — sign up at <a href="https://www.sf72.org/alertsf">AlertSF</a>.</footer>
    </div>
  );
}
