"use client";
// First-visit journey: where you live, who's in your household, then your people. Skippable.
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/Account";
import AddressInput from "@/components/AddressInput";
import Logo from "@/components/Logo";
import { Dialog, ErrorNote, Field } from "@/components/ui";

const KEY = "kk-onboarded";
const PEOPLE = "karl-people";
const TITLES = ["Where do you live?", "Who's at home?", "Who do you check on?"];
const NOBODY = { name: "", phone: "", address: "", needs: "" };

export default function Onboarding({ onDone }) {
  const a = useAccount();
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [edits, setEdits] = useState({});
  const [person, setPerson] = useState(NOBODY);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const mark = useRef(null);
  const moved = useRef(false);
  const f = { ...a.profile, ...edits };

  // Wait until the saved profile has loaded, so a returning person isn't asked again.
  useEffect(() => {
    if (!a.ready) return;
    try { if (!localStorage.getItem(KEY) && !a.profile.address && !a.profile.neighborhood) setShow(true); } catch {}
  }, [a.ready, a.profile.address, a.profile.neighborhood]);
  // After a step change, move focus to the new step.
  useEffect(() => { if (moved.current) mark.current?.focus(); }, [step]);

  // The sign-in dialog goes first if it is open.
  if (!show || a.panelOpen) return null;

  const close = (to) => { try { localStorage.setItem(KEY, "1"); } catch {} setShow(false); onDone?.(to); };
  const go = (n) => { moved.current = true; setStep(n); };
  // Not awaited: a slow account sync must not hold up the next step. The device copy is saved at once.
  const save = () => { a.saveProfile(f); };
  const next = () => { save(); go(step + 1); };
  const set = (k) => (e) => setEdits((x) => ({ ...x, [k]: e.target.value }));
  const who = (k) => (e) => setPerson((x) => ({ ...x, [k]: e.target.value }));

  function finish() {
    setTried(true); setError("");
    if (Object.values(person).some((v) => v.trim())) {
      if (!person.name.trim() || !person.address.trim()) return;
      try {
        const list = JSON.parse(localStorage.getItem(PEOPLE) || "[]");
        localStorage.setItem(PEOPLE, JSON.stringify([...list, { ...person, id: Date.now() }]));
        window.dispatchEvent(new Event("kk:people"));
      } catch { setError("Karl couldn't save this person on your device. You can add them later in My people."); return; }
    }
    save(); close("people");
  }
  const missing = (k, text) => (tried && !person[k].trim() && Object.values(person).some((v) => v.trim()) ? text : undefined);
  const saved = a.user ? "on this device and in your account" : "on this device";

  return (
    <Dialog title={TITLES[step]} onClose={() => close("home")} className="onb"
      footer={<>
        {step === 0 ? <button type="button" className="btn quiet" onClick={() => close("home")}>Skip setup</button>
          : <button type="button" className="btn quiet" onClick={() => go(step - 1)}>Back</button>}
        {step === 2 && <button type="button" className="btn" onClick={() => { save(); close("home"); }}>Not now</button>}
        {step < 2 ? <button type="button" className="btn primary" onClick={next}>Continue</button>
          : <button type="button" className="btn primary" onClick={finish}>Add my people</button>}
      </>}>
      <div className="onb-top">
        <Logo size={40} />
        <p className="muted" ref={mark} tabIndex={-1}>Step {step + 1} of 3<span className="sr">: {TITLES[step]}</span></p>
      </div>
      <div key={step} className="stack panel">
        {step === 0 && <>
          <p>Karl checks flood, quake and outage risk for your area.</p>
          <AddressInput value={f.address || f.neighborhood || ""} onEnter={next}
            onChange={(v) => setEdits((x) => ({ ...x, address: v, neighborhood: "" }))}
            onPick={(label, at) => setEdits((x) => ({ ...x, address: label, neighborhood: "", ...(at || {}) }))} />
          <p className="field-h">Your address is sent to Karl&apos;s online services to find flood zones, outages and help near you, and to research your plan with web search and AI. What you type is also sent to suggest matching addresses. A copy is saved {saved}.</p>
        </>}
        {step === 1 && <>
          <p>Kids, pets, medication, mobility, no car: Karl plans around it.</p>
          <Field label="Who's at home, and what they need" hint="For example: 2 kids, a dog, insulin in the fridge.">
            <textarea rows={3} value={f.needs || ""} onChange={set("needs")} />
          </Field>
          <p className="field-h">This is sent to Karl&apos;s AI service with your area to tailor alerts, plans and answers. A copy is saved {saved}.</p>
        </>}
        {step === 2 && <>
          <p>Add someone you&apos;d call first. You can add more later.</p>
          {error && <ErrorNote>{error}</ErrorNote>}
          <Field label="Their name" error={missing("name", "Add their name, or choose Not now.")}><input value={person.name} onChange={who("name")} /></Field>
          <Field label="Their SF address or neighborhood" error={missing("address", "Add where they live, or choose Not now.")}><input value={person.address} onChange={who("address")} /></Field>
          <Field label="Phone (optional)"><input type="tel" value={person.phone} onChange={who("phone")} /></Field>
          <Field label="Anything they need (optional)" hint="For example: 82, uses oxygen, speaks Cantonese."><input value={person.needs} onChange={who("needs")} /></Field>
          <p className="field-h">Saved on this device. When you check on someone, their name, address and needs are sent to Karl&apos;s online services, including web search and AI.</p>
        </>}
      </div>
    </Dialog>
  );
}
