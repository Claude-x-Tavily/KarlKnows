"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/Account";

// Alerting: browser notifications when the alert level rises, plus a clearly-labelled DEMO trigger.
const RANK = { "all-clear": 0, advisory: 1, warning: 2, emergency: 3 };

export function demoFloodAlert(area) {
  const where = area || "Mission District";
  return {
    demo: true,
    status: "emergency",
    headline: `DEMO · Flash Flood Warning for ${where} until 9:00 PM. Move to higher ground; avoid underpasses and basements.`,
    alerts: [
      { title: `DEMO · Flash Flood Warning: ${where}`, severity: "emergency", what: "Simulated: heavy rain and a king tide overwhelm storm drains; 1–2 ft of water reported on streets near 17th & Folsom.", action: "Leave basement units now, move valuables up, never drive through water. Check on neighbors who need help.", source: "https://www.weather.gov/mtr/" },
      { title: "DEMO · Power outages likely", severity: "warning", what: "Simulated: PG&E expects outages in flooded blocks.", action: "Charge phones and medical devices now.", source: "https://pgealerts.alerts.pge.com/outagecenter/" },
      ...(Date.now() < Date.parse("2026-12-12T14:00:00-08:00") ? [{ title: "Free sandbags (real)", severity: "info", what: "Sunset Elementary, 41st Ave & Ortega, until 2 PM today. Up to 10 per address.", action: "Bring proof of address.", source: "https://www.sfpublicworks.org/services/sandbags" }] : []),
    ],
    nws: [],
  };
}

export function notify(title, body) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
    const n = new Notification(title, { body, icon: "/favicon.ico", tag: "karl-alert", requireInteraction: true });
    n.onclick = () => { window.focus(); n.close(); };
    return true;
  } catch { return false; }
}

// Fires a notification whenever the alert level goes up (e.g. advisory -> warning).
export function AlertWatcher({ alerts }) {
  const prev = useRef(null);
  useEffect(() => {
    if (!alerts || alerts.error) return;
    const r = RANK[alerts.status] ?? 0;
    const last = prev.current ?? Number(localStorage.getItem("karl-last-rank") ?? 0);
    if (alerts.nwsUnavailable && r < last) return; // a failed NWS check doesn't lower the level
    if (r > last && r >= 2) notify(`🆘 Karl Knows: ${alerts.status.toUpperCase()}`, alerts.headline || "");
    prev.current = r;
    try { localStorage.setItem("karl-last-rank", String(r)); } catch {}
  }, [alerts]);
  return null;
}

// Small control strip: turn on notifications + simulate a flood warning (also via ?demo=flood).
// Simulated alerts are for the demo user only; real and guest users only ever see real alerts.
export function AlertControls({ area, setAlerts, goAct }) {
  const { demo } = useAccount() || {};
  const [perm, setPerm] = useState("default");
  const [active, setActive] = useState(false);
  useEffect(() => { if (typeof Notification !== "undefined") setPerm(Notification.permission); }, []);
  useEffect(() => {
    if (demo && new URLSearchParams(location.search).get("demo") === "flood") setTimeout(trigger, 1500);
  }, [demo]); // eslint-disable-line
  async function enable() {
    if (typeof Notification === "undefined") return setPerm("unsupported");
    setPerm(await Notification.requestPermission());
  }
  function trigger() {
    if (!demo) return;
    const a = demoFloodAlert(area);
    setAlerts(a);
    setActive(true);
    notify("🆘 DEMO · Flash Flood Warning", `${area || "Mission District"}: move to higher ground. Tap to see what to do and check on your people.`);
    goAct && goAct();
  }
  function clear() { setActive(false); location.search.includes("demo") ? (location.href = location.pathname) : location.reload(); }
  return (
    <div className="row" style={{ gap: 8, justifyContent: "center", margin: "6px 0", fontSize: 13 }}>
      {perm !== "granted" && perm !== "unsupported" && <button className="tab" onClick={enable}>🔔 Turn on alerts</button>}
      {perm === "granted" && <span className="muted">🔔 Alerts on</span>}
      {demo && (!active ? <button className="tab" onClick={trigger} title="Simulates a flood warning for the demo user">🧪 Simulate flood warning</button>
        : <button className="tab" onClick={clear}>✕ End simulation</button>)}
    </div>
  );
}
