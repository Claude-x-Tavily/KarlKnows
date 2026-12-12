"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/Account";
import { Dialog, Icon, count } from "@/components/ui";

// Fog-o-meter: a household readiness score built from what you've actually done in Karl.
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

// One go-bag list, shared by the address plan and the readiness steps.
// [key, basic item, words that show a plan item already covers it]
const KIT = [
  ["water", "Water: 1 gallon per person per day, 3 days", /^(store |pack |keep )?water\b|\bgallons?\b|drinking water|water (for|supply)|days? of water/i],
  ["light", "Flashlight + spare batteries", /flashlight|headlamp/i],
  ["power", "Phone power bank, charged", /power ?bank|battery pack|phone charger/i],
  ["meds", "Meds and copies of prescriptions", /medication|medicine|prescription|\bmeds\b/i],
  ["cash", "Cash and copies of IDs", /\bcash\b|copies of (your )?ids?\b/i],
  ["shoes", "Shoes and gloves by the bed", /\bshoes\b|\bboots\b/i],
];
const BAG = "kk-gobag"; // ticked item keys
const BAG_EVENT = "kk-gobag";

function goBagList(plan) {
  const covered = new Set();
  const seen = new Set();
  const fromPlan = [];
  for (const text of plan?.checklist || []) {
    if (!text || seen.has(text)) continue;
    seen.add(text);
    const hit = KIT.find(([key, , re]) => !covered.has(key) && re.test(text));
    if (hit) covered.add(hit[0]);
    fromPlan.push({ key: hit ? hit[0] : text, text, fromPlan: true });
  }
  return [...fromPlan, ...KIT.filter(([key]) => !covered.has(key)).map(([key, text]) => ({ key, text }))];
}

function readTicks() {
  const t = read(BAG, null);
  if (t) return t;
  return read("karl-kit", []).map((i) => KIT[i]?.[0]).filter(Boolean); // ticks saved by the older list
}

function useGoBag(given) {
  const [ticks, setTicks] = useState([]);
  const [stored, setStored] = useState(null);
  useEffect(() => {
    const sync = () => { setTicks(readTicks()); setStored(read("karl-plan", null)?.plan || null); };
    sync();
    const events = [BAG_EVENT, "karl-plan-saved", "storage"];
    events.forEach((e) => window.addEventListener(e, sync));
    return () => events.forEach((e) => window.removeEventListener(e, sync));
  }, []);
  const items = goBagList(given || stored);
  const toggle = (key) => {
    const now = ticks.includes(key) ? ticks.filter((x) => x !== key) : [...ticks, key];
    setTicks(now);
    if (write(BAG, now)) window.dispatchEvent(new Event(BAG_EVENT));
  };
  return { items, ticks, lang: (given || stored)?.lang, done: items.filter((i) => ticks.includes(i.key)).length, toggle };
}

// `lang` marks the plan's own items when they were written in another language.
export function GoBag({ plan, lang }) {
  const bag = useGoBag(plan);
  return (
    <div className="gobag">
      <h4>Go-bag checklist</h4>
      <p className="muted" role="status">{bag.done} of {count(bag.items.length, "item")} packed</p>
      {bag.items.map((i) => (
        <label className="check" key={i.key}>
          <input type="checkbox" checked={bag.ticks.includes(i.key)} onChange={() => bag.toggle(i.key)} />
          <span lang={i.fromPlan ? lang || bag.lang : "en"}>{i.text}</span>
        </label>
      ))}
    </div>
  );
}

function useReadiness() {
  const { profile = {} } = useAccount() || {};
  const bag = useGoBag();
  const [s, setS] = useState({ plan: false, people: 0, alerts: false, alertsf: false, drills: [] });
  const refresh = () => setS({
    plan: !!read("karl-plan", null),
    people: read("karl-people", []).length,
    alerts: typeof Notification !== "undefined" && Notification.permission === "granted",
    alertsf: !!read("karl-alertsf", false),
    drills: read("karl-drills", []),
  });
  useEffect(() => { refresh(); const t = setInterval(refresh, 3000); return () => clearInterval(t); }, []);
  const hasHome = !!(profile.address || profile.neighborhood);
  const bestOf = (sc) => s.drills.filter((d) => (d.scenario || "flood") === sc).reduce((m, d) => Math.max(m, d.score || 0), 0);
  const best = bestOf("flood"), bestQ = bestOf("quake");
  const packed = bag.done === bag.items.length;
  const items = [
    { k: "home", label: "Tell Karl where you live", pts: 10, done: hasHome, go: ["before", "plan"] },
    { k: "plan", label: "Build your address plan", pts: 20, done: s.plan, go: ["before", "plan"] },
    { k: "people", label: "Add your first person to My people", pts: 10, done: s.people >= 1, go: ["during", "people"] },
    { k: "three", label: "Have 3 people in My people", pts: 5, done: s.people >= 3, go: ["during", "people"] },
    { k: "alerts", label: "Turn on Karl alerts", pts: 10, done: s.alerts },
    { k: "alertsf", label: "Text your ZIP to 888-777 (AlertSF)", pts: 10, done: s.alertsf, toggle: "karl-alertsf", href: "sms:888777", hrefLabel: "Open text" },
    { k: "kit", label: `Pack your go-bag (${bag.done} of ${bag.items.length})`, pts: 20, done: packed, partial: bag.done / bag.items.length },
    { k: "drill", label: best ? `Flood drill (best ${best}%)` : "Run a 5-minute flood drill", pts: 10, done: best >= 80, partial: best / 100 },
    { k: "quake", label: bestQ ? `Quake drill (best ${bestQ}%)` : "Run a quake drill: drop, cover, hold on", pts: 5, done: bestQ >= 80, partial: bestQ / 100 },
  ];
  const score = Math.round(items.reduce((t, i) => t + (i.done ? i.pts : (i.partial || 0) * i.pts), 0));
  // streak = consecutive days with a drill
  const days = [...new Set(s.drills.filter((d) => d.at).map((d) => d.at.slice(0, 10)))].sort().reverse();
  let streak = 0; for (let i = 0; i < days.length; i++) { const d = new Date(); d.setDate(d.getDate() - i); if (days[i] === d.toISOString().slice(0, 10)) streak++; else break; }
  const badges = [s.plan && "Plan ready", s.people >= 3 && "3 people added", packed && "Go-bag packed", best >= 80 && "Flood drill passed", bestQ >= 80 && "Quake drill passed", s.alerts && "Alerts on"].filter(Boolean);
  return { score, items, streak, badges, refresh };
}

const level = (n) => (n >= 80 ? ["Clear skies", "var(--ok)"] : n >= 50 ? ["Thinning fog", "var(--warn)"] : n >= 20 ? ["Foggy", "var(--info)"] : ["Karl the Fog is thick", "var(--slate)"]);

export function FogOMeter({ go }) {
  const r = useReadiness();
  const [open, setOpen] = useState(false);
  const [drill, setDrill] = useState(null);
  const [name, color] = level(r.score);
  const C = 2 * Math.PI * 52;
  return (
    <section className="card prep fog">
      <svg className="fog-ring" viewBox="0 0 132 132" role="img" aria-label={`Readiness score: ${r.score} out of 100`}>
        <circle cx="66" cy="66" r="52" stroke="var(--line)" strokeWidth="12" fill="none" />
        <circle className="fog-arc" cx="66" cy="66" r="52" stroke={color} strokeWidth="12" fill="none" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - r.score / 100)} transform="rotate(-90 66 66)" />
        <text className="fog-score" x="66" y="68" textAnchor="middle">{r.score}</text>
        <text className="fog-cap" x="66" y="90" textAnchor="middle">Ready</text>
      </svg>
      <div className="fog-head">
        <h3>Fog-o-meter: {name}</h3>
        <p className="muted">Your household readiness. Every step you take in Karl clears the fog.{r.streak > 0 ? ` ${r.streak}-day drill streak.` : ""}</p>
        {r.badges.length > 0 && <div className="cluster">{r.badges.map((b) => <span key={b} className="pill confirmed">{b}</span>)}</div>}
        <div className="cluster">
          <button type="button" className="btn primary" aria-expanded={open} aria-controls="kk-ready-steps" onClick={() => setOpen(!open)}>{open ? "Hide steps" : "Raise my score"}</button>
          <button type="button" className="btn" onClick={() => setDrill("flood")}>Practice: flood</button>
          <button type="button" className="btn" onClick={() => setDrill("quake")}>Practice: quake</button>
        </div>
      </div>
      <div id="kk-ready-steps" className="fog-steps" hidden={!open}>
        {open && (
          <>
            <ul className="plain">
              {r.items.map((i) => (
                <li key={i.k} className={"fog-step" + (i.done ? " done" : "")}>
                  <span className="fog-mark">{i.done && <Icon name="check" />}</span>
                  <span className="fog-label">{i.label} <span className="muted">+{i.pts}</span><span className="sr">{i.done ? ", done" : ", not done"}</span></span>
                  {!i.done && i.go && go && <button type="button" className="btn" aria-label={`Do it: ${i.label}`} onClick={() => go(...i.go)}>Do it</button>}
                  {!i.done && i.href && <a className="btn" href={i.href}>{i.hrefLabel}</a>}
                  {i.toggle && <button type="button" className="btn" aria-label={`${i.done ? "Undo" : "I did it"}: ${i.label}`} onClick={() => { write(i.toggle, !i.done); r.refresh(); }}>{i.done ? "Undo" : "I did it"}</button>}
                </li>
              ))}
            </ul>
            <GoBag />
          </>
        )}
      </div>
      {drill && <Drill scenario={drill} onClose={() => { setDrill(null); r.refresh(); }} go={go} />}
    </section>
  );
}

// Drill mode: a guided 5-minute flood or quake scenario that walks your real plan and scores you.
function Drill({ scenario = "flood", onClose, go }) {
  const plan = read("karl-plan", null)?.plan;
  const people = read("karl-people", []);
  const place = plan?.places?.[0];
  const STEPS = [
    { t: "3:00 PM", s: "Flash Flood Warning for your block. Water is rising in the street.", q: "What's your first move?", o: [["Move people, meds and valuables upstairs or to higher ground", 1], ["Drive to move the car", 0], ["Wait to see if it gets worse", 0]], tip: "Get up and out of basements first. Cars can be replaced." },
    { t: "3:04 PM", s: "The power cuts out.", q: "How do you light the room?", o: [["Flashlight or headlamp", 1], ["Candles", 0]], tip: "Candles cause house fires during outages. Keep a flashlight in your go-bag." },
    { t: "3:07 PM", s: "You're safe. Who do you check on?", q: people.length ? `Text ${people.map((p) => p.name).join(", ")} now?` : "You haven't added anyone to My people.", o: people.length ? [["Yes, text them a check-in", 1], ["They'll be fine", 0]] : [["Add my people after this drill", 1], ["Skip", 0]], tip: "Older neighbors and people on oxygen or power-dependent devices need a check first." },
    { t: "3:15 PM", s: "You're told to leave.", q: "Where do you go?", o: place ? [[`${place.name}${place.address ? " (" + place.address + ")" : ""}`, 1], ["I'm not sure", 0]] : [["I'm not sure yet", 0], ["I'll look it up in Karl now", 0.5]], tip: place ? "Nice, that's from your Karl plan." : "Build your address plan so Karl knows your nearest shelter." },
    { t: "3:20 PM", s: "Six inches of water cover the road ahead.", q: "Walk or drive through it?", o: [["Neither. Turn around and find another route", 1], ["Drive slowly", 0], ["Walk, it's shallow", 0]], tip: "Six inches of moving water can knock you down; a foot can float a car. Turn around, don't drown." },
    { t: "3:30 PM", s: "A post says 'Folsom St is underwater, avoid the Mission!'", q: "What do you do?", o: [["Check it in Karl's Rumor check", 1], ["Repost it to warn others", 0]], tip: "Old flood videos recirculate in every storm. Check before you share." },
  ];
  const QUAKE = [
    { t: "7:42 AM", s: "The floor starts shaking hard.", q: "What do you do right now?", o: [["Drop, cover under a sturdy table, hold on", 1], ["Run outside", 0], ["Stand in a doorway", 0]], tip: "Drop, cover, hold on. Doorways aren't safer in modern homes, and running gets people hurt by falling glass." },
    { t: "7:43 AM", s: "The shaking stops. Glass is on the floor.", q: "First thing?", o: [["Put on shoes, check yourself and others for injuries", 1], ["Start cleaning up barefoot", 0]], tip: "Keep shoes and a flashlight by the bed. Cuts from glass are the most common quake injury." },
    { t: "7:45 AM", s: "You smell gas.", q: "What now?", o: [["Get everyone out, shut the gas at the meter only if you smell it, call PG&E from outside", 1], ["Flip on the lights to look", 0]], tip: "A spark from a switch can ignite gas. Only shut off gas if you smell or hear a leak; PG&E must turn it back on." },
    { t: "7:50 AM", s: "Phones are jammed.", q: people.length ? `How do you reach ${people.map((p) => p.name).join(", ")}?` : "How do you reach family?", o: [["Text, don't call; texts get through when calls fail", 1], ["Keep calling until it connects", 0]], tip: "Texts use less network. Agree on an out-of-area contact everyone texts." },
    { t: "7:58 AM", s: "Aftershock!", q: "You're in the kitchen.", o: [["Drop, cover, hold on again", 1], ["Grab the falling dishes", 0]], tip: "Aftershocks can be as strong as the main quake. Same move every time." },
    { t: "8:10 AM", s: "A post says 'a bigger quake will hit at noon, USGS says!'", q: "What do you do?", o: [["Check it in Karl's Rumor check", 1], ["Share it so people get ready", 0]], tip: "Nobody can predict earthquake times. USGS only gives aftershock probabilities." },
  ];
  const list = scenario === "quake" ? QUAKE : STEPS;
  // Quake drill also runs the Neighbors safety check-in as a device-only DRILL.
  useEffect(() => {
    if (scenario === "quake") try { window.dispatchEvent(new CustomEvent("kk-quake", { detail: { mag: 6.0, place: "DRILL · practice quake near San Francisco", url: "https://earthquake.usgs.gov/", drill: true } })); } catch {}
  }, [scenario]);
  const [i, setI] = useState(0);
  const [pts, setPts] = useState(0);
  const [pick, setPick] = useState(null);
  const done = i >= list.length;
  const score = Math.round((pts / list.length) * 100);
  useEffect(() => {
    if (done) { const d = read("karl-drills", []); write("karl-drills", [...d, { at: new Date().toISOString(), score, scenario }]); }
  }, [done]); // eslint-disable-line
  const heading = useRef(null);
  useEffect(() => { if (i > 0) heading.current?.focus(); }, [i]); // the Next button is gone; keep focus in the dialog
  const st = list[i];
  const leave = (view, tool) => { onClose(); go?.(view, tool); };
  return (
    <Dialog title={scenario === "quake" ? "Quake drill (practice only)" : "Flood drill (practice only)"} onClose={onClose} className="drill">
      {!done ? (
        <>
          <p className="muted">{st.t}, step {i + 1} of {list.length}</p>
          <progress value={i} max={list.length} aria-label="Drill progress" />
          <h3 ref={heading} tabIndex={-1}>{st.s}</h3>
          <p><b>{st.q}</b></p>
          <div className="drill-opts">
            {st.o.map(([label, v], k) => (
              <button key={k} type="button" className={"btn block" + (pick === k ? (v >= 1 ? " right" : " wrong") : "")}
                aria-pressed={pick === k} aria-disabled={pick !== null}
                onClick={() => { if (pick !== null) return; setPick(k); setPts(pts + v); }}>{label}</button>
            ))}
          </div>
          <div role="status">
            {pick !== null && <p><b>{st.o[pick][1] >= 1 ? "Good choice." : "Not the best choice."}</b> {st.tip}</p>}
          </div>
          {pick !== null && <button type="button" className="btn primary" onClick={() => { setPick(null); setI(i + 1); }}>Next</button>}
        </>
      ) : (
        <>
          <h3 ref={heading} tabIndex={-1}>Drill complete: {score}%</h3>
          <p>{score >= 80 ? `Your household is ready for a ${scenario}. Your Fog-o-meter went up.` : "Good practice. Fix the gaps below and run it again tomorrow to build your streak."}</p>
          {!place && <><p>No shelter in your plan yet.</p><button type="button" className="btn" onClick={() => leave("before", "plan")}>Build my plan</button></>}
          {!people.length && <><p>No one in My people yet.</p><button type="button" className="btn" onClick={() => leave("during", "people")}>Add my people</button></>}
          <p><button type="button" className="btn primary" onClick={onClose}>Done</button></p>
        </>
      )}
    </Dialog>
  );
}
