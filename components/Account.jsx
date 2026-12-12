"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { DemoTour, TourButton, startTourState } from "@/components/DemoTour";
import { WalletLine } from "@/components/Drives";
import AddressInput from "@/components/AddressInput";
import { Confirm, Dialog, ErrorNote, Field, Icon } from "@/components/ui";

// Login (Supabase magic link) + profile. Profile lives in the user's Supabase auth metadata when signed in,
// and on this device (localStorage) otherwise, so personalization works even before login.
const LKEY = "karl-profile";
const EMPTY = { name: "", address: "", neighborhood: "", language: "English", needs: "", communities: "", subs: ["flood", "power", "quake"] };
const loadLocal = () => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(LKEY) || "{}") }; } catch { return EMPTY; } };
const saveLocal = (p) => { try { localStorage.setItem(LKEY, JSON.stringify(p)); } catch {} };

// Demo mode: a sample family with a preloaded profile and people. It is sealed off: on the way in, every
// Karl key is moved aside (so the demo starts clean), and on the way out everything the demo wrote is removed
// and the real keys are moved back. The demo never signs in to Supabase.
const DKEY = "karl-demo";
// These three names must not start with "kk" or "karl", or they would be parked along with the real data.
const PARK = "_demo:";          // prefix for a real key while the demo runs
const PARKED = "_demo-active";  // "parking" while keys are being moved aside, "1" once they all are
const LEAVING = "_demo-leaving";
const FROM = "_demo-from";      // the screen you were on when the demo started
export const DEMO_PROFILE = { name: "Alex (demo)", address: "3200 Fillmore St", neighborhood: "Marina", language: "English", needs: "2 kids (4 and 7), no car", communities: "Marina Neighbors, Marina Middle School parents", subs: ["flood", "power", "quake", "air"] };
const DEMO_PEOPLE = [
  { id: 1, name: "Mom", phone: "", address: "4200 Judah St, Outer Sunset", needs: "82, on oxygen at home, speaks Cantonese, lives alone" },
  { id: 2, name: "Sam (partner)", phone: "", address: "101 California St, Financial District", needs: "at work downtown, commutes by BART" },
  { id: 3, name: "Maya's school", phone: "", address: "Marina Middle School, 3500 Fillmore St", needs: "7-year-old, pickup at 3 PM" },
  { id: 4, name: "Diego (friend)", phone: "", address: "2400 Mission St, Mission District", needs: "garden-level basement apartment, no car" },
  { id: 5, name: "Mrs. Chen (neighbor)", phone: "", address: "3150 Fillmore St, Marina", needs: "91, uses a walker, ground floor, hard of hearing" },
];
const isDemo = () => { try { return localStorage.getItem(DKEY) === "1"; } catch { return false; } };

const keys = (store) => Array.from({ length: store.length }, (_, i) => store.key(i));
const isKarlKey = (k) => k.startsWith("kk") || k.startsWith("karl");
// Remove first, then write, so a nearly full storage (claim photos) still has room.
const move = (store, from, to) => { const v = store.getItem(from); store.removeItem(from); try { store.setItem(to, v); } catch (e) { store.setItem(from, v); throw e; } };
const park = (store) => keys(store).filter(isKarlKey).forEach((k) => move(store, k, PARK + k));
// "wipe" removes what the demo wrote. It must stay off if parking stopped halfway: real keys are still there.
function unpark(store, wipe) {
  if (wipe) keys(store).filter(isKarlKey).forEach((k) => store.removeItem(k));
  keys(store).filter((k) => k.startsWith(PARK)).forEach((k) => move(store, k, k.slice(PARK.length)));
}

function restoreRealData() {
  const wipe = localStorage.getItem(PARKED) === "1";
  unpark(localStorage, wipe);
  unpark(sessionStorage, wipe);
  [PARKED, LEAVING, FROM].forEach((k) => localStorage.removeItem(k));
  const theme = localStorage.getItem("kk-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
}

// Runs as soon as this file loads, before anything reads storage. Restoring on the next page load (not at
// the moment of exit) means timers still running on the old page can't write demo data into real keys.
if (typeof window !== "undefined") {
  try { if (localStorage.getItem(PARKED) && (localStorage.getItem(LEAVING) || !isDemo())) restoreRealData(); } catch {}
}

function reloadAt(hash) {
  history.replaceState(null, "", location.pathname + (hash || ""));
  location.reload();
}

// Entry choices for the landing page: signed in, guest (local profile, no account) or demo.
const GKEY = "karl-guest";
export function continueAsGuest() { try { localStorage.setItem(GKEY, "1"); localStorage.setItem("kk-entered", "guest"); } catch {} }
export function enterDemo() {
  if (isDemo()) return;
  try {
    const theme = localStorage.getItem("kk-theme");
    localStorage.setItem(FROM, location.hash);
    localStorage.setItem(PARKED, "parking");
    park(localStorage);
    park(sessionStorage);
    localStorage.setItem(PARKED, "1");
    // The landing page marks "entered: demo" just before calling this; that is not real state to bring back.
    if (localStorage.getItem(PARK + "kk-entered") === "demo") localStorage.removeItem(PARK + "kk-entered");
    if (theme) localStorage.setItem("kk-theme", theme);
    localStorage.setItem("kk-onboarded", "1");
    localStorage.setItem(LKEY, JSON.stringify(DEMO_PROFILE));
    localStorage.setItem("karl-people", JSON.stringify(DEMO_PEOPLE));
    localStorage.setItem(DKEY, "1");
    startTourState();
  } catch {
    try { restoreRealData(); } catch {}
    return;
  }
  reloadAt("");
}
export function exitDemo() {
  let from = "";
  try {
    if (localStorage.getItem(PARKED)) {
      from = localStorage.getItem(FROM) || "";
      localStorage.setItem(LEAVING, "1");
    } else {
      // A demo started by an earlier version of the app only backed up the profile and people.
      const back = (k, b) => { const v = localStorage.getItem(b); v ? localStorage.setItem(k, v) : localStorage.removeItem(k); localStorage.removeItem(b); };
      back(LKEY, "karl-backup-profile");
      back("karl-people", "karl-backup-people");
      [DKEY, GKEY, "kk-entered"].forEach((k) => localStorage.removeItem(k));
    }
  } catch {}
  reloadAt(from);
}

let clientP = null;
function getClient() {
  if (!clientP) clientP = fetch("/api/config").then((r) => r.json()).then((c) => (c.supabase ? createClient(c.supabase.url, c.supabase.anonKey) : null)).catch(() => null);
  return clientP;
}

const Ctx = createContext(null);
export const useAccount = () => useContext(Ctx);

const SYNC_ERROR = "Saved on this device, but Karl couldn't update your account. Check your connection and try again.";

export function AccountProvider({ children }) {
  const [sb, setSb] = useState(null);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(EMPTY);
  const [demo, setDemo] = useState(false);
  const [guest, setGuest] = useState(false);
  const [panel, setPanel] = useState(null);       // null | "profile" | "signin"
  const [openPanels, setOpenPanels] = useState(0); // any AccountPanel on screen, whoever rendered it

  // Entering or leaving the demo in one tab reloads the others, so they don't write into the wrong data.
  useEffect(() => {
    const on = (e) => e.key === DKEY && location.reload();
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);

  useEffect(() => {
    setProfile(loadLocal());
    try { setGuest(localStorage.getItem(GKEY) === "1"); } catch {}
    if (isDemo()) { setDemo(true); setReady(true); return; }
    let sub;
    getClient().then(async (c) => {
      setSb(c); setReady(true);
      if (!c) return;
      const { data } = await c.auth.getSession();
      apply(data.session?.user || null);
      sub = c.auth.onAuthStateChange((_e, s) => apply(s?.user || null)).data.subscription;
    });
    return () => sub?.unsubscribe();
  }, []);

  function apply(u) {
    setUser(u);
    if (u) {
      const remote = u.user_metadata?.profile;
      if (remote) { const p = { ...EMPTY, ...remote }; setProfile(p); saveLocal(p); }
      else { const local = loadLocal(); setProfile(local); /* first login: push device profile up */ }
    }
  }

  async function saveProfile(p) {
    setProfile(p); saveLocal(p);
    if (sb && user && !demo) {
      try { const { error } = await sb.auth.updateUser({ data: { profile: p } }); if (error) return { error: SYNC_ERROR }; }
      catch { return { error: SYNC_ERROR }; }
    }
    return {};
  }
  async function signIn(email) {
    if (!sb) throw new Error("Sign-in isn't available.");
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
    if (error) throw error;
  }
  async function signOut() { if (sb) await sb.auth.signOut(); setUser(null); try { localStorage.removeItem(GKEY); } catch {} setGuest(false); }

  // After a magic-link login with no saved remote profile, upload the device profile once.
  useEffect(() => {
    if (sb && user && !user.user_metadata?.profile && (profile.address || profile.name)) sb.auth.updateUser({ data: { profile } });
  }, [sb, user]); // eslint-disable-line

  const demoUser = demo ? { email: "demo@karlknows (simulated)", demo: true } : null;
  return (
    <Ctx.Provider value={{
      ready, enabled: !!sb, user: demoUser || user, demo, guest, profile, saveProfile, signIn, signOut: demo ? exitDemo : signOut,
      // For the landing page: mode is null until the person picks Sign in / Continue as guest / Try demo.
      mode: demo ? "demo" : user ? "signed-in" : guest ? "guest" : null,
      entered: !!(demo || user || guest),
      continueAsGuest: () => { continueAsGuest(); setGuest(true); },
      enterDemo, exitDemo,
      openProfile: () => setPanel("profile"),
      openSignIn: () => setPanel("signin"),
      panelOpen: openPanels > 0, setOpenPanels,
    }}>
      {demo && <DemoRibbon />}
      {demo && <DemoTour />}
      {children}
      {panel && <AccountPanel intent={panel} onClose={() => setPanel(null)} />}
    </Ctx.Provider>
  );
}

function DemoRibbon() {
  return (
    <div className="demo-bar">
      <span><b>Demo.</b> You&apos;re Alex.</span>
      <TourButton />
      <button type="button" className="btn quiet" onClick={exitDemo}>Exit</button>
    </div>
  );
}

const LANGS = ["English", "Español", "中文", "Tagalog", "Tiếng Việt", "Русский"];

function Row({ icon, title, sub, onClick }) {
  return (
    <button type="button" className="rowlink" onClick={onClick}>
      <Icon name={icon} size={24} />
      <span><b>{title}</b>{sub && <small>{sub}</small>}</span>
      <Icon name="chevron" />
    </button>
  );
}

// Account rows for the page's menu dialog (put them inside a .list).
export function AccountMenuItems() {
  const a = useAccount();
  if (!a) return null;
  const p = a.profile;
  const where = p.address || p.neighborhood;
  return (
    <>
      <Row icon="user" title="Your profile" onClick={a.openProfile}
        sub={where ? [p.name, where].filter(Boolean).join(", ") : "Add your address so Karl can check your area"} />
      {a.demo ? <Row icon="back" title="Exit demo" sub="Go back to your own data" onClick={exitDemo} />
        : a.user ? <Row icon="close" title="Sign out" sub={a.user.email} onClick={a.signOut} />
        : <>
          {a.enabled && <Row icon="send" title="Sign in" sub="Keep your profile on every device" onClick={a.openSignIn} />}
          <Row icon="people" title="Try the demo" sub="A sample family. Your own data is set aside until you exit." onClick={enterDemo} />
        </>}
    </>
  );
}

export function AccountButton() {
  const a = useAccount();
  if (!a) return null;
  const who = a.profile.name || a.user?.email?.split("@")[0] || "Profile";
  return (
    <button type="button" className="btn" onClick={a.openProfile} aria-haspopup="dialog">
      <Icon name="user" />{who}
    </button>
  );
}

export function AccountPanel({ onClose, intent }) {
  const a = useAccount();
  const [f, setF] = useState(a.profile);
  const [email, setEmail] = useState("");
  const [mail, setMail] = useState(null); // null | "sending" | "sent" | "failed"
  const [state, setState] = useState(""); // "" | "saving" | "saved"
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const timer = useRef(null);
  useEffect(() => setF(a.profile), [a.profile]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const { setOpenPanels } = a;
  useEffect(() => { setOpenPanels((n) => n + 1); return () => setOpenPanels((n) => n - 1); }, [setOpenPanels]);
  const [signingIn] = useState(() => { try { return intent ? intent === "signin" : localStorage.getItem("kk-entered") === "signin"; } catch { return false; } });

  const dirty = JSON.stringify(f) !== JSON.stringify(a.profile);
  const tryClose = () => (dirty ? setAsking(true) : onClose?.());
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function send() {
    if (!email) return;
    setMail("sending");
    try { await a.signIn(email); setMail("sent"); }
    catch { setMail("failed"); }
  }
  async function save() {
    setState("saving"); setError("");
    const r = await a.saveProfile(f);
    if (r.error) { setState(""); setError(r.error); return; }
    setState("saved");
    timer.current = setTimeout(() => onClose?.(), 700);
  }

  const showSignIn = !a.demo && !a.user && a.enabled;
  const signInBlock = showSignIn && (
    <section className="acct-group">
      <h3>Sign in or sign up</h3>
      <p className="muted">We email you a one-tap link. There is no password.</p>
      <Field label="Email">
        <input type="email" autoComplete="email" value={email} data-autofocus={signingIn && !a.user ? true : undefined}
          onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
      </Field>
      <button type="button" className={"btn" + (signingIn ? " primary" : "")} disabled={!email || mail === "sending"} onClick={send}>{mail === "sending" ? "Sending…" : "Email me a link"}</button>
      {mail === "sent" && <p className="note ok" role="status"><Icon name="check" />Check your email for a sign-in link from Karl.</p>}
      {mail === "failed" && <ErrorNote onRetry={send}>Karl couldn&apos;t send the link. Check the email address and your connection.</ErrorNote>}
      <div className="cluster">
        {!a.guest && <button type="button" className="linkish" onClick={() => { a.continueAsGuest(); onClose?.(); }}>Continue without an account</button>}
        <button type="button" className="linkish" onClick={enterDemo}>Try the demo</button>
      </div>
    </section>
  );

  return (
    <>
      <Dialog title={signingIn && showSignIn ? "Sign in" : "Your profile"} onClose={tryClose} className="acct"
        footer={<>
          <button type="button" className="btn" onClick={tryClose}>Close</button>
          <button type="button" className={"btn" + (signingIn && showSignIn ? "" : " primary")} onClick={save} disabled={state !== ""}>
            {state === "saved" && <Icon name="check" />}
            {state === "saved" ? "Saved" : state === "saving" ? "Saving…" : a.user ? "Save profile" : "Save on this device"}
          </button>
          <span className="sr" role="status">{state === "saved" ? "Profile saved" : ""}</span>
        </>}>
        {signingIn && signInBlock}
        {error && <ErrorNote onRetry={save}>{error}</ErrorNote>}

        <section className="acct-group">
          <h3>Home</h3>
          <AddressInput value={f.address || f.neighborhood || ""}
            onChange={(v) => setF((x) => ({ ...x, address: v, neighborhood: "" }))}
            onPick={(label, at) => setF((x) => ({ ...x, address: label, neighborhood: "", ...(at || {}) }))} />
        </section>

        <section className="acct-group">
          <h3>Household</h3>
          <Field label="Your first name"><input autoComplete="given-name" value={f.name || ""} onChange={set("name")} /></Field>
          <Field label="Who's at home, and what they need" hint="For example: 2 kids, a dog, a wheelchair, insulin in the fridge, no car.">
            <textarea rows={3} value={f.needs || ""} onChange={set("needs")} />
          </Field>
          <Field label="Groups you belong to" hint="For example: school parents, building group.">
            <input value={f.communities || ""} onChange={set("communities")} />
          </Field>
        </section>

        <section className="acct-group">
          <h3>Alerts and answers</h3>
          <Field label="Language Karl answers in">
            <select value={f.language || "English"} onChange={set("language")}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
          </Field>
        </section>

        <p className="field-h">
          Your address and household details are sent to Karl&apos;s online services, including AI and web search, when he checks alerts, builds plans and answers questions.{" "}
          {a.demo ? "Demo details are removed from this device when you exit." : a.user ? "They are saved on this device and in your account." : "They are saved on this device."}
        </p>
        <WalletLine />

        {!signingIn && signInBlock}
        <section className="acct-group">
          {a.demo ? <>
            <p>You&apos;re the demo user. Changes are removed when you exit.</p>
            <button type="button" className="btn" onClick={exitDemo}>Exit demo</button>
          </> : a.user ? <>
            <p>Signed in as <b>{a.user.email}</b>. Your profile is kept on every device.</p>
            <button type="button" className="btn" onClick={a.signOut}>Sign out</button>
          </> : !a.enabled && (a.ready ? <>
            <p className="muted">Sign-in isn&apos;t available here. Your profile stays saved on this device.</p>
            <button type="button" className="linkish" onClick={enterDemo}>Try the demo</button>
          </> : <p className="muted" role="status">Loading sign-in…</p>)}
        </section>
      </Dialog>
      {asking && <Confirm title="Discard changes?" body="Your profile changes haven't been saved." yes="Discard" onYes={() => onClose?.()} onClose={() => setAsking(false)} />}
    </>
  );
}
