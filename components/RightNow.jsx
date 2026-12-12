"use client";
import { useEffect, useState } from "react";

const KEY = "karl:/api/conditions";
const REFRESH_MS = 5 * 60000;
const when = (t) => new Date(t).toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// Keep the last good copy of each source, so one failed refresh doesn't blank the card.
function merge(prev, next) {
  const pick = (k) =>
    !next[k]?.error ? { ...next[k], at: next.fetchedAt }
    : prev?.[k] && !prev[k].error ? { ...prev[k], stale: true }
    : next[k];
  return { quakes: pick("quakes"), tides: pick("tides") };
}

function useConditions() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let dead = false;
    async function load() {
      let next;
      try {
        const r = await fetch("/api/conditions");
        if (!r.ok) throw new Error("HTTP " + r.status);
        next = await r.json();
      } catch (e) {
        next = { quakes: { error: String(e) }, tides: { error: String(e) } };
      }
      if (dead) return;
      let saved = null;
      try { saved = JSON.parse(localStorage[KEY]); } catch {}
      const merged = merge(saved, next);
      try { localStorage[KEY] = JSON.stringify(merged); } catch {}
      setData(merged);
    }
    load();
    const i = setInterval(load, REFRESH_MS);
    return () => { dead = true; clearInterval(i); };
  }, []);
  return data;
}

const Stale = ({ at }) => <p className="muted">⚠ Couldn&apos;t refresh. Showing data from {when(at)}.</p>;

function Quakes({ q }) {
  if (q.error) return <p className="muted">Couldn&apos;t reach USGS. This doesn&apos;t mean there were no quakes. <a className="src" href="https://earthquake.usgs.gov/earthquakes/map/" target="_blank" rel="noreferrer">↗ Check USGS</a></p>;
  return (
    <>
      {q.stale && <Stale at={q.at} />}
      {q.count === 0 ? <p>No magnitude 1.5+ quakes within 100 km in the past 7 days.</p> : (
        <>
          <p><b>{q.count}</b> in the past 7 days within 100 km. Largest: <b>M{q.largest.mag.toFixed(1)}</b>, {q.largest.place}.</p>
          {q.latest.map((e) => (
            <div key={e.id} style={{ margin: "6px 0" }}>
              <b>M{e.mag.toFixed(1)}</b> {e.place} <span className="muted">· {when(e.time)}</span>{" "}
              <a className="src" href={e.url} target="_blank" rel="noreferrer">↗ USGS</a>
            </div>
          ))}
        </>
      )}
      <p className="muted">Recent quakes only, not an early warning.</p>
    </>
  );
}

function Tides({ t }) {
  const source = <a className="src" href="https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id=9414290" target="_blank" rel="noreferrer">↗ NOAA</a>;
  if (t.error) return <p className="muted">Couldn&apos;t reach NOAA tide predictions. {source}</p>;
  const next = t.predictions.filter((p) => p.time > Date.now()).slice(0, 4);
  return (
    <>
      {t.stale && <Stale at={t.at} />}
      {next.length === 0 ? <p className="muted">No upcoming tides in the saved data.</p> :
        next.map((p) => (
          <div key={p.time} style={{ margin: "6px 0" }}>
            <span className={"pill " + (p.type === "high" ? "info" : "unverified")}>{p.type}</span>{" "}
            <b>{p.feet.toFixed(1)} ft</b> <span className="muted">· {when(p.time)}</span>
          </div>
        ))}
      <p className="muted">Predicted tide above mean lower low water. Rain and storm surge can push water higher. {source}</p>
    </>
  );
}

export function RightNow() {
  const d = useConditions();
  return (
    <section className="grid" style={{ margin: "0 0 16px" }} aria-label="Right now in San Francisco">
      <div className="card">
        <h3>Recent quakes</h3>
        {d ? <Quakes q={d.quakes} /> : <p className="spin">Checking USGS…</p>}
      </div>
      <div className="card">
        <h3>Next tides</h3>
        {d ? <Tides t={d.tides} /> : <p className="spin">Checking NOAA…</p>}
      </div>
    </section>
  );
}
