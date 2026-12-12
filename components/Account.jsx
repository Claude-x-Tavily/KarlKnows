"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { DemoTour, TourButton } from "@/components/DemoTour";
import { WalletLine } from "@/components/Drives";

// Login (Supabase magic link) + profile. Profile lives in the user's Supabase auth metadata when signed in,
// and on this device (localStorage) otherwise, so personalization works even before login.
const LKEY = "karl-profile";
const EMPTY = { name: "", address: "", neighborhood: "", language: "English", needs: "", communities: "", subs: ["flood", "power", "quake"] };
const SUBS = [["flood", "🌊 Flood"], ["power", "⚡ Power"], ["quake", "🫨 Earthquake"], ["air", "🌫️ Air quality / smoke"], ["heat", "🌡️ Heat"], ["rumors", "🕵️ Rumor alerts"]];
const loadLocal = () => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(LKEY) || "{}") }; } catch { return EMPTY; } };
const saveLocal = (p) => { try { localStorage.setItem(LKEY, JSON.stringify(p)); } catch {} };

// Demo mode: a no-credentials demo user with a preloaded profile and circle. Real device data is backed up
// and restored on exit; nothing in demo mode is ever sent to Supabase.
const DKEY = "karl-demo";
export const DEMO_PROFILE = { name: "Alex (demo)", address: "3200 Fillmore St", neighborhood: "Marina", language: "English", needs: "2 kids (4 and 7), no car", communities: "Marina Neighbors, Marina Middle School parents", subs: ["flood", "power", "quake", "air"] };
const DEMO_PEOPLE = [
  { id: 1, name: "Mom", phone: "", address: "4200 Judah St, Outer Sunset", needs: "82, on oxygen at home, speaks Cantonese, lives alone" },
  { id: 2, name: "Sam (partner)", phone: "", address: "101 California St, Financial District", needs: "at work downtown, commutes by BART" },
  { id: 3, name: "Maya's school", phone: "", address: "Marina Middle School, 3500 Fillmore St", needs: "7-year-old, pickup at 3 PM" },
  { id: 4, name: "Diego (friend)", phone: "", address: "2400 Mission St, Mission District", needs: "garden-level basement apartment, no car" },
  { id: 5, name: "Mrs. Chen (neighbor)", phone: "", address: "3150 Fillmore St, Marina", needs: "91, uses a walker, ground floor, hard of hearing" },
];
const isDemo = () => { try { return localStorage.getItem(DKEY) === "1"; } catch { return false; } };
// Entry choices for the landing page: signed in, guest (local profile, no account) or demo.
const GKEY = "karl-guest";
export function continueAsGuest() { try { localStorage.setItem(GKEY, "1"); localStorage.setItem("kk-entered", "guest"); } catch {} }
export function enterDemo() {
  if (isDemo()) return;
  localStorage.setItem("kk-onboarded", "1");
  localStorage.setItem("karl-backup-profile", localStorage.getItem(LKEY) || "");
  localStorage.setItem("karl-backup-people", localStorage.getItem("karl-people") || "");
  localStorage.setItem(LKEY, JSON.stringify(DEMO_PROFILE));
  localStorage.setItem("karl-people", JSON.stringify(DEMO_PEOPLE));
  localStorage.setItem(DKEY, "1");
  localStorage.setItem("karl-tour-step", "0");
  localStorage.setItem("karl-tour-open", "1");
  location.href = location.pathname;
}
export function exitDemo() {
  const back = (k, b) => { const v = localStorage.getItem(b); v ? localStorage.setItem(k, v) : localStorage.removeItem(k); localStorage.removeItem(b); };
  back(LKEY, "karl-backup-profile");
  back("karl-people", "karl-backup-people");
  localStorage.removeItem(DKEY);
  localStorage.removeItem(GKEY);
  localStorage.removeItem("kk-entered");
  location.href = location.pathname;
}

let clientP = null;
function getClient() {
  if (!clientP) clientP = fetch("/api/config").then((r) => r.json()).then((c) => (c.supabase ? createClient(c.supabase.url, c.supabase.anonKey) : null)).catch(() => null);
  return clientP;
}

const Ctx = createContext(null);
export const useAccount = () => useContext(Ctx);

export function AccountProvider({ children }) {
  const [sb, setSb] = useState(null);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(EMPTY);
  const [demo, setDemo] = useState(false);
  const [guest, setGuest] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);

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
    if (sb && user && !demo) await sb.auth.updateUser({ data: { profile: p } });
  }
  async function signIn(email) {
    if (!sb) throw new Error("Login isn't configured yet.");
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
      openSignIn: () => setSignInOpen(true),
    }}>
      {demo && <DemoRibbon />}
      {demo && <DemoTour />}
      {signInOpen && <AccountPanel onClose={() => setSignInOpen(false)} />}
      {children}
    </Ctx.Provider>
  );
}

function DemoRibbon() {
  return (
    <div style={{ position: "relative", zIndex: 60, background: "repeating-linear-gradient(45deg,#f5c542,#f5c542 12px,#e8b52f 12px,#e8b52f 24px)", color: "#1a1200", fontSize: 13, fontWeight: 700, padding: "6px 12px", display: "flex", gap: 10, alignItems: "center", justifyContent: "center", flexWrap: "wrap" }}>
      <span>🧪 DEMO MODE · you're "Alex" (Marina) · simulated, nothing is saved</span>
      <TourButton />
      <button onClick={() => { location.href = location.pathname + "?demo=flood"; }} style={{ background: "#1a1200", color: "#f5c542", border: 0, borderRadius: 999, padding: "4px 12px", fontWeight: 700, cursor: "pointer" }}>🌊 Simulate flood warning</button>
      <button onClick={exitDemo} style={{ background: "transparent", color: "#1a1200", border: "1px solid #1a1200", borderRadius: 999, padding: "3px 10px", fontWeight: 700, cursor: "pointer" }}>Exit demo</button>
    </div>
  );
}

const LANGS = ["English", "Español", "中文", "Tagalog", "Tiếng Việt", "Русский"];

export function AccountButton() {
  const a = useAccount();
  const [open, setOpen] = useState(false);
  if (!a) return null;
  const who = a.profile.name || a.user?.email?.split("@")[0];
  const account = a.demo || a.user ? who : who ? `${who} · Sign in` : "Sign in";
  return (
    <>
      {!a.user && <button className="tab" onClick={enterDemo} title="Log in as a demo user, no credentials needed" style={{ background: "var(--warn)", color: "#1a1200", borderColor: "var(--warn)" }}>▶ <span className="hdr-wide">Try demo</span><span className="hdr-narrow">Demo</span></button>}
      <button className="tab" onClick={() => setOpen(true)} aria-label={account} title={account}>
        {a.demo ? "🧪" : "👤"}<span className="hdr-wide">{account}</span>
      </button>
      {open && <AccountPanel onClose={() => setOpen(false)} />}
    </>
  );
}

export function AccountPanel({ onClose }) {
  const a = useAccount();
  const [f, setF] = useState(a.profile);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => setF(a.profile), [a.profile]);

  async function send() {
    setMsg("Sending…");
    try { await a.signIn(email); setMsg("✓ Check your email for a sign-in link from Karl."); }
    catch (e) { setMsg("Couldn't send: " + (e.message || e)); }
  }
  async function save() { await a.saveProfile(f); setSaved(true); setTimeout(() => { setSaved(false); onClose && onClose(); }, 700); }
  const inp = (k, ph) => <input placeholder={ph} value={f[k] || ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} />;

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 2000, display: "grid", placeItems: "center", padding: 16 }}>
      <div className="card" onClick={(e) => e.stopPropagation()} style={{ width: "min(560px,100%)", maxHeight: "90vh", overflow: "auto" }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0 }}>Your Karl profile</h3>
          <button className="tab" onClick={onClose}>✕</button>
        </div>
        <p className="muted" style={{ marginTop: 6 }}>Karl uses this to personalize every answer and the alerts you see.</p>
        <WalletLine />
        <div style={{ display: "grid", gap: 8 }}>
          {inp("name", "Your first name")}
          {inp("address", "Home address (e.g. 2400 Mission St)")}
          {inp("neighborhood", "Neighborhood (e.g. Mission, Marina, Sunset)")}
          <select value={f.language || "English"} onChange={(e) => setF({ ...f, language: e.target.value })}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
          <input placeholder="Communities (e.g. Marina Neighbors, school parents, building group)" value={f.communities || ""} onChange={(e) => setF({ ...f, communities: e.target.value })} />
          <div>
            <div className="src" style={{ marginBottom: 4 }}>Alert subscriptions</div>
            <div className="row">{SUBS.map(([k, l]) => { const on = (f.subs || []).includes(k); return <button key={k} type="button" className={"tab" + (on ? " on" : "")} onClick={() => setF({ ...f, subs: on ? (f.subs || []).filter((x) => x !== k) : [...(f.subs || []), k] })}>{on ? "✓ " : ""}{l}</button>; })}</div>
          </div>
          <textarea rows={2} placeholder="Needs & household (e.g. 2 kids, a dog, uses a wheelchair, insulin in fridge, no car)" value={f.needs || ""} onChange={(e) => setF({ ...f, needs: e.target.value })} />
          <button className="go" onClick={save}>{saved ? "✓ Saved" : a.user ? "Save profile" : "Save on this device"}</button>
        </div>

        <div style={{ borderTop: "1px solid var(--line)", marginTop: 14, paddingTop: 12 }}>
          {a.demo ? (
            <div className="row" style={{ alignItems: "center", justifyContent: "space-between" }}>
              <span>🧪 You're the <b>demo user</b>. Edits stay in this browser and are wiped when you exit.</span>
              <button className="tab" onClick={exitDemo}>Exit demo</button>
            </div>
          ) : a.user ? (
            <div className="row" style={{ alignItems: "center", justifyContent: "space-between" }}>
              <span>Signed in as <b>{a.user.email}</b>. Your profile syncs to every device.</span>
              <button className="tab" onClick={a.signOut}>Sign out</button>
            </div>
          ) : a.enabled ? (
            <>
              <h3>Sign in or sign up</h3>
              <p className="src" style={{ margin: "0 0 6px" }}>New or returning, it's the same: we email you a one-tap link. No password.</p>
              <div className="row">
                <input type="email" placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
                <button className="go" disabled={!email} onClick={send}>Email me a link</button>
              </div>
              {msg && <p className="muted">{msg}</p>}
              <div className="row" style={{ marginTop: 10 }}>
                {!a.guest && <button className="tab" onClick={() => { a.continueAsGuest(); onClose && onClose(); }}>Continue as guest</button>}
                <button className="tab" onClick={enterDemo} style={{ background: "var(--warn)", color: "#1a1200", borderColor: "var(--warn)" }}>▶ Try demo</button>
              </div>
              <p className="src" style={{ marginTop: 6 }}>Guest keeps everything on this device. Demo loads a sample family so you can see Karl in action.</p>
            </>
          ) : (
            <p className="src">{a.ready ? <>Sign-in isn't configured on this deployment yet; your profile is saved on this device. <a href="#" onClick={(e) => { e.preventDefault(); enterDemo(); }}>Try the demo user</a>.</> : "Loading…"}</p>
          )}
        </div>
      </div>
    </div>
  );
}
