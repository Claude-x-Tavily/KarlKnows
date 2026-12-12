"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { langCode } from "@/lib/speech";
import { useCopy } from "@/components/People";
import { Confirm, Empty, ErrorNote, Field, Icon, Loading, PhoneText, Src, count } from "@/components/ui";

const KEY = "kk-claim";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
const daysLeft = (date, days) => Math.ceil((Date.parse(date) + days * 864e5 - Date.now()) / 864e5);
const dueOn = (date, days) => new Date(Date.parse(date) + days * 864e5).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const money = (n) => "$" + n.toLocaleString("en-US");

// Shrink photos so ~50 fit in localStorage. Photos never leave the device.
function thumb(file) {
  return new Promise((res) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 480 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * s; c.height = img.height * s;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL("image/jpeg", 0.6));
    };
    img.onerror = () => { URL.revokeObjectURL(url); res(null); };
    img.src = url;
  });
}

export function ClaimHelper({ lang }) {
  const [s, setS] = useState({ hazard: "flood", housing: "renter", insured: "not sure", date: today() });
  const [kit, setKit] = useState(null);
  const [log, setLog] = useState([]);
  const [checked, setChecked] = useState({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const [msg, setMsg] = useState("");
  const [status, setStatus] = useState("");
  const [f, setF] = useState({ item: "", value: "", note: "" });
  const [itemError, setItemError] = useState("");
  const [photo, setPhoto] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [copy, copied] = useCopy();
  const itemRef = useRef(null);

  useEffect(() => { const d = load(); if (d.s) setS(d.s); if (d.kit) setKit(d.kit); setLog(d.log || []); setChecked(d.checked || {}); }, []);
  // Merge with what is stored, so a slow kit request can't overwrite entries added meanwhile.
  const persist = (patch) => {
    try { localStorage.setItem(KEY, JSON.stringify({ ...load(), s, ...patch })); setMsg(""); }
    catch { setMsg("This phone's storage is full. Download your inventory, then remove some photos."); }
  };
  async function build() {
    setBusy(true); setFailed("");
    const k = await api("/api/claim", { hazard: s.hazard, housing: s.housing, insured: s.insured, lang });
    setBusy(false);
    if (k.error) return setFailed(k.error); // keep the kit already on screen
    const next = { ...k, lang };
    setKit(next); persist({ kit: next });
    setStatus("Your claim kit is ready. Deadlines are listed first.");
  }
  function addEntry(e) {
    e.preventDefault();
    if (!f.item.trim()) { setItemError("Name the item or room first."); return itemRef.current?.focus(); }
    const entry = { id: Date.now(), at: new Date().toISOString(), item: f.item, value: Number(f.value.replace(/[$,\s]/g, "")) || 0, note: f.note, photo };
    const next = [entry, ...log];
    setLog(next); setF({ item: "", value: "", note: "" }); setPhoto(null); persist({ log: next });
    setStatus(`${entry.item} added to your damage log.`);
  }
  const del = (x) => { const n = log.filter((y) => y.id !== x.id); setLog(n); persist({ log: n }); setStatus(`${x.item} removed.`); };
  const tick = (k) => { const n = { ...checked, [k]: !checked[k] }; setChecked(n); persist({ checked: n }); };
  const total = log.reduce((a, x) => a + x.value, 0);
  function csv() {
    const rows = [["Logged", "Item", "Estimated value (USD)", "Note"], ...log.slice().reverse().map((x) => [x.at, x.item, x.value, x.note])];
    const body = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" })); a.download = "karl-claim-inventory.csv"; a.click();
  }
  const summary = () => `Damage log (${s.hazard}, ${s.date}). ${count(log.length, "item")}, total about ${money(total)}.\n` + log.slice().reverse().map((x) => `- ${new Date(x.at).toLocaleString()}: ${x.item}${x.value ? ` (${money(x.value)})` : ""}${x.note ? ` – ${x.note}` : ""}`).join("\n");

  const code = langCode(kit?.lang);
  const deadlines = [...(kit?.deadlines || [])].sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity));
  const select = (k) => ({ value: s[k], onChange: (e) => setS({ ...s, [k]: e.target.value }) });

  return (
    <div className="act stack">
      <p>Find your deadlines and who to tell, and keep a record of the damage.</p>
      <div className="act-fields">
        <Field label="What happened?"><select {...select("hazard")}><option value="flood">Flood</option><option value="earthquake">Earthquake</option><option value="fire or smoke">Fire or smoke</option><option value="power outage food spoilage">Power outage</option></select></Field>
        <Field label="Do you rent or own?"><select {...select("housing")}><option value="renter">I rent</option><option value="homeowner">I own</option></select></Field>
        <Field label="Insurance"><select {...select("insured")}><option value="yes">Insured</option><option value="no">Not insured</option><option value="not sure">Not sure</option></select></Field>
        <Field label="Date of damage"><input type="date" max={today()} {...select("date")} /></Field>
      </div>
      <button type="button" className="go" disabled={busy} onClick={build}>{busy ? "Building your kit…" : kit ? "Rebuild my claim kit" : "Build my claim kit"}</button>
      <p className="field-h">Building the kit sends what happened, rent or own, and insurance to AI and web search services. Your photos and damage log stay on this device.</p>
      <p className="sr" role="status">{busy ? "Building your claim kit." : status}</p>
      {busy && <><p className="field-h">Reading FEMA, SBA and California guidance. This can take up to a minute.</p><Loading label="Building your claim kit" lines={3} /></>}
      {failed && <ErrorNote onRetry={build}>{failed}</ErrorNote>}

      {kit && !kit.error && (
        <div className="card">
          <h3>Deadlines</h3>
          {deadlines.length ? (
            <ol className="timeline">
              {deadlines.map((d, i) => {
                const left = d.days != null && s.date ? daysLeft(s.date, d.days) : null;
                return (
                  <li key={i}>
                    {left != null && <><span className={"pill " + (left < 0 ? "false" : left <= 14 ? "warning" : "confirmed")}>{left < 0 ? "Deadline passed" : count(left, "day") + " left"}</span> <b>Due {dueOn(s.date, d.days)}</b></>}
                    <div lang={code}>{d.label}</div>
                    <Src url={d.source} />
                  </li>
                );
              })}
            </ol>
          ) : <p>No deadline was found. Ask your insurer today.</p>}
          {kit.summary && <p lang={code}>{kit.summary}</p>}
          <p className="field-h">Not legal advice. Confirm deadlines with your insurer or FEMA.</p>

          {(kit.notify || []).length > 0 && <>
            <h3 className="act-sec">Who to tell</h3>
            <ul className="act-rows" lang={code}>{kit.notify.slice(0, 5).map((n, i) => <li key={i}><b>{n.who}</b><div><PhoneText>{n.how}</PhoneText></div><Src url={n.source} /></li>)}</ul>
          </>}

          {(kit.capture || []).length > 0 && <>
            <h3 className="act-sec">What to photograph and keep</h3>
            {kit.capture.map((c, i) => (
              <fieldset key={i} className="claim-area" lang={code}>
                <legend>{c.area}</legend>
                {(c.items || []).map((it, j) => { const k = i + ":" + j; return <label key={j} className="check"><input type="checkbox" checked={!!checked[k]} onChange={() => tick(k)} /><span>{it}</span></label>; })}
              </fieldset>
            ))}
          </>}

          {kit.letter && <>
            <h3 className="act-sec">Draft notice</h3>
            <p className="act-quote" lang={code}>{kit.letter}</p>
            <button type="button" className="btn" onClick={() => copy(kit.letter)}><Icon name="clipboard" />Copy notice</button>
          </>}

          {(kit.tips || []).length > 0 && <>
            <h3 className="act-sec">Tips</h3>
            <ul lang={code}>{kit.tips.slice(0, 5).map((t, i) => <li key={i}><PhoneText>{t}</PhoneText></li>)}</ul>
          </>}
        </div>
      )}

      <div className="card stack">
        <h3>My damage log{log.length > 0 && <span className="muted"> · {count(log.length, "item")}, about {money(total)}</span>}</h3>
        <form className="stack" onSubmit={addEntry} noValidate>
          <div className="act-fields">
            <Field label="Item or room" error={itemError}><input ref={itemRef} value={f.item} aria-invalid={!!itemError} onChange={(e) => { setF({ ...f, item: e.target.value }); setItemError(""); }} /></Field>
            <Field label="Value in dollars (optional)"><input inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></Field>
            <Field label="Note (optional)" hint="Brand, age, receipt"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          </div>
          {photo && (
            <div className="cluster">
              <img className="claim-thumb" src={photo} alt="Photo chosen for this entry" />
              <button type="button" className="btn" onClick={() => setPhoto(null)}>Remove photo</button>
            </div>
          )}
          <div className="cluster">
            <label className="btn claim-photo">
              <Icon name="camera" />{photo ? "Change photo" : "Add photo"}
              <input type="file" accept="image/*" capture="environment" className="sr" onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (!file) return;
                const t = await thumb(file);
                setPhoto(t);
                setStatus(t ? "Photo chosen." : "That file couldn't be read as a photo.");
                setMsg(t ? "" : "That file couldn't be read as a photo.");
              }} />
            </label>
            <button type="submit" className="go">Add to log</button>
          </div>
        </form>
        {msg && <p className="note warn" role="alert"><Icon name="alert" /><span>{msg}</span></p>}
        {log.length === 0 ? (
          <Empty action={<button type="button" className="btn" onClick={() => itemRef.current?.focus()}>Add the first item</button>}>Nothing logged yet. Record damaged items before you clean up or throw them out.</Empty>
        ) : (
          <ul className="act-rows">
            {log.map((x) => (
              <li key={x.id} className="claim-entry">
                {x.photo && <img className="claim-thumb" src={x.photo} alt={`Photo of ${x.item}`} />}
                <div><b>{x.item}</b>{x.value ? ` · ${money(x.value)}` : ""}<div className="muted">{new Date(x.at).toLocaleString("en-US")}{x.note ? " · " + x.note : ""}</div></div>
                <button type="button" className="btn quiet icon-only" onClick={() => setRemoving(x)} aria-label={`Remove ${x.item}`}><Icon name="trash" /></button>
              </li>
            ))}
          </ul>
        )}
        {log.length > 0 && <div className="cluster"><button type="button" className="btn" onClick={csv}>Download inventory (CSV)</button><button type="button" className="btn" onClick={() => copy(summary())}>Copy summary</button></div>}
      </div>
      {removing && <Confirm title={`Remove ${removing.item}?`} body="This entry and its photo are deleted from this device." yes="Remove entry" onYes={() => del(removing)} onClose={() => setRemoving(null)} />}
      {copied}
    </div>
  );
}

const VERDICT = { "likely-scam": ["false", "Likely a scam"], risky: ["warning", "Risky"], "looks-ok": ["confirmed", "Looks OK, still verify"], unknown: ["unverified", "Not sure"] };
export function ScamCheck({ lang }) {
  const [offer, setOffer] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  const short = offer.trim().length < 8;
  async function go(e) {
    e?.preventDefault();
    if (short || busy) return;
    setBusy(true); setR(null);
    const res = await api("/api/scam", { offer, lang });
    setR({ ...res, _lang: lang }); setBusy(false);
  }
  const [tone, word] = VERDICT[r?.verdict] || VERDICT.unknown;
  const code = langCode(r?._lang);
  const list = (xs) => <ul lang={code}>{xs.slice(0, 5).map((x, i) => <li key={i}><PhoneText>{x}</PhoneText></li>)}</ul>;
  return (
    <div className="act stack">
      <form className="stack" onSubmit={go}>
        <Field label="Paste the message or describe the offer" hint={'For example: "A man at my door says he is with FEMA and wants $300 cash to speed up my grant."'}>
          <textarea rows={4} value={offer} onChange={(e) => setOffer(e.target.value)} />
        </Field>
        <button type="submit" className="go" disabled={busy || short}>{busy ? "Checking…" : "Check for a scam"}</button>
        <p className="field-h">The text is sent to Karl and to AI and web search services. Remove account numbers and other private details first.</p>
      </form>
      {busy && <><p className="field-h">Checking official consumer protection sources. This can take up to a minute.</p><Loading label="Checking for a scam" lines={3} /></>}
      {r?.error && <ErrorNote onRetry={go}>{r.error}</ErrorNote>}
      <div role="status">
        {r && !r.error && (
          <div className="card">
            <span className={"pill verdict " + tone}>{word}</span>
            {r.why && <p lang={code}><PhoneText>{r.why}</PhoneText></p>}
            {(r.doInstead || []).length > 0 && <><h3 className="act-sec">Do this instead</h3>{list(r.doInstead)}</>}
            {(r.redFlags || []).length > 0 && <><h3 className="act-sec">Warning signs</h3>{list(r.redFlags)}</>}
            {(r.check || []).length > 0 && <>
              <h3 className="act-sec">Check it yourself</h3>
              <ul className="act-rows">{r.check.slice(0, 5).map((c, i) => <li key={i}><Src url={c.url} label={c.label} /></li>)}</ul>
            </>}
          </div>
        )}
      </div>
    </div>
  );
}
