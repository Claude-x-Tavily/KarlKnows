"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { Capped, Steps, sentences, useTask } from "@/components/Steps";
import { ReadAloud } from "@/components/ReadAloud";
import { Via } from "@/components/Tavily";
import { ErrorNote, Field, PhoneText, Src } from "@/components/ui";
import { VOICE } from "@/lib/speech";

const VERDICT = {
  English: { confirmed: "Confirmed", false: "False", outdated: "Outdated", unverified: "Unverified", "partly-true": "Partly true" },
  "Español": { confirmed: "Confirmado", false: "Falso", outdated: "Desactualizado", unverified: "Sin verificar", "partly-true": "En parte cierto" },
  "中文": { confirmed: "已证实", false: "不实", outdated: "已过时", unverified: "未经证实", "partly-true": "部分属实" },
  Tagalog: { confirmed: "Kumpirmado", false: "Hindi totoo", outdated: "Luma na", unverified: "Hindi pa beripikado", "partly-true": "Bahagyang totoo" },
  "Tiếng Việt": { confirmed: "Đã xác nhận", false: "Sai", outdated: "Đã lỗi thời", unverified: "Chưa kiểm chứng", "partly-true": "Đúng một phần" },
  "Русский": { confirmed: "Подтверждено", false: "Неправда", outdated: "Устарело", unverified: "Не подтверждено", "partly-true": "Частично правда" },
};
const word = (lang, v) => VERDICT[lang]?.[v] || v;

export function Rumor({ lang }) {
  const [claim, setClaim] = useState("");
  const [asked, setAsked] = useState(lang);
  const { busy, data: r, cancelled, run, cancel } = useTask();
  const [recent, setRecent] = useState([]);
  const load = useCallback(() => api("/api/recent").then((j) => setRecent(j.rumors || [])), []);
  useEffect(() => { load(); }, [load]);

  async function go(e) {
    e?.preventDefault();
    const q = claim.trim();
    if (!q || busy) return;
    setAsked(lang);
    if (await run("/api/rumor", { claim: q, lang })) load();
  }
  const explanation = sentences(r?.explanation);
  const unique = recent.filter((x, i, a) => x.claim && a.findIndex((y) => y.claim?.trim().toLowerCase() === x.claim.trim().toLowerCase()) === i);

  return (
    <div className="prep stack">
      <form className="ask" onSubmit={go}>
        <Field label="What did you hear?" hint="For example: BART is shut down after the quake.">
          <input value={claim} onChange={(e) => setClaim(e.target.value)} aria-describedby="rumor-shared" />
        </Field>
        <button className="btn primary" disabled={busy || !claim.trim()}>Rumor or real?</button>
        <p className="muted small" id="rumor-shared">What you type can be shown to other people under “What SF is asking”. Leave out names, addresses and phone numbers.</p>
      </form>
      {busy && <Steps label="Karl is checking official sources, news and social posts" about="about 30 seconds" onCancel={cancel} />}
      {cancelled && <p role="status">Cancelled. No answer was shown.</p>}
      {r?.error && <ErrorNote onRetry={go}>{r.error}</ErrorNote>}
      {r && !r.error && (
        <div className="card answer" lang={VOICE[asked]}>
          <div role="status"><span className={"pill verdict " + r.verdict}>{word(asked, r.verdict)}</span></div>
          <ReadAloud lang={asked} parts={[word(asked, r.verdict), r.whatToDo, r.explanation]} />
          {r.whatToDo && <p><b lang="en">What to do:</b> <PhoneText>{r.whatToDo}</PhoneText></p>}
          {explanation.length > 0 && <p><PhoneText>{explanation.slice(0, 2).join(" ")}</PhoneText></p>}
          {explanation.length > 2 && <details><summary lang="en">More detail</summary><p>{explanation.slice(2).join(" ")}</p></details>}
          {(r.officialSays || r.crowdSays) && (
            <div className="grid">
              <section>
                <h3 lang="en">Officials say</h3>
                <p>{r.officialSays}</p>
                <Capped className="plain" max={3} items={r.officialLinks || []} render={(l) => <Src url={l.url} />} />
              </section>
              <section>
                <h3 lang="en">People online say</h3>
                <p>{r.crowdSays}</p>
                <p className="muted" lang="en">{r.crowdAgrees === false ? "This contradicts the official record." : r.crowdAgrees ? "This matches the official record." : "Social posts are unverified."}</p>
                <Capped className="plain" max={3} items={r.crowdLinks || []} render={(l) => <Src url={l.url} />} />
              </section>
            </div>
          )}
          <Capped className="plain" items={r.evidence || r.sources || []} render={(e) => (
            <>{e.official && <span className="pill confirmed" lang="en">Official</span>} “{e.quote || e.title}” <Src url={e.url} /></>
          )} />
          <div lang="en"><Via t={r.tavily} /></div>
        </div>
      )}
      {unique.length > 0 && (
        <section>
          <h3>What SF is asking</h3>
          <Capped className="plain" items={unique} render={(x) => <><span className={"pill " + x.verdict}>{word(lang, x.verdict)}</span> {x.claim}</>} />
        </section>
      )}
    </div>
  );
}
