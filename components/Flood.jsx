"use client";
import { useCallback, useEffect, useState } from "react";
import { Capped, Steps, sentences, useTask } from "@/components/Steps";
import { Empty, ErrorNote, Icon, PhoneText, Src } from "@/components/ui";
import { VOICE } from "@/lib/speech";

const RISK = { low: "confirmed", moderate: "warning", high: "emergency" };

function Period({ f }) {
  return (
    <>
      <b>{f.name}</b>
      <span>{f.temp}°{f.unit}, {f.short}</span>
      <span className="muted">Rain {f.rain}%, wind {f.wind}</span>
    </>
  );
}

export function Flood({ lang }) {
  const { busy, data: d, cancelled, run, cancel } = useTask();
  const [week, setWeek] = useState(false);
  const load = useCallback(() => run("/api/flood?lang=" + encodeURIComponent(lang)), [lang, run]);
  useEffect(() => { load(); }, [load]);

  if (busy) return <div className="prep"><Steps label="Reading the National Weather Service forecast and this week's flood news" about="up to 30 seconds" onCancel={cancel} /></div>;
  if (cancelled || d?.error) return <div className="prep"><ErrorNote onRetry={load}>{cancelled ? "You cancelled the forecast check." : d.error}</ErrorNote></div>;
  if (!d) return null;

  const periods = d.forecast || [];
  const outlook = sentences(d.outlook);
  const today = d.today || [];
  const actions = d.actions || [];
  const spots = d.hotspots || [];
  return (
    <div className="prep stack" lang={VOICE[lang]}>
      {today.map((t, i) => (
        <div key={i} className="note warn">
          <Icon name="alert" />
          <div><b>Do this today:</b> <PhoneText>{t.text}</PhoneText> <Src url={t.url} /></div>
        </div>
      ))}

      <section className="card">
        <h3>Do this now</h3>
        {actions.length ? <Capped items={actions} render={(a) => <PhoneText>{a}</PhoneText>} /> : <p className="muted">No flood steps came back. Check <a href="https://www.sf72.org" target="_blank" rel="noreferrer">SF72</a> for preparation advice.</p>}
      </section>

      <section>
        {(d.risk || d.headline) && (
          <h3>
            {d.risk && <span className={"pill " + (RISK[d.risk] || "info")}>Flood risk: {d.risk}</span>} {d.headline}
          </h3>
        )}
        {outlook.length > 0 && <ul>{outlook.slice(0, 2).map((s, i) => <li key={i}>{s}</li>)}</ul>}
        {outlook.length > 2 && <details><summary>Details</summary><p>{outlook.slice(2).join(" ")}</p></details>}
      </section>

      <section>
        <h3>Forecast</h3>
        {periods.length ? (
          <>
            <div className="periods">{periods.slice(0, 2).map((f) => <div key={f.name}><Period f={f} /></div>)}</div>
            {periods.length > 2 && <button type="button" className="btn" aria-expanded={week} onClick={() => setWeek(!week)}>{week ? "Hide the week" : "Show week"}</button>}
            {week && <ul className="days">{periods.slice(2).map((f) => <li key={f.name}><Period f={f} /></li>)}</ul>}
          </>
        ) : (
          <Empty action={<button type="button" className="btn" onClick={load}>Try again</button>}>The forecast didn't load.</Empty>
        )}
        <Src url="https://www.weather.gov/mtr/" label="National Weather Service" />
      </section>

      {spots.length > 0 && (
        <section>
          <h3>Watch these spots</h3>
          <Capped items={spots} render={(h) => <><b>{h.area}.</b> {h.why} <Src url={h.source} /></>} />
        </section>
      )}
    </div>
  );
}
