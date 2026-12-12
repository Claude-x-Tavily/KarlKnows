"use client";
import { useEffect, useRef, useState } from "react";
import AddressInput from "@/components/AddressInput";
import { useAccount } from "@/components/Account";
import { saveOffline, setPlanOnScreen } from "@/components/OfflinePlan";
import { GoBag } from "@/components/Readiness";
import { Capped, Steps, sentences, useTask } from "@/components/Steps";
import { ReadAloud } from "@/components/ReadAloud";
import { Via } from "@/components/Tavily";
import { ErrorNote, Icon, PhoneText, Src } from "@/components/ui";
import { VOICE } from "@/lib/speech";

export function MyPlan({ lang, setPoints, active }) {
  const [addr, setAddr] = useState("");
  const acct = useAccount();
  const home = acct?.profile?.address || acct?.profile?.neighborhood || "";
  useEffect(() => { if (home && !addr) setAddr(home); }, [home]); // eslint-disable-line
  const { busy, data: plan, cancelled, run, cancel } = useTask();
  const [asked, setAsked] = useState(lang);
  const [saved, setSaved] = useState(false);
  const [mapped, setMapped] = useState(false);
  const planPts = useRef(null); // other tabs (My people) overwrite the shared map points; restore ours on return
  useEffect(() => { if (active && planPts.current) setPoints(planPts.current); }, [active]); // eslint-disable-line
  const ready = !!plan && !plan.error;
  useEffect(() => {
    setPlanOnScreen(!!active && (busy || ready));
    return () => setPlanOnScreen(false);
  }, [active, busy, ready]);

  async function go(override) {
    const where = (override || addr).trim();
    if (!where) return;
    setAsked(lang); setSaved(false); setMapped(false);
    const p = await run("/api/briefing", { address: where, lang });
    if (!p || p.error) return;
    setSaved(saveOffline({ ...p, lang: VOICE[lang] }, where)); // lang: so saved text is read correctly
    const pts = [];
    if (p.home) pts.push({ ...p.home, name: where, type: "home" });
    (p.places || []).forEach((pl) => pl.geo && pts.push({ ...pl.geo, name: pl.name, type: pl.type, note: pl.address }));
    planPts.current = pts; setPoints(pts); setMapped(pts.length > 0);
  }

  const summary = sentences(plan?.summary);
  return (
    <div className="prep stack">
      <form className="ask" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <AddressInput id="kk-plan-address" label="Your SF address or neighborhood" value={addr} onChange={setAddr} onPick={(label) => go(label)} onEnter={() => go()} useSaved />
        <button className="btn primary" disabled={busy || !addr.trim()}>Build my plan</button>
      </form>
      {busy && <Steps label="Karl is building your plan from hazard maps and shelter listings" about="about 30 seconds" onCancel={cancel} />}
      {cancelled && <p role="status">Cancelled. No new plan was made.</p>}
      {plan?.error && <ErrorNote onRetry={() => go()}>{plan.error}</ErrorNote>}
      {ready && (
        <div className="stack">
          <div className="cluster">
            <h3 role="status">Your plan is ready</h3>
            {saved && <span className="pill confirmed">Saved offline</span>}
          </div>
          <ReadAloud lang={asked} parts={[plan.summary, ...(plan.checklist || []), ...(plan.checkOn || []), ...(plan.places || []).flatMap((p) => [p.name, p.address]), ...(plan.hazards || []).flatMap((h) => [h.name, h.why])]} />
          {summary.length > 0 && <p lang={VOICE[asked]}>{summary.slice(0, 2).join(" ")}</p>}
          <div className="grid">
            <section className="card">
              <GoBag plan={plan} lang={VOICE[asked]} />
              {plan.checkOn?.length > 0 && <><h4>Check on</h4><div lang={VOICE[asked]}><Capped items={plan.checkOn} render={(c) => <PhoneText>{c}</PhoneText>} /></div></>}
            </section>
            <section className="card">
              <h4>Nearest help</h4>
              {plan.places?.length
                ? <Capped items={plan.places} render={(p) => <><b>{p.name}</b> <span className="muted">{[p.type, p.address].filter(Boolean).join(", ")}</span> <Src url={p.source} /></>} />
                : <p><PhoneText>No confirmed shelter found nearby. Call 311 for open shelters.</PhoneText></p>}
              <p><PhoneText>In danger, call 911.</PhoneText></p>
              {mapped && <button type="button" className="btn" onClick={() => window.dispatchEvent(new CustomEvent("kk:go", { detail: { view: "map" } }))}><Icon name="map" /> Show on the map</button>}
            </section>
          </div>
          {(plan.hazards?.length > 0 || summary.length > 2) && (
            <section>
              <h4>Why: your main risks</h4>
              <div lang={VOICE[asked]}>
                {summary.length > 2 && <p>{summary.slice(2).join(" ")}</p>}
                <Capped className="plain" items={plan.hazards || []} render={(h) => <><span className={"pill " + h.level}>{h.level}</span> <b>{h.name}.</b> {h.why} <Src url={h.source} /></>} />
              </div>
            </section>
          )}
          {plan.sources?.length > 0 && <details><summary>Sources</summary><Capped className="plain" items={plan.sources} render={(s) => <Src url={s.url} label={s.title} />} /></details>}
          <Via t={plan.tavily} />
        </div>
      )}
    </div>
  );
}
