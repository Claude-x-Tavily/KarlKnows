"use client";
import { useEffect, useState } from "react";
import { useAccount } from "@/components/Account";

// Fog-o-meter: a household readiness score built from what you've actually done in Karl.
const KIT = ["Water: 1 gallon per person per day, 3 days", "Flashlight + spare batteries", "Phone power bank, charged", "Meds and copies of prescriptions", "Cash and copies of IDs", "Shoes and gloves by the bed"];
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

function useReadiness() {
  const { profile = {} } = useAccount() || {};
  const [s, setS] = useState({ plan: false, people: 0, alerts: false, alertsf: false, kit: [], drills: [] });
  const refresh = () => setS({
    plan: !!read("karl-plan", null),
    people: read("karl-people", []).length,
    alerts: typeof Notification !== "undefined" && Notification.permission === "granted",
    alertsf: !!read("karl-alertsf", false),
    kit: read("karl-kit", []),
    drills: read("karl-drills", []),
  });
  useEffect(() => { refresh(); const t = setInterval(refresh, 3000); return () => clearInterval(t); }, []);
  const hasHome = !!(profile.address || profile.neighborhood);
  const bestOf = (sc) => s.drills.filter((d) => (d.scenario || "flood") === sc).reduce((m, d) => Math.max(m, d.score || 0), 0);
  const best = bestOf("flood"), bestQ = bestOf("quake");
  const items = [
    { k: "home", label: "Tell Karl where you live", pts: 10, done: hasHome, go: ["before", "prepare"] },
    { k: "plan", label: "Build your address plan", pts: 20, done: s.plan, go: ["before", "prepare"] },
    { k: "people", label: "Add your people (1+)", pts: 10, done: s.people >= 1, go: ["during", "people"] },
    { k: "circle", label: "Circle of 3", pts: 5, done: s.people >= 3, go: ["during", "people"] },
    { k: "alerts", label: "Turn on Karl alerts", pts: 10, done: s.alerts },
    { k: "alertsf", label: "Text your ZIP to 888-777 (AlertSF)", pts: 10, done: s.alertsf, toggle: "karl-alertsf" },
    { k: "kit", label: `Go-bag (${s.kit.length}/${KIT.length})`, pts: 20, done: s.kit.length === KIT.length, partial: s.kit.length / KIT.length },
    { k: "drill", label: best ? `Flood drill (best ${best}%)` : "Run a 5-minute flood drill", pts: 10, done: best >= 80, partial: best / 100 },
    { k: "quake", label: bestQ ? `Quake drill (best ${bestQ}%)` : "Run a quake drill: drop, cover, hold on", pts: 5, done: bestQ >= 80, partial: bestQ / 100 },
  ];
  const score = Math.round(items.reduce((t, i) => t + (i.done ? i.pts : (i.partial || 0) * i.pts), 0));
  // streak = consecutive days with a drill
  const days = [...new Set(s.drills.map((d) => d.at.slice(0, 10)))].sort().reverse();
  let streak = 0; for (let i = 0; i < days.length; i++) { const d = new Date(); d.setDate(d.getDate() - i); if (days[i] === d.toISOString().slice(0, 10)) streak++; else break; }
  const badges = [s.plan && "🗺️ Plan ready", s.people >= 3 && "👥 Circle of 3", s.kit.length === KIT.length && "🎒 Go-bag packed", best >= 80 && "🌊 Flood-drilled", bestQ >= 80 && "🫨 Quake-drilled", s.alerts && "🔔 Alerts on"].filter(Boolean);
  return { score, items, kit: s.kit, streak, badges, refresh };
}

const level = (n) => (n >= 80 ? ["Clear skies", "var(--ok)"] : n >= 50 ? ["Thinning fog", "var(--warn)"] : n >= 20 ? ["Foggy", "var(--info)"] : ["Karl the Fog is thick", "var(--mute)"]);

export function FogOMeter({ go }) {
  const r = useReadiness();
  const [open, setOpen] = useState(false);
  const [drill, setDrill] = useState(null);
  const [name, color] = level(r.score);
  const C = 2 * Math.PI * 52;
  const toggleKit = (i) => { const k = r.kit.includes(i) ? r.kit.filter((x) => x !== i) : [...r.kit, i]; write("karl-kit", k); r.refresh(); };
  return (
    <section className="card" style={{ margin: "16px 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: 18, alignItems: "center" }}>
      <button onClick={() => setOpen(!open)} aria-label="Readiness score" style={{ background: "none", border: 0, cursor: "pointer", padding: 0 }}>
        <svg width="132" height="132" viewBox="0 0 132 132">
          <circle cx="66" cy="66" r="52" stroke="var(--line)" strokeWidth="12" fill="none" />
          <circle cx="66" cy="66" r="52" stroke={color} strokeWidth="12" fill="none" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - r.score / 100)} transform="rotate(-90 66 66)" style={{ transition: "stroke-dashoffset .8s ease" }} />
          <text x="66" y="64" textAnchor="middle" fontSize="30" fontWeight="800" fill="currentColor">{r.score}</text>
          <text x="66" y="84" textAnchor="middle" fontSize="11" fill="currentColor" opacity=".7">READY</text>
        </svg>
      </button>
      <div>
        <h3 style={{ margin: 0 }}>Fog-o-meter · {name}</h3>
        <p className="muted" style={{ margin: "4px 0 8px" }}>Your household readiness. Every step you take in Karl clears the fog.{r.streak > 0 ? ` 🔥 ${r.streak}-day drill streak.` : ""}</p>
        <div className="row" style={{ gap: 6, marginBottom: 8 }}>{r.badges.map((b) => <span key={b} className="pill confirmed">{b}</span>)}</div>
        <div className="row">
          <button className="go" onClick={() => setDrill("flood")}>▶ Practice: flood at 3 PM</button>
          <button className="tab" onClick={() => setDrill("quake")}>🫨 Practice: quake</button>
          <button className="tab" onClick={() => setOpen(!open)}>{open ? "Hide steps" : "Raise my score"}</button>
        </div>
      </div>
      {open && (
        <div style={{ gridColumn: "1 / -1" }}>
          {r.items.map((i) => (
            <div key={i.k} className="row" style={{ alignItems: "center", justifyContent: "space-between", padding: "6px 0", borderTop: "1px solid var(--line)" }}>
              <span>{i.done ? "✅" : "⬜"} {i.label} <span className="muted">+{i.pts}</span></span>
              {!i.done && i.go && go && <button className="tab" onClick={() => go(...i.go)}>Do it →</button>}
              {i.toggle && <button className="tab" onClick={() => { write(i.toggle, !i.done); r.refresh(); }}>{i.done ? "Undo" : "I did it"}</button>}
            </div>
          ))}
          <h3 style={{ marginTop: 10 }}>Go-bag</h3>
          {KIT.map((k, idx) => <label key={k} style={{ display: "block", margin: "3px 0" }}><input type="checkbox" style={{ minWidth: 0, flex: "none" }} checked={r.kit.includes(idx)} onChange={() => toggleKit(idx)} /> {k}</label>)}
        </div>
      )}
      {drill && <Drill scenario={drill} onClose={() => { setDrill(null); r.refresh(); }} go={go} />}
    </section>
  );
}

// Drill mode: a guided 5-minute flood scenario that walks your real plan and scores you.
function Drill({ scenario = "flood", onClose, go }) {
  const plan = read("karl-plan", null)?.plan;
  const people = read("karl-people", []);
  const place = plan?.places?.[0];
  const STEPS = [
    { t: "3:00 PM", s: "📲 Flash Flood Warning for your block. Water is rising in the street.", q: "What's your first move?", o: [["Move people, meds and valuables upstairs or to higher ground", 1], ["Drive to move the car", 0], ["Wait to see if it gets worse", 0]], tip: "Get up and out of basements first. Cars can be replaced." },
    { t: "3:04 PM", s: "⚡ The power cuts out.", q: "How do you light the room?", o: [["Flashlight or headlamp", 1], ["Candles", 0]], tip: "Candles cause house fires during outages. Keep a flashlight in your go-bag." },
    { t: "3:07 PM", s: "👥 You're safe. Who do you check on?", q: people.length ? `Text ${people.map((p) => p.name).join(", ")} now?` : "You haven't added anyone to your circle.", o: people.length ? [["Yes, text them a check-in", 1], ["They'll be fine", 0]] : [["Add my people after this drill", 1], ["Skip", 0]], tip: "Older neighbors and people on oxygen or power-dependent devices need a check first." },
    { t: "3:15 PM", s: "🏃 You're told to leave.", q: "Where do you go?", o: place ? [[`${place.name}${place.address ? " (" + place.address + ")" : ""}`, 1], ["I'm not sure", 0]] : [["I'm not sure yet", 0], ["I'll look it up in Karl now", 0.5]], tip: place ? "Nice, that's from your Karl plan." : "Build your address plan so Karl knows your nearest shelter." },
    { t: "3:20 PM", s: "🌊 Six inches of water cover the road ahead.", q: "Walk or drive through it?", o: [["Neither. Turn around and find another route", 1], ["Drive slowly", 0], ["Walk, it's shallow", 0]], tip: "Six inches of moving water can knock you down; a foot can float a car. Turn around, don't drown." },
    { t: "3:30 PM", s: "📰 A post says 'Folsom St is underwater, avoid the Mission!'", q: "What do you do?", o: [["Check it in Karl's Rumor or real", 1], ["Repost it to warn others", 0]], tip: "Old flood videos recirculate in every storm. Check before you share." },
  ];
  const QUAKE = [
    { t: "7:42 AM", s: "🫨 The floor starts shaking hard.", q: "What do you do right now?", o: [["Drop, cover under a sturdy table, hold on", 1], ["Run outside", 0], ["Stand in a doorway", 0]], tip: "Drop, cover, hold on. Doorways aren't safer in modern homes, and running gets people hurt by falling glass." },
    { t: "7:43 AM", s: "The shaking stops. Glass is on the floor.", q: "First thing?", o: [["Put on shoes, check yourself and others for injuries", 1], ["Start cleaning up barefoot", 0]], tip: "Keep shoes and a flashlight by the bed. Cuts from glass are the most common quake injury." },
    { t: "7:45 AM", s: "You smell gas.", q: "What now?", o: [["Get everyone out, shut the gas at the meter only if you smell it, call PG&E from outside", 1], ["Flip on the lights to look", 0]], tip: "A spark from a switch can ignite gas. Only shut off gas if you smell or hear a leak; PG&E must turn it back on." },
    { t: "7:50 AM", s: "👥 Phones are jammed.", q: people.length ? `How do you reach ${people.map((p) => p.name).join(", ")}?` : "How do you reach family?", o: [["Text, don't call; texts get through when calls fail", 1], ["Keep calling until it connects", 0]], tip: "Texts use less network. Agree on an out-of-area contact everyone texts." },
    { t: "7:58 AM", s: "Aftershock!", q: "You're in the kitchen.", o: [["Drop, cover, hold on again", 1], ["Grab the falling dishes", 0]], tip: "Aftershocks can be as strong as the main quake. Same move every time." },
    { t: "8:10 AM", s: "📰 A post says 'a bigger quake will hit at noon, USGS says!'", q: "What do you do?", o: [["Check it in Karl's Rumor or real", 1], ["Share it so people get ready", 0]], tip: "Nobody can predict earthquake times. USGS only gives aftershock probabilities." },
  ];
  const STEPS_ = scenario === "quake" ? QUAKE : STEPS;
  // Quake drill also runs the Neighbors safety check-in as a device-only DRILL.
  useEffect(() => {
    if (scenario === "quake") try { window.dispatchEvent(new CustomEvent("kk-quake", { detail: { mag: 6.0, place: "DRILL · practice quake near San Francisco", url: "https://earthquake.usgs.gov/", drill: true } })); } catch {}
  }, [scenario]);
  const [i, setI] = useState(0);
  const [pts, setPts] = useState(0);
  const [pick, setPick] = useState(null);
  const done = i >= STEPS_.length;
  const score = Math.round((pts / STEPS_.length) * 100);
  useEffect(() => {
    if (done) { const d = read("karl-drills", []); write("karl-drills", [...d, { at: new Date().toISOString(), score, scenario }]); }
  }, [done]); // eslint-disable-line
  const st = STEPS_[i];
  return (
    <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,20,.75)", zIndex: 1000, display: "grid", placeItems: "center", padding: 16 }}>
      <div className="card" style={{ maxWidth: 560, width: "100%" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="pill warning">{scenario === "quake" ? "QUAKE" : "FLOOD"} DRILL · practice only</span>
          <button className="tab" onClick={onClose}>✕</button>
        </div>
        {!done ? (
          <>
            <div className="muted" style={{ marginTop: 10 }}>{st.t} · step {i + 1} of {STEPS_.length}</div>
            <div style={{ height: 4, background: "var(--line)", borderRadius: 4, margin: "6px 0 12px" }}><div style={{ width: `${(i / STEPS_.length) * 100}%`, height: 4, background: "var(--accent)", borderRadius: 4, transition: "width .4s" }} /></div>
            <h2 style={{ margin: "0 0 6px" }}>{st.s}</h2>
            <p><b>{st.q}</b></p>
            {st.o.map(([label, v], k) => (
              <button key={k} className="tab" disabled={pick !== null}
                style={{ display: "block", width: "100%", textAlign: "left", margin: "6px 0", borderColor: pick === k ? (v >= 1 ? "var(--ok)" : "var(--bad)") : undefined }}
                onClick={() => { setPick(k); setPts(pts + v); }}>{label}</button>
            ))}
            {pick !== null && (
              <>
                <p style={{ marginTop: 10 }}>{st.o[pick][1] >= 1 ? "✅ " : "💡 "}{st.tip}</p>
                <button className="go" onClick={() => { setPick(null); setI(i + 1); }}>Next →</button>
              </>
            )}
          </>
        ) : (
          <>
            <h2>Drill complete: {score}%</h2>
            <p>{score >= 80 ? `Your household is ready for a ${scenario}. Your Fog-o-meter went up.` : "Good practice. Fix the gaps below and run it again tomorrow to build your streak."}</p>
            {!place && <p>🗺️ No shelter in your plan yet. <button className="tab" onClick={() => { onClose(); go && go("before", "prepare"); }}>Build my plan</button></p>}
            {!people.length && <p>👥 No one in your circle. <button className="tab" onClick={() => { onClose(); go && go("during", "people"); }}>Add my people</button></p>}
            <button className="go" onClick={onClose}>Done</button>
          </>
        )}
      </div>
    </div>
  );
}
