"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { langCode } from "@/lib/speech";
import { Confirm, Dialog, Empty, ErrorNote, Field, Icon, Loading, PhoneText, Src, Toast, clock, count } from "@/components/ui";

// "My people". The list is stored on this device (localStorage) and works offline.
// Details leave the device only for a check, an Ask Karl question or a map lookup.
const KEY = "karl-people";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); window.dispatchEvent(new Event("kk:people")); } catch {} };
const STATUS = { ok: ["confirmed", "OK"], watch: ["warning", "Keep watch"], "act-now": ["emergency", "Act now"] };
const BLANK = { name: "", phone: "", address: "", needs: "" };

export function usePeople() {
  const [people, setPeople] = useState([]);
  useEffect(() => {
    // Every list on screen (this page, the help sheet, Ask Karl) stays in step.
    const read = () => setPeople(load());
    read();
    window.addEventListener("kk:people", read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener("kk:people", read); window.removeEventListener("storage", read); };
  }, []);
  const update = (p) => { setPeople(p); save(p); };
  return [people, update];
}

// Copy to the clipboard and say whether it worked.
export function useCopy() {
  const [note, setNote] = useState("");
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setNote("Copied"); }
    catch { setNote("Couldn't copy. Select the text and copy it yourself."); }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(""), 3000);
  };
  return [copy, note ? <Toast>{note}</Toast> : null];
}

const smsHref = (phone, body) => `sms:${phone || ""}?&body=${encodeURIComponent(body)}`;

export function People({ lang, setPoints }) {
  const [people, setPeople] = usePeople();
  const [f, setF] = useState(BLANK);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState({});
  const [failed, setFailed] = useState({});
  const [removing, setRemoving] = useState(null);
  const [status, setStatus] = useState("");
  const [copy, copied] = useCopy();
  const nameRef = useRef(null);
  const addressRef = useRef(null);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrs({ ...errs, [k]: "" }); };

  function add(e) {
    e.preventDefault();
    const next = {
      name: f.name.trim() ? "" : "Enter a name.",
      address: f.address.trim() ? "" : "Enter an address or neighborhood, so Karl can check near them.",
    };
    setErrs(next);
    if (next.name) return nameRef.current?.focus();
    if (next.address) return addressRef.current?.focus();
    setPeople([...people, { ...f, id: Date.now() }]);
    setStatus(`${f.name} added to My people.`);
    setF(BLANK);
  }

  async function check(p) {
    setBusy((b) => ({ ...b, [p.id]: true }));
    setFailed((x) => ({ ...x, [p.id]: "" }));
    setStatus(`Checking on ${p.name}.`);
    const r = await api("/api/checkon", { name: p.name, address: p.address, needs: p.needs, lang });
    if (r.error) {
      // Keep the last good check; only say this one failed.
      setFailed((x) => ({ ...x, [p.id]: r.error }));
      setStatus("");
    } else {
      const next = load().map((x) => (x.id === p.id ? { ...x, last: r, lang, checkedAt: new Date().toISOString() } : x));
      setPeople(next);
      setPoints?.(next.filter((x) => x.last?.home).map((x) => ({ ...x.last.home, name: x.name, type: "home", note: x.last.status })));
      setStatus(`Check on ${p.name} is ready.`);
    }
    setBusy((b) => ({ ...b, [p.id]: false }));
  }
  const anyBusy = people.some((p) => busy[p.id]);

  return (
    <div className="act stack">
      <p className="sr" role="status">{status}</p>

      {people.length === 0 ? (
        <Empty action={<button type="button" className="btn" onClick={() => nameRef.current?.focus()}>Add a person</button>}>
          No one here yet. Add your mom, a neighbor, or a friend who may need help.
        </Empty>
      ) : (
        <div className="cluster">
          {people.length > 1 && <button type="button" className="go" disabled={anyBusy} onClick={() => people.forEach(check)}>Check on everyone</button>}
          <p className="field-h">A check sends that person's name, address and needs to Karl and to AI, web search and map services. Nothing is sent to them.</p>
        </div>
      )}

      {people.map((p) => {
        const last = p.last && !p.last.error ? p.last : null;
        const [tone, word] = STATUS[last?.status] || (last ? ["info", "Checked"] : ["unverified", "Not checked"]);
        const message = last?.message || `Hi ${p.name}, checking on you. Are you safe? Reply OK or call me.`;
        const code = langCode(p.lang);
        return (
          <div key={p.id} className="card person">
            <div className="person-head">
              <h3>{p.name}</h3>
              <span className={"pill " + tone}>{word}</span>
              <button type="button" className="btn quiet icon-only person-remove" onClick={() => setRemoving(p)} aria-label={`Remove ${p.name}`}><Icon name="trash" /></button>
            </div>
            <p className="muted">{p.address}{p.needs ? " · " + p.needs : ""}</p>
            {last?.summary && <p lang={code}>{last.summary}</p>}
            {last && p.checkedAt && <p className="field-h">Checked at {clock(p.checkedAt)}</p>}
            {busy[p.id] && <><p className="field-h">Checking news and services near them. This can take up to a minute.</p><Loading label={`Checking on ${p.name}`} lines={2} /></>}
            {failed[p.id] && <ErrorNote onRetry={() => check(p)}>{failed[p.id]}</ErrorNote>}
            <div className="cluster">
              <button type="button" className="btn" disabled={busy[p.id]} onClick={() => check(p)}><Icon name="search" />{busy[p.id] ? "Checking…" : "Check on them"}</button>
              <a className="btn" href={smsHref(p.phone, message)} aria-label={`Text ${p.name}`}><Icon name="text" />Text</a>
              {p.phone && <a className="btn" href={"tel:" + p.phone} aria-label={`Call ${p.name}`}><Icon name="phone" />Call</a>}
            </div>
            {last && (
              <details className="act-more">
                <summary>What to ask and who can help</summary>
                {(last.checklist || []).length > 0 && <>
                  <h4>Ask {p.name}</h4>
                  <ul lang={code}>{last.checklist.slice(0, 5).map((c, i) => <li key={i}>{c}</li>)}</ul>
                </>}
                {last.message && <>
                  <h4>Message to send</h4>
                  <p className="act-quote" lang={code}>{last.message}</p>
                  <button type="button" className="btn" onClick={() => copy(last.message)}><Icon name="clipboard" />Copy message</button>
                </>}
                {(last.help || []).length > 0 && <>
                  <h4>Help near them</h4>
                  <ul lang={code}>{last.help.slice(0, 5).map((h, i) => <li key={i}><b>{h.name}</b>: <PhoneText>{h.how}</PhoneText> <Src url={h.source} /></li>)}</ul>
                </>}
              </details>
            )}
          </div>
        );
      })}

      <form className="card stack" onSubmit={add} noValidate>
        <h3>Add a person</h3>
        <div className="act-fields">
          <Field label="Name" error={errs.name}><input ref={nameRef} value={f.name} onChange={set("name")} autoComplete="off" aria-invalid={!!errs.name} /></Field>
          <Field label="Phone (optional)"><input type="tel" value={f.phone} onChange={set("phone")} autoComplete="off" /></Field>
          <Field label="SF address or neighborhood" error={errs.address}><input ref={addressRef} value={f.address} onChange={set("address")} autoComplete="off" aria-invalid={!!errs.address} /></Field>
          <Field label="Needs (optional)" hint="For example: 82, uses oxygen, speaks Cantonese"><input value={f.needs} onChange={set("needs")} autoComplete="off" /></Field>
        </div>
        <button type="submit" className="go">Add person</button>
        <p className="field-h">Your list is saved on this device. Addresses are looked up to show people on the map. Asking Karl a question also sends your saved names, addresses and needs.</p>
      </form>

      {removing && (
        <Confirm title={`Remove ${removing.name}?`} body="Their details and last check are deleted from this device." yes={`Remove ${removing.name}`}
          onYes={() => { setPeople(load().filter((x) => x.id !== removing.id)); setStatus(`${removing.name} removed.`); }}
          onClose={() => setRemoving(null)} />
      )}
      {copied}
    </div>
  );
}

// Help that works without any lookup.
const LOCAL_HELP = [
  { name: "SF 311", use: "City services, street flooding, sewer backup (not emergencies)", tel: "311", show: "311" },
  { name: "PG&E", use: "Power outage or gas smell", tel: "18007435002", show: "1-800-743-5002" },
  { name: "211 Bay Area", use: "Food, shelter and other help", tel: "211", show: "211" },
  { name: "Red Cross Bay Area", use: "Shelter after a disaster", tel: "4154278000", show: "415-427-8000" },
  { name: "Disability and Aging Services", use: "Help for older adults and people with disabilities", tel: "4153556700", show: "415-355-6700" },
  { name: "SF Police non-emergency", use: "Report something that is not an emergency", tel: "4155530123", show: "415-553-0123" },
  { name: "SF Fire NERT", use: "Neighborhood emergency volunteers", tel: "4159702024", show: "415-970-2024" },
];
const LEVEL = {
  emergency: "Emergency: act now",
  warning: "Warning: act now",
  advisory: "Advisory: stay aware",
  "all-clear": "All clear",
  checking: "Checking alerts…",
  unavailable: "Alerts couldn't be checked",
};

// A compact "Call 911 / Get help" bar, louder when the live alert level is high. It never opens by itself.
export function TapForHelp({ alerts, onGoPeople }) {
  const [open, setOpen] = useState(false);
  const [people] = usePeople();
  // No answer yet is not an all-clear.
  const st = !alerts ? "checking" : alerts.error ? "unavailable" : alerts.status || "advisory";
  const high = st === "emergency" || st === "warning";
  const unknown = st === "checking" || st === "unavailable" || (!high && !!alerts?.nwsUnavailable);
  const level = st === "all-clear" && alerts.nwsUnavailable ? "Couldn't check official alerts" : LEVEL[st] || LEVEL.advisory;
  const top = (alerts?.alerts || [])[0];
  const message = `Karl Knows alert: ${alerts?.headline || "San Francisco emergency"}. I'm checking in. Are you safe? Reply OK or call me.`;
  const phones = people.map((p) => p.phone).filter(Boolean).join(",");
  const call911 = <a href="tel:911" className={high ? "btn danger" : "btn help-911"}><Icon name="phone" />Call 911</a>;

  return (
    <div className={"act help-bar" + (high ? " high" : "")}>
      {/* Calm days: the alert card already says the level, so the bar stays quiet. */}
      <p className={high ? "help-level" : "sr"} role="status">{high && <Icon name="alert" />}{alerts?.demo ? "Demo. " : ""}{level}</p>
      <div className="help-actions">
        {call911}
        <button type="button" className={high ? "go" : "btn"} aria-haspopup="dialog" onClick={() => setOpen(true)}>Get help</button>
      </div>
      {open && (
        <Dialog title="Get help" variant="sheet" className="act" onClose={() => setOpen(false)}>
          <div className="stack">
            {call911}
            {top && <div className={"note " + (high ? "warn" : "")}><Icon name={high ? "alert" : "info"} /><div><b>{top.action || top.what}</b><br />{top.title}</div></div>}
            {unknown && <p>{st === "checking" ? "Karl is still checking for alerts." : <>Official alerts couldn't be checked. See <Src url="https://www.weather.gov/mtr/" label="weather.gov" /></>} In danger, call 911.</p>}

            <h3>My people</h3>
            {people.length === 0 ? <p className="muted">No one added yet.</p> : <>
              <a className="btn block" href={smsHref(phones, message)}><Icon name="text" />Text all my people ({people.length})</a>
              <ul className="list">
                {people.map((p) => (
                  <li key={p.id} className="help-person">
                    <b>{p.name}</b>
                    <a className="btn" href={smsHref(p.phone, message)} aria-label={`Text ${p.name}`}><Icon name="text" />Text</a>
                    {p.phone && <a className="btn" href={"tel:" + p.phone} aria-label={`Call ${p.name}`}><Icon name="phone" />Call</a>}
                  </li>
                ))}
              </ul>
            </>}
            <button type="button" className="btn" onClick={() => { setOpen(false); onGoPeople?.(); }}>{people.length ? `Manage ${count(people.length, "person", "people")}` : "Add my people"}</button>

            <h3>Local help</h3>
            <ul className="list">
              {LOCAL_HELP.map((h) => (
                <li key={h.name}>
                  <a className="rowlink" href={"tel:" + h.tel}><Icon name="phone" /><span><b>{h.name} · {h.show}</b><small>{h.use}</small></span></a>
                </li>
              ))}
            </ul>
            <p className="field-h">Karl never contacts anyone for you. Every call or text is one tap, and you send it.</p>
          </div>
        </Dialog>
      )}
    </div>
  );
}
