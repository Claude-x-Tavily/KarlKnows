"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount, AccountPanel } from "@/components/Account";
import { usePeople } from "@/components/People";
import { ReadAloud } from "@/components/ReadAloud";
import { ErrorNote, Icon, Loading, PhoneText, count } from "@/components/ui";
import { NET_ERROR, inDemo } from "@/lib/client";
import { VOICE, canSpeak, langCode, speak, stopSpeaking } from "@/lib/speech";

const STEP_LABEL = {
  karl_memory: "Earlier questions and local history", quakes_and_tides: "Earthquakes and tides", tavily_search: "Web search",
  tavily_extract: "Reading web pages", tavily_research: "Longer research", sf_live_alerts: "Live city alerts", flood_outlook: "Flood outlook",
  power_outages: "Power outages", home_risk_briefing: "Risks near home", check_rumor: "Checking a rumor", check_on_person: "Checking on someone", aftermath_help: "Finding aid",
};
const SUGGEST_ALERT = ["A flash flood warning just came in. What do I do right now?", "Is Mom safe? What should I tell her?"];
const SUGGEST = [
  "Is there anything I should worry about at home today?",
  "The power just went out. What now?",
  "Is my mom okay right now?",
  "A storm is coming this weekend. What should I do?",
  "Was that an earthquake just now?",
  "I heard BART is shut down. Is that true?",
];
const FAILED = "Karl couldn't finish that just now. Please try again in a moment.";

function deviceId() {
  try { let id = localStorage.getItem("karl-device-id"); if (!id) { id = "dev-" + Math.random().toString(36).slice(2, 10); localStorage.setItem("karl-device-id", id); } return id; } catch { return ""; }
}

// Tiny markdown: **bold**, [links](url), bullets, numbered lists, line breaks. Phone numbers become call links.
function inline(s, key) {
  const parts = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:[^)\s]+)\)/g;
  let last = 0, m, i = 0;
  const text = (t) => parts.push(<PhoneText key={key + "t" + i++}>{t}</PhoneText>);
  while ((m = re.exec(s))) {
    if (m.index > last) text(s.slice(last, m.index));
    if (m[1]) parts.push(<b key={key + "b" + i++}>{m[1]}</b>);
    else parts.push(<a key={key + "a" + i++} href={m[3]} target="_blank" rel="noreferrer">{m[2]}</a>);
    last = re.lastIndex;
  }
  text(s.slice(last));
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
      else if (line.trim()) out.push(<p key={idx}>{inline(line, idx)}</p>);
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
  const bits = [p.neighborhood || p.address, p.needs].filter(Boolean);
  return (
    <div className="cluster ask-profile">
      {bits.length > 0 && <span className="field-h">For <b>{p.name || "you"}</b> · {bits.join(" · ")}</span>}
      <button type="button" className="linkish" onClick={() => setOpen(true)}>{bits.length ? "Edit profile" : "Set up profile for personal answers"}</button>
      {open && <AccountPanel onClose={() => setOpen(false)} />}
    </div>
  );
}

// What Karl looked at for one answer.
function Checks({ t, live }) {
  if (!t.steps.length && !t.thoughts.length) return null;
  const running = t.steps.filter((s) => s.state === "run").length;
  return (
    <details className="act-more" open={live}>
      <summary>{running ? `Checking ${count(running, "live source")}…` : `How Karl checked this (${count(t.steps.length, "source")})`}</summary>
      {t.thoughts.map((th, i) => <p key={"t" + i} className="field-h" lang={langCode(t.lang)}>{th}</p>)}
      <ul className="ask-checks">
        {t.steps.map((s) => (
          <li key={s.id}>
            {s.state !== "run" && <Icon name={s.state === "ok" ? "check" : "alert"} size={16} />} <b>{STEP_LABEL[s.tool] || "Another check"}</b>
            <span className="muted">{s.state === "run" ? ": checking…" : s.state === "ok" ? (s.summary ? ": " + s.summary : "") : ": couldn't check"}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function AskKarl({ setPoints, alerts, lang = "English" }) {
  const a = useAccount();
  const [people] = usePeople();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState([]); // {q, lang, thoughts:[], steps:[], answer, error}
  const [listening, setListening] = useState(false);
  const [talk, setTalk] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const [canTalk, setCanTalk] = useState(false);
  const recRef = useRef(null);
  useEffect(() => {
    setCanListen(!!(window.SpeechRecognition || window.webkitSpeechRecognition));
    setCanTalk(canSpeak());
    try { setTalk(localStorage.getItem("karl-talk") === "1"); } catch {}
    window.speechSynthesis?.getVoices();
  }, []);
  function toggleTalk() { const n = !talk; setTalk(n); try { localStorage.setItem("karl-talk", n ? "1" : "0"); } catch {} if (!n) stopSpeaking(); }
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
    recRef.current = r; setListening(true); stopSpeaking(); r.start();
  }

  async function ask(question, voice) {
    const text = (question || q).trim();
    if (!text || busy) return;
    setQ(""); setBusy(true);
    const history = turns.filter((t) => t.answer && !t.error).flatMap((t) => [{ role: "user", content: t.q }, { role: "assistant", content: t.answer }]);
    const cur = { q: text, lang, thoughts: [], steps: [], answer: "", buf: "" };
    setTurns((ts) => [...ts, cur]);
    const upd = () => setTurns((ts) => [...ts.slice(0, -1), { ...cur, steps: [...cur.steps], thoughts: [...cur.thoughts] }]);
    const pts = [];
    // Give up if nothing arrives for a minute.
    const stop = new AbortController();
    let timer;
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), 60000); };
    try {
      wait();
      const res = await fetch("/api/ask", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: stop.signal,
        // The "Karl answers in" control decides the language, not the one stored in the profile.
        body: JSON.stringify({ question: text, history, profile: { ...(a?.profile || {}), language: lang }, people: people.map(({ name, address, needs }) => ({ name, address, needs })), simulatedAlert: alerts?.demo ? { headline: alerts.headline, alerts: alerts.alerts } : null, owner: a?.demo ? "demo" : a?.user?.id || deviceId(), demo: inDemo() }),
      });
      if (!res.ok || !res.body) throw new Error("request failed");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        wait();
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
            if (s) Object.assign(s, { state: ev.ok ? "ok" : "err", summary: ev.summary });
            if (ev.data?.home) pts.push({ ...ev.data.home, name: "Home", type: "home" });
            (ev.data?.places || []).forEach((pl) => pl.geo && pts.push({ ...pl.geo, name: pl.name, type: pl.type }));
          } else if (ev.t === "error") cur.error = FAILED;
          cur.answer = cur.buf;
          upd();
        }
      }
      if (!cur.error && !cur.answer) { cur.error = FAILED; upd(); }
      if (pts.length && setPoints) setPoints(pts);
      if ((voice || talk) && cur.answer && !cur.error) speak(cur.answer, lang);
    } catch (e) {
      cur.error = stop.signal.aborted || e instanceof TypeError ? NET_ERROR : FAILED;
      upd();
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  const endRef = useRef(null);
  useEffect(() => { if (turns.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [turns]);
  const suggestions = (alerts?.demo ? SUGGEST_ALERT : SUGGEST).filter((x) => !turns.some((t) => t.q === x)).slice(0, 3);
  const lastTurn = turns[turns.length - 1];

  return (
    <div className="act">
      <div className="card stack" id="ask-karl">
        <div>
          <h3>Ask Karl</h3>
          <ProfileChip />
        </div>
        <p className="sr" role="status">{busy ? "Karl is checking." : lastTurn?.answer && !lastTurn.error ? "Karl's answer is ready." : ""}</p>
        {turns.length > 0 && (
          <div className="ask-log" role="region" aria-label="Conversation with Karl" tabIndex={0}>
            {turns.map((t, k) => {
              const live = busy && k === turns.length - 1;
              return (
                <div key={k} className="ask-turn">
                  <p className="ask-q"><span className="sr">You asked: </span>{t.q}</p>
                  <div className="ask-a">
                    <Checks t={t} live={live} />
                    {t.error && <ErrorNote onRetry={k === turns.length - 1 && !busy ? () => ask(t.q) : undefined}>{t.error}</ErrorNote>}
                    {t.answer ? <div lang={langCode(t.lang)}><Md text={t.answer} /></div> : !t.error && <Loading label="Karl is writing" lines={2} />}
                    {t.answer && !t.error && !live && <ReadAloud parts={[t.answer]} lang={t.lang} />}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <label className="field-l" htmlFor="ask-q">Your question</label>
          <div className="ask-row">
            <div className="ask-box">
              <input id="ask-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={listening ? "Listening…" : ""} autoComplete="off" />
              {canListen && (
                <button type="button" id="ask-mic" className="btn quiet icon-only ask-mic" onClick={listen} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Talk to Karl"}>
                  <Icon name={listening ? "stop" : "mic"} />
                </button>
              )}
            </div>
            <button type="submit" className="go" disabled={busy || !q.trim()}>Send</button>
          </div>
        </form>
        {canTalk && <label className="check"><input type="checkbox" checked={talk} onChange={toggleTalk} /><span>Read answers aloud</span></label>}
        {!busy && suggestions.length > 0 && (
          <div className="cluster">
            {suggestions.map((x) => <button key={x} type="button" className="btn ask-suggest" onClick={() => ask(x)}>{x}</button>)}
          </div>
        )}
        <p className="field-h">Sends your question, profile and saved people (names, addresses, needs) to Karl and to AI and web search services. Karl saves questions and may mention them to neighbors, so leave out private details.</p>
      </div>
    </div>
  );
}
