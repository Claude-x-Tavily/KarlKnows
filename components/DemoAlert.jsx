"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/Account";
import { LEVELS } from "@/components/Alerts";
import { Icon, clock } from "@/components/ui";

// Alerting: browser notifications when the alert level rises or a new alert appears, plus a clearly
// labelled demo trigger.
const RANK = { "all-clear": 0, advisory: 1, warning: 2, emergency: 3 };
const SEEN = "karl-alert-seen"; // { rank, ids }

export function demoFloodAlert(area) {
  const where = area || "Mission District";
  return {
    demo: true,
    asOf: Date.now(),
    status: "emergency",
    headline: `Demo: Flash Flood Warning for ${where} until 9:00 PM. Move to higher ground; avoid underpasses and basements.`,
    alerts: [
      { title: `Demo: Flash Flood Warning, ${where}`, severity: "emergency", what: "Simulated: heavy rain and a king tide overwhelm storm drains; 1–2 ft of water reported on streets near 17th & Folsom.", action: "Leave basement units now, move valuables up, never drive through water. Check on neighbors who need help.", source: "https://www.weather.gov/mtr/" },
      { title: "Demo: power outages likely", severity: "warning", what: "Simulated: PG&E expects outages in flooded blocks.", action: "Charge phones and medical devices now.", source: "https://pgealerts.alerts.pge.com/outagecenter/" },
      ...(Date.now() < Date.parse("2026-12-12T14:00:00-08:00") ? [{ title: "Free sandbags (real)", severity: "info", what: "Sunset Elementary, 41st Ave & Ortega, until 2 PM today. Up to 10 per address.", action: "Bring proof of address.", source: "https://www.sfpublicworks.org/services/sandbags" }] : []),
    ],
    nws: [],
  };
}

export function notify(title, body) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
    const n = new Notification(title, { body, icon: "/favicon.ico", tag: "karl-alert", renotify: true, requireInteraction: true });
    n.onclick = () => { window.focus(); n.close(); };
    return true;
  } catch { return false; }
}

// A quake keeps its USGS link when its magnitude is revised; other alerts are known by their name.
const idOf = (a) => (/usgs\.gov\/earthquakes\/eventpage/.test(a.source || "") ? a.source : a.title);

// Alerts refresh every few minutes; this speaks up only when the level rises or a new alert appears.
export function AlertWatcher({ alerts }) {
  const [said, setSaid] = useState("");
  useEffect(() => {
    // An error or an old saved copy is not news.
    if (!alerts || alerts.error || alerts.stale || alerts._stale) return;
    const title = LEVELS[alerts.status]?.title || "Alert update";
    if (alerts.demo) { setSaid(`Demo. ${title}. ${alerts.headline || ""}`); return; }
    let before = null;
    try { before = JSON.parse(localStorage.getItem(SEEN) || "null"); } catch {}
    const lastRank = before?.rank ?? 0;
    let rank = RANK[alerts.status] ?? 0;
    const found = (alerts.alerts || []).filter((a) => a.severity !== "info");
    const ids = found.map(idOf);
    // On the very first check there is nothing to compare with, so only the level counts.
    const fresh = before ? found.filter((a) => !before.ids.includes(idOf(a))) : [];
    const rose = rank > lastRank && rank >= 2;
    // A failed weather service check neither lowers the level nor forgets its alerts.
    const partial = alerts.nwsUnavailable;
    if (partial && rank < lastRank) rank = lastRank;
    if (rose || fresh.length) {
      const what = rose ? alerts.headline || "" : fresh[0].title;
      const when = alerts.asOf && !Number.isNaN(new Date(alerts.asOf).getTime()) ? ` (as of ${clock(alerts.asOf)})` : "";
      notify(`Karl Knows. ${title}`, what + when);
      setSaid(`${title}. ${what}`);
    }
    try { localStorage.setItem(SEEN, JSON.stringify({ rank, ids: partial ? [...new Set([...(before?.ids || []), ...ids])].slice(-50) : ids })); } catch {}
  }, [alerts]);
  return <div className="sr" role="status">{said}</div>;
}

// The simulation stays on while you move between screens, and ?demo=flood runs once per page load.
let simulating = false;
let ranFromUrl = false;

// Turn on notifications, and (demo only) simulate a flood warning. Also via ?demo=flood.
// Simulated alerts are for the demo user only; real and guest users only ever see real alerts.
export function AlertControls({ area, setAlerts, goAct }) {
  const { demo } = useAccount() || {};
  const [perm, setPerm] = useState("default");
  const [active, setActive] = useState(simulating);
  const run = useRef(null);
  run.current = () => {
    simulating = true;
    setAlerts(demoFloodAlert(area));
    setActive(true);
    notify("Demo: Flash Flood Warning", `${area || "Mission District"}: move to higher ground. Tap to see what to do and check on your people.`);
    goAct?.();
  };
  useEffect(() => { if (typeof Notification !== "undefined") setPerm(Notification.permission); else setPerm("unsupported"); }, []);
  useEffect(() => {
    if (!demo) return;
    const on = (e) => { e.preventDefault(); run.current(); }; // preventDefault tells the tour it was handled
    window.addEventListener("kk:demo-flood", on);
    let t;
    if (!ranFromUrl && new URLSearchParams(location.search).get("demo") === "flood") t = setTimeout(() => { ranFromUrl = true; run.current(); }, 1500);
    return () => { clearTimeout(t); window.removeEventListener("kk:demo-flood", on); };
  }, [demo]);
  async function enable() {
    if (typeof Notification === "undefined") return setPerm("unsupported");
    setPerm(await Notification.requestPermission());
  }
  function clear() {
    simulating = false;
    history.replaceState(null, "", location.pathname + location.hash);
    location.reload();
  }
  return (
    <div className="cluster alert-controls">
      {perm === "default" && <button type="button" className="btn" onClick={enable}><Icon name="bell" />Turn on alerts</button>}
      <span role="status" className="muted">
        {perm === "granted" ? "Alerts are on while Karl is open." : perm === "denied" ? "Notifications are blocked. Allow them in your browser settings." : ""}
      </span>
      {demo && (!active ? <button type="button" className="btn" onClick={() => run.current()}>Simulate flood warning</button>
        : <button type="button" className="btn" onClick={clear}>End simulation</button>)}
    </div>
  );
}
