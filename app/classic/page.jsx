"use client";
import { api } from "@/lib/client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Logo from "@/components/Logo";
import Onboarding from "@/components/Onboarding";
import Landing from "@/components/Landing";
import HowKarlWorks from "@/components/HowKarlWorks";
import ThemeToggle, { useTheme } from "@/components/ThemeToggle";
import ForecastCard from "@/components/ForecastCard";
import { useLiveLayers } from "@/lib/useLiveLayers";
import { Flood } from "@/components/Flood";
import { Power } from "@/components/Power";
import { MyPlan } from "@/components/MyPlan";
import { OfflinePlan } from "@/components/OfflinePlan";
import { Rumor } from "@/components/Rumor";
import { Aftermath } from "@/components/Aftermath";
import { Cams } from "@/components/Cams";
import { People, TapForHelp } from "@/components/People";
import { ClaimHelper, ScamCheck } from "@/components/Claim";
import { Playbook, Report, KarlWatch } from "@/components/Tavily";
import { AlertControls, AlertWatcher } from "@/components/DemoAlert";
import { FogOMeter } from "@/components/Readiness";
import { RightNow } from "@/components/RightNow";
import AirHeat from "@/components/AirHeat";
import { AskKarl } from "@/components/AskKarl";
import { AccountProvider, AccountPanel, AccountMenuItems, useAccount, enterDemo } from "@/components/Account";
import { CommunityProvider, useCommunity } from "@/components/CommunityStore";
import { Community, NeighborhoodPulse } from "@/components/Community";
import { AlertStatus, Alerts, isUrgent, levelOf, LEVELS } from "@/components/Alerts";
import { Dialog, Field, Icon } from "@/components/ui";
import { stopSpeaking } from "@/lib/speech";

const City3D = dynamic(() => import("@/components/City3D"), { ssr: false });
const LANGS = ["English", "Español", "中文", "Tagalog", "Tiếng Việt", "Русский"];
const ALERT_EVERY = 5 * 60000;

// Every section and tool has a URL: #/act/people, #/prepare/risk/report, #/map …
const SLUG = { before: "prepare", during: "act" };
const VIEW_OF = { prepare: "before", act: "during", map: "map", neighbors: "neighbors" };
const SECTIONS = {
  before: {
    title: "Prepare", lede: "Know your risk and make your plan.",
    tools: {
      risk: { title: "My risk", sub: "Forecast, flood risk report and the SF playbook", icon: "drop", parts: { forecast: "Forecast", report: "Risk report", playbook: "Playbook" }, next: ["before", "plan", "Build my plan"] },
      plan: { title: "My plan", sub: "Go-bag, shelters and who to check on", icon: "clipboard", next: ["during", "people", "Add my people"] },
      check: { title: "Check something", sub: "Is a rumor true? Is a message a scam?", icon: "search", parts: { rumor: "Rumor", scam: "Scam" } },
      conditions: { title: "Conditions now", sub: "Quakes, tides, air, heat and updates", icon: "bell" },
    },
  },
  during: {
    title: "Act", lede: "What's happening, who to check on, where to get help.",
    tools: {
      alerts: { title: "Alerts and power", sub: "Active alerts and outages", icon: "alert" },
      people: { title: "My people", sub: "Check on family and neighbors", icon: "people", next: ["during", "recover", "Find help after damage"] },
      recover: { title: "Recover", sub: "Help programs and damage claims", icon: "shield", parts: { help: "Get help", claim: "Claim helper" } },
      check: { title: "Check something", sub: "Is a rumor true? Is a message a scam?", icon: "search", parts: { rumor: "Rumor", scam: "Scam" } },
    },
  },
};
const NAV = [["home", "Home", "home"], ["before", "Prepare", "clipboard"], ["during", "Act", "bolt"], ["neighbors", "Neighbors", "people"]];

function parseHash(hash) {
  const [a, b, c] = hash.replace(/^#\/?/, "").split("/");
  const view = VIEW_OF[a] || "home";
  const tool = SECTIONS[view]?.tools[b] ? b : null;
  const parts = tool && SECTIONS[view].tools[tool].parts;
  return { view, tool, sub: parts ? (parts[c] ? c : Object.keys(parts)[0]) : null };
}
const hashFor = ({ view, tool, sub }) => (view === "home" ? "#/" : "#/" + [SLUG[view] || view, tool, sub].filter(Boolean).join("/"));

function useRoute() {
  const [route, setRoute] = useState({ view: "home", tool: null, sub: null });
  const go = useCallback((view, tool, sub) => {
    const next = hashFor(parseHash(hashFor({ view, tool, sub })));
    if (next !== location.hash) history.pushState(null, "", next);
    setRoute(parseHash(next));
    window.scrollTo({ top: 0 });
    setTimeout(() => document.getElementById("main")?.focus({ preventScroll: true }), 0);
  }, []);
  useEffect(() => {
    const read = () => setRoute(parseHash(location.hash));
    const on = (e) => go(e.detail?.view || "home", e.detail?.tool, e.detail?.sub);
    read();
    window.addEventListener("popstate", read);
    window.addEventListener("hashchange", read);
    window.addEventListener("kk:go", on);
    return () => { window.removeEventListener("popstate", read); window.removeEventListener("hashchange", read); window.removeEventListener("kk:go", on); };
  }, [go]);
  return [route, go];
}

// Alerts refresh every few minutes and whenever you come back to the app.
function useAlerts(lang, area, needs) {
  const [alerts, setAlerts] = useState(null);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const n = ++seq.current;
    const a = await api("/api/alerts", { lang, area, needs }, { timeout: 60000 });
    if (n !== seq.current) return;
    setAlerts((prev) => {
      if (prev?.demo) return prev; // a simulated alert stays until the demo ends
      if (!a.error) { try { localStorage["karl:alerts"] = JSON.stringify({ ...a, asOf: a.asOf || Date.now() }); } catch {} return { ...a, asOf: a.asOf || Date.now() }; }
      let last = null;
      try { last = JSON.parse(localStorage["karl:alerts"]); } catch {}
      const keep = prev && !prev.error ? prev : last;
      return keep ? { ...keep, stale: true } : a;
    });
  }, [lang, area, needs]);
  useEffect(() => {
    load();
    const t = setInterval(load, ALERT_EVERY);
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", load);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", back); window.removeEventListener("online", load); };
  }, [load]);
  return [alerts, setAlerts, load];
}

function useMedia(q) {
  const [on, setOn] = useState(false);
  useEffect(() => { const m = window.matchMedia(q); const f = () => setOn(m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, [q]);
  return on;
}

// Conditions only reach the Home screen when they matter.
function useNotable() {
  const [notes, setNotes] = useState([]);
  useEffect(() => {
    let dead = false;
    Promise.all([api("/api/conditions"), api("/api/air")]).then(([c, a]) => {
      if (dead) return;
      const out = [];
      const q = (c?.quakes?.latest || []).find((x) => x.mag >= 4 && Date.now() - x.time < 24 * 3600e3);
      if (q) out.push(`Magnitude ${q.mag.toFixed(1)} earthquake ${q.place} in the last day.`);
      if (a?.air?.aqi > 100) out.push(`Air is unhealthy for some people (US AQI ${a.air.aqi}).`);
      setNotes(out);
    });
    return () => { dead = true; };
  }, []);
  return notes;
}

function Row({ icon, title, sub, onClick, badge }) {
  return (
    <button type="button" className="rowlink" onClick={onClick}>
      <Icon name={icon} size={24} />
      <span><b>{title}</b>{sub && <small>{sub}</small>}</span>
      {badge}
      <Icon name="chevron" />
    </button>
  );
}

function Unread() {
  const n = useCommunity()?.totalUnread;
  return n > 0 ? <span className="nav-badge">{n}<span className="sr"> unread</span></span> : null;
}

function Nav({ className, view, go, urgent }) {
  return (
    <nav className={className} aria-label="Main">
      {NAV.map(([k, label, icon]) => (
        <a key={k} href={hashFor({ view: k })} className={view === k ? "on" : ""} aria-current={view === k ? "page" : undefined}
          onClick={(e) => { e.preventDefault(); go(k); }}>
          <span className="nav-ico"><Icon name={icon} size={22} />{k === "neighbors" && <Unread />}{k === "during" && urgent && <i className="nav-dot" />}</span>
          {label}{k === "during" && urgent && <span className="sr"> (alert active)</span>}
        </a>
      ))}
    </nav>
  );
}

function OfflineBar({ go }) {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const f = () => setOff(!navigator.onLine);
    f();
    window.addEventListener("online", f); window.addEventListener("offline", f);
    return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); };
  }, []);
  if (!off) return null;
  return (
    <div className="note warn offline" role="status">
      <Icon name="alert" />
      <div><b>You&apos;re offline.</b> Your saved plan and emergency calls still work.
        <div className="cluster">
          <button type="button" className="btn" onClick={() => go("before", "plan")}>My saved plan</button>
          <a className="btn" href="tel:911"><Icon name="phone" /> Call 911</a>
          <a className="btn" href="tel:311">Call 311</a>
        </div>
      </div>
    </div>
  );
}

// "What do I do now?" in one sentence, taken from the most severe alert.
function DoNow({ alerts, go }) {
  if (!alerts || alerts.error) return null;
  const top = (alerts.alerts || []).find((a) => a.action);
  const calm = alerts.status === "all-clear" || !top;
  return (
    <section className={"card donow" + (isUrgent(alerts) ? " urgent" : "")} aria-labelledby="donow-t">
      <h2 id="donow-t">What to do now</h2>
      <p>{calm ? "Nothing urgent. A good time to get ready: build your plan and add your people." : top.action}</p>
      <div className="cluster">
        {calm ? <button type="button" className="btn primary" onClick={() => go("before", "plan")}>Build my plan</button>
          : <button type="button" className="btn" onClick={() => go("during", "alerts")}>See all alerts</button>}
      </div>
    </section>
  );
}

export default function Home() {
  return <AccountProvider><HomeInner /></AccountProvider>;
}

function HomeInner() {
  const theme = useTheme();
  const [route, go] = useRoute();
  const { view, tool, sub } = route;
  const acc = useAccount();
  const { profile } = acc;
  const [lang, setLang] = useState("English");
  const [entered, setEntered] = useState(true);
  const [signIn, setSignIn] = useState(false);
  const [menu, setMenu] = useState(false);
  const [openGroup, setOpenGroup] = useState(null);
  const [points, setPoints] = useState([]);
  const [seen, setSeen] = useState({});
  const wide = useMedia("(min-width: 900px)");
  const notes = useNotable();

  useEffect(() => { try { setEntered(!!localStorage.getItem("kk-entered") || !!localStorage.getItem("karl-demo") || !!profile.address || !!profile.neighborhood); } catch {} }, [profile.address, profile.neighborhood]);
  const enter = (how) => { try { localStorage.setItem("kk-entered", how); } catch {} setEntered(true); window.scrollTo({ top: 0 }); };
  useEffect(() => { if (profile.language) setLang(profile.language); }, [profile.language]);
  const chooseLang = (l) => { setLang(l); acc.saveProfile({ ...profile, language: l }); };
  useEffect(() => stopSpeaking, [view, tool, sub, lang]);

  const area = profile.neighborhood || profile.address || "";
  const [alerts, setAlerts, refresh] = useAlerts(lang, area, profile.needs || "");
  const urgent = isUrgent(alerts);
  const live = useLiveLayers({ profile, points });

  // Warm the citywide forecast in the background so it opens quickly.
  useEffect(() => {
    const l = encodeURIComponent(lang);
    fetch(`/api/flood?lang=${l}`).catch(() => {});
  }, [lang]);
  useEffect(() => {
    const set = () => { const h = new Date().getHours(); document.body.dataset.sky = h < 5 ? "night" : h < 8 ? "dawn" : h < 17 ? "day" : h < 20 ? "dusk" : "night"; };
    set(); const t = setInterval(set, 600000); return () => clearInterval(t);
  }, []);
  // The browser bar follows the app's theme.
  useEffect(() => { const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(); }, [theme]);

  // Visited tools stay mounted, so their results are still there when you come back.
  const key = tool ? [view, tool, sub].join("/") : null;
  useEffect(() => { if (key) setSeen((s) => (s[key] ? s : { ...s, [key]: { view, tool, sub } })); }, [key]); // eslint-disable-line
  const open = seen[key] || !key ? seen : { ...seen, [key]: { view, tool, sub } };

  const section = SECTIONS[view];
  const current = tool && section.tools[tool];
  const openCommunity = (gid) => { setOpenGroup(gid); go("neighbors"); };
  const map = () => <City3D key={theme} status={alerts?.status || "advisory"} layers={live.layers} footer={live.outText} />;

  const render = (e, active) => {
    if (e.tool === "plan") return <><MyPlan lang={lang} setPoints={setPoints} active={active} /><OfflinePlan /></>;
    if (e.tool === "people") return <People lang={lang} setPoints={setPoints} />;
    if (e.tool === "alerts") return <><NeighborhoodPulse openCommunity={openCommunity} /><Alerts alerts={alerts} lang={lang} onRefresh={refresh} /><Power lang={lang} /></>;
    if (e.tool === "conditions") return <><RightNow /><AirHeat /><KarlWatch /></>;
    if (e.sub === "forecast") return <Flood lang={lang} />;
    if (e.sub === "report") return <Report lang={lang} />;
    if (e.sub === "playbook") return <Playbook lang={lang} />;
    if (e.sub === "rumor") return <Rumor lang={lang} />;
    if (e.sub === "scam") return <ScamCheck lang={lang} />;
    if (e.sub === "help") return <Aftermath lang={lang} />;
    if (e.sub === "claim") return <ClaimHelper lang={lang} />;
    return null;
  };

  const level = levelOf(alerts);
  return (
    <CommunityProvider alerts={alerts}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <header className="topbar">
        <a className="brand" href="#/" onClick={(e) => { e.preventDefault(); go("home"); }}><Logo size={32} /><span className="wordmark">Karl Knows</span></a>
        {entered && <Nav className="topnav" view={view} go={go} urgent={urgent} />}
        <div className="top-actions">
          {entered && view !== "home" && level !== "checking" && (
            <button type="button" className={"status-chip s-" + level} onClick={() => go("during", "alerts")}>
              <Icon name={LEVELS[level].icon} size={18} />{LEVELS[level].title.split(":")[0].replace("Alerts couldn't be checked", "Unknown")}<span className="sr">. Open alerts</span>
            </button>
          )}
          <button type="button" className="btn icon-only" aria-label="Menu" aria-haspopup="dialog" onClick={() => setMenu(true)}><Icon name="menu" /></button>
        </div>
      </header>
      {menu && (
        <Dialog title="Menu" variant="sheet" onClose={() => setMenu(false)}>
          <div className="stack">
            <Field label="Karl answers in" hint="Alerts and answers use this language. Buttons and labels stay in English.">
              <select value={lang} onChange={(e) => chooseLang(e.target.value)}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
            </Field>
            <div className="list">
              <ThemeToggle />
              <HowKarlWorks />
              <AccountMenuItems />
            </div>
          </div>
        </Dialog>
      )}
      {signIn && <AccountPanel onClose={() => setSignIn(false)} />}
      <main id="main" className="wrap" tabIndex={-1}>
        {!entered && <Landing onGuest={() => enter("guest")} onDemo={() => { enter("demo"); enterDemo(); }} onSignIn={() => { enter("signin"); setSignIn(true); }} />}
        {entered && <>
          <AlertWatcher alerts={alerts} />
          <Onboarding onDone={(to) => to === "people" && go("during", "people")} />
          <OfflineBar go={go} />

          {view === "home" && (
            <div className="home panel">
              <h1 className="sr">Karl Knows: San Francisco right now{area ? `, around ${area}` : ""}</h1>
              <div className="home-main stack">
                <AlertStatus alerts={alerts} lang={lang} onRefresh={refresh} />
                <DoNow alerts={alerts} go={go} />
                <TapForHelp alerts={alerts} onGoPeople={() => go("during", "people")} />
                {notes.length > 0 && <div className="note warn" role="status"><Icon name="alert" /><div>{notes.map((n) => <p key={n}>{n}</p>)}<button type="button" className="btn" onClick={() => go("before", "conditions")}>See conditions</button></div></div>}
                <AskKarl setPoints={setPoints} alerts={alerts} lang={lang} />
                <NeighborhoodPulse openCommunity={openCommunity} />
              </div>
              <div className="home-side stack">
                {wide && map()}
                <div className="list">
                  {!wide && <Row icon="map" title="Map" sub={live.outText || "You, your people, quakes and cameras"} onClick={() => go("map")} />}
                  <Row icon="bell" title="Conditions now" sub="Quakes, tides, air and heat" onClick={() => go("before", "conditions")} />
                </div>
                <ForecastCard lang={lang} onMore={() => go("before", "risk", "forecast")} />
                <AlertControls area={area} setAlerts={setAlerts} goAct={() => go("during", "alerts")} />
              </div>
            </div>
          )}

          {section && (
            <div className={"view panel " + (current ? "narrow" : "overview")}>
              {current && <button type="button" className="btn quiet back" onClick={() => go(view)}><Icon name="back" />{section.title}</button>}
              <h1>{current ? current.title : section.title}</h1>
              {!current && <p className="muted">{section.lede}</p>}
              {!current && view === "during" && <div className="stack view-top">
                <AlertStatus alerts={alerts} lang={lang} onRefresh={refresh} />
                <DoNow alerts={alerts} go={go} />
                <TapForHelp alerts={alerts} onGoPeople={() => go("during", "people")} />
              </div>}
              {!current && view === "before" && <div className="view-top"><FogOMeter go={go} /></div>}
              {!current && (
                <div className="list">
                  {Object.entries(section.tools).map(([k, t]) => <Row key={k} icon={t.icon} title={t.title} sub={t.sub} onClick={() => go(view, k)} />)}
                  <Row icon="map" title="Map and cameras" sub="Shelters, your people, quakes and live traffic cameras" onClick={() => go("map")} />
                </div>
              )}
              {current?.parts && (
                <div className="seg" role="group" aria-label={current.title}>
                  {Object.entries(current.parts).map(([k, l]) => <button key={k} type="button" aria-pressed={sub === k} onClick={() => go(view, tool, k)}>{l}</button>)}
                </div>
              )}
            </div>
          )}

          {Object.entries(open).map(([k, e]) => (
            <div key={k} className="tool stack" hidden={k !== key}>
              <h2 className="sr">{SECTIONS[e.view].tools[e.tool].parts?.[e.sub] || "Details"}</h2>
              {render(e, k === key)}
            </div>
          ))}

          {current?.next && (
            <div className="list next-link"><Row icon="chevron" title={current.next[2]} sub="Next step" onClick={() => go(current.next[0], current.next[1])} /></div>
          )}

          {view === "map" && (
            <div className="view panel stack">
              <h1>Map</h1>
              <div className="map-page">{map()}</div>
              <Cams />
            </div>
          )}

          {view === "neighbors" && (
            <div className="view panel">
              <h1>Neighbors</h1>
              <Community openGroupId={openGroup} setPoints={setPoints} />
            </div>
          )}
        </>}
        <footer><Logo size={24} animated={false} /><p>Alerts and research link to their sources; tips and checklists are general advice. Not a replacement for 911 or official alerts: sign up for <a href="https://www.sf72.org/alertsf">AlertSF</a>.</p></footer>
      </main>
      {/* Phones get the bar on the first screen too, so it never looks missing. A tab there enters as a guest. */}
      <Nav className="bottomnav" view={view} go={entered ? go : (...to) => { enter("guest"); go(...to); }} urgent={urgent} />
    </CommunityProvider>
  );
}
