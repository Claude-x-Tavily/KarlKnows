"use client";
import { useState } from "react";
import { useAccount, AccountPanel } from "@/components/Account";
import { usePeople } from "@/components/People";

const ICON = {
  tavily_search: "🔎", tavily_extract: "📄", tavily_research: "🧠", sf_live_alerts: "🚨", flood_outlook: "🌊",
  power_outages: "⚡", home_risk_briefing: "🧭", check_rumor: "🕵️", check_on_person: "💛", aftermath_help: "🤝",
};
const SUGGEST_ALERT = ["A flash flood warning just came in. What do I do right now?", "Is Mom safe? What should I tell her?"];
const SUGGEST = [
  "Is there anything I should worry about at home today?",
  "A storm is coming this weekend. What should I do?",
  "Is my mom okay right now?",
  "I heard BART is shut down. Is that true?",
  "The power just went out. What now?",
];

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

  async function ask(question) {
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
        body: JSON.stringify({ question: text, history, profile: a?.profile || {}, people: people.map(({ name, address, needs }) => ({ name, address, needs })), simulatedAlert: alerts?.demo ? { headline: alerts.headline, alerts: alerts.alerts } : null }),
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
    } catch (e) { cur.error = String(e.message || e); upd(); }
    setBusy(false);
  }

  return (
    <div>
      <div className="card" style={{ borderColor: "var(--accent)" }}>
        <h3>🧠 Ask Karl <span className="muted" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>· an agent that plans, checks live sources, and answers for you</span></h3>
        <ProfileChip />
        <div className="row">
          <input placeholder="Ask anything: 'Should I worry about flooding at home this weekend?'" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ask()} />
          <button className="go" disabled={busy || !q.trim()} onClick={() => ask()}>{busy ? "Karl is working…" : "Ask Karl"}</button>
        </div>
        {turns.length === 0 && (
          <div className="row" style={{ marginTop: 10 }}>
            {(alerts?.demo ? SUGGEST_ALERT : SUGGEST).map((s) => <button key={s} className="tab" style={{ fontWeight: 400, fontSize: 13 }} onClick={() => ask(s)}>{s}</button>)}
          </div>
        )}
      </div>

      {turns.map((t, k) => (
        <div key={k} className="grid" style={{ marginTop: 14, gridTemplateColumns: "minmax(0,1fr) minmax(0,1.6fr)" }}>
          <div className="card">
            <h3>Karl's steps</h3>
            <p style={{ margin: "0 0 8px" }}>❓ <b>{t.q}</b></p>
            {t.thoughts.map((th, i) => <div key={"t" + i} className="muted" style={{ fontStyle: "italic", margin: "6px 0" }}>💭 {th}</div>)}
            {t.steps.map((s) => (
              <div key={s.id} style={{ padding: "6px 0", borderTop: "1px solid var(--line)" }}>
                <div>
                  {s.state === "run" ? <span className="spin">⏳</span> : s.state === "ok" ? "✅" : "⚠️"} {ICON[s.tool] || "🔧"} <b>{s.label}</b>
                  {s.ms != null && <span className="src"> · {(s.ms / 1000).toFixed(1)}s</span>}
                </div>
                {s.input && Object.keys(s.input).length > 0 && <div className="src" style={{ wordBreak: "break-word" }}>{Object.values(s.input).map((v) => (Array.isArray(v) ? v.join(", ") : String(v))).join(" · ")}</div>}
                {s.summary && <div className="src">→ {s.summary}</div>}
              </div>
            ))}
            {busy && k === turns.length - 1 && !t.answer && t.steps.length === 0 && <p className="spin">Planning…</p>}
            {!busy || k < turns.length - 1 ? <div className="src" style={{ marginTop: 6 }}>{t.steps.length} tool call{t.steps.length === 1 ? "" : "s"} · Claude + Tavily</div> : null}
          </div>
          <div className="card">
            <h3>Karl's answer</h3>
            {t.error && <p>⚠️ {t.error}</p>}
            {t.answer ? <Md text={t.answer} /> : !t.error && <p className="spin">{t.steps.some((s) => s.state === "run") ? "Gathering live facts…" : "Thinking…"}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}
