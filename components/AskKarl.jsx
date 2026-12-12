"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount, AccountPanel } from "@/components/Account";
import { usePeople } from "@/components/People";

const ICON = {
  karl_memory: "🧠", quakes_and_tides: "🫨",
  tavily_search: "🔎", tavily_extract: "📄", tavily_research: "🧠", sf_live_alerts: "🚨", flood_outlook: "🌊",
  power_outages: "⚡", home_risk_briefing: "🧭", check_rumor: "🕵️", check_on_person: "💛", aftermath_help: "🤝",
};
const SUGGEST_ALERT = ["A flash flood warning just came in. What do I do right now?", "Is Mom safe? What should I tell her?"];
const SUGGEST = [
  "Is there anything I should worry about at home today?",
  "A storm is coming this weekend. What should I do?",
  "Is my mom okay right now?",
  "Was that an earthquake just now?",
  "I heard BART is shut down. Is that true?",
  "The power just went out. What now?",
];

// Voice: speech-to-text in, text-to-speech out, in the profile's language.
const VOICE = { English: "en-US", "Español": "es-US", "中文": "zh-CN", Tagalog: "fil-PH", "Tiếng Việt": "vi-VN", "Русский": "ru-RU" };
const plain = (md) => md.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*#_`>]/g, "").replace(/^\s*\d+[.)]\s+/gm, "").replace(/^\s*[-•]\s+/gm, "").replace(/\bSources?:.*$/gims, "");
function speak(text, lang) {
  try {
    const synth = window.speechSynthesis; if (!synth) return;
    synth.cancel();
    const code = VOICE[lang] || "en-US";
    const u = new SpeechSynthesisUtterance(plain(text).slice(0, 1800));
    u.lang = code; u.rate = 1.02;
    const v = synth.getVoices().find((x) => x.lang?.toLowerCase().startsWith(code.slice(0, 2).toLowerCase()));
    if (v) u.voice = v;
    synth.speak(u);
  } catch {}
}
function deviceId() {
  try { let id = localStorage.getItem("karl-device-id"); if (!id) { id = "dev-" + Math.random().toString(36).slice(2, 10); localStorage.setItem("karl-device-id", id); } return id; } catch { return ""; }
}

// Tiny markdown: **bold**, [links](url), bullets, numbered lists, line breaks.
function inline(s, key) {
  const parts = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:[^)\s]+)\)/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) parts.push(s.slice(last, m.index));
    if (m[1]) parts.push(<b key={key + "b" + i++}>{m[1]}</b>);
    else parts.push(<a key={key + "a" + i++} href={m[3]} target="_blank" rel="noreferrer">{m[2]}</a>);
    last = re.lastIndex;
  }
  parts.push(s.slice(last));
  return parts;
}
function Md({ text }) {
  const out = [];
  let list = null;
  const flush = () => { if (list) { out.push(list.ordered ? <ol key={out.length}>{list.items}</ol> : <ul key={out.length}>{list.items}</ul>); list = null; } };
  text.split("\n").forEach((raw, idx) => {
    const line = raw.trimEnd();
    const b = line.match(/^\s*[-*•]\s+(.*)/), n = line.match(/^\s*\d+[.)]\s+(.*)/), h = line.match(/^#{1,4}\s+(.*)/);
    if (b || n) {
      const ordered = !!n;
      if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; }
      list.items.push(<li key={idx}>{inline((b || n)[1], idx)}</li>);
    } else {
      flush();
      if (h) out.push(<p key={idx}><b>{inline(h[1], idx)}</b></p>);
      else if (line.trim()) out.push(<p key={idx} style={{ margin: "6px 0" }}>{inline(line, idx)}</p>);
    }
  });
  flush();
  return <div>{out}</div>;
}

export function ProfileChip() {
  const a = useAccount();
  const [open, setOpen] = useState(false);
  if (!a) return null;
  const p = a.profile;
  const bits = [p.neighborhood || p.address, p.needs, p.language !== "English" && p.language].filter(Boolean);
  return (
    <div className="row" style={{ alignItems: "center", margin: "4px 0 10px", fontSize: 13 }}>
      {bits.length ? (
        <span className="muted">✨ Personalized for <b style={{ color: "var(--text)" }}>{p.name || "you"}</b> · {bits.join(" · ")}</span>
      ) : (
        <span className="muted">Tell Karl where you live and what you need, and every answer gets personal.</span>
      )}
      <button className="tab" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => setOpen(true)}>{bits.length ? "Edit" : "Set up profile"}</button>
      {open && <AccountPanel onClose={() => setOpen(false)} />}
    </div>
  );
}

export function AskKarl({ setPoints, alerts }) {
  const a = useAccount();
  const [people] = usePeople();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState([]); // {q, thoughts:[], steps:[], answer, error}
  const [listening, setListening] = useState(false);
  const [talk, setTalk] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const recRef = useRef(null);
  const lang = a?.profile?.language || "English";
  useEffect(() => {
    setCanListen(!!(window.SpeechRecognition || window.webkitSpeechRecognition));
    try { setTalk(localStorage.getItem("karl-talk") === "1"); } catch {}
    window.speechSynthesis?.getVoices();
  }, []);
  function toggleTalk() { const n = !talk; setTalk(n); try { localStorage.setItem("karl-talk", n ? "1" : "0"); } catch {} if (!n) window.speechSynthesis?.cancel(); }
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    if (listening) { recRef.current?.stop(); return; }
    const r = new SR();
    r.lang = VOICE[lang] || "en-US"; r.interimResults = true; r.maxAlternatives = 1;
    let final = "";
    r.onresult = (e) => { let t = ""; for (const res of e.results) t += res[0].transcript; setQ(t); if (e.results[e.results.length - 1].isFinal) final = t; };
    r.onend = () => { setListening(false); if (final.trim()) { if (!talk) { setTalk(true); try { localStorage.setItem("karl-talk", "1"); } catch {} } ask(final, true); } };
    r.onerror = () => setListening(false);
    recRef.current = r; setListening(true); window.speechSynthesis?.cancel(); r.start();
  }

  async function ask(question, voice) {
    const text = (question || q).trim();
    if (!text || busy) return;
    setQ(""); setBusy(true);
    const history = turns.filter((t) => t.answer).flatMap((t) => [{ role: "user", content: t.q }, { role: "assistant", content: t.answer }]);
    const cur = { q: text, thoughts: [], steps: [], answer: "", buf: "" };
    setTurns((ts) => [...ts, cur]);
    const upd = () => setTurns((ts) => [...ts.slice(0, -1), { ...cur, steps: [...cur.steps], thoughts: [...cur.thoughts] }]);
    const pts = [];
    try {
      const res = await fetch("/api/ask", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text, history, profile: a?.profile || {}, people: people.map(({ name, address, needs }) => ({ name, address, needs })), simulatedAlert: alerts?.demo ? { headline: alerts.headline, alerts: alerts.alerts } : null, owner: a?.demo ? "demo" : a?.user?.id || deviceId() }),
      });
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.t === "text") cur.buf += ev.d;
          else if (ev.t === "round") { if (cur.buf.trim()) cur.thoughts.push(cur.buf.trim()); cur.buf = ""; }
          else if (ev.t === "step") cur.steps.push({ ...ev, state: "run" });
          else if (ev.t === "step_done") {
            const s = cur.steps.find((x) => x.id === ev.id);
            if (s) Object.assign(s, { state: ev.ok ? "ok" : "err", ms: ev.ms, summary: ev.summary });
            if (ev.data?.home) pts.push({ ...ev.data.home, name: "Home", type: "home" });
            (ev.data?.places || []).forEach((pl) => pl.geo && pts.push({ ...pl.geo, name: pl.name, type: pl.type }));
          } else if (ev.t === "error") cur.error = ev.error;
          cur.answer = cur.buf;
          upd();
        }
      }
      if (pts.length && setPoints) setPoints(pts);
      if ((voice || talk) && cur.answer && !cur.error) speak(cur.answer, lang);
    } catch (e) { cur.error = String(e.message || e); upd(); }
    setBusy(false);
  }

  const endRef = useRef(null);
  useEffect(() => { if (turns.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [turns]);
  const Steps = ({ t, live }) => {
    if (!t.steps.length && !t.thoughts.length) return null;
    const running = t.steps.filter((s) => s.state === "run").length;
    return (
      <details open={live} style={{ fontSize: 13, margin: "0 0 6px" }}>
        <summary className="muted" style={{ cursor: "pointer" }}>
          {running ? <span className="spin">⚙️ Checking {running} live source{running === 1 ? "" : "s"}…</span> : <>⚙️ {t.steps.length} live check{t.steps.length === 1 ? "" : "s"} · {(Math.max(0, ...t.steps.map((s) => s.ms || 0)) / 1000).toFixed(1)}s · Claude + Tavily</>}
        </summary>
        {t.thoughts.map((th, i) => <div key={"t" + i} className="muted" style={{ fontStyle: "italic", margin: "4px 0" }}>💭 {th}</div>)}
        {t.steps.map((s) => (
          <div key={s.id} style={{ padding: "3px 0" }}>
            {s.state === "run" ? "⏳" : s.state === "ok" ? "✅" : "⚠️"} {ICON[s.tool] || "🔧"} <b>{s.label}</b>
            {s.ms != null && <span className="src"> · {(s.ms / 1000).toFixed(1)}s</span>}
            {s.summary && <span className="src"> → {s.summary}</span>}
          </div>
        ))}
      </details>
    );
  };
  const bubble = { padding: "10px 14px", borderRadius: 18, maxWidth: "88%", lineHeight: 1.45 };
  return (
    <div>
      <div className="card" id="ask-karl" style={{ borderColor: "var(--accent)" }}>
        <style>{`@keyframes kkdot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}.kkdots i{display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;margin:0 2px;animation:kkdot 1s infinite}.kkdots i:nth-child(2){animation-delay:.15s}.kkdots i:nth-child(3){animation-delay:.3s}.kkcur::after{content:"▍";animation:p 1s infinite;margin-left:2px}`}</style>
        <h3>🧠 Ask Karl <span className="muted" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>· your sidekick checks live sources and answers for your family</span></h3>
        <ProfileChip />
        {turns.length > 0 && (
          <div style={{ maxHeight: 520, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, margin: "6px 0 12px", padding: "4px 2px" }}>
            {turns.map((t, k) => {
              const live = busy && k === turns.length - 1;
              return (
                <div key={k} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ ...bubble, alignSelf: "flex-end", background: "var(--accent)", color: "#fff", borderBottomRightRadius: 6 }}>{t.q}</div>
                  <div style={{ ...bubble, alignSelf: "flex-start", background: "var(--fog, rgba(127,127,127,.12))", border: "1px solid var(--line)", borderBottomLeftRadius: 6, width: "88%" }}>
                    <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Karl {t.answer && !t.error && !live && <button className="linkish" style={{ float: "right", background: "none", border: 0, cursor: "pointer", fontSize: 12 }} onClick={() => speak(t.answer, lang)}>🔊 Read aloud</button>}</div>
                    <Steps t={t} live={live} />
                    {t.error && <p>⚠️ {t.error}</p>}
                    {t.answer ? <div className={live ? "kkcur" : ""}><Md text={t.answer} /></div> : !t.error && <span className="kkdots muted" aria-label="Karl is typing"><i /><i /><i /></span>}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        )}
        <div className="row">
          {canListen && <button id="ask-mic" className="tab" onClick={listen} title="Talk to Karl" aria-label="Talk to Karl" style={listening ? { background: "var(--bad)", color: "#fff", borderColor: "var(--bad)", animation: "p 1.2s infinite" } : {}}>{listening ? "● Listening…" : "🎙️"}</button>}
          <input placeholder={listening ? "Listening… ask Karl out loud" : turns.length ? "Reply to Karl…" : "Ask anything, or tap 🎙️ and just talk"} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ask()} />
          <button className="tab" onClick={toggleTalk} title={talk ? "Karl reads answers aloud" : "Karl stays quiet"} aria-label="Toggle spoken answers">{talk ? "🔊" : "🔈"}</button>
          <button className="go" disabled={busy || !q.trim()} onClick={() => ask()}>{busy ? "…" : "Send"}</button>
        </div>
        {!busy && (
          <div className="row" style={{ marginTop: 10 }}>
            {(alerts?.demo ? SUGGEST_ALERT : SUGGEST).filter((x) => !turns.some((t) => t.q === x)).slice(0, turns.length ? 3 : 6).map((x) => <button key={x} className="tab" style={{ fontWeight: 400, fontSize: 13 }} onClick={() => ask(x)}>{x}</button>)}
          </div>
        )}
      </div>
    </div>
  );
}
