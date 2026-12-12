"use client";
import { useEffect, useState } from "react";
import { TZ, MAX_AGE, isFresh, dayKey, aqiCategory, heatAdvice } from "@/lib/air";
import { api } from "@/lib/client";
import { Loading, Src } from "@/components/ui";

const when = (t) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(t);
const weekday = (t) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(t);
const sentence = (s) => s.charAt(0) + s.slice(1).toLowerCase();
const AIRNOW = "https://www.airnow.gov/";
const NWS = "https://www.weather.gov/mtr/";

export default function AirHeat() {
  const [data, setData] = useState(null); // last response that had readable sources
  const [failed, setFailed] = useState(false); // the latest request failed outright
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    async function load() {
      const j = await api("/api/air", undefined, { timeout: 20000 });
      if (!live) return;
      if (!j.error && j.air && j.heat && j.advisories) { setData(j); setFailed(false); }
      else setFailed(true);
      setNow(Date.now());
    }
    load();
    const tick = setInterval(() => setNow(Date.now()), 60000); // ages readings out even if requests hang
    const poll = setInterval(load, 10 * 60000);
    const onShow = () => { if (!document.hidden) { setNow(Date.now()); load(); } };
    document.addEventListener("visibilitychange", onShow);
    return () => { live = false; clearInterval(tick); clearInterval(poll); document.removeEventListener("visibilitychange", onShow); };
  }, []);

  return <AirHeatView data={data} failed={failed} now={now} />;
}

export function AirHeatView({ data, failed, now }) {
  const title = <h3>Air quality, heat and smoke</h3>;
  if (!data) return (
    <div className="act card">
      {title}
      {failed
        ? <p role="status"><span className="pill unverified">Unknown</span> Couldn't load air quality or heat. This does not mean conditions are fine. Check <Src url={AIRNOW} label="airnow.gov" /> <Src url={NWS} label="weather.gov" /></p>
        : <Loading label="Checking air quality and heat" />}
    </div>
  );

  const { air, heat, advisories } = data;
  const airOk = !air.error && isFresh(air.time, MAX_AGE.air, now);
  const cat = airOk ? aqiCategory(air.aqi) : null;
  const heatOk = !heat.error && isFresh(heat.time, MAX_AGE.heat, now);
  const days = heatOk ? heat.days.filter((d) => dayKey(d.time) >= dayKey(now)) : [];
  const hot = days.length ? heatAdvice(Math.max(heat.now, ...days.map((d) => d.max))) : null;
  // An alert stays listed until it ends. "None listed" is only said for a recent, successful check.
  const alerts = advisories.error ? [] : advisories.items.filter((a) => !a.ends || a.ends > now);
  const alertsCurrent = !advisories.error && !failed && isFresh(advisories.time, MAX_AGE.advisories, now);
  const why = (s) => (s.error ? "it couldn't be loaded" : "the last reading is out of date");

  return (
    <div className="act card">
      {title}
      {failed && <p role="status"><span className="pill warning">Not refreshed</span> The latest update failed. Showing what was loaded {when(data.fetchedAt)}.</p>}

      {alerts.map((a, i) => (
        <p key={i} role="alert"><span className="pill warning">National Weather Service: {a.event}</span> {a.headline}{a.ends ? ` (until ${when(a.ends)})` : ""}</p>
      ))}
      {!alertsCurrent
        ? <p><span className="pill unverified">Unknown</span> Couldn't check official heat or smoke advisories. See <Src url={NWS} label="weather.gov" /></p>
        : alerts.length === 0 && <p className="muted">The National Weather Service lists no heat, smoke or air quality alert for this point as of {when(advisories.time)}.</p>}

      <div className="grid">
        <div>
          <h4>Air quality</h4>
          {cat ? <>
            <p><b>{cat.advice}</b></p>
            <p><span className={"pill " + cat.pill}>{sentence(cat.label)}</span> US AQI {air.aqi}{air.pm25 != null && <span className="muted"> · PM2.5 {air.pm25} µg/m³</span>}</p>
            <p className="field-h">Open-Meteo model estimate for {when(air.time)}</p>
          </> : <p><span className="pill unverified">Unknown</span> Air quality is unavailable because {why(air)}. Don't assume the air is fine. Check <Src url={AIRNOW} label="airnow.gov" /></p>}
        </div>
        <div>
          <h4>Heat (feels like)</h4>
          {hot ? <>
            <p><b>{hot.advice}</b></p>
            <p><span className={"pill " + hot.pill}>{hot.label}</span> {Math.round(heat.now)}°F</p>
            <p>{days.map((d) => `${dayKey(d.time) === dayKey(now) ? "Today" : weekday(d.time)} high ${Math.round(d.max)}°F`).join(" · ")}</p>
            <p className="field-h">Open-Meteo model estimate for {when(heat.time)}</p>
          </> : <p><span className="pill unverified">Unknown</span> The heat forecast is unavailable because {why(heat)}. Don't assume there is no heat. Check <Src url={NWS} label="weather.gov" /></p>}
        </div>
      </div>

      <p className="field-h">Modeled estimates for central San Francisco, not a monitor on your block. PM2.5 alone does not show that there is wildfire smoke.</p>
      <Src url="https://open-meteo.com/en/docs/air-quality-api" label="Open-Meteo" /> <Src url={NWS} label="National Weather Service" />
    </div>
  );
}
