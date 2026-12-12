"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { langCode } from "@/lib/speech";
import { ReadAloud } from "@/components/ReadAloud";
import { Empty, ErrorNote, Field, Loading, PhoneText, Src, count } from "@/components/ui";

export function Aftermath({ lang }) {
  const [s, setS] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  async function go(e) {
    e?.preventDefault();
    if (!s.trim() || busy) return;
    setBusy(true); setR(null);
    const res = await api("/api/aftermath", { situation: s, lang });
    setR({ ...res, _lang: lang }); setBusy(false);
  }
  const programs = r?.programs || [];
  const steps = (r?.firstThreeSteps || []).slice(0, 5);
  const code = langCode(r?._lang);
  const program = (p, i) => (
    <li key={i}>
      <b>{p.name}</b>
      <div><PhoneText>{p.howToApply}</PhoneText></div>
      {p.whoQualifies && <div className="muted">Who qualifies: {p.whoQualifies}</div>}
      <Src url={p.source} />
    </li>
  );
  return (
    <div className="act stack">
      <form className="stack" onSubmit={go}>
        <Field label="What happened to you?" hint="For example: I rent in the Sunset, the apartment was damaged and I lost work.">
          <textarea rows={3} value={s} onChange={(e) => setS(e.target.value)} />
        </Field>
        <button type="submit" className="go" disabled={busy || !s.trim()}>{busy ? "Finding help…" : "Get help"}</button>
        <p className="field-h">What you type is sent to Karl and to AI and web search services. Leave out names and account numbers.</p>
      </form>
      <p className="sr" role="status">{busy ? "Finding help." : r && !r.error ? `Ready: ${count(programs.length, "program")} found.` : ""}</p>
      {busy && <><p className="field-h">Reading aid programs. This can take up to a minute.</p><Loading label="Finding help" lines={3} /></>}
      {r?.error && <ErrorNote onRetry={go}>{r.error}</ErrorNote>}
      {r && !r.error && (
        <>
          {(steps.length > 0 || r.summary) && (
            <div className="card">
              <h3>Do these first</h3>
              <ReadAloud lang={r._lang} parts={[...steps, r.summary, ...programs.flatMap((p) => [p.name, p.howToApply, p.whoQualifies])]} />
              <div lang={code}>
                <ol>{steps.map((x, i) => <li key={i}><PhoneText>{x}</PhoneText></li>)}</ol>
                {r.summary && <p><PhoneText>{r.summary}</PhoneText></p>}
              </div>
            </div>
          )}
          {programs.length > 0 && (
            <div className="card">
              <h3>Programs you may qualify for</h3>
              <ul className="act-rows" lang={code}>{programs.slice(0, 5).map(program)}</ul>
              {programs.length > 5 && (
                <details className="act-more">
                  <summary>Show {count(programs.length - 5, "more program")}</summary>
                  <ul className="act-rows" lang={code}>{programs.slice(5).map(program)}</ul>
                </details>
              )}
            </div>
          )}
          {(r.sources || []).length > 0 && (
            <div>
              <h3>Sources</h3>
              <ul className="act-rows">{r.sources.slice(0, 5).map((p, i) => <li key={i}><Src url={p.url} label={p.title} /></li>)}</ul>
            </div>
          )}
          {!steps.length && !programs.length && !r.summary && (
            <Empty action={<a className="btn" href="tel:211">Call 211</a>}>Karl found no matching programs. Describe your situation in more detail, or call 211 for help.</Empty>
          )}
        </>
      )}
    </div>
  );
}
