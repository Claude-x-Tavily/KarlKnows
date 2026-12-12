"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

// Login (Supabase magic link) + profile. Profile lives in the user's Supabase auth metadata when signed in,
// and on this device (localStorage) otherwise, so personalization works even before login.
const LKEY = "karl-profile";
const EMPTY = { name: "", address: "", neighborhood: "", language: "English", needs: "" };
const loadLocal = () => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(LKEY) || "{}") }; } catch { return EMPTY; } };
const saveLocal = (p) => { try { localStorage.setItem(LKEY, JSON.stringify(p)); } catch {} };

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

  useEffect(() => {
    setProfile(loadLocal());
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
    if (sb && user) await sb.auth.updateUser({ data: { profile: p } });
  }
  async function signIn(email) {
    if (!sb) throw new Error("Login isn't configured yet.");
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
    if (error) throw error;
  }
  async function signOut() { if (sb) await sb.auth.signOut(); setUser(null); }

  // After a magic-link login with no saved remote profile, upload the device profile once.
  useEffect(() => {
    if (sb && user && !user.user_metadata?.profile && (profile.address || profile.name)) sb.auth.updateUser({ data: { profile } });
  }, [sb, user]); // eslint-disable-line

  return <Ctx.Provider value={{ ready, enabled: !!sb, user, profile, saveProfile, signIn, signOut }}>{children}</Ctx.Provider>;
}

const LANGS = ["English", "Español", "中文", "Tagalog", "Tiếng Việt", "Русский"];

export function AccountButton() {
  const a = useAccount();
  const [open, setOpen] = useState(false);
  if (!a) return null;
  const who = a.profile.name || a.user?.email?.split("@")[0];
  return (
    <>
      <button className="tab" onClick={() => setOpen(true)}>
        {a.user ? `👤 ${who}` : who ? `👤 ${who} · Sign in` : "👤 Sign in"}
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
        <div style={{ display: "grid", gap: 8 }}>
          {inp("name", "Your first name")}
          {inp("address", "Home address (e.g. 2400 Mission St)")}
          {inp("neighborhood", "Neighborhood (e.g. Mission, Marina, Sunset)")}
          <select value={f.language || "English"} onChange={(e) => setF({ ...f, language: e.target.value })}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
          <textarea rows={2} placeholder="Needs & household (e.g. 2 kids, a dog, uses a wheelchair, insulin in fridge, no car)" value={f.needs || ""} onChange={(e) => setF({ ...f, needs: e.target.value })} />
          <button className="go" onClick={save}>{saved ? "✓ Saved" : a.user ? "Save profile" : "Save on this device"}</button>
        </div>

        <div style={{ borderTop: "1px solid var(--line)", marginTop: 14, paddingTop: 12 }}>
          {a.user ? (
            <div className="row" style={{ alignItems: "center", justifyContent: "space-between" }}>
              <span>Signed in as <b>{a.user.email}</b>. Your profile syncs to every device.</span>
              <button className="tab" onClick={a.signOut}>Sign out</button>
            </div>
          ) : a.enabled ? (
            <>
              <h3>Sign in to sync across devices</h3>
              <div className="row">
                <input type="email" placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
                <button className="go" disabled={!email} onClick={send}>Email me a link</button>
              </div>
              {msg && <p className="muted">{msg}</p>}
            </>
          ) : (
            <p className="src">{a.ready ? "Sign-in isn't configured on this deployment yet; your profile is saved on this device." : "Loading…"}</p>
          )}
        </div>
      </div>
    </div>
  );
}
