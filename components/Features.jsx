"use client";
import { api } from "@/lib/client";
import { useEffect, useState } from "react";

const Src = ({ url }) => {
  if (!url) return null;
  try { return <a className="src" href={url} target="_blank" rel="noreferrer">↗ {new URL(url).hostname.replace("www.", "")}</a>; } catch { return null; }
};
const RISK = { low: "confirmed", moderate: "warning", high: "emergency", normal: "confirmed", outages: "warning", major: "emergency", ok: "confirmed", watch: "warning", "act-now": "emergency" };

export function Flood({ lang }) {
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); api("/api/flood?lang=" + encodeURIComponent(lang)).then(setD).catch((e) => setD({ error: String(e) })); }, [lang]);
  if (!d) return <p className="spin">Reading the NWS forecast and this week's flood reporting…</p>;
  if (d.error) return <p>Error: {d.error}</p>;
  return (
    <div>
      {(d.today || []).map((t, i) => (
        <div key={i} className="banner warning" style={{ marginBottom: 12 }}><span>📍</span><span style={{ flex: 1, minWidth: 0 }}><b>Do this today:</b> {t.text} <Src url={t.url} /></span></div>
      ))}
      <div className="card" style={{ marginBottom: 14 }}>
        <span className={"pill " + (RISK[d.risk] || "info")}>flood risk: {d.risk || "?"}</span> <b>{d.headline}</b>
        <p>{d.outlook}</p>
      </div>
      <div className="cams" style={{ marginBottom: 14 }}>
        {(d.forecast || []).map((f, i) => (
          <div key={i} className="card" style={{ padding: 10 }}>
            <b>{f.name}</b> <span className="muted">{f.temp}°{f.unit}</span>
            <div>{f.short}</div>
            <div className="muted">🌧 {f.rain}% · 💨 {f.wind}</div>
          </div>
        ))}
      </div>
      <div className="grid">
        <div className="card"><h3>Watch these spots</h3>
          {(d.hotspots || []).map((h, i) => <div key={i} style={{ margin: "6px 0" }}><b>{h.area}</b> — {h.why} <Src url={h.source} /></div>)}
        </div>
        <div className="card"><h3>Do this now</h3><ul>{(d.actions || []).map((a, i) => <li key={i}>{a}</li>)}</ul>
          <div className="src">Forecast: api.weather.gov (NWS Bay Area)</div>
        </div>
      </div>
    </div>
  );
}

export function Power({ lang }) {
  const [area, setArea] = useState("");
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  async function go() { setBusy(true); setD(null); setD(await api(`/api/power?lang=${encodeURIComponent(lang)}&area=${encodeURIComponent(area)}`)); setBusy(false); }
  useEffect(() => { go(); }, [lang]); // eslint-disable-line
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="Neighborhood (optional), e.g. Sunset" value={area} onChange={(e) => setArea(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
        <button className="go" disabled={busy} onClick={go}>{busy ? "Checking PG&E…" : "Check power"}</button>
      </div>
      {busy && <p className="spin">Searching PG&E and local news for outages…</p>}
      {d?.error && <p>Error: {d.error}</p>}
      {d && !d.error && (
        <div className="grid">
          <div className="card">
            <span className={"pill " + (RISK[d.status] || "info")}>{d.status}</span> <b>{d.headline}</b>
            {(d.outages || []).map((o, i) => (
              <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                ⚡ <b>{o.area}</b> <span className="muted">{o.when}</span>
                <div>{o.customers} customers · cause: {o.cause} · ETA: {o.eta}</div><Src url={o.source} />
              </div>
            ))}
          </div>
          <div className="card"><h3>If your power is out</h3><ul>{(d.tips || []).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <a className="src" href="https://pgealerts.alerts.pge.com/outagecenter/" target="_blank" rel="noreferrer">↗ PG&E outage map</a>
          </div>
        </div>
      )}
    </div>
  );
}

export function CheckOn({ lang, setPoints }) {
  const [f, setF] = useState({ name: "Mom", address: "", needs: "" });
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true); setD(null);
    const r = await api("/api/checkon", { ...f, lang });
    setD(r); setBusy(false);
    if (r.home && setPoints) setPoints([{ ...r.home, name: f.name, type: "home" }]);
  }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input style={{ maxWidth: 160, minWidth: 120 }} placeholder="Who" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input placeholder="Their SF address or neighborhood" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <input placeholder="Needs: 78, uses oxygen, no car, speaks Cantonese" value={f.needs} onChange={(e) => setF({ ...f, needs: e.target.value })} />
        <button className="go" disabled={busy || !f.address} onClick={go}>{busy ? "Checking…" : `Check on ${f.name || "them"}`}</button>
      </div>
      {d?.error && <p>Error: {d.error}</p>}
      {d && !d.error && (
        <div className="grid">
          <div className="card">
            <span className={"pill " + (RISK[d.status] || "info")}>{d.status}</span>
            <p>{d.summary}</p>
            <h3>Ask {f.name}</h3><ul>{(d.checklist || []).map((c, i) => <li key={i}>{c}</li>)}</ul>
          </div>
          <div className="card">
            <h3>Send {f.name} this</h3>
            <p style={{ background: "var(--fog)", padding: 10, borderRadius: 10 }}>{d.message}</p>
            <div className="row">
              <a className="go" style={{ textDecoration: "none", padding: "8px 14px", borderRadius: 10, background: "var(--ink)", color: "#fff", fontWeight: 700 }} href={"sms:?&body=" + encodeURIComponent(d.message || "")}>Text it</a>
              <button className="tab" onClick={() => navigator.clipboard?.writeText(d.message || "")}>Copy</button>
            </div>
            <h3 style={{ marginTop: 14 }}>Help near them</h3>
            {(d.help || []).map((h, i) => <div key={i} style={{ margin: "6px 0" }}><b>{h.name}</b> — {h.how} <Src url={h.source} /></div>)}
          </div>
        </div>
      )}
    </div>
  );
}

// Offline: keep the last plan on the device for when the network drops.
export function saveOffline(plan, address) {
  try { localStorage.setItem("karl-plan", JSON.stringify({ plan, address, savedAt: new Date().toISOString() })); window.dispatchEvent(new Event("karl-plan-saved")); return true; } catch { return false; }
}
export function OfflinePlan() {
  const [p, setP] = useState(null);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const read = () => { try { setP(JSON.parse(localStorage.getItem("karl-plan") || "null")); } catch {} };
    read(); window.addEventListener("karl-plan-saved", read);
    const u = () => setOnline(navigator.onLine);
    u(); window.addEventListener("online", u); window.addEventListener("offline", u);
    return () => { window.removeEventListener("online", u); window.removeEventListener("offline", u); window.removeEventListener("karl-plan-saved", read); };
  }, []);
  if (!p) return <p className="muted">No saved plan yet. Build one in Prepare and tap “Save offline”.</p>;
  const pl = p.plan || {};
  return (
    <div className="card">
      {!online && <div className="banner emergency">You're offline. Here is the plan Karl saved for you.</div>}
      <h3>Saved plan · {p.address} · {new Date(p.savedAt).toLocaleString()}</h3>
      <p>{pl.summary}</p>
      <h3>Checklist</h3><ul>{(pl.checklist || []).map((c, i) => <li key={i}>{c}</li>)}</ul>
      <h3>Where to go</h3><ul>{(pl.places || []).map((x, i) => <li key={i}><b>{x.name}</b> {x.address}</li>)}{!(pl.places || []).length && <li>No confirmed shelter found nearby. Call 311 for open shelters.</li>}</ul>
      <h3>Emergency numbers</h3><ul><li>911 for life-threatening emergencies</li><li>311 for SF city services</li><li>PG&E outages: 1-800-743-5002</li></ul>
    </div>
  );
}

// Rotating progress messages so the 20-30s Tavily + Claude pipeline feels alive.
export function Steps({ steps }) {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => Math.min(x + 1, steps.length - 1)), 4500); return () => clearInterval(t); }, [steps.length]);
  return (
    <div className="card" style={{ margin: "10px 0" }}>
      {steps.map((s, k) => (
        <div key={k} style={{ opacity: k <= i ? 1 : 0.35, margin: "4px 0" }}>{k < i ? "✓" : k === i ? "⏳" : "○"} {s}</div>
      ))}
    </div>
  );
}
