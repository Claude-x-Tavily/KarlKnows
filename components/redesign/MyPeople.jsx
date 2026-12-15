"use client";
import { useEffect, useRef, useState } from "react";
import { usePeople } from "@/components/People";
import Shell from "./Shell";
import s from "./Redesign.module.css";

const DAY = 864e5; // "Safe" and "texted" expire, so last week's answer never looks current
const fresh = (t) => !!t && Date.now() - t < DAY;
const at = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const MSG = "Hi, I’m checking on you. Are you OK? Please text me back.";
const BLANK = { name: "", phone: "", needs: "" };

export default function MyPeople() {
  const [people, setPeople] = usePeople();
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState(true); // can this device send texts?
  const [form, setForm] = useState(null);
  const [err, setErr] = useState(false);
  const [note, setNote] = useState("");
  const nameInput = useRef(null);

  useEffect(() => {
    setPhone(/iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)));
    setReady(true);
  }, []);
  const open = !!form;
  useEffect(() => { if (open) nameInput.current?.focus(); }, [open]);

  const waiting = people.filter((p) => !fresh(p.safeAt));
  const reachable = waiting.filter((p) => p.phone);
  const texted = reachable.length > 0 && reachable.every((p) => fresh(p.textedAt));
  const patch = (ids, x) => setPeople(people.map((p) => (ids.includes(p.id) ? { ...p, ...x } : p)));
  const edit = (p) => { setErr(false); setNote(""); setForm(p ? { ...BLANK, ...p } : { ...BLANK }); };

  function save(e) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) { setErr(true); nameInput.current?.focus(); return; }
    const p = { ...form, name, phone: form.phone.trim(), needs: form.needs.trim() };
    setPeople(p.id ? people.map((x) => (x.id === p.id ? p : x)) : [...people, { address: "", ...p, id: Date.now() }]);
    setForm(null);
  }
  function remove() { setPeople(people.filter((x) => x.id !== form.id)); setForm(null); }
  async function copy() {
    try { await navigator.clipboard.writeText(MSG); setNote("Message copied. Paste it into your messages."); }
    catch { setNote(`Copy this: ${MSG}`); }
  }
  const sms = `sms:${reachable.map((p) => p.phone.replace(/[^\d+]/g, "")).join(",")}?&body=${encodeURIComponent(MSG)}`;

  const summary = !ready ? "" : !people.length ? "Add the people you’d want to check on first."
    : !waiting.length ? "You’ve heard from everyone."
    : `${waiting.length} ${waiting.length === 1 ? "person" : "people"} you haven’t heard from`;

  return (
    <Shell on="/my-people" tone="night">
      <main className={s.split}>
        <div className={s.wide}>
          <h1 className={s.big}>Are my people OK?</h1>
          <p className={s.text} role="status">{summary}</p>
          {ready && !form && (
            <div className={s.actions}>
              {!people.length ? <button className={s.btn} onClick={() => edit()}>Add someone</button>
                : waiting.length > 0 && !phone ? <button className={s.btn} onClick={copy}>Copy “Are you OK?” message</button>
                : reachable.length > 0 && <a className={s.btn} href={sms} onClick={() => patch(reachable.map((p) => p.id), { textedAt: Date.now() })}>{texted ? "Text again" : reachable.length === 1 ? `Text ${reachable[0].name}: “Are you OK?”` : "Text them all: “Are you OK?”"}</a>}
              {people.length > 0 && <button className={s.quiet} onClick={() => edit()}>Add someone</button>}
            </div>
          )}
          {note && <p role="status">{note}</p>}
          {ready && phone && waiting.length > reachable.length && <p className={s.note}>Add a phone number to text {waiting.filter((p) => !p.phone).map((p) => p.name).join(", ")}.</p>}
          <p className={s.note}>Names and numbers stay on this device.{phone && reachable.length > 1 ? " This opens one group text." : ""}</p>
        </div>
        {form ? (
          <form className={`${s.side} ${s.form}`} onSubmit={save} noValidate>
            <h2 className={s.sideTitle}>{form.id ? `Change ${people.find((p) => p.id === form.id)?.name || "person"}` : "Add someone"}</h2>
            <label>Name<input ref={nameInput} value={form.name} maxLength={60} autoComplete="off" aria-invalid={err || undefined} aria-describedby={err ? "name-err" : undefined} onChange={(e) => { setForm({ ...form, name: e.target.value }); setErr(false); }} /></label>
            {err && <p id="name-err" role="alert">Add a name so you know who this is.</p>}
            <label>Phone number<input type="tel" value={form.phone} maxLength={30} autoComplete="off" onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
            <label>Anything to remember<input value={form.needs} maxLength={120} autoComplete="off" placeholder="82, uses oxygen" onChange={(e) => setForm({ ...form, needs: e.target.value })} /></label>
            <div className={s.actions}>
              <button className={s.btn}>{form.id ? "Save changes" : "Add to my people"}</button>
              <button type="button" className={s.quiet} onClick={() => setForm(null)}>Cancel</button>
              {form.id && <button type="button" className={s.quiet} onClick={remove}>Remove {people.find((p) => p.id === form.id)?.name}</button>}
            </div>
          </form>
        ) : people.length > 0 && (
          <ul className={`${s.side} ${s.people}`}>
            {people.map((p) => {
              const safe = fresh(p.safeAt);
              return (
                <li key={p.id}>
                  <button className={s.person} onClick={() => edit(p)} aria-label={`Change ${p.name}`}>
                    <b>{p.name}</b><span>{safe ? `Safe at ${at(p.safeAt)}` : fresh(p.textedAt) ? "Waiting to hear back" : p.needs || "Not checked yet"}</span>
                  </button>
                  <button className={s.safe} aria-pressed={safe} aria-label={safe ? `${p.name} is safe. Undo` : `Mark ${p.name} safe`} onClick={() => patch([p.id], { safeAt: safe ? 0 : Date.now() })}>{safe ? "Safe" : "Mark safe"}</button>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </Shell>
  );
}
