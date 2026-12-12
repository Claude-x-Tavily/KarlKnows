"use client";
import { useEffect, useState } from "react";
import "@/app/community.css";
import { DRIVES, WELCOME_COINS, findDrive, encodeDrive, decodeDrive } from "@/lib/drives";
import { Icon, Field, Empty, count } from "@/components/ui";

// Practice points wallet + community help drives. Points are not money: nothing is collected.
// (Storage keys and lib names still say "coins"/"wallet" so saved data keeps working.)
const isDemo = () => { try { return localStorage.getItem("karl-demo") === "1"; } catch { return false; } };
const wkey = () => (isDemo() ? "kk-wallet-demo" : "kk-wallet");
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); window.dispatchEvent(new Event("kk-wallet")); } catch {} };
const num = (n) => Number(n || 0).toLocaleString("en-US");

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
      <b>{num(w.balance)} practice points</b>
      <span className="muted small">Not money. Use them to try backing a neighborhood drive.</span>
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

// Nobody is verified yet, so there is no verified badge. Built-in examples say they are samples.
const Status = ({ d }) => <span className={"pill " + (d.sample ? "info" : "unverified")}>{d.sample ? "Sample drive" : "Not verified"}</span>;

// Compact row used inside the Neighbors view.
export function DriveCard({ d, onOpen }) {
  const s = useDriveState(d);
  const pct = Math.min(100, Math.round((s.raised / d.goal) * 100));
  return (
    <button type="button" className="drive-card" onClick={onOpen}>
      <span className="cm-av"><Icon name="shield" /></span>
      <span className="drive-card-t"><b>{d.title}</b><span className="muted small"><Status d={d} /> {d.organizer}</span>
        <span className="bar" aria-hidden="true"><i style={{ width: pct + "%" }} /></span><span className="small"><b>{num(s.raised)}</b> of {num(d.goal)} points ({pct}%)</span></span>
    </button>
  );
}

export function DrivesPanel({ communityId, name, open }) {
  const [list, setList] = useState([]);
  const [making, setMaking] = useState(false);
  useEffect(() => { const r = () => setList([...(isDemo() ? DRIVES : []), ...myDrives()].filter((d) => d.community_id === communityId)); r(); window.addEventListener("kk-wallet", r); return () => window.removeEventListener("kk-wallet", r); }, [communityId]);
  return (
    <div className="drives">
      <div className="cm-sub-h"><h4>Help drives</h4>{(list.length > 0 || making) && <button type="button" className="linkish" aria-expanded={making} onClick={() => setMaking(!making)}>{making ? "Close" : "Start a drive"}</button>}</div>
      {making && <CreateDrive communityId={communityId} community={name} done={(d) => { setMaking(false); open(d); }} />}
      {list.length === 0 && !making && <Empty action={<button type="button" className="btn" onClick={() => setMaking(true)}>Start a drive</button>}>No drives yet. Start one to ask neighbors for supplies or volunteers.</Empty>}
      {list.map((d) => <DriveCard key={d.id} d={d} onOpen={() => open(d)} />)}
    </div>
  );
}

function CreateDrive({ communityId, community, done }) {
  const [f, setF] = useState({ title: "", story: "", goal: 2000, needs: "" });
  const [error, setError] = useState("");
  return (
    <form className="drive-form" noValidate onSubmit={(e) => {
      e.preventDefault(); if (!f.title.trim()) return setError("Add a title so neighbors know what this is for.");
      const prof = read("karl-profile", {});
      const d = { id: communityId + "-" + Date.now().toString(36), community_id: communityId, title: f.title.trim(), story: f.story.trim(), goal: Math.max(100, Number(f.goal) || 1000),
        organizer: prof.name || "Neighbor", org: community, raised: 0, supporters: 0, needs: f.needs.split(",").map((x) => x.trim()).filter(Boolean).map((label) => ({ label, want: 5, have: 0 })), updates: [], recent: [], created: Date.now() };
      saveMyDrive(d); done(d);
    }}>
      <p className="muted small">Drives are marked "Not verified". Anyone with the share link can read what you write here, including your profile name.</p>
      <Field label="What is the drive for?" hint="For example: generators for our block" error={error}>
        <input value={f.title} maxLength={120} onChange={(e) => { setF({ ...f, title: e.target.value }); setError(""); }} />
      </Field>
      <Field label="Why it matters" hint="Who it helps and what is needed">
        <textarea rows={3} value={f.story} maxLength={2000} onChange={(e) => setF({ ...f, story: e.target.value })} />
      </Field>
      <Field label="Goal in practice points">
        <input type="number" inputMode="numeric" min="100" value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} />
      </Field>
      <Field label="Also needed (optional)" hint="Separate with commas: volunteers Saturday morning, truck, sandbags">
        <input value={f.needs} onChange={(e) => setF({ ...f, needs: e.target.value })} />
      </Field>
      <button className="btn primary">Create drive</button>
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
  const [msg, setMsg] = useState(null); // {ok, text}
  const [share, setShare] = useState(null); // "copied" | link to copy by hand
  const back = onBack && <button type="button" className="linkish drive-back" onClick={onBack}><Icon name="back" /> Back to neighbors</button>;
  // Inside Neighbors the page already has its h1, so headings move down a level.
  const H1 = embedded ? "h3" : "h1";
  const H2 = embedded ? "h4" : "h2";
  if (!d) return <article className="drive">{back}<Empty action={<a className="btn primary" href="/">Open Karl Knows</a>}>Drive not found. This link may be incomplete, so ask the organizer to share it again.</Empty></article>;
  const pct = Math.min(100, Math.round((s.raised / d.goal) * 100));
  async function doShare() {
    const url = shareUrl(d);
    try {
      if (navigator.share) await navigator.share({ title: d.title, text: `Help drive: ${d.title}`, url });
      else { await navigator.clipboard.writeText(url); setShare("copied"); setTimeout(() => setShare(null), 4000); }
    } catch (e) { if (e?.name !== "AbortError") setShare(url); }
  }
  function backIt() {
    const name = read("karl-profile", {}).name || "You";
    setMsg(give(d, amt, name) ? { ok: true, text: `Thank you. You backed this with ${amt} points.` } : { ok: false, text: "You don't have enough points. Pick a smaller amount." });
  }
  const supporters = [...s.gifts, ...(d.recent || [])].slice(0, 6);
  return (
    <article className="drive">
      {back}
      <p className="note warn"><Icon name="info" /><span>Practice points are not money and nothing is collected. {d.sample ? "This is a sample drive for the demo." : "This drive is not verified. Check who is behind it before you give time or supplies."}</span></p>
      <header className="drive-h">
        <H1>{d.title}</H1>
        <p className="muted"><Status d={d} /> <b>{d.organizer}</b>{d.org ? " · " + d.org : ""}</p>
      </header>
      <div className="drive-grid">
        <div>
          <p className="drive-story">{d.story}</p>
          {(d.needs || []).length > 0 && <section><H2>Also needed</H2>{d.needs.map((n, i) => { const v = !!s.vol[i]; const have = n.have + (v ? 1 : 0); return (
            <div key={i} className="need"><div><b>{n.label}</b><div className="bar sm" aria-hidden="true"><i style={{ width: Math.min(100, (have / n.want) * 100) + "%" }} /></div><span className="muted small">{have} of {n.want}</span></div>
              <button type="button" className="btn" aria-pressed={v} onClick={() => write(vkey(d.id), { ...s.vol, [i]: !v })}>{v && <Icon name="check" />}{v ? "You're in" : "I can help"}<span className="sr">: {n.label}</span></button></div>); })}</section>}
          {(d.updates || []).length > 0 && <section><H2>Updates</H2>{d.updates.map((u, i) => <div key={i} className="upd"><span className="muted small">{u.at}</span><p>{u.text}</p></div>)}</section>}
        </div>
        <aside className="drive-side card">
          <div className="drive-raised"><b>{num(s.raised)}</b> <span className="muted">of {num(d.goal)} practice points</span></div>
          <div className="bar big" aria-hidden="true"><i style={{ width: pct + "%" }} /></div>
          <div className="muted small">{pct}% · {count(s.supporters, "supporter")}</div>
          <div className="amts" role="group" aria-label="Points to give">{[25, 50, 100, 250].map((a) => <button type="button" key={a} className="btn" aria-pressed={amt === a} onClick={() => { setAmt(a); setMsg(null); }}>{a}</button>)}</div>
          <button type="button" className="btn primary block" onClick={backIt}>Back with {amt} points</button>
          <p className={"drive-msg" + (msg && !msg.ok ? " bad" : "")} role="status">{msg?.text}</p>
          {w && <p className="muted small">You have {num(w.balance)} practice points.</p>}
          <button type="button" className="btn block" onClick={doShare}>Share this drive</button>
          <p className="small" role="status">{share === "copied" ? "Link copied." : ""}</p>
          {share && share !== "copied" && <Field label="Couldn't copy. Select and copy this link"><input readOnly value={share} onFocus={(e) => e.target.select()} /></Field>}
          {supporters.length > 0 && <><H2 className="drive-sup-h">Recent supporters</H2>
            {supporters.map((g, i) => <div key={i} className="small sup"><span>{g.name}</span><b>{num(g.amount)}</b></div>)}</>}
        </aside>
      </div>
      {!embedded && <p className="center small drive-foot"><a className="linkish" href="/">Karl Knows · Prepared before. Helped after.</a></p>}
    </article>
  );
}
