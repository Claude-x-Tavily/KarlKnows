"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { Icon, Loading, Src, count } from "@/components/ui";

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
      const r = await api("/api/conditions", undefined, { timeout: 15000 });
      const next = r.error ? { quakes: { error: r.error }, tides: { error: r.error } } : r;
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

const USGS = "https://earthquake.usgs.gov/earthquakes/map/";
const NOAA = "https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id=9414290";

const Stale = ({ at }) => <p className="note warn" role="status"><Icon name="alert" /><span>Couldn&apos;t refresh. Showing data from {when(at)}.</span></p>;

function Quakes({ q }) {
  if (q.error) return <p role="status">Couldn&apos;t reach the U.S. Geological Survey. This doesn&apos;t mean there were no quakes. <Src url={USGS} label="Check USGS" /></p>;
  return (
    <>
      {q.stale && <Stale at={q.at} />}
      {q.count === 0 ? <p>No magnitude 1.5+ quakes within 100 km in the past 7 days.</p> : (
        <>
          <p><b>{count(q.count, "quake")}</b> in the past 7 days within 100 km. Largest: <b>M{q.largest.mag.toFixed(1)}</b>, {q.largest.place}.</p>
          <ul className="act-rows">
            {q.latest.map((e) => (
              <li key={e.id}>
                <b>M{e.mag.toFixed(1)}</b> {e.place} <span className="muted">· {when(e.time)}</span>{" "}
                <Src url={e.url} label="USGS" />
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="field-h">Source: U.S. Geological Survey. Recent quakes only, not an early warning.</p>
      {q.count === 0 && <Src url={USGS} label="USGS" />}
    </>
  );
}

function Tides({ t }) {
  if (t.error) return <p role="status">Couldn&apos;t reach the NOAA tide predictions. <Src url={NOAA} label="Check NOAA" /></p>;
  const next = t.predictions.filter((p) => p.time > Date.now()).slice(0, 4);
  return (
    <>
      {t.stale && <Stale at={t.at} />}
      {next.length === 0 ? <p className="muted">No upcoming tides in the saved data.</p> : (
        <ul className="act-rows">
          {next.map((p) => (
            <li key={p.time}>
              <span className={"pill " + (p.type === "high" ? "info" : "unverified")}>{p.type} tide</span>{" "}
              <b>{p.feet.toFixed(1)} ft</b> <span className="muted">· {when(p.time)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="field-h">Source: NOAA predicted tide above mean lower low water. Rain and storm surge can push water higher.</p>
      <Src url={NOAA} label="NOAA" />
    </>
  );
}

export function RightNow() {
  const d = useConditions();
  return (
    <section className="act grid" aria-label="Right now in San Francisco">
      <div className="card">
        <h3>Recent quakes</h3>
        {d ? <Quakes q={d.quakes} /> : <Loading label="Checking for quakes" />}
      </div>
      <div className="card">
        <h3>Next tides</h3>
        {d ? <Tides t={d.tides} /> : <Loading label="Checking tides" />}
      </div>
    </section>
  );
}
