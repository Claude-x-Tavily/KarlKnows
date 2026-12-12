"use client";
import { api } from "@/lib/client";
import { useEffect, useState } from "react";

// "My people" circle. Stored on this device only (localStorage): private, and works offline.
const KEY = "karl-people";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };
const TONE = { ok: "confirmed", watch: "warning", "act-now": "emergency" };

export function usePeople() {
  const [people, setPeople] = useState([]);
  useEffect(() => { setPeople(load()); }, []);
  const update = (p) => { setPeople(p); save(p); };
  return [people, update];
}

export function People({ lang, setPoints }) {
  const [people, setPeople] = usePeople();
  const [f, setF] = useState({ name: "", phone: "", address: "", needs: "" });
  const [busy, setBusy] = useState({});

  function add() {
    if (!f.name || !f.address) return;
    setPeople([...people, { ...f, id: Date.now() }]);
    setF({ name: "", phone: "", address: "", needs: "" });
  }
  async function check(p) {
    setBusy((b) => ({ ...b, [p.id]: true }));
    try {
      const r = await api("/api/checkon", { name: p.name, address: p.address, needs: p.needs, lang });
      const next = load().map((x) => (x.id === p.id ? { ...x, last: r, checkedAt: new Date().toISOString() } : x));
      setPeople(next);
      const pts = next.filter((x) => x.last?.home).map((x) => ({ ...x.last.home, name: x.name, type: "home", note: x.last.status }));
      setPoints && setPoints(pts);
    } finally { setBusy((b) => ({ ...b, [p.id]: false })); }
  }
  const checkAll = () => people.forEach(check);
  const remove = (id) => setPeople(people.filter((x) => x.id !== id));
  const sms = (p) => `sms:${p.phone || ""}?&body=${encodeURIComponent(p.last?.message || `Hi ${p.name}, checking on you. Are you safe? Reply OK or call me.`)}`;

  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <h3>Add someone to your circle</h3>
        <div className="row">
          <input style={{ maxWidth: 160, minWidth: 110 }} placeholder="Name (Mom)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input style={{ maxWidth: 170, minWidth: 120 }} placeholder="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <input placeholder="SF address or neighborhood" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
          <input placeholder="Needs (82, oxygen, Cantonese)" value={f.needs} onChange={(e) => setF({ ...f, needs: e.target.value })} />
          <button className="go" onClick={add}>Add</button>
        </div>
        <div className="src" style={{ marginTop: 6 }}>Saved only on this device. Nothing is shared until you tap send.</div>
      </div>
      {people.length === 0 && <p className="muted">No one yet. Add your mom, a neighbor, a friend with a disability.</p>}
      {people.length > 0 && <div className="row" style={{ marginBottom: 10 }}><button className="go" onClick={checkAll}>Check on everyone</button></div>}
      <div className="cams">
        {people.map((p) => (
          <div key={p.id} className="card">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <b style={{ fontSize: 17 }}>{p.name}</b>
              {p.last?.status ? <span className={"pill " + (TONE[p.last.status] || "info")}>{p.last.status}</span> : <span className="pill unverified">not checked</span>}
            </div>
            <div className="muted">{p.address}{p.needs ? " · " + p.needs : ""}</div>
            {p.last?.summary && <p style={{ fontSize: 14 }}>{p.last.summary}</p>}
            {p.checkedAt && <div className="src">checked {new Date(p.checkedAt).toLocaleTimeString()}</div>}
            <div className="row" style={{ marginTop: 8 }}>
              <button className="tab" disabled={busy[p.id]} onClick={() => check(p)}>{busy[p.id] ? "Checking…" : "🔍 Check"}</button>
              <a className="tab" style={{ textDecoration: "none" }} href={sms(p)}>💬 Text</a>
              {p.phone && <a className="tab" style={{ textDecoration: "none" }} href={"tel:" + p.phone}>📞 Call</a>}
              <button className="tab" onClick={() => remove(p.id)}>✕</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Severity-tiered "Tap for help", driven by the live alert status.
const LOCAL_HELP = [
  { name: "SF 311 (city services, non-emergency)", tel: "311" },
  { name: "SF Police non-emergency", tel: "4155530123" },
  { name: "PG&E outages / gas smell", tel: "18007435002" },
  { name: "Disability & Aging Services (DAS)", tel: "4153556700" },
  { name: "211 Bay Area (food, shelter, help)", tel: "211" },
  { name: "Report street flooding / sewer backup (311)", tel: "311" },
  { name: "SF Fire NERT neighborhood volunteers", tel: "4159702024" },
  { name: "Red Cross Bay Area (shelter)", tel: "4154278000" },
];

export function TapForHelp({ alerts, onGoPeople }) {
  const [open, setOpen] = useState(false);
  const [people] = usePeople();
  // No answer yet is not an all-clear.
  const st = !alerts ? "checking" : alerts.error ? "unavailable" : alerts.status || "advisory";
  const unknown = st === "checking" || st === "unavailable";
  const tier = st === "emergency" || st === "warning" ? "high" : st === "advisory" ? "mid" : "low";
  const label = unknown ? "🛟 Get help" : { high: "🆘 TAP FOR HELP", mid: "💛 Check on your people", low: "🛟 Stay ready" }[tier];
  const top = (alerts?.alerts || [])[0];
  const circleMsg = `Karl Knows alert: ${alerts?.headline || "SF emergency"}. I'm checking in. Are you safe? Reply OK or call me.`;
  const phones = people.map((p) => p.phone).filter(Boolean).join(",");
  useEffect(() => { if (tier === "high") setOpen(true); }, [tier]);

  return (
    <div style={{ margin: "10px 0" }}>
      <button
        onClick={() => setOpen(!open)}
        className="go"
        style={{
          width: "100%", padding: tier === "high" ? "18px" : "12px", fontSize: tier === "high" ? 20 : 15,
          background: tier === "high" ? "var(--bad-fill)" : tier === "mid" ? "var(--warn)" : "var(--card)",
          color: tier === "low" ? "var(--text)" : tier === "high" ? "#fff" : "#000",
          border: tier === "low" ? "1px solid var(--line)" : 0,
          animation: tier === "high" ? "helpring 1.6s ease-out infinite" : "none",
        }}
      >
        {label} <span style={{ fontWeight: 400, fontSize: 13 }}>· {alerts?.demo ? "DEMO · " : ""}{st === "checking" ? "CHECKING ALERTS…" : st === "unavailable" ? "ALERTS UNAVAILABLE" : st.toUpperCase()}</span>
      </button>
      {open && (
        <div className="card" style={{ marginTop: 8 }}>
          {tier === "high" && (
            <div className="row" style={{ marginBottom: 12 }}>
              <a href="tel:911" className="go" style={{ textDecoration: "none", background: "var(--bad-fill)", color: "#fff", padding: "14px 20px", fontSize: 18 }}>📞 Call 911</a>
              <a href={`sms:${phones}?&body=${encodeURIComponent(circleMsg)}`} className="go" style={{ textDecoration: "none", padding: "14px 20px", fontSize: 16 }}>📣 Alert my circle ({people.length})</a>
            </div>
          )}
          {top && <p><b>{top.title}</b> — {top.action || top.what}</p>}
          {tier !== "low" && (
            <>
              <h3>Your people</h3>
              {people.length === 0 ? <p className="muted">No one in your circle yet.</p> :
                people.map((p) => (
                  <div key={p.id} className="row" style={{ alignItems: "center", margin: "4px 0" }}>
                    <b style={{ minWidth: 90 }}>{p.name}</b>
                    <a className="tab" style={{ textDecoration: "none" }} href={`sms:${p.phone || ""}?&body=${encodeURIComponent(circleMsg)}`}>💬 Text</a>
                    {p.phone && <a className="tab" style={{ textDecoration: "none" }} href={"tel:" + p.phone}>📞 Call</a>}
                  </div>
                ))}
              <button className="tab" style={{ marginTop: 6 }} onClick={onGoPeople}>Manage my people →</button>
            </>
          )}
          <h3 style={{ marginTop: 12 }}>Local help</h3>
          {LOCAL_HELP.map((h) => <div key={h.tel}><a href={"tel:" + h.tel}>📞 {h.name}</a></div>)}
          {unknown && <p className="muted">{st === "checking" ? "Karl is still checking for alerts." : "Alerts couldn't be checked. See weather.gov."} In danger, call 911.</p>}
          {tier === "low" && !unknown && <p className="muted">No active emergency. Build your plan in Prepare and add your people so Karl can help fast if things change.</p>}
          <div className="src" style={{ marginTop: 8 }}>Karl never contacts anyone for you. Every call or text is one tap, and you send it.</div>
        </div>
      )}
    </div>
  );
}
