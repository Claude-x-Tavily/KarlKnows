"use client";
// First-visit journey: where you live, who's in your household, then your people. Skippable.
import { useEffect, useState } from "react";
import { useAccount } from "@/components/Account";
import Logo from "@/components/Logo";
import AddressInput from "@/components/AddressInput";

const KEY = "kk-onboarded";
const LANGS = ["English", "Español", "中文", "Tagalog", "Tiếng Việt", "Русский"];

export default function Onboarding({ onDone }) {
  const a = useAccount();
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [f, setF] = useState(a.profile);
  useEffect(() => { try { if (!localStorage.getItem(KEY) && !a.profile.address && !a.profile.neighborhood) setShow(true); } catch {} }, [a.profile.address, a.profile.neighborhood]);
  useEffect(() => setF((x) => ({ ...a.profile, ...x })), [a.profile]);
  if (!show) return null;
  const close = (to) => { try { localStorage.setItem(KEY, "1"); } catch {} setShow(false); onDone && onDone(to); };
  const next = async () => { await a.saveProfile(f); if (step < 2) setStep(step + 1); };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="onb-back" role="dialog" aria-modal="true" aria-label="Set up Karl">
      <div className="onb">
        <div className="onb-top">
          <Logo size={40} />
          <ol className="onb-steps" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((i) => <li key={i} className={i <= step ? "on" : ""} />)}</ol>
          <button className="onb-skip" onClick={() => close("home")}>Skip</button>
        </div>
        <div key={step} className="panel">
          {step === 0 && <>
            <h2>Where do you live?</h2>
            <p className="muted">Karl tailors flood, quake and outage risk to your block.</p>
            <AddressInput value={f.address || f.neighborhood || ""} onChange={(v) => setF({ ...f, address: v })} onPick={(label, at) => setF((x) => ({ ...x, address: label, ...(at || {}) }))} onEnter={next} placeholder="Type an address or neighborhood, e.g. Marina" />
            <p className="src" style={{ border: 0 }}>Karl uses it to show flood zones, outages and help near you. It stays on this device.</p>
          </>}
          {step === 1 && <>
            <h2>Who's at home?</h2>
            <p className="muted">Kids, pets, medication, mobility, no car. Karl plans around it.</p>
            <textarea rows={3} placeholder="e.g. 2 kids, a dog, insulin in the fridge" value={f.needs || ""} onChange={set("needs")} />
            <label className="onb-lang">Language <select value={f.language || "English"} onChange={set("language")}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select></label>
          </>}
          {step === 2 && <>
            <h2>Who do you check on?</h2>
            <p className="muted">Add the people you'd call first. When an alert hits, Karl checks their area and drafts the text for you.</p>
          </>}
        </div>
        <div className="onb-actions">
          {step > 0 && <button className="ghost" onClick={() => setStep(step - 1)}>Back</button>}
          {step < 2 ? <button className="go" onClick={next}>Continue</button>
            : <button className="go" onClick={async () => { await a.saveProfile(f); close("people"); }}>Add my people</button>}
        </div>
      </div>
    </div>
  );
}
