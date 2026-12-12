"use client";
// Home screen forecast: one line at a glance, tap for the full outlook.
// Data: /api/flood (National Weather Service forecast + this week's flood reporting).
import { useCallback, useEffect } from "react";
import { sentences, useTask } from "@/components/Steps";
import { Loading, Src } from "@/components/ui";
import { VOICE } from "@/lib/speech";

const RISK = { low: "confirmed", moderate: "warning", high: "emergency" };

export default function ForecastCard({ lang, onMore }) {
  const { data: d, run } = useTask();
  const load = useCallback(() => run("/api/flood?lang=" + encodeURIComponent(lang)), [lang, run]);
  useEffect(() => { load(); }, [load]);

  if (!d) return <div className="card forecast"><Loading label="Checking the forecast and this week's flood news" lines={2} /></div>;
  const now = d.forecast?.[0];
  if (d.error || (!now && !d.headline)) return (
    <div className="card forecast prep">
      <p role="status">The forecast isn't loading right now. <a href="https://forecast.weather.gov/MapClick.php?lat=37.7749&lon=-122.4194" target="_blank" rel="noreferrer">See it at weather.gov</a></p>
      <button type="button" className="btn" onClick={load}>Try again</button>
    </div>
  );
  const links = [...new Map((d.sources || []).filter((s) => /^https?:/.test(s.url || "")).map((s) => [s.url, s])).values()].slice(0, 4);
  const outlook = sentences(d.outlook);

  return (
    <details className="card forecast prep">
      <summary>
        {now && <span className="fc-temp">{now.temp}°</span>}
        <span className="fc-main">
          <b>{now ? `${now.name}: ${now.short}` : "Flood outlook"}</b>
          <span className="muted">{now ? `${now.rain}% chance of rain. ` : ""}<span lang={VOICE[lang]}>{d.headline}</span></span>
        </span>
        {d.risk && <span className={"pill " + (RISK[d.risk] || "info")}>Flood risk: {d.risk}</span>}
        <span className="fc-chev" aria-hidden="true" />
      </summary>
      <div className="fc-body">
        <button type="button" className="btn" onClick={onMore}>See what to do</button>
        {outlook.length > 0 && <ul lang={VOICE[lang]}>{outlook.slice(0, 2).map((s, i) => <li key={i}>{s}</li>)}</ul>}
        <div className="fc-days">
          {(d.forecast || []).slice(1, 7).map((f) => (
            <div key={f.name}><b>{f.name}</b><span>{f.temp}°, {f.short}</span><span className="muted">Rain {f.rain}%, wind {f.wind}</span></div>
          ))}
        </div>
        {!!d.hotspots?.length && <><h3>Spots to watch</h3><ul lang={VOICE[lang]}>{d.hotspots.slice(0, 3).map((h, i) => <li key={i}><b>{h.area}.</b> {h.why}</li>)}</ul></>}
        <p className="muted">
          <Src url="https://www.weather.gov/mtr/" label="National Weather Service" />
          {links.map((s) => <Src key={s.url} url={s.url} label={s.title} />)}
        </p>
      </div>
    </details>
  );
}
