"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { langCode } from "@/lib/speech";
import { Capped } from "@/components/Steps";
import { ErrorNote, Field, Icon, Loading, PhoneText, Src, clock } from "@/components/ui";

const STATUS = { normal: ["confirmed", "No major outages"], outages: ["warning", "Outages reported"], major: ["emergency", "Major outage"] };
const OUTAGE_MAP = "https://pgealerts.alerts.pge.com/outagecenter/";
const SAVED = "karl:/api/outages"; // last good copy, for bad connections

// One headline figure, with the source it came from.
function pickFigure(o) {
  for (const [key, where] of [["county", "without power in San Francisco County"], ["city", "without power in San Francisco"]]) {
    if (o[key]?.customersOut != null) return { n: o[key].customersOut, where, source: "PowerOutage.us", url: o.sources?.[key], updated: o[key].updated && `updated ${o[key].updated}` };
  }
  if (o.pge?.customers != null) return { n: o.pge.customers, where: "affected across all of PG&E, not only San Francisco", source: "PG&E", url: o.sources?.pge, updated: o.pge.asOf && `as of ${o.pge.asOf}` };
  return null;
}

function Figure() {
  const [o, setO] = useState(null);
  const load = async () => {
    setO(null);
    const r = await api("/api/outages");
    if (!r.error) {
      try { localStorage[SAVED] = JSON.stringify({ ...r, _cachedAt: Date.now() }); } catch {}
      return setO(r);
    }
    let saved = null;
    try { saved = JSON.parse(localStorage[SAVED]); } catch {}
    setO(saved ? { ...saved, _stale: true } : r);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line
  if (!o) return <Loading label="Reading the outage count" lines={2} />;
  if (o.error) return <ErrorNote onRetry={load}>{o.error}</ErrorNote>;
  const fig = pickFigure(o);
  const at = o._cachedAt || o.fetchedAt;
  return (
    <div role="status">
      {o._stale && <p className="note warn"><Icon name="alert" /><span>Couldn't refresh. This is the last saved count.</span></p>}
      {fig ? <>
        <p className="power-figure"><b>{fig.n.toLocaleString("en-US")}</b> customers {fig.where}</p>
        <p className="field-h">Source: {fig.source}{fig.updated ? `, ${fig.updated}` : ""}{at ? `. Read by Karl at ${clock(at)}` : ""}. Not a restoration estimate.</p>
        <Src url={fig.url} label={fig.source} />
      </> : <p>The outage count couldn't be read. This does not mean the power is on. Check the PG&amp;E outage map.</p>}
    </div>
  );
}

export function Power({ lang }) {
  const [area, setArea] = useState("");
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  async function go(e) {
    e?.preventDefault();
    const mine = ++latest.current;
    setBusy(true); setD(null);
    const r = await api("/api/power", { lang, area }); // POST keeps what was typed out of the address
    if (mine !== latest.current) return; // a newer request replaced this one
    setD({ ...r, _lang: lang }); setBusy(false);
  }
  useEffect(() => { go(); }, [lang]); // eslint-disable-line
  const [tone, word] = STATUS[d?.status] || ["info", "Latest reports"];
  const code = langCode(d?._lang);
  return (
    <div className="act stack">
      <div className="card">
        <h3>Power outages</h3>
        <Figure />
        <a className="btn" href={OUTAGE_MAP} target="_blank" rel="noreferrer"><Icon name="map" />Open the PG&amp;E outage map</a>
      </div>

      <div className="card stack">
        <h3>Reports near you</h3>
        <form className="act-inline" onSubmit={go}>
          <Field label="Neighborhood (optional)" hint="For example: Sunset">
            <input value={area} onChange={(e) => setArea(e.target.value)} />
          </Field>
          <button type="submit" className="go" disabled={busy}>{busy ? "Checking…" : "Check reports"}</button>
        </form>
        {busy && <><p className="field-h">Searching PG&amp;E and local news. This can take up to a minute.</p><Loading label="Searching for outage reports" /></>}
        {d?.error && <ErrorNote onRetry={() => go()}>{d.error}</ErrorNote>}
        {d && !d.error && (
          <div role="status">
            {d.status && <span className={"pill " + tone}>{word}</span>}
            <p lang={code}><b>{d.headline || d.summary}</b></p>
            <div lang={code}>
              <Capped items={d.outages || []} className="act-rows" render={(o) => <>
                <b>{o.area}</b>{o.when ? <span className="muted"> · {o.when}</span> : null}
                <div>Customers: {o.customers || "unknown"}. Cause: {o.cause || "unknown"}. Restored by: {o.eta || "unknown"}.</div>
                <Src url={o.source} />
              </>} />
            </div>
            {(d.sources || []).slice(0, 5).map((s, i) => <Src key={i} url={s.url} />)}
          </div>
        )}
      </div>

      {(d?.tips || []).length > 0 && (
        <div className="card">
          <h3>If your power is out</h3>
          <ul lang={code}>{d.tips.slice(0, 5).map((t, i) => <li key={i}><PhoneText>{String(t).replace(/\s*(\bat\s+)?\(?https?:\/\/[^\s),]*[^\s),.]\)?/g, "")}</PhoneText></li>)}</ul>
        </div>
      )}
    </div>
  );
}
