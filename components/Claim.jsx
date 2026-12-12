"use client";
import { api } from "@/lib/client";
import { useEffect, useState } from "react";
import { Steps } from "@/components/Features";
import { Via } from "@/components/Tavily";

const Src = ({ url }) => {
  try { return <a className="src" href={url} target="_blank" rel="noreferrer">↗ {new URL(url).hostname.replace("www.", "")}</a>; } catch { return null; }
};
const KEY = "kk-claim";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const today = () => new Date().toISOString().slice(0, 10);
const daysLeft = (date, days) => Math.ceil((Date.parse(date) + days * 864e5 - Date.now()) / 864e5);
const dueOn = (date, days) => new Date(Date.parse(date) + days * 864e5).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// Shrink photos so ~50 fit in localStorage. Photos never leave the device.
function thumb(file) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 480 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * s; c.height = img.height * s;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL("image/jpeg", 0.6));
    };
    img.onerror = () => res(null);
    img.src = URL.createObjectURL(file);
  });
}

export function ClaimHelper({ lang }) {
  const [s, setS] = useState({ hazard: "flood", housing: "renter", insured: "not sure", date: today() });
  const [kit, setKit] = useState(null);
  const [log, setLog] = useState([]);
  const [checked, setChecked] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [f, setF] = useState({ item: "", value: "", note: "" });
  const [photo, setPhoto] = useState(null);

  useEffect(() => { const d = load(); if (d.s) setS(d.s); if (d.kit) setKit(d.kit); setLog(d.log || []); setChecked(d.checked || {}); }, []);
  const persist = (patch) => {
    try { localStorage.setItem(KEY, JSON.stringify({ s, kit, log, checked, ...patch })); setMsg(""); }
    catch { setMsg("Phone storage is full. Download your inventory and delete some photos."); }
  };
  async function build() {
    setBusy(true); setKit(null);
    const k = await api("/api/claim", { hazard: s.hazard, housing: s.housing, insured: s.insured, lang }).catch((e) => ({ error: String(e) }));
    setKit(k); setBusy(false); if (!k.error) persist({ kit: k, s });
  }
  async function addEntry() {
    const e = { id: Date.now(), at: new Date().toISOString(), item: f.item, value: Number(f.value) || 0, note: f.note, photo };
    const next = [e, ...log]; setLog(next); setF({ item: "", value: "", note: "" }); setPhoto(null); persist({ log: next });
  }
  const del = (id) => { const n = log.filter((x) => x.id !== id); setLog(n); persist({ log: n }); };
  const tick = (k) => { const n = { ...checked, [k]: !checked[k] }; setChecked(n); persist({ checked: n }); };
  const total = log.reduce((a, x) => a + x.value, 0);
  function csv() {
    const rows = [["Logged", "Item", "Estimated value (USD)", "Note"], ...log.slice().reverse().map((x) => [x.at, x.item, x.value, x.note])];
    const body = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" })); a.download = "karl-claim-inventory.csv"; a.click();
  }
  const summary = () => `Damage log (${s.hazard}, ${s.date}). ${log.length} items, total about $${total.toLocaleString()}.\n` + log.slice().reverse().map((x) => `- ${new Date(x.at).toLocaleString()}: ${x.item}${x.value ? ` ($${x.value})` : ""}${x.note ? ` – ${x.note}` : ""}`).join("\n");

  return (
    <div>
      <p className="muted">Karl tells you what to document, who to notify and by when, from FEMA, SBA, insurance and California sources. Your photos and log stay on this device.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <select value={s.hazard} onChange={(e) => setS({ ...s, hazard: e.target.value })} aria-label="What happened"><option value="flood">Flood</option><option value="earthquake">Earthquake</option><option value="fire or smoke">Fire or smoke</option><option value="power outage food spoilage">Power outage</option></select>
        <select value={s.housing} onChange={(e) => setS({ ...s, housing: e.target.value })} aria-label="Housing"><option value="renter">I rent</option><option value="homeowner">I own</option></select>
        <select value={s.insured} onChange={(e) => setS({ ...s, insured: e.target.value })} aria-label="Insured"><option value="yes">Insured</option><option value="no">Not insured</option><option value="not sure">Not sure</option></select>
        <input type="date" value={s.date} max={today()} onChange={(e) => setS({ ...s, date: e.target.value })} aria-label="Date of damage" />
        <button className="go" disabled={busy} onClick={build}>{busy ? "Karl is reading FEMA…" : kit ? "Rebuild kit" : "Build my claim kit"}</button>
      </div>
      {busy && <Steps steps={["Tavily search: FEMA, SBA, insurance and CA sources only", "Tavily extract: reading the claim guides", "Tavily search: your rights as a " + s.housing, "Claude: building your kit with citations"]} />}
      {kit?.error && <p>Error: {kit.error}</p>}
      {kit && !kit.error && (
        <div className="grid">
          <div className="card">
            <h3>Deadlines</h3>
            <p>{kit.summary}</p>
            {(kit.deadlines || []).map((d, i) => {
              const left = d.days != null ? daysLeft(s.date, d.days) : null;
              return <div key={i} style={{ margin: "8px 0" }}>{left != null && <span className={"pill " + (left < 0 ? "false" : left <= 14 ? "warning" : "confirmed")}>{left < 0 ? "passed" : left + " days left"}</span>} <b>{d.label}</b>{d.days != null && <span className="muted"> · due {dueOn(s.date, d.days)}</span>} <Src url={d.source} /></div>;
            })}
            {!(kit.deadlines || []).length && <p className="muted">No deadline found in the sources. Ask your insurer today.</p>}
            <h3 style={{ marginTop: 14 }}>Who to notify</h3>
            {(kit.notify || []).map((n, i) => <div key={i} style={{ margin: "6px 0" }}><b>{n.who}</b> — {n.how} <Src url={n.source} /></div>)}
            <h3 style={{ marginTop: 14 }}>Tips</h3><ul>{(kit.tips || []).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <p className="muted">Not legal advice. Confirm deadlines with your insurer or FEMA.</p>
          </div>
          <div className="card">
            <h3>What to capture</h3>
            {(kit.capture || []).map((c, i) => (
              <div key={i} style={{ margin: "6px 0" }}><b>{c.area}</b>
                {(c.items || []).map((it, j) => { const k = i + ":" + j; return <label key={j} style={{ display: "block" }}><input type="checkbox" style={{ minWidth: 0, flex: "none" }} checked={!!checked[k]} onChange={() => tick(k)} /> {it}</label>; })}
              </div>
            ))}
            {kit.letter && <><h3 style={{ marginTop: 14 }}>Draft notice</h3>
              <p style={{ background: "var(--fog)", padding: 10, borderRadius: 10, whiteSpace: "pre-wrap" }}>{kit.letter}</p>
              <button className="tab" onClick={() => navigator.clipboard?.writeText(kit.letter)}>Copy</button></>}
            <Via t={kit.tavily} />
          </div>
        </div>
      )}
      <div className="card" style={{ marginTop: 14 }}>
        <h3>My damage log {log.length > 0 && <span className="muted">· {log.length} items · about ${total.toLocaleString()}</span>}</h3>
        <div className="row" style={{ marginBottom: 10 }}>
          <input placeholder="Item or room, e.g. living room sofa" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} />
          <input style={{ maxWidth: 110, minWidth: 90 }} inputMode="decimal" placeholder="Value $" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} />
          <input placeholder="Note (brand, age, receipt?)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          <label className="tab" style={{ cursor: "pointer" }}>{photo ? "📷 added" : "📷 Photo"}<input type="file" accept="image/*" capture="environment" hidden onChange={async (e) => e.target.files[0] && setPhoto(await thumb(e.target.files[0]))} /></label>
          <button className="go" disabled={!f.item} onClick={addEntry}>Add</button>
        </div>
        {msg && <p className="banner warning">{msg}</p>}
        {log.map((x) => (
          <div key={x.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
            {x.photo && <img src={x.photo} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8 }} />}
            <div style={{ flex: 1 }}><b>{x.item}</b>{x.value ? ` · $${x.value}` : ""}<div className="muted">{new Date(x.at).toLocaleString()}{x.note ? " · " + x.note : ""}</div></div>
            <button className="tab" onClick={() => del(x.id)} aria-label={"Remove " + x.item}>✕</button>
          </div>
        ))}
        {log.length > 0 && <div className="row" style={{ marginTop: 10 }}><button className="tab" onClick={csv}>Download inventory (CSV)</button><button className="tab" onClick={() => navigator.clipboard?.writeText(summary())}>Copy summary</button></div>}
      </div>
    </div>
  );
}

const VERDICT = { "likely-scam": "emergency", risky: "warning", "looks-ok": "confirmed", unknown: "unverified" };
export function ScamCheck({ lang }) {
  const [offer, setOffer] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  async function go() { setBusy(true); setR(null); setR(await api("/api/scam", { offer, lang }).catch((e) => ({ error: String(e) }))); setBusy(false); }
  return (
    <div>
      <p className="muted">Paste a text, flyer or phone pitch from a contractor, "FEMA agent" or lender. Karl checks it against CSLB, the Attorney General, the FTC and FEMA.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <textarea rows={3} placeholder='e.g. "A man at my door says he is with FEMA and needs $300 cash today to speed up my flood grant"' value={offer} onChange={(e) => setOffer(e.target.value)} />
        <button className="go" disabled={busy || offer.length < 8} onClick={go}>{busy ? "Checking…" : "Scam or legit?"}</button>
      </div>
      {busy && <Steps steps={["Tavily search: CSLB, Attorney General, FTC, FEMA only", "Tavily extract: reading the rules", "Tavily search: scam warnings in the Bay Area this month", "Verdict"]} />}
      {r?.error && <p>Error: {r.error}</p>}
      {r && !r.error && (
        <div className="grid">
          <div className="card"><span className={"pill " + (VERDICT[r.verdict] || "info")}>{(r.verdict || "").replace("-", " ")}</span><p>{r.why}</p>
            <h3>Red flags</h3><ul>{(r.redFlags || []).map((x, i) => <li key={i}>{x}</li>)}</ul></div>
          <div className="card"><h3>Do this instead</h3><ul>{(r.doInstead || []).map((x, i) => <li key={i}>{x}</li>)}</ul>
            {(r.check || []).map((c, i) => <div key={i}><b>{c.label}</b> <Src url={c.url} /></div>)}
            <Via t={r.tavily} /></div>
        </div>
      )}
    </div>
  );
}
