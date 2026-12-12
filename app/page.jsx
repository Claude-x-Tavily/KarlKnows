"use client";
import ForecastCard from "@/components/ForecastCard";
import HowKarlWorks from "@/components/HowKarlWorks";
import { api } from "@/lib/client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Logo from "@/components/Logo";
import Onboarding from "@/components/Onboarding";
import Landing from "@/components/Landing";
import { useLiveLayers } from "@/lib/useLiveLayers";
import dynamic from "next/dynamic";
import { CAMS } from "@/lib/cams";
import { Flood, Power, CheckOn, OfflinePlan, saveOffline, Steps } from "@/components/Features";
import { People, TapForHelp } from "@/components/People";
import { AlertControls, AlertWatcher } from "@/components/DemoAlert";
import AddressInput from "@/components/AddressInput";
import { FogOMeter } from "@/components/Readiness";
import { RightNow } from "@/components/RightNow";
import { ReadAloud } from "@/components/ReadAloud";
import { stopSpeaking } from "@/lib/speech";
import { AccountProvider, AccountButton, AccountPanel, useAccount, enterDemo } from "@/components/Account";
import { AskKarl } from "@/components/AskKarl";
import ThemeToggle, { useTheme } from "@/components/ThemeToggle";
import { ClaimHelper, ScamCheck } from "@/components/Claim";
import { Via, Playbook, Report, KarlWatch } from "@/components/Tavily";
import { CommunityProvider, useCommunity } from "@/components/CommunityStore";
import { Community, NeighborhoodPulse } from "@/components/Community";
import AirHeat from "@/components/AirHeat";

const City3D = dynamic(() => import("@/components/City3D"), { ssr: false });
const SFMap = dynamic(() => import("@/components/SFMap"), { ssr: false });
const LANGS = ["English", "Español", "中文", "Tagalog", "Tiếng Việt", "Русский"];

// GET with a last-good copy in localStorage for bad connections (PWA offline).
async function cachedGet(path, body) {
  try {
    const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
    const j = await r.json();
    if (!body && r.ok) localStorage["karl:" + path] = JSON.stringify({ ...j, _cachedAt: Date.now() }); // last good copy for bad connections
    return j;
  } catch (e) {
    const c = !body && localStorage["karl:" + path];
    if (c) return { ...JSON.parse(c), _stale: true };
    throw e;
  }
}
const mins = (t) => Math.max(0, Math.round((Date.now() - t) / 60000));

function PowerCard() {
  const [o, setO] = useState(null);
  useEffect(() => { cachedGet("/api/outages").then(setO).catch((e) => setO({ error: String(e) })); }, []);
  if (!o) return <div className="card"><h3>⚡ Power outages</h3><p className="spin">Reading PG&amp;E + PowerOutage.us…</p></div>;
  const when = o._stale ? `⚠ offline, saved ${mins(o._cachedAt)} min ago` : "just now";
  return (
    <div className="card">
      <h3>⚡ Power outages</h3>
      {o.error ? <p className="muted">Unavailable: {o.error}</p> : <>
        {o.city && <div><b>{o.city.customersOut}</b> customers out in San Francisco <span className="muted">({o.city.updated})</span></div>}
        {o.county && <div><b>{o.county.customersOut}</b> in SF County <span className="muted">({o.county.updated})</span></div>}
        {o.pge && <div><b>{o.pge.customers?.toLocaleString()}</b> affected across PG&amp;E's whole system, {o.pge.outages} outages <span className="muted">(as of {o.pge.asOf})</span></div>}
        {!o.city && !o.county && !o.pge && <p className="muted">Couldn't read the outage pages. Use the links below.</p>}
        <p className="muted">Scopes differ: city/county from PowerOutage.us, system-wide from PG&amp;E. Not a restoration estimate. Fetched {when}.</p>
        <Src url={o.sources?.pge} /> <Src url={o.sources?.county} />
      </>}
    </div>
  );
}
const Src = ({ url }) => url ? <a className="src" href={url} target="_blank" rel="noreferrer">↗ {new URL(url).hostname.replace("www.", "")}</a> : null;

const NWS_URL = "https://www.weather.gov/mtr/";

// The generated text of an alerts digest, for reading aloud.
const alertWords = (d, list) => [d?.headline || d?.digest, d?.forYou, ...list.flatMap((a) => [a.title, a.what, a.action])];

function AlertsBanner({ alerts, lang }) {
  if (!alerts) return <div className="banner"><span className="dot" style={{ background: "var(--slate)" }} /> <span className="spin">Karl is checking NWS + live news for San Francisco…</span></div>;
  if (alerts.error) return <div className="banner">Alerts unavailable: {alerts.error} <Src url={NWS_URL} /></div>;
  const st = alerts.status || "advisory";
  return <><div className={"banner " + st}><span className="dot" style={{ background: st === "all-clear" ? "var(--ok)" : st === "emergency" ? "var(--bad)" : "var(--warn)" }} /><span className="msg"><b>{st.replace("-", " ")}.</b> {alerts.headline || alerts.digest}{alerts.forYou && <><br /><span style={{ opacity: .9 }}>✨ <b>For you:</b> {alerts.forYou}</span></>}</span></div>
    <ReadAloud parts={alertWords(alerts, alerts.alerts || [])} lang={lang} style={{ marginTop: 8 }} /></>;
}

function Alerts({ alerts, lang }) {
  if (!alerts) return <p className="spin">Loading live alerts…</p>;
  const list = alerts.alerts || (alerts.items || []).map((i) => ({ title: i.title, what: i.content, source: i.url, severity: "info" }));
  return (
    <div className="grid">
      <PowerCard />
      <div className="card">
        <h3>What's happening in SF now</h3>
        {list.length > 0 && <ReadAloud parts={alertWords(alerts, list)} lang={lang} />}
        {alerts.error ? <p className="muted">Alerts are unavailable right now. Check <Src url={NWS_URL} /></p>
          : list.length === 0 && <p className="muted">{alerts.nwsUnavailable ? "Nothing to list, but official NWS alerts couldn't be checked." : "No active alerts found."}</p>}
        {list.map((a, i) => (
          <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <span className={"pill " + a.severity}>{a.severity}</span> <b>{a.title}</b>
            <div>{a.what}</div>
            {a.action && <div className="muted">→ {a.action}</div>}
            <Src url={a.source} />
          </div>
        ))}
      </div>
      {(alerts.images || []).length > 0 && (
        <div className="card"><h3>In the news</h3>
          <div className="cams">{alerts.images.map((im, i) => <img key={i} src={im.url} alt={im.description || "News photo"} loading="lazy" />)}</div>
        </div>
      )}
      <div className="card">
        <h3>Official NWS alerts (api.weather.gov)</h3>
        {alerts.error || alerts.nwsUnavailable ? <p><span className="pill unverified">unknown</span> Couldn't check National Weather Service alerts. See <Src url={NWS_URL} /></p> :
          (alerts.nws || []).length === 0 ? <p className="muted">No active National Weather Service alerts for San Francisco.</p> :
          alerts.nws.map((n, i) => <div key={i} style={{ marginBottom: 10 }}><span className="pill warning">{n.event}</span> {n.headline}</div>)}
        <Via t={alerts.tavily} />
      </div>
    </div>
  );
}

function Prepare({ lang, setPoints, active }) {
  const [addr, setAddr] = useState("");
  const acct = useAccount();
  const home = acct?.profile?.address || acct?.profile?.neighborhood || "";
  useEffect(() => { if (home && !addr) setAddr(home); }, [home]); // eslint-disable-line
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(null);
  const planPts = useRef(null); // other tabs (My people) overwrite the shared map points; restore ours on return
  useEffect(() => { if (active && planPts.current) setPoints(planPts.current); }, [active]); // eslint-disable-line
  async function go(override) {
    const where = (typeof override === "string" && override) || addr || "Mission District";
    setBusy(true); setPlan(null);
    const p = await api("/api/briefing", { address: where, lang });
    setPlan(p); setBusy(false);
    if (!p.error) saveOffline(p, where);
    const pts = [];
    if (p.home) pts.push({ ...p.home, name: where, type: "home" });
    (p.places || []).forEach((pl) => pl.geo && pts.push({ ...pl.geo, name: pl.name, type: pl.type, note: pl.address }));
    planPts.current = pts; setPoints(pts);
  }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <AddressInput value={addr} onChange={setAddr} onPick={(label) => go(label)} onEnter={() => go()} useSaved placeholder="Your SF address or neighborhood (start typing, or use your location)" />
        <button className="go" disabled={busy} onClick={go}>{busy ? "Karl is researching…" : "Build my plan"}</button>
      </div>
      {busy && <Steps steps={["Tavily search: hazard maps for your area", "Tavily search: shelters and cooling centers nearby", "Tavily extract: reading SF72, DEM and USGS pages", "Claude: writing your plan with citations", "Mapping places near you"]} />}
      {plan?.error && <p>Error: {plan.error}</p>}
      {plan && !plan.error && (
        <div className="grid">
          <div className="card">
            <h3>Your risk briefing <span className="pill confirmed" style={{ float: "right" }}>✓ saved offline</span></h3>
            <ReadAloud lang={lang} parts={[plan.summary, ...(plan.hazards || []).flatMap((h) => [h.name, h.why]), ...(plan.checklist || []), ...(plan.places || []).flatMap((p) => [p.name, p.address]), ...(plan.checkOn || [])]} />
            <p>{plan.summary}</p>
            {(plan.hazards || []).map((h, i) => <div key={i} style={{ margin: "6px 0" }}><span className={"pill " + h.level}>{h.level}</span> <b>{h.name}</b> — {h.why} <Src url={h.source} /></div>)}
            <h3 style={{ marginTop: 14 }}>Check on</h3>
            <ul>{(plan.checkOn || []).map((c, i) => <li key={i}>{c}</li>)}</ul>
          </div>
          <div className="card">
            <h3>Go-bag checklist</h3>
            <ul>{(plan.checklist || []).map((c, i) => <li key={i}><label><input type="checkbox" style={{ minWidth: 0, flex: "none" }} /> {c}</label></li>)}</ul>
            <h3 style={{ marginTop: 14 }}>Nearest help</h3>
            <ul>{(plan.places || []).map((p, i) => <li key={i}><b>{p.name}</b> <span className="muted">{p.type}{p.address ? " · " + p.address : ""}</span> <Src url={p.source} /></li>)}{!(plan.places || []).length && <li>No confirmed shelter found nearby. Call 311 for open shelters.</li>}</ul>
            <Via t={plan.tavily} />
            <h3 style={{ marginTop: 14 }}>Sources</h3>
            <ul>{(plan.sources || []).map((s, i) => <li key={i}><a className="src" href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a></li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}

const VERDICT = {
  English: { confirmed: "Confirmed", false: "False", outdated: "Outdated", unverified: "Unverified", "partly-true": "Partly true" },
  "Español": { confirmed: "Confirmado", false: "Falso", outdated: "Desactualizado", unverified: "Sin verificar", "partly-true": "En parte cierto" },
  "中文": { confirmed: "已证实", false: "不实", outdated: "已过时", unverified: "未经证实", "partly-true": "部分属实" },
  Tagalog: { confirmed: "Kumpirmado", false: "Hindi totoo", outdated: "Luma na", unverified: "Hindi pa beripikado", "partly-true": "Bahagyang totoo" },
  "Tiếng Việt": { confirmed: "Đã xác nhận", false: "Sai", outdated: "Đã lỗi thời", unverified: "Chưa kiểm chứng", "partly-true": "Đúng một phần" },
  "Русский": { confirmed: "Подтверждено", false: "Неправда", outdated: "Устарело", unverified: "Не подтверждено", "partly-true": "Частично правда" },
};

function Rumor({ lang }) {
  const [claim, setClaim] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  const [recent, setRecent] = useState([]);
  const load = () => api("/api/recent").then((j) => setRecent(j.rumors || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  async function go() { setBusy(true); setR(null); setR(await api("/api/rumor", { claim, lang })); setBusy(false); load(); }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder='Heard something? e.g. "BART is shut down after the quake"' value={claim} onChange={(e) => setClaim(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
        <button className="go" disabled={busy || !claim} onClick={go}>{busy ? "Checking…" : "Rumor or real?"}</button>
      </div>
      {busy && <Steps steps={["Tavily search: the open web, past week", "Tavily search: official domains only (sf.gov, NWS, PG&E…)", "Tavily search: Reddit, X and Nextdoor, to see what people claim", "Tavily extract: reading the top pages", "Claude: checking dates and comparing to official sources", "Verdict"]} />}
      {r?.error && <p>Error: {r.error}</p>}
      {r && !r.error && (
        <div className="card">
          <span className={"pill verdict " + r.verdict}>{r.verdict}</span>
          <ReadAloud lang={lang} parts={[VERDICT[lang]?.[r.verdict] || r.verdict, r.explanation, r.whatToDo]} style={{ marginLeft: 10 }} />
          <p>{r.explanation}</p>
          {r.whatToDo && <p><b>What to do:</b> {r.whatToDo}</p>}
          {(r.officialSays || r.crowdSays) && (
            <div className="grid" style={{ margin: "10px 0" }}>
              <div className="card"><span className="pill confirmed">officials say</span><p>{r.officialSays}</p>{(r.officialLinks || []).map((l, i) => <div key={i}><Src url={l.url} /></div>)}</div>
              <div className="card"><span className={"pill " + (r.crowdAgrees === false ? "false" : "unverified")}>people online say</span><p>{r.crowdSays}</p>{(r.crowdLinks || []).map((l, i) => <div key={i}><Src url={l.url} /></div>)}
                <div className="muted">{r.crowdAgrees === false ? "Contradicts the official record." : r.crowdAgrees ? "Matches the official record." : "Social posts are unverified."}</div></div>
            </div>
          )}
          {(r.evidence || r.sources || []).map((e, i) => <div key={i} style={{ margin: "6px 0" }}>{e.official && <span className="pill confirmed">official</span>} “{e.quote || e.title}” <Src url={e.url} /></div>)}
          <Via t={r.tavily} />
        </div>
      )}
      {recent.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3>What SF is asking right now</h3>
          {recent.filter((x, i, a) => a.findIndex((y) => y.claim.trim().toLowerCase() === x.claim.trim().toLowerCase()) === i).map((x) => <div key={x.id} style={{ margin: "6px 0" }}><span className={"pill " + x.verdict}>{x.verdict}</span> {x.claim}</div>)}
        </div>
      )}
    </div>
  );
}

function Aftermath({ lang }) {
  const [s, setS] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  async function go() { setBusy(true); setR(null); setR(await api("/api/aftermath", { situation: s, lang })); setBusy(false); }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <textarea rows={2} placeholder="What happened to you? e.g. renter in the Sunset, apartment damaged in earthquake, lost wages, 2 kids" value={s} onChange={(e) => setS(e.target.value)} />
        <button className="go" disabled={busy || !s} onClick={go}>{busy ? "Finding help…" : "What help can I get?"}</button>
      </div>
      {r?.error && <p>Error: {r.error}</p>}
      {r && !r.error && (
        <div className="grid">
          <div className="card"><h3>Your first 3 steps</h3><ReadAloud lang={lang} parts={[r.summary, ...(r.firstThreeSteps || []), ...(r.programs || []).flatMap((p) => [p.name, p.whoQualifies, p.howToApply])]} /><p>{r.summary}</p><ol>{(r.firstThreeSteps || []).map((x, i) => <li key={i}>{x}</li>)}</ol></div>
          <div className="card"><h3>Programs you may qualify for</h3>
            {(r.programs || []).map((p, i) => <div key={i} style={{ marginBottom: 10 }}><b>{p.name}</b><div className="muted">Who: {p.whoQualifies}</div><div>How: {p.howToApply}</div><Src url={p.source} /></div>)}
            {(r.sources || []).map((p, i) => <div key={i}><a className="src" href={p.url}>{p.title}</a></div>)}
          </div>
        </div>
      )}
    </div>
  );
}

function Cams() {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 15000); return () => clearInterval(i); }, []);
  return (
    <div className="cams">
      {CAMS.map((c) => (
        <div key={c.img} className="card" style={{ padding: 8 }}>
          <img src={`${c.img}?t=${t}`} alt={c.name} />
          <div className="src"><span className="dot" style={{ display: "inline-block", background: "var(--bad)", width: 8, height: 8 }} /> LIVE · {c.name} · Caltrans</div>
        </div>
      ))}
    </div>
  );
}

const MODES = {
  before: { label: "Prepare", sub: "Before it hits", tabs: [["flood", "Flood & forecast"], ["prepare", "My plan"], ["map", "Map & cams"], ["rumor", "Rumor check"], ["playbook", "SF playbook"], ["report", "Risk report"]] },
  during: { label: "Act", sub: "During and after", tabs: [["alerts", "Alerts & power"], ["people", "My people"], ["aftermath", "Get help"], ["claim", "Claim helper"], ["scam", "Scam check"]] },
};
const modeOf = (t) => (MODES.during.tabs.some(([k]) => k === t) ? "during" : "before");

const VIEWS = [["home", "Home"], ["before", "Prepare"], ["during", "Act"], ["neighbors", "Neighbors"]];
function TopNav({ view, go, urgent }) {
  return (
    <nav className="topnav" aria-label="Main">
      {VIEWS.map(([k, l]) => (
        <button key={k} className={"navlink" + (view === k ? " on" : "") + (k === "during" && urgent ? " urgent" : "")} aria-current={view === k ? "page" : undefined} onClick={() => go(k)}>{l}{k === "neighbors" && <NavUnread />}</button>
      ))}
    </nav>
  );
}

function NavUnread() {
  const c = useCommunity();
  return c?.totalUnread > 0 ? <span className="cm-badge">{c.totalUnread}</span> : null;
}

function TabBar({ tab, setTab, tabs }) {
  const refs = useRef({});
  const [ind, setInd] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const m = () => { const el = refs.current[tab]; if (el) { setInd({ left: el.offsetLeft, width: el.offsetWidth }); el.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); } };
    m(); window.addEventListener("resize", m); return () => window.removeEventListener("resize", m);
  }, [tab, tabs]);
  return (
    <nav className="tabs" role="tablist" aria-label="Karl Knows sections">
      <span className="tab-ind" style={{ transform: `translateX(${ind.left}px)`, width: ind.width }} />
      {tabs.map(([k, l]) => (
        <button key={k} ref={(e) => (refs.current[k] = e)} role="tab" aria-selected={tab === k} className={"tab" + (tab === k ? " on" : "")} onClick={() => { setTab(k); setTimeout(() => document.querySelector(".tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}>{l}</button>
      ))}
    </nav>
  );
}

const HEAD = "Karl knows San Francisco.";
export default function Home() {
  return <AccountProvider><HomeInner /></AccountProvider>;
}

function HomeInner() {
  const theme = useTheme();
  const [tab, setTab] = useState("flood");
  const [view, setView] = useState("home");
  const mode = modeOf(tab);
  const [openGroup, setOpenGroup] = useState(null);
  const go = (v, t) => { setView(v); if (v === "neighbors") { window.scrollTo({ top: 0, behavior: "smooth" }); return; } if (v !== "home") setTab(t || (modeOf(tab) === v ? tab : MODES[v].tabs[0][0])); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const [lang, setLang] = useState("English");
  const acc = useAccount();
  const { profile } = acc;
  const [entered, setEntered] = useState(true);
  const [signIn, setSignIn] = useState(false);
  useEffect(() => { try { setEntered(!!localStorage.getItem("kk-entered") || !!localStorage.getItem("karl-demo") || !!profile.address || !!profile.neighborhood); } catch {} }, [profile.address, profile.neighborhood]);
  const enter = (how) => { try { localStorage.setItem("kk-entered", how); } catch {} setEntered(true); window.scrollTo({ top: 0 }); };
  useEffect(() => { if (profile.language) setLang(profile.language); }, [profile.language]);
  useEffect(() => stopSpeaking, [view, tab, lang]);
  const area = profile.neighborhood || profile.address || "";
  const [alerts, setAlerts] = useState(null);
  const [points, setPoints] = useState([]);
  useEffect(() => {
    const qs = new URLSearchParams({ lang, area, needs: profile.needs || "" });
    // A simulated (demo) alert stays until the demo ends; real data never overwrites it mid-demo.
    api("/api/alerts?" + qs).then((a) => setAlerts((prev) => (prev?.demo ? prev : a))).catch((e) => setAlerts((prev) => (prev?.demo ? prev : { error: String(e) })));
  }, [lang, area, profile.needs]);
  // Warm the citywide feeds in the background so their tabs open instantly.
  useEffect(() => {
    const l = encodeURIComponent(lang);
    fetch(`/api/flood?lang=${l}`).catch(() => {});
    fetch(`/api/power?lang=${l}&area=`).catch(() => {});
  }, [lang]);
  const live = useLiveLayers({ profile, points });
  useEffect(() => {
    const set = () => { const h = new Date().getHours(); document.body.dataset.sky = h < 5 ? "night" : h < 8 ? "dawn" : h < 17 ? "day" : h < 20 ? "dusk" : "night"; };
    set(); const t = setInterval(set, 600000); return () => clearInterval(t);
  }, []);
  const urgent = alerts?.status === "emergency" || alerts?.status === "warning";
  const camPts = CAMS.map((c) => ({ lat: c.lat, lng: c.lng, name: "📹 " + c.name, type: "alert", note: "Caltrans live cam" }));
  const openCommunity = (gid) => { setOpenGroup(gid); setView("neighbors"); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return (
    <CommunityProvider alerts={alerts}>
      <div className="sky" aria-hidden="true"><i className="fogband b1" /><i className="fogband b2" /><i className="fogband b3" /></div>
      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); go("home"); }}><Logo size={34} /><span className="wordmark">Karl Knows</span></a>
        {entered ? <TopNav view={view} go={go} urgent={urgent} /> : <span />}
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <HowKarlWorks />
        <label className="lang" title="Karl writes his answers, briefings and rumor checks in this language"><span className="lang-lbl">Karl answers in</span>
          <select value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
        <ThemeToggle />
        {entered && <AccountButton />}
        </div>
      </header>
      <div className="wrap">
        {signIn && <AccountPanel onClose={() => setSignIn(false)} />}
        {!entered && <Landing onGuest={() => enter("guest")} onDemo={() => { enter("demo"); enterDemo(); }} onSignIn={() => { enter("signin"); setSignIn(true); }} />}
        {entered && <AlertWatcher alerts={alerts} />}
        {entered && <Onboarding onDone={(to) => to === "people" && go("during", "people")} />}
        {entered && view === "home" && (
          <div className="panel">
            <section className="home">
              <div className="home-text">
                <h1 className="headline">{HEAD.split(" ").map((w, i) => <span key={i} style={{ animationDelay: `${120 + i * 90}ms` }}>{w} </span>)}</h1>
                <p className="lede">{area ? `Your SF right now, around ${area}.` : "Get ready before the next flood, quake or outage. Find real help after."} Every answer cites its source.</p>
                <AlertsBanner alerts={alerts} lang={lang} />
                <TapForHelp alerts={alerts} onGoPeople={() => go("during", "people")} />
                <AlertControls area={area} setAlerts={setAlerts} goAct={() => go("during", "alerts")} />
                <NeighborhoodPulse openCommunity={openCommunity} />
              </div>
              <City3D key={theme} status={alerts?.status || "advisory"} layers={live.layers} footer={live.outText} />
            </section>
            <ForecastCard lang={lang} onMore={() => go("before", "flood")} />
            <RightNow />
            <FogOMeter go={go} />
            <AskKarl setPoints={setPoints} alerts={alerts} />
            <KarlWatch />
            <div className="next-steps">
              <button className="step-card" onClick={() => go("before")}><b>Prepare</b><span>Flood risk for your block, your go-bag plan, shelters on the map, rumor check.</span><i aria-hidden="true">Start my plan</i></button>
              <button className={"step-card act" + (urgent ? " urgent" : "")} onClick={() => go("during")}><b>Act</b><span>What's happening now, power outages, check on your people, get help.</span><i aria-hidden="true">{urgent ? "Alert active: open" : "Open"}</i></button>
            </div>
            <AirHeat />
          </div>
        )}
        {entered && (view === "before" || view === "during") && (
          <div className={"view v-" + view}>
            <div className="view-head">
              <h1>{view === "before" ? "Prepare" : "Act"}</h1>
              <p className="muted">{view === "before" ? "Before it hits: know your risk, make your plan." : "During and after: what's happening, who to check on, where to get help."}</p>
            </div>
            {view === "during" && <TapForHelp alerts={alerts} onGoPeople={() => go("during", "people")} />}
            <TabBar tab={tab} setTab={setTab} tabs={MODES[view].tabs} />
            <div style={{ display: tab === "prepare" ? "block" : "none" }} className="panel"><Prepare lang={lang} setPoints={setPoints} active={tab === "prepare"} /></div>
            <div key={tab} className="panel">
            {tab === "alerts" && <div style={{ marginBottom: 16 }}><NeighborhoodPulse openCommunity={openCommunity} /></div>}
            {tab === "alerts" && <Alerts alerts={alerts} lang={lang} />}
            {tab === "rumor" && <Rumor lang={lang} />}
            {tab === "playbook" && <Playbook lang={lang} />}
            {tab === "report" && <Report lang={lang} />}
            {tab === "aftermath" && <Aftermath lang={lang} />}
            {tab === "claim" && <ClaimHelper lang={lang} />}
            {tab === "scam" && <ScamCheck lang={lang} />}
            {tab === "flood" && <Flood lang={lang} />}
            {tab === "alerts" && <div style={{ marginTop: 16 }}><Power lang={lang} /></div>}
            {tab === "people" && <People lang={lang} setPoints={setPoints} />}
            {tab === "people" && <div style={{ marginTop: 16 }}><CheckOn lang={lang} setPoints={setPoints} /></div>}
            {tab === "prepare" && <div style={{ marginTop: 16 }}><OfflinePlan /></div>}
            {(tab === "map" || tab === "prepare" || tab === "people") && (
            <div className="card" style={{ marginTop: 14 }}>
              <h3>Map</h3>
              <SFMap points={[...points, ...(tab === "map" ? camPts : [])]} />
            </div>
          )}
            {tab === "map" && <div style={{ marginTop: 14 }}><h3 className="muted">Live Caltrans cameras</h3><Cams /></div>}
        </div>
            {view === "before" && <button className="go next" onClick={() => go("during")}>Next: what to do when it hits</button>}
          </div>
        )}
        {entered && view === "neighbors" && (
          <div className="view panel">
            <div className="view-head"><h1>Neighbors</h1><p className="muted">Your neighborhood, your block, your building. Alerts, check-ins and neighbors helping neighbors.</p></div>
            <div style={{ marginTop: 16 }}><Community openGroupId={openGroup} setPoints={setPoints} /></div>
          </div>
        )}
        <footer><Logo size={28} animated={false} /><p>Every claim is cited. Built with Claude and Tavily. Not a replacement for 911 or official alerts: sign up for <a href="https://www.sf72.org/alertsf">AlertSF</a>.</p></footer>
      </div>
    </CommunityProvider>
  );
}
