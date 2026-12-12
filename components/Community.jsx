"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCommunity } from "@/components/CommunityStore";
import { matchHelpers } from "@/lib/communitySeed";
import "@/app/community.css";
import { DrivesPanel, DriveView, WalletLine } from "@/components/Drives";

const EMOJI = ["👍", "❤️", "🙏", "😮", "💪"];
const CATS = { offer: ["Power", "Supplies", "Ride", "Hands", "Kids", "Medical", "Language", "Shelter"], request: ["Ride", "Supplies", "Hands", "Power", "Medical", "Kids", "Language", "Check on someone"] };
const ROLE_BADGE = { admin: "Admin", moderator: "Mod", karl: "Karl", official: "Official" };
const t = (iso) => { const d = new Date(iso); const m = Math.round((Date.now() - d) / 60000); return m < 1 ? "now" : m < 60 ? m + "m" : m < 1440 ? Math.round(m / 60) + "h" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" }); };

// ---------------------------------------------------------------------------------------------
// Neighbors view: communities → groups → chat (WhatsApp Communities style)
// ---------------------------------------------------------------------------------------------
export function Community({ openGroupId, setPoints }) {
  const c = useCommunity();
  const [gid, setGid] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [drive, setDrive] = useState(null);
  useEffect(() => { if (openGroupId) { setGid(openGroupId); setDrive(null); } }, [openGroupId]);
  // Default: your neighborhood's announcements (or the first community you're in).
  useEffect(() => {
    if (c.loading || gid) return;
    const first = c.home?.id || Object.keys(c.memberships)[0];
    if (first && typeof window !== "undefined" && window.innerWidth > 860) setGid(first + "-announcements");
  }, [c.loading]); // eslint-disable-line
  useEffect(() => { if (gid && !c.loading) { c.loadGroup(gid); } }, [gid, c.mode]); // eslint-disable-line
  if (c.loading) return <p className="spin">Loading your neighborhood…</p>;
  const g = c.groups.find((x) => x.id === gid);
  return (
    <div className="cm-wrap">
      {c.mode === "local" && <div className="cm-note">Preview: community tables aren't set up on the server yet, so messages stay on this device.</div>}
      {c.mode === "demo" && <div className="cm-note demo">🧪 Demo neighbors are simulated. Try "Simulate flood warning" and watch Announcements.</div>}
      <div className={"cm" + (g || drive ? " has-chat" : "")}>
        <Sidebar gid={gid} open={(id) => { setGid(id); setShowInfo(false); setDrive(null); }} openDrive={(d) => setDrive(d)} />
        <section className="cm-main">
          {drive ? <div className="cm-drive-pane"><DriveView key={drive.id} id={drive.id} encoded={null} embedded onBack={() => setDrive(null)} /></div> : g ? <Chat key={g.id} g={g} back={() => setGid(null)} info={() => setShowInfo((v) => !v)} showInfo={showInfo} setPoints={setPoints} />
            : <div className="cm-empty"><b>Pick a group</b><p className="muted">Your neighborhood's announcements, your block, your building and the people who look out for each other.</p></div>}
        </section>
      </div>
      {c.toast && <div className="cm-toast" role="status">{c.toast}</div>}
    </div>
  );
}

function Sidebar({ gid, open, openDrive }) {
  const c = useCommunity();
  const mine = c.communities.filter((x) => c.isMember(x.id));
  const others = c.communities.filter((x) => !c.isMember(x.id)).sort((a, b) => (b.id === c.home?.id) - (a.id === c.home?.id));
  return (
    <aside className="cm-side">
      <WalletLine />
      <MySkills />
      {mine.length === 0 && c.home && (
        <div className="cm-suggest">
          <span>{c.home.emoji}</span>
          <div><b>{c.home.name}</b><p className="muted">Your neighborhood. Join to get alerts and help from neighbors.</p></div>
          <button className="go" onClick={async () => { await c.join(c.home.id); open(c.home.id + "-announcements"); }}>Join</button>
        </div>
      )}
      {mine.map((cm) => <CommunityBlock key={cm.id} cm={cm} gid={gid} open={open} openDrive={openDrive} />)}
      <h4 className="cm-h">Discover neighborhoods</h4>
      {others.map((cm) => (
        <div key={cm.id} className="cm-disc">
          <span className="cm-av">{cm.emoji}</span>
          <button className="cm-disc-t" onClick={() => open(cm.id + "-announcements")}><b>{cm.name}</b>{cm.id === c.home?.id && <i className="cm-you">your area</i>}<span className="muted">{cm.description}</span></button>
          <button className="tab" onClick={async () => { await c.join(cm.id); open(cm.id + "-announcements"); }}>Join</button>
        </div>
      ))}
    </aside>
  );
}

function CommunityBlock({ cm, gid, open, openDrive }) {
  const c = useCommunity();
  const role = c.roleIn(cm.id);
  const groups = c.groups.filter((g) => g.community_id === cm.id).sort((a, b) => a.sort - b.sort);
  const muted = c.memberships[cm.id]?.muted;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  return (
    <div className="cm-block">
      <div className="cm-comm">
        <span className="cm-av big">{cm.emoji}</span>
        <div style={{ flex: 1, minWidth: 0 }}><b>{cm.name}</b>{role !== "member" && <span className={"cm-role " + role}>{ROLE_BADGE[role]}</span>}<div className="muted small">{cm.description}</div></div>
        <button className="cm-icon" title={muted ? "Unmute" : "Mute"} onClick={() => c.setMuted(cm.id, !muted)}>{muted ? "🔕" : "🔔"}</button>
      </div>
      {groups.map((g) => {
        const joined = g.kind === "announcements" || c.groupJoined.includes(g.id);
        const last = [...c.messages].reverse().find((m) => m.group_id === g.id);
        const n = c.unread[g.id];
        return (
          <button key={g.id} className={"cm-g" + (gid === g.id ? " on" : "") + (joined ? "" : " not")} onClick={() => open(g.id)}>
            <span className="cm-av">{g.emoji}</span>
            <span className="cm-g-t"><b>{g.name}</b><span className="muted small">{joined ? (last ? `${last.author_name.split(" ")[0]}: ${last.kind === "text" ? last.body : labelKind(last)}` : g.description) : "Tap to preview · join to chat"}</span></span>
            {n > 0 && !muted && <span className={"cm-badge" + (g.kind === "announcements" ? " ann" : "")}>{n}</span>}
          </button>
        );
      })}
      <DrivesPanel communityId={cm.id} name={cm.name} open={openDrive} />
      <div className="cm-row-actions">
        {adding ? (
          <form onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; const id = await c.createGroup(cm.id, name.trim(), "💬", "Created by " + c.myName); setAdding(false); setName(""); id && open(id); }} className="row" style={{ gap: 6 }}>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name, e.g. 2200 block Bay St" />
            <button className="tab">Create</button>
          </form>
        ) : <button className="linkish small" onClick={() => setAdding(true)}>＋ New group</button>}
        <button className="linkish small" onClick={() => confirm(`Leave ${cm.name}? You'll stop getting its alerts.`) && c.leave(cm.id)}>Leave community</button>
      </div>
    </div>
  );
}
const labelKind = (m) => ({ alert: "⚠️ " + m.body, offer: "🤝 Offer: " + m.body, request: "🙋 Needs: " + m.body, poll: "📊 " + m.body, checkin: "✅ Safety check-in", system: m.body }[m.kind] || m.body);

// Skill & supply swap: what you can offer neighbors. Karl uses this to match help requests.
function MySkills() {
  const c = useCommunity();
  const [edit, setEdit] = useState(false);
  const [sk, setSk] = useState(""); const [su, setSu] = useState(""); const [bl, setBl] = useState("");
  useEffect(() => { setSk(c.mySkills.join(", ")); setSu(c.mySupplies.join(", ")); setBl(c.myBlock || ""); }, [c.mySkills, c.mySupplies, c.myBlock]);
  const split = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
  const has = c.mySkills.length + c.mySupplies.length > 0;
  return (
    <div className="cm-skills">
      <div className="cm-skills-h"><b>What I can offer</b><button className="linkish small" onClick={() => setEdit(!edit)}>{edit ? "Close" : has ? "Edit" : "Add"}</button></div>
      {!edit && (has ? <div className="chips">{c.mySkills.map((x) => <span key={x} className="chip sk">{x}</span>)}{c.mySupplies.map((x) => <span key={x} className="chip su">{x}</span>)}</div>
        : <p className="muted small">Add skills (nurse, electrician, Cantonese) and supplies (generator, truck). Karl will match you to neighbors who ask for them.</p>)}
      {edit && (
        <form onSubmit={async (e) => { e.preventDefault(); await c.saveSkills(split(sk), split(su), bl.trim()); setEdit(false); c.setToast("Saved. Karl will match you to nearby requests."); }}>
          <label className="small">Skills<input value={sk} onChange={(e) => setSk(e.target.value)} placeholder="CPR, Spanish speaker, electrician" /></label>
          <label className="small">Supplies<input value={su} onChange={(e) => setSu(e.target.value)} placeholder="generator, truck, sandbags" /></label>
          <label className="small">Your block (cross streets, never your address)<input value={bl} onChange={(e) => setBl(e.target.value)} placeholder="Fillmore & Chestnut" /></label>
          <button className="go" style={{ marginTop: 8, minHeight: 40 }}>Save</button>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------------------------
function Chat({ g, back, info, showInfo, setPoints }) {
  const c = useCommunity();
  const cm = c.communities.find((x) => x.id === g.community_id);
  const role = c.roleIn(g.community_id);
  const joined = g.kind === "announcements" ? c.isMember(g.community_id) : c.groupJoined.includes(g.id);
  const readable = g.kind === "announcements" || joined || c.mode !== "live";
  const msgs = useMemo(() => c.messages.filter((m) => m.group_id === g.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)), [c.messages, g.id]);
  const pinned = msgs.filter((m) => m.pinned);
  const [reply, setReply] = useState(null);
  const [digest, setDigest] = useState(null);
  const listRef = useRef(null);
  const canPost = joined && (!g.admin_only || role === "admin" || role === "moderator");
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length, c.typing[g.id]]);
  useEffect(() => { if (joined) c.markRead(g.id); }, [msgs.length, joined]); // eslint-disable-line
  async function catchUp() {
    setDigest({ busy: true });
    const r = await fetch("/api/community/karl", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "digest", group: g.name, neighborhood: cm?.neighborhood, messages: msgs.slice(-60).map(({ author_name, kind, body, meta }) => ({ author_name, kind, body, meta: { status: meta?.status } })) }) }).then((x) => x.json()).catch((e) => ({ error: String(e) }));
    setDigest(r);
  }
  const jump = (id) => document.getElementById("msg-" + id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  return (
    <div className="chat">
      <header className="chat-h">
        <button className="cm-icon back" onClick={back} aria-label="Back to groups">←</button>
        <span className="cm-av">{g.emoji}</span>
        <button className="chat-title" onClick={info}><b>{g.name}</b><span className="muted small">{cm?.name}{g.kind === "announcements" ? " · everyone in the community" : ""}</span></button>
        <button className="tab" onClick={catchUp} title="Karl summarizes the chat and matches requests to offers">✨ Catch me up</button>
      </header>
      {showInfo && (
        <div className="chat-info">
          <p>{g.description}</p>
          {g.kind !== "announcements" && (joined ? <button className="ghost" onClick={() => c.leaveGroup(g.id)}>Leave group</button> : <button className="go" onClick={() => c.joinGroup(g.id)}>Join group</button>)}
          {role && <p className="muted small">You are {role === "member" ? "a member" : "an " + role} of {cm?.name}.{role !== "member" && " You can pin messages, post announcements and remove messages."}</p>}
        </div>
      )}
      {pinned.length > 0 && (
        <button className="chat-pin" onClick={() => jump(pinned[pinned.length - 1].id)}>📌 <span>{pinned[pinned.length - 1].body}</span>{pinned.length > 1 && <i>+{pinned.length - 1}</i>}</button>
      )}
      {digest && (
        <div className="chat-digest">
          <button className="cm-icon" style={{ float: "right" }} onClick={() => setDigest(null)} aria-label="Close">✕</button>
          <b>✨ Karl's catch-up</b>
          {digest.busy ? <p className="spin">Reading the last {Math.min(60, msgs.length)} messages…</p> : digest.error ? <p className="muted">{digest.error}</p> : <>
            <p>{digest.summary}</p>
            {(digest.urgent || []).length > 0 && <><b className="small">Needs help now</b><ul>{digest.urgent.map((u, i) => <li key={i}>{u}</li>)}</ul></>}
            {(digest.matches || []).length > 0 && <><b className="small">Karl's matches</b><ul>{digest.matches.map((m, i) => <li key={i}><b>{m.offer}</b> → {m.request} <span className="muted">({m.why})</span></li>)}</ul></>}
            {digest.nextStep && <p className="muted">→ {digest.nextStep}</p>}
          </>}
        </div>
      )}
      <div className="chat-list" ref={listRef}>
        {!readable ? <div className="cm-empty"><b>Join to read this group</b><p className="muted">Group chats are for members.</p><button className="go" onClick={() => c.joinGroup(g.id)}>Join {g.name}</button></div>
          : msgs.length === 0 ? <p className="muted center">No messages yet. Say hi to your neighbors 👋</p>
          : msgs.map((m, i) => <Msg key={m.id} m={m} prev={msgs[i - 1]} g={g} role={role} setReply={setReply} jump={jump} all={msgs} />)}
        {c.typing[g.id] && <div className="typing"><i /><i /><i /> {c.typing[g.id]} is typing…</div>}
      </div>
      {canPost ? <Composer g={g} reply={reply} setReply={setReply} role={role} />
        : <div className="chat-locked">{!joined ? <><span>{g.kind === "announcements" ? "Join to get these alerts and updates." : "Join to chat with this group."}</span><button className="go" onClick={() => (g.kind === "announcements" ? c.join(g.community_id) : c.joinGroup(g.id))}>Join</button></>
          : <span>📣 Only admins and moderators post here. You can react and answer check-ins.</span>}</div>}
    </div>
  );
}

function Msg({ m, prev, g, role, setReply, jump, all }) {
  const c = useCommunity();
  const mine = m.user_id && m.user_id === c.uid;
  const mod = role === "admin" || role === "moderator";
  const [menu, setMenu] = useState(false);
  const replyTo = m.reply_to && all.find((x) => x.id === m.reply_to);
  const grouped = prev && prev.user_id === m.user_id && prev.author_name === m.author_name && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60000 && m.kind === "text" && prev.kind === "text";
  if (m.kind === "system") return <div className="msg-sys">{m.body}</div>;
  const wide = ["alert", "poll", "checkin", "offer", "request"].includes(m.kind);
  return (
    <div id={"msg-" + m.id} className={"msg" + (mine ? " mine" : "") + (wide ? " wide" : "") + (grouped ? " grouped" : "") + (m.author_role === "karl" ? " karl" : "")} onMouseLeave={() => setMenu(false)}>
      <div className={"bub k-" + m.kind + (m.kind === "alert" ? " sev-" + (m.meta?.severity || "advisory") : "")}>
        {!grouped && !mine && <div className="bub-who">{m.author_name}{ROLE_BADGE[m.author_role] && <span className={"cm-role " + m.author_role}>{ROLE_BADGE[m.author_role]}</span>}</div>}
        {replyTo && <button className="bub-quote" onClick={() => jump(replyTo.id)}><b>{replyTo.author_name}</b><span>{replyTo.body}</span></button>}
        <Body m={m} g={g} />
        <div className="bub-meta">{m.pinned && "📌 "}{t(m.created_at)}</div>
        <button className="bub-more" aria-label="Message actions" onClick={() => setMenu(!menu)}>⌄</button>
        {menu && (
          <div className="bub-menu" onClick={() => setMenu(false)}>
            <div className="bub-emoji">{EMOJI.map((e) => <button key={e} onClick={() => c.act(m.id, "react", e)}>{e}</button>)}</div>
            <button onClick={() => setReply(m)}>↩ Reply</button>
            {mod && <button onClick={() => c.act(m.id, m.pinned ? "unpin" : "pin")}>{m.pinned ? "Unpin" : "📌 Pin"}</button>}
            {(mine || mod) && <button className="danger" onClick={() => c.remove(m.id)}>Delete</button>}
          </div>
        )}
      </div>
      {Object.keys(m.reactions || {}).length > 0 && (
        <div className="reacts">{Object.entries(m.reactions).map(([e, l]) => <button key={e} className={l.includes(c.uid) ? "on" : ""} onClick={() => c.act(m.id, "react", e)}>{e} {l.length}</button>)}</div>
      )}
    </div>
  );
}

function Body({ m, g }) {
  const c = useCommunity();
  const src = m.meta?.source && <a className="src" href={m.meta.source} target="_blank" rel="noreferrer">↗ {new URL(m.meta.source).hostname.replace("www.", "")}</a>;
  const srcs = (m.meta?.sources || []).filter((s) => s?.url).map((s, i) => <a key={i} className="src" href={s.url} target="_blank" rel="noreferrer">↗ {s.title || new URL(s.url).hostname}</a>);
  if (m.kind === "alert") return <><div className="k-tag">⚠️ Official alert · {m.meta?.severity}</div><p>{m.body}</p>{src}</>;
  if (m.kind === "poll") {
    const votes = m.meta?.votes || {}; const total = Object.values(votes).reduce((a, l) => a + l.length, 0) || 0;
    return <><div className="k-tag">📊 Poll</div><p><b>{m.body}</b></p>{(m.meta?.options || []).map((o, i) => { const l = votes[i] || []; const pct = total ? Math.round((l.length / total) * 100) : 0; return <button key={i} className={"poll-o" + (l.includes(c.uid) ? " on" : "")} onClick={() => c.act(m.id, "vote", i)}><span className="poll-bar" style={{ width: pct + "%" }} /><span className="poll-t">{l.includes(c.uid) ? "✓ " : ""}{o}</span><span className="poll-n">{l.length}</span></button>; })}<div className="muted small">{total} vote{total === 1 ? "" : "s"}</div></>;
  }
  if (m.kind === "checkin") {
    const ans = Object.entries(m.meta?.answers || {}); const mineA = m.meta?.answers?.[c.uid];
    const safe = ans.filter(([, a]) => a.status === "safe"); const help = ans.filter(([, a]) => a.status === "help");
    return <><div className="k-tag">✅ Safety check-in</div><p><b>{m.body}</b></p>
      <div className="ci-btns"><button className={"ci safe" + (mineA?.status === "safe" ? " on" : "")} onClick={() => c.act(m.id, "checkin", "safe")}>✓ I'm safe</button><button className={"ci help" + (mineA?.status === "help" ? " on" : "")} onClick={() => c.act(m.id, "checkin", "help")}>🆘 I need help</button></div>
      <div className="ci-tally"><span className="ok">{safe.length} safe</span> · <span className="bad">{help.length} need help</span></div>
      {help.length > 0 && <div className="ci-help">Needs help: {help.map(([, a]) => a.name).join(", ")}</div>}
      {safe.length > 0 && <div className="muted small">Safe: {safe.map(([, a]) => a.name).join(", ")}</div>}</>;
  }
  if (m.kind === "offer" || m.kind === "request") {
    const done = m.meta?.status === "matched"; const mine = m.user_id === c.uid;
    const pool = c.neighbors.filter((n) => n.community_id === g.community_id);
    const matches = m.kind === "request" && !done ? matchHelpers(m.body + " " + (m.meta?.category || ""), pool, m.user_id) : [];
    return <><div className="k-tag">{m.kind === "offer" ? "🤝 Offering" : "🙋 Needs help"} · {m.meta?.category || "General"} <span className={"st " + (done ? "done" : "open")}>{done ? (m.kind === "offer" ? "taken" : "helped") : "open"}</span></div>
      <p>{m.body}</p>
      {done && <div className="muted small">{m.kind === "offer" ? "Claimed by " : "Helping: "}<b>{m.meta.claimedName}</b></div>}
      {matches.length > 0 && <div className="match"><b>✨ Karl matched nearby neighbors</b>{matches.map((n) => <div key={n.id} className="match-r"><span>{n.name}</span><span className="muted small">{n.hits.join(", ")}{n.block ? " · " + n.block : ""}</span></div>)}</div>}
      {!done && !mine && <button className="go sm" onClick={() => c.act(m.id, "claim")}>{m.kind === "offer" ? "I need this" : "I can help"}</button>}
      {srcs}</>;
  }
  return <><p>{m.body}</p>{src}{srcs.length > 0 && <div className="srcs">{srcs}</div>}</>;
}

function Composer({ g, reply, setReply, role }) {
  const c = useCommunity();
  const [text, setText] = useState("");
  const [kind, setKind] = useState("text"); // text | offer | request | poll | checkin
  const [cat, setCat] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const [sheet, setSheet] = useState(false);
  const pick = (k) => { setKind(k); setSheet(false); setCat(CATS[k]?.[0] || ""); if (k === "checkin" && !text) setText("Are you safe? Tap below so neighbors know who needs help."); if (k === "poll") setOpts(["", ""]); };
  async function submit(e) {
    e?.preventDefault();
    const body = text.trim(); if (!body) return;
    const meta = kind === "poll" ? { options: opts.map((o) => o.trim()).filter(Boolean), votes: {} } : kind === "checkin" ? { answers: {} } : kind === "offer" || kind === "request" ? { category: cat, status: "open" } : {};
    if (kind === "poll" && meta.options.length < 2) return c.setToast("Add at least 2 options.");
    await c.send(g.id, { kind, body, meta, reply_to: reply?.id || null });
    setText(""); setKind("text"); setReply(null);
  }
  const ph = { text: g.kind === "announcements" ? "Post an announcement…" : "Message · type @karl to ask Karl", offer: "What can you offer? e.g. I have a generator", request: "What do you need? e.g. ride to a cooling center at 3", poll: "Ask a question…", checkin: "Check-in question" }[kind];
  return (
    <form className="composer" onSubmit={submit}>
      {reply && <div className="comp-reply"><span>↩ <b>{reply.author_name}</b> {reply.body}</span><button type="button" className="cm-icon" onClick={() => setReply(null)}>✕</button></div>}
      {kind !== "text" && (
        <div className="comp-kind">
          <b>{{ offer: "🤝 Offer help", request: "🙋 Ask for help", poll: "📊 Poll", checkin: "✅ Safety check-in" }[kind]}</b>
          {(kind === "offer" || kind === "request") && <select value={cat} onChange={(e) => setCat(e.target.value)}>{CATS[kind].map((x) => <option key={x}>{x}</option>)}</select>}
          <button type="button" className="linkish small" onClick={() => setKind("text")}>Cancel</button>
          {kind === "poll" && <div className="poll-edit">{opts.map((o, i) => <input key={i} value={o} placeholder={"Option " + (i + 1)} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} />)}{opts.length < 5 && <button type="button" className="linkish small" onClick={() => setOpts([...opts, ""])}>＋ option</button>}</div>}
        </div>
      )}
      <div className="comp-row">
        <button type="button" className="cm-icon plus" onClick={() => setSheet(!sheet)} aria-label="More: offer, request, poll, check-in">＋</button>
        {sheet && (
          <div className="comp-sheet">
            <button type="button" onClick={() => pick("request")}>🙋 <span><b>Ask for help</b><i>Karl matches neighbors who can</i></span></button>
            <button type="button" onClick={() => pick("offer")}>🤝 <span><b>Offer help</b><i>Generator, ride, hands, language</i></span></button>
            <button type="button" onClick={() => pick("checkin")}>✅ <span><b>Safety check-in</b><i>Everyone taps safe or need help</i></span></button>
            <button type="button" onClick={() => pick("poll")}>📊 <span><b>Poll</b><i>Pick a time, a place, a plan</i></span></button>
          </div>
        )}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={ph} aria-label="Message" />
        <button className="go send" disabled={!text.trim()} aria-label="Send">➤</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------------------------
// Blended into Home and Act: your neighborhood at a glance, with one-tap "I'm safe".
// ---------------------------------------------------------------------------------------------
export function NeighborhoodPulse({ openCommunity }) {
  const c = useCommunity();
  if (!c || c.loading) return null;
  const cm = c.communities.find((x) => x.id === (c.home?.id || Object.keys(c.memberships)[0]));
  if (!cm) return null;
  const member = c.isMember(cm.id);
  const gids = c.groups.filter((g) => g.community_id === cm.id).map((g) => g.id);
  const msgs = c.messages.filter((m) => gids.includes(m.group_id));
  const checkin = [...msgs].reverse().find((m) => m.kind === "checkin" && Date.now() - new Date(m.created_at) < 12 * 3600e3);
  const alert = [...msgs].reverse().find((m) => m.kind === "alert");
  const reqs = msgs.filter((m) => m.kind === "request" && m.meta?.status !== "matched");
  const offers = msgs.filter((m) => m.kind === "offer" && m.meta?.status !== "matched");
  const ans = checkin ? Object.values(checkin.meta?.answers || {}) : [];
  const mine = checkin?.meta?.answers?.[c.uid];
  const unread = gids.reduce((a, g) => a + (c.unread[g] || 0), 0);
  // Requests that match what I said I can offer.
  const forMe = reqs.filter((r) => r.user_id !== c.uid && matchHelpers(r.body + " " + (r.meta?.category || ""), [{ id: c.uid, skills: c.mySkills, supplies: c.mySupplies }]).length);
  return (
    <div className={"pulse" + (checkin && !mine ? " urgent" : "")}>
      <div className="pulse-h">
        <span className="cm-av big">{cm.emoji}</span>
        <div style={{ flex: 1 }}><b>{cm.name}</b><div className="muted small">{member ? `${unread ? unread + " new · " : ""}${reqs.length} need help · ${offers.length} offers` : "Your neighborhood community"}</div></div>
        {member ? <button className="tab" onClick={() => openCommunity(cm.id + "-announcements")}>Open {unread > 0 && <span className="cm-badge">{unread}</span>}</button>
          : <button className="go sm" onClick={() => c.join(cm.id)}>Join neighbors</button>}
      </div>
      {checkin && (
        <div className="pulse-ci">
          <span>{checkin.body}</span>
          <div className="ci-btns"><button className={"ci safe" + (mine?.status === "safe" ? " on" : "")} onClick={() => c.act(checkin.id, "checkin", "safe")}>✓ I'm safe</button><button className={"ci help" + (mine?.status === "help" ? " on" : "")} onClick={() => c.act(checkin.id, "checkin", "help")}>🆘 Need help</button></div>
          <div className="muted small">{ans.filter((a) => a.status === "safe").length} neighbors safe · {ans.filter((a) => a.status === "help").length} need help</div>
        </div>
      )}
      {!checkin && alert && <p className="pulse-line">⚠️ {alert.body}</p>}
      {forMe.length > 0 && <button className="pulse-line link" onClick={() => openCommunity(forMe[forMe.length - 1].group_id)}>✨ <b>You can help:</b> {forMe[forMe.length - 1].author_name} needs “{forMe[forMe.length - 1].body.slice(0, 80)}…”</button>}
      {reqs.length > 0 && !forMe.length && <button className="pulse-line link" onClick={() => openCommunity(reqs[reqs.length - 1].group_id)}>🙋 {reqs[reqs.length - 1].author_name}: “{reqs[reqs.length - 1].body.slice(0, 90)}”</button>}
    </div>
  );
}
