"use client";
import { useState } from "react";
import { ReadAloud } from "@/components/ReadAloud";
import { Src, ErrorNote, Loading, Icon, clock } from "@/components/ui";

const NWS_URL = "https://www.weather.gov/mtr/";
// Each level says what it means, so colour is never the only signal.
export const LEVELS = {
  "all-clear": { title: "All clear", note: "No active hazards", icon: "check" },
  advisory: { title: "Advisory: stay aware", icon: "info" },
  warning: { title: "Warning: act now", icon: "alert" },
  emergency: { title: "Emergency: act now", icon: "alert" },
  unknown: { title: "Alerts couldn't be checked", icon: "alert" },
  checking: { title: "Checking for alerts", icon: "search" },
};
const RANK = { emergency: 0, warning: 1, advisory: 2, info: 3 };
export const levelOf = (a) => (!a ? "checking" : a.error ? "unknown" : LEVELS[a.status] ? a.status : "unknown");
export const isUrgent = (a) => a?.status === "warning" || a?.status === "emergency";
const words = (a) => [a.headline || a.digest, a.forYou, ...(a.alerts || []).flatMap((x) => [x.title, x.what, x.action])];

// The one place that says whether you're in danger, since when, and from whom.
export function AlertStatus({ alerts, lang, onRefresh }) {
  const [busy, setBusy] = useState(false);
  const level = levelOf(alerts);
  const L = LEVELS[level];
  const refresh = async () => { setBusy(true); await onRefresh(); setBusy(false); };
  const stale = alerts?.stale || (alerts?.asOf && Date.now() - alerts.asOf > 15 * 60000);
  return (
    <section className={"status s-" + level} aria-labelledby="status-title">
      <div className="status-head" role={isUrgent(alerts) ? "alert" : "status"}>
        <Icon name={L.icon} size={28} />
        <div>
          <h2 id="status-title">{alerts?.demo ? "Demo · " : ""}{L.title}</h2>
          <p>{level === "checking" ? "Reading National Weather Service alerts and city news…"
            : level === "unknown" ? "Treat this as unknown, not safe. Check weather.gov."
            : alerts.headline || alerts.digest || L.note}</p>
        </div>
      </div>
      {alerts?.forYou && !alerts.error && <p className="status-you"><b>For you:</b> {alerts.forYou}</p>}
      {level !== "checking" && (
        <div className="status-foot">
          <span>{alerts.asOf ? `Updated ${clock(alerts.asOf)}` : "Time unknown"}{stale ? " · may be out of date" : ""} · <Src url={NWS_URL} label="weather.gov" /></span>
          <span className="cluster">
            {!alerts.error && <ReadAloud parts={words(alerts)} lang={lang} />}
            <button type="button" className="btn quiet" onClick={refresh} disabled={busy}>{busy ? "Refreshing…" : "Refresh"}</button>
          </span>
        </div>
      )}
    </section>
  );
}

export function Alerts({ alerts, lang, onRefresh }) {
  if (!alerts) return <Loading label="Loading live alerts" />;
  if (alerts.error) return <ErrorNote onRetry={onRefresh}>{alerts.error} For official warnings, see <Src url={NWS_URL} label="weather.gov" />.</ErrorNote>;
  const list = alerts.alerts || [];
  const seen = list.map((a) => (a.title || "").toLowerCase());
  const official = (alerts.nws || []).filter((n) => !seen.some((t) => t.includes((n.event || "").toLowerCase())))
    .map((n) => ({ title: n.event, what: n.headline, severity: /warning|emergency/i.test(n.event) ? "warning" : "advisory", source: NWS_URL }));
  const all = [...list, ...official].sort((a, b) => (RANK[a.severity] ?? 3) - (RANK[b.severity] ?? 3));
  const news = alerts.news || [];
  return (
    <div className="stack">
      {alerts.nwsUnavailable && <div className="note warn" role="status"><Icon name="alert" /><div>Official National Weather Service alerts couldn&apos;t be checked. See <Src url={NWS_URL} label="weather.gov" />.</div></div>}
      <section aria-labelledby="hazards-title">
        <h3 id="hazards-title">Active alerts</h3>
        {all.length === 0 ? <p className="muted">{alerts.nwsUnavailable ? "Nothing to list, but this is not an all-clear." : "No active alerts for San Francisco."}</p> : <>
          <ReadAloud parts={words({ ...alerts, alerts: all })} lang={lang} />
          <ul className="list">
            {all.map((a, i) => (
              <li key={i} className="alert-item">
                <span className={"pill " + a.severity}>{a.severity}</span>
                <h4>{a.title}</h4>
                {a.what && <p>{a.what}</p>}
                {a.action && <p><b>Do this:</b> {a.action}</p>}
                <Src url={a.source} />
              </li>
            ))}
          </ul>
        </>}
      </section>
      {(news.length > 0 || (alerts.images || []).length > 0) && (
        <details className="more">
          <summary>In the news ({news.length || alerts.images.length})</summary>
          <p className="muted">City news. It does not change the alert level.</p>
          {news.map((n, i) => <div key={i} className="news-item"><b>{n.title}</b>{n.what && <p>{n.what}</p>}<Src url={n.source} /></div>)}
          {(alerts.images || []).length > 0 && <div className="cams">{alerts.images.map((im, i) => <img key={i} src={im.url} alt={im.description || "News photo"} loading="lazy" />)}</div>}
        </details>
      )}
    </div>
  );
}
