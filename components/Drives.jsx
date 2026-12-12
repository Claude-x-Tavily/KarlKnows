"use client";
import { useEffect, useState } from "react";
import "@/app/community.css";
import { DRIVES, WELCOME_COINS, findDrive, encodeDrive, decodeDrive } from "@/lib/drives";

// Karl Coins wallet + community help drives. Karl Coins are a DEMO currency: no real money moves.
const isDemo = () => { try { return localStorage.getItem("karl-demo") === "1"; } catch { return false; } };
const wkey = () => (isDemo() ? "kk-wallet-demo" : "kk-wallet");
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); window.dispatchEvent(new Event("kk-wallet")); } catch {} };

function loadWallet() {
  let w = read(wkey(), null);
  if (!w) { w = { balance: WELCOME_COINS, history: [{ label: "Welcome gift from Karl", amount: WELCOME_COINS, at: Date.now() }] }; write(wkey(), w); }
  return w;
}
export function useWallet() {
  const [w, setW] = useState(null);
  useEffect(() => { const r = () => setW(loadWallet()); r(); window.addEventListener("kk-wallet", r); window.addEventListener("storage", r); return () => { window.removeEventListener("kk-wallet", r); window.removeEventListener("storage", r); }; }, []);
  return w;
}
function spend(amount, label) {
  const w = loadWallet();
  if (amount > w.balance) return false;
  write(wkey(), { balance: w.balance - amount, history: [{ label, amount: -amount, at: Date.now() }, ...w.history].slice(0, 50) });
  return true;
}

export function WalletLine() {
  const w = useWallet();
  if (!w) return null;
  return (
    <div className="wallet">
      <span className="coin">K</span>
      <div><b>{w.balance.toLocaleString()} Karl Coins</b><div className="muted small">Demo currency, no real money. Everyone starts with {WELCOME_COINS}. Use them to back neighborhood drives.</div></div>
    </div>
  );
}

const gkey = (id) => "kk-drive-gifts:" + (isDemo() ? "demo:" : "") + id;
const vkey = (id) => "kk-drive-vol:" + (isDemo() ? "demo:" : "") + id;
export function myDrives() { return read(isDemo() ? "kk-my-drives-demo" : "kk-my-drives", []); }
function saveMyDrive(d) { const k = isDemo() ? "kk-my-drives-demo" : "kk-my-drives"; write(k, [d, ...read(k, []).filter((x) => x.id !== d.id)]); }
export const shareUrl = (d) => `${location.origin}/drive/${d.id}${findDrive(d.id) ? "" : "?d=" + encodeDrive(d)}`;

function useDriveState(d) {
  const [gifts, setGifts] = useState([]); const [vol, setVol] = useState({});
  useEffect(() => { if (!d) return; const r = () => { setGifts(read(gkey(d.id), [])); setVol(read(vkey(d.id), {})); }; r(); window.addEventListener("kk-wallet", r); return () => window.removeEventListener("kk-wallet", r); }, [d?.id]); // eslint-disable-line
  const mine = gifts.reduce((a, g) => a + g.amount, 0);
  return { gifts, vol, raised: (d?.raised || 0) + mine, supporters: (d?.supporters || 0) + (gifts.length ? 1 : 0) };
}

function give(d, amount, name) {
  if (!spend(amount, `Backed: ${d.title}`)) return false;
  write(gkey(d.id), [{ name: name || "You", amount, at: Date.now() }, ...read(gkey(d.id), [])]);
  return true;
}

// Compact card used inside the Neighbors view.
export function DriveCard({ d, onOpen }) {
  const s = useDriveState(d);
  const pct = Math.min(100, Math.round((s.raised / d.goal) * 100));
  return (
    <button className="drive-card" onClick={onOpen}>
      <span className="cm-av">{d.emoji || "💛"}</span>
      <span className="drive-card-t"><b>{d.title}</b><span className="muted small">{d.verified && <span className="verified">✔ Verified</span>} {d.organizer}</span>
        <span className="bar"><i style={{ width: pct + "%" }} /></span><span className="small"><b>{s.raised.toLocaleString()}</b> of {d.goal.toLocaleString()} coins · {pct}%</span></span>
    </button>
  );
}

export function DrivesPanel({ communityId, name, open }) {
  const [list, setList] = useState([]);
  const [making, setMaking] = useState(false);
  useEffect(() => { const r = () => setList([...(isDemo() ? DRIVES : []), ...myDrives()].filter((d) => d.community_id === communityId)); r(); window.addEventListener("kk-wallet", r); return () => window.removeEventListener("kk-wallet", r); }, [communityId]);
  return (
    <div className="drives">
      <div className="cm-skills-h"><b className="small">💛 Help drives</b><button className="linkish small" onClick={() => setMaking(!making)}>{making ? "Close" : "＋ Start a drive"}</button></div>
      {making && <CreateDrive communityId={communityId} community={name} done={(d) => { setMaking(false); open(d); }} />}
      {list.length === 0 && !making && <p className="muted small">No drives yet. Verified organizers can raise coins, supplies and volunteers for the neighborhood.</p>}
      {list.map((d) => <DriveCard key={d.id} d={d} onOpen={() => open(d)} />)}
    </div>
  );
}

function CreateDrive({ communityId, community, done }) {
  const [verified, setVerified] = useState(false);
  const [f, setF] = useState({ title: "", story: "", goal: 2000, needs: "" });
  useEffect(() => { setVerified(read("kk-verified", false)); }, []);
  if (!verified) return (
    <div className="drive-verify">
      <p className="small">Drives are led by verified organizers so donors know who they're backing.</p>
      <button className="go sm" onClick={() => { write("kk-verified", true); setVerified(true); }}>✔ Verify me as an organizer</button>
      <p className="muted small">Mock verification for now: a real version checks ID and a community reference.</p>
    </div>
  );
  const prof = read("karl-profile", {});
  return (
    <form className="drive-form" onSubmit={(e) => {
      e.preventDefault(); if (!f.title.trim()) return;
      const d = { id: communityId + "-" + Date.now().toString(36), community_id: communityId, emoji: "💛", title: f.title.trim(), story: f.story.trim(), goal: Math.max(100, Number(f.goal) || 1000),
        organizer: prof.name || "Neighbor", org: community, verified: true, raised: 0, supporters: 0, needs: f.needs.split(",").map((x) => x.trim()).filter(Boolean).map((label) => ({ label, want: 5, have: 0 })), updates: [], recent: [], created: Date.now() };
      saveMyDrive(d); done(d);
    }}>
      <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="What are you raising for? e.g. Generators for our block" />
      <textarea rows={3} value={f.story} onChange={(e) => setF({ ...f, story: e.target.value })} placeholder="Why it matters, who it helps, what the coins buy" />
      <label className="small">Goal (Karl Coins)<input type="number" min="100" value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} /></label>
      <input value={f.needs} onChange={(e) => setF({ ...f, needs: e.target.value })} placeholder="Also need (comma separated): volunteers Sat AM, truck, sandbags" />
      <button className="go sm">Create drive and get share link</button>
    </form>
  );
}

// Full drive page: /drive/[id] (shareable; works for anyone, anywhere).
export function DriveView({ id, encoded, embedded, onBack }) {
  const [d, setD] = useState(() => findDrive(id) || (encoded ? decodeDrive(encoded) : null));
  useEffect(() => { if (!d) setD(myDrives().find((x) => x.id === id) || null); }, [id]); // eslint-disable-line
  const s = useDriveState(d);
  const w = useWallet();
  const [amt, setAmt] = useState(50);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  if (!d) return <div className="card"><h3>Drive not found</h3><p className="muted">This link may be incomplete. Ask the organizer to share it again.</p><a className="go" href="/">Open Karl Knows</a></div>;
  const pct = Math.min(100, Math.round((s.raised / d.goal) * 100));
  const name = read("karl-profile", {}).name || "You";
  async function share() {
    const url = shareUrl(d);
    try { if (navigator.share) await navigator.share({ title: d.title, text: `Help ${d.org}: ${d.title}`, url }); else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } } catch {}
  }
  return (
    <article className="drive">
      {onBack && <button className="linkish small" onClick={onBack}>← Back to neighbors</button>}
      <div className="demo-money">🪙 Karl Coins are a demo currency. No real money is collected.{d.sample && " This is a sample drive for the demo."}</div>
      <div className="drive-h"><span className="drive-emoji">{d.emoji || "💛"}</span><div><h1>{d.title}</h1>
        <p className="muted">{d.verified && <span className="verified">✔ Verified organizer</span>} <b>{d.organizer}</b> · {d.org}</p></div></div>
      <div className="drive-grid">
        <div>
          <p className="drive-story">{d.story}</p>
          {(d.needs || []).length > 0 && <><h3>Also needed</h3>{d.needs.map((n, i) => { const v = !!s.vol[i]; const have = n.have + (v ? 1 : 0); return (
            <div key={i} className="need"><div><b>{n.label}</b><div className="bar sm"><i style={{ width: Math.min(100, (have / n.want) * 100) + "%" }} /></div><span className="muted small">{have} of {n.want}</span></div>
              <button className={"tab" + (v ? " on" : "")} onClick={() => write(vkey(d.id), { ...s.vol, [i]: !v })}>{v ? "✓ You're in" : "I can help"}</button></div>); })}</>}
          {(d.updates || []).length > 0 && <><h3>Updates</h3>{d.updates.map((u, i) => <div key={i} className="upd"><span className="muted small">{u.at}</span><p>{u.text}</p></div>)}</>}
        </div>
        <aside className="drive-side card">
          <div className="drive-raised"><b>{s.raised.toLocaleString()}</b> <span className="muted">of {d.goal.toLocaleString()} Karl Coins</span></div>
          <div className="bar big"><i style={{ width: pct + "%" }} /></div>
          <div className="muted small">{pct}% · {s.supporters} supporters</div>
          <div className="amts">{[25, 50, 100, 250].map((a) => <button key={a} className={"tab" + (amt === a ? " on" : "")} onClick={() => setAmt(a)}>{a}</button>)}</div>
          <button className="go" style={{ width: "100%" }} onClick={() => { if (give(d, amt, name)) setMsg(`Thank you! You backed this with ${amt} coins.`); else setMsg("Not enough coins in your wallet."); }}>Back with {amt} coins</button>
          {msg && <p className="small" style={{ color: "var(--ok)" }}>{msg}</p>}
          {w && <p className="muted small">Your wallet: {w.balance.toLocaleString()} coins</p>}
          <button className="ghost" style={{ width: "100%", marginTop: 8 }} onClick={share}>{copied ? "✓ Link copied" : "🔗 Share this drive"}</button>
          <h4 className="small" style={{ margin: "14px 0 4px" }}>Recent supporters</h4>
          {[...s.gifts, ...(d.recent || [])].slice(0, 6).map((g, i) => <div key={i} className="small sup"><span>{g.name}</span><b>{g.amount}</b></div>)}
        </aside>
      </div>
      {!embedded && <p className="center small" style={{ marginTop: 20 }}><a href="/">Karl Knows · Prepared before. Helped after.</a></p>}
    </article>
  );
}
