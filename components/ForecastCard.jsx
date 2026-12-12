"use client";
// Home screen forecast: one line at a glance, tap for the full outlook.
// Data: /api/flood (National Weather Service forecast + this week's reporting via Tavily).
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

const RISK = { low: "confirmed", moderate: "warning", high: "emergency" };

export default function ForecastCard({ lang, onMore }) {
  const [d, setD] = useState(null);
  useEffect(() => {
    let live = true;
    setD(null);
    api("/api/flood?lang=" + encodeURIComponent(lang)).then((j) => live && setD(j)).catch((e) => live && setD({ error: String(e) }));
    return () => { live = false; };
  }, [lang]);

  if (!d) return <div className="card forecast"><p className="spin" style={{ margin: 0 }}>Checking the forecast and this week's flood news…</p></div>;
  const now = d.forecast?.[0];
  if (d.error || (!now && !d.headline)) return (
    <div className="card forecast">The forecast isn't loading right now. <a href="https://forecast.weather.gov/MapClick.php?lat=37.7749&lon=-122.4194" target="_blank" rel="noreferrer">See it at weather.gov</a></div>
  );
  const links = [...new Map((d.sources || []).filter((s) => /^https?:/.test(s.url || "")).map((s) => [s.url, s])).values()].slice(0, 4);

  return (
    <details className="card forecast">
      <summary>
        {now && <span className="fc-temp">{now.temp}°</span>}
        <span className="fc-main">
          <b>{now ? `${now.name}: ${now.short}` : "Flood outlook"}</b>
          <span className="muted">{now ? `${now.rain}% chance of rain. ` : ""}{d.headline}</span>
        </span>
        {d.risk && <span className={"pill " + (RISK[d.risk] || "info")}>Flood risk: {d.risk}</span>}
        <span className="fc-chev" aria-hidden="true" />
      </summary>
      <div className="fc-body">
        {d.outlook && <p>{d.outlook}</p>}
        <div className="fc-days">
          {(d.forecast || []).slice(1, 7).map((f) => (
            <div key={f.name}><b>{f.name}</b><span>{f.temp}°, {f.short}</span><span className="muted">Rain {f.rain}%, wind {f.wind}</span></div>
          ))}
        </div>
        {!!d.hotspots?.length && <><h3>Spots to watch</h3><ul>{d.hotspots.slice(0, 3).map((h, i) => <li key={i}><b>{h.area}.</b> {h.why}</li>)}</ul></>}
        <p className="muted">Forecast: <a href="https://www.weather.gov/mtr/" target="_blank" rel="noreferrer">National Weather Service</a>. News found with Tavily{links.length ? ": " : "."}
          {links.map((s, i) => <span key={s.url}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noreferrer">{s.title || new URL(s.url).hostname}</a></span>)}
        </p>
        <button type="button" className="tab" onClick={onMore}>See what to do</button>
      </div>
    </details>
  );
}
