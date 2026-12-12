"use client";
import { useEffect, useState } from "react";
import { TZ, MAX_AGE, isFresh, dayKey, aqiCategory, heatAdvice } from "@/lib/air";

const clock = (t) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(t);
const weekday = (t) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(t);
const Src = ({ href, children }) => <a className="src" href={href} target="_blank" rel="noreferrer">↗ {children}</a>;

export default function AirHeat() {
  const [data, setData] = useState(null); // last response that had readable sources
  const [failed, setFailed] = useState(false); // the latest request failed outright
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const r = await fetch("/api/air", { cache: "no-store" });
        const j = await r.json();
        if (!r.ok || !j.air || !j.heat || !j.advisories) throw new Error("HTTP " + r.status);
        if (live) { setData(j); setFailed(false); }
      } catch {
        if (live) setFailed(true);
      }
      if (live) setNow(Date.now());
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
    <div className="card" style={{ marginTop: 16 }}>
      {title}
      {failed
        ? <p><span className="pill unverified">unknown</span> Couldn't load air quality or heat. This does not mean conditions are fine. Check <Src href="https://www.airnow.gov/">airnow.gov</Src> and <Src href="https://www.weather.gov/mtr/">weather.gov</Src></p>
        : <p className="spin">Checking air quality and heat…</p>}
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
  const why = (s) => s.error || "last reading is out of date";

  return (
    <div className="card" style={{ marginTop: 16 }}>
      {title}
      {failed && <p><span className="pill warning">not refreshed</span> Latest update failed. Showing what was loaded {clock(data.fetchedAt)}.</p>}

      {alerts.map((a, i) => (
        <p key={i}><span className="pill warning">NWS: {a.event}</span> {a.headline}{a.ends ? ` (until ${clock(a.ends)})` : ""}</p>
      ))}
      {!alertsCurrent
        ? <p><span className="pill unverified">unknown</span> Couldn't check official heat or smoke advisories{advisories.error ? `: ${advisories.error}` : " recently"}. See <Src href="https://www.weather.gov/mtr/">weather.gov</Src></p>
        : alerts.length === 0 && <p className="muted">NWS lists no heat, smoke or air-quality alert for this point as of {clock(advisories.time)}.</p>}

      <div className="grid">
        <div>
          <b>Air quality</b>
          {cat ? <>
            <div><span className={"pill " + cat.pill}>{cat.label}</span> <b>US AQI {air.aqi}</b>{air.pm25 != null && <span className="muted"> · PM2.5 {air.pm25} µg/m³</span>}</div>
            <div>{cat.advice}</div>
            <div className="muted">Model estimate for {clock(air.time)}</div>
          </> : <p><span className="pill unverified">unknown</span> Air quality unavailable ({why(air)}). Don't assume the air is fine. Check <Src href="https://www.airnow.gov/">airnow.gov</Src></p>}
        </div>
        <div>
          <b>Heat (feels like)</b>
          {hot ? <>
            <div><span className={"pill " + hot.pill}>{hot.label}</span> <b>{Math.round(heat.now)}°F</b> <span className="muted">at {clock(heat.time)}</span></div>
            <div>{days.map((d) => `${dayKey(d.time) === dayKey(now) ? "Today" : weekday(d.time)} high ${Math.round(d.max)}°F`).join(" · ")}</div>
            <div>{hot.advice}</div>
          </> : <p><span className="pill unverified">unknown</span> Heat forecast unavailable ({why(heat)}). Don't assume there is no heat. Check <Src href="https://www.weather.gov/mtr/">weather.gov</Src></p>}
        </div>
      </div>

      <p className="muted">Modeled estimates for central San Francisco, not a monitor on your block. PM2.5 alone does not show that there is wildfire smoke.</p>
      <Src href="https://open-meteo.com/en/docs/air-quality-api">Open-Meteo</Src> <Src href="https://www.weather.gov/mtr/">National Weather Service</Src>
    </div>
  );
}
