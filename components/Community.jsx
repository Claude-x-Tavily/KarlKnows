"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCommunity } from "@/components/CommunityStore";
import { matchHelpers } from "@/lib/communitySeed";
import "@/app/community.css";
import { DrivesPanel, DriveView, WalletLine } from "@/components/Drives";
import { Icon, Dialog, Confirm, Field, ErrorNote, Loading, Empty, Src, count } from "@/components/ui";
import { api } from "@/lib/client";

// Reactions stay emoji (people choose them); each has a spoken name.
const EMOJI = { "👍": "Thumbs up", "❤️": "Heart", "🙏": "Thank you", "😮": "Surprised", "💪": "Strength" };
const CATS = { offer: ["Power", "Supplies", "Ride", "Hands", "Kids", "Medical", "Language", "Shelter"], request: ["Ride", "Supplies", "Hands", "Power", "Medical", "Kids", "Language", "Check on someone"] };
const ROLE_BADGE = { admin: "Admin", moderator: "Moderator", karl: "Karl", official: "Official" };
const SEVERITY = { emergency: "Emergency: act now", warning: "Warning: act now", advisory: "Advisory: be aware", info: "For your information" };
const KIND_TITLE = { offer: "Offer help", request: "Ask for help", poll: "Poll", checkin: "Safety check-in" };
const PHONE_Q = "(max-width: 860px)";
const t = (iso) => { const d = new Date(iso); const m = Math.round((Date.now() - d) / 60000); return m < 1 ? "now" : m < 60 ? m + " min" : m < 1440 ? Math.round(m / 60) + " h" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
const ago = (iso) => { const s = t(iso); return s === "now" ? "just now" : / (min|h)$/.test(s) ? s + " ago" : s; };
const groupIcon = (g) => (g.kind === "announcements" ? "bell" : "people");
const needs = (n) => `${n} ${n === 1 ? "needs" : "need"} help`;

function usePhone() {
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia(PHONE_Q).matches);
  useEffect(() => {
    const m = window.matchMedia(PHONE_Q);
    const on = () => setPhone(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
}

// On phones an open chat or drive covers the whole screen (above the bottom bar, below dialogs).
// It is rendered at <body> so no animated or positioned ancestor can trap it.
function FullScreen({ children }) {
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    document.body.classList.add("cm-lock");
    const behind = [...document.querySelectorAll(".topbar, .topnav, .view-head, .cm-wrap, .wrap footer, .skip")].filter((el) => !el.inert);
    behind.forEach((el) => (el.inert = true));
    box.current?.querySelector("button")?.focus({ preventScroll: true }); // the back button
    return () => { document.body.classList.remove("cm-lock"); behind.forEach((el) => (el.inert = false)); before?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(<div className="cm-full" ref={box}>{children}</div>, document.body);
}

// ---------------------------------------------------------------------------------------------
// Neighbors view: communities → groups → chat (WhatsApp Communities style)
// ---------------------------------------------------------------------------------------------
export function Community({ openGroupId, setPoints }) {
  const c = useCommunity();
  const phone = usePhone();
  const [gid, setGid] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [drive, setDrive] = useState(null);
  useEffect(() => { if (openGroupId) { setGid(openGroupId); setDrive(null); } }, [openGroupId]);
  // Default on wide screens: your neighborhood's announcements (or the first community you're in).
  useEffect(() => {
    if (c.loading || gid) return;
    const first = c.home?.id || Object.keys(c.memberships)[0];
    if (first && !window.matchMedia(PHONE_Q).matches) setGid(first + "-announcements");
  }, [c.loading]); // eslint-disable-line
  useEffect(() => { if (gid && !c.loading) { c.loadGroup(gid); } }, [gid, c.mode]); // eslint-disable-line
  if (c.loading) return <Loading label="Loading your neighborhood" lines={4} />;
  const g = c.groups.find((x) => x.id === gid);
  const open = (id) => { setGid(id); setShowInfo(false); setDrive(null); };
  const pane = drive ? <div className="cm-drive-pane"><DriveView key={drive.id} id={drive.id} encoded={null} embedded onBack={() => setDrive(null)} /></div>
    : g ? <Chat key={g.id} g={g} back={() => setGid(null)} info={() => setShowInfo((v) => !v)} showInfo={showInfo} setPoints={setPoints} open={open} />
    : null;
  return (
    <div className="cm-wrap">
      <h2 className="sr">Your neighborhood and groups</h2>
      {c.mode === "local" && <p className="note"><Icon name="info" /><span>Messages stay on this device.</span></p>}
      {c.mode === "demo" && <p className="note warn"><Icon name="info" /><span>Demo: the neighbors are simulated. Try "Simulate flood warning" and watch Announcements.</span></p>}
      {c.loadError && <ErrorNote onRetry={c.reload}>Couldn't load your communities. Check your connection.</ErrorNote>}
      <div className="cm">
        <Sidebar gid={gid} open={open} openDrive={(d) => setDrive(d)} />
        {!phone && (
          <section className="cm-main" aria-label="Conversation">
            {pane || <div className="cm-empty"><h3>Pick a group</h3><p className="muted">Announcements, your block, your building and the people who look out for each other.</p>
              {c.home && <button type="button" className="btn primary" onClick={() => open(c.home.id + "-announcements")}>Open announcements</button>}</div>}
          </section>
        )}
      </div>
      {phone && pane && <FullScreen>{pane}</FullScreen>}
    </div>
  );
}

function Sidebar({ gid, open, openDrive }) {
  const c = useCommunity();
  const homeFirst = (a, b) => (b.id === c.home?.id) - (a.id === c.home?.id);
  const mine = c.communities.filter((x) => c.isMember(x.id)).sort(homeFirst);
  const others = c.communities.filter((x) => !c.isMember(x.id)).sort(homeFirst);
  const lead = c.home || mine[0];
  const discover = useRef(null);
  return (
    <aside className="cm-side">
      {lead ? <Lead cm={lead} open={open} />
        : <Empty action={<button type="button" className="btn primary" onClick={() => { discover.current?.scrollIntoView({ block: "start" }); discover.current?.focus({ preventScroll: true }); }}>Choose a neighborhood</button>}>Join your neighborhood to see its alerts and groups.</Empty>}
      {mine.map((cm) => <CommunityBlock key={cm.id} cm={cm} gid={gid} open={open} openDrive={openDrive} />)}
      {others.length > 0 && <>
        <h3 className="cm-h" ref={discover} tabIndex={-1}>Other neighborhoods</h3>
        <ul className="cm-discover">
          {others.map((cm) => (
            <li key={cm.id} className="cm-disc">
              <button type="button" className="cm-disc-t" onClick={() => open(cm.id + "-announcements")}><b>{cm.name}</b><span className="muted small">{cm.id === c.home?.id ? "Your area. " : ""}{cm.description}</span></button>
              <button type="button" className="btn" onClick={async () => { if (await c.join(cm.id)) open(cm.id + "-announcements"); }}>Join<span className="sr"> {cm.name}</span></button>
            </li>
          ))}
        </ul>
      </>}
      <MySkills />
      <WalletLine />
    </aside>
  );
}

// First thing on the screen: your neighborhood and its latest alert.
function Lead({ cm, open }) {
  const c = useCommunity();
  const annId = cm.id + "-announcements";
  const member = c.isMember(cm.id);
  useEffect(() => { c.loadGroup(annId); }, [annId, c.mode]); // eslint-disable-line
  const alert = c.messages.filter((m) => m.group_id === annId && m.kind === "alert").sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  return (
    <div className="cm-lead">
      <h3>{cm.name}</h3>
      {alert ? (
        <div className={"cm-lead-alert sev-" + (alert.meta?.severity || "advisory")} role="status">
          <b>{SEVERITY[alert.meta?.severity] || "Alert"}</b>
          <p>{alert.body}</p>
          <span className="muted small">Posted {ago(alert.created_at)}</span> <Src url={alert.meta?.source} />
        </div>
      ) : <p className="muted">{c.groupError[annId] ? "Couldn't load the latest alert." : "No alerts posted here yet."}</p>}
      <div className="cluster">
        {!member && <button type="button" className="btn primary" onClick={async () => { if (await c.join(cm.id)) open(annId); }}>Join {cm.name}</button>}
        <button type="button" className="btn" onClick={() => open(annId)}>Open announcements</button>
      </div>
    </div>
  );
}

function CommunityBlock({ cm, gid, open, openDrive }) {
  const c = useCommunity();
  const role = c.roleIn(cm.id);
  const groups = c.groups.filter((g) => g.community_id === cm.id).sort((a, b) => a.sort - b.sort);
  const muted = c.memberships[cm.id]?.muted;
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="cm-block">
      <h3 className="cm-comm">{cm.name}{role && role !== "member" && <span className={"cm-role " + role}>{ROLE_BADGE[role]}</span>}</h3>
      {groups.map((g) => {
        const joined = g.kind === "announcements" || c.groupJoined.includes(g.id);
        const last = [...c.messages].reverse().find((m) => m.group_id === g.id);
        const n = c.unread[g.id];
        return (
          <button type="button" key={g.id} className={"cm-g" + (gid === g.id ? " on" : "")} aria-current={gid === g.id ? "true" : undefined} onClick={() => open(g.id)}>
            <span className="cm-av"><Icon name={groupIcon(g)} /></span>
            <span className="cm-g-t"><b>{g.name}</b><span className="muted small">{joined ? (last ? `${last.author_name.split(" ")[0]}: ${labelKind(last)}` : g.description) : "Not joined. Tap to preview."}</span></span>
            {n > 0 && !muted && <span className={"cm-badge" + (g.kind === "announcements" ? " ann" : "")}>{n}<span className="sr"> unread</span></span>}
          </button>
        );
      })}
      <DrivesPanel communityId={cm.id} name={cm.name} open={openDrive} />
      <div className="cm-row-actions">
        <button type="button" className="linkish" aria-expanded={adding} onClick={() => { setAdding(!adding); setError(""); }}>{adding ? "Cancel" : "New group"}</button>
        <button type="button" className="linkish" aria-pressed={!!muted} onClick={() => c.setMuted(cm.id, !muted)}><Icon name="bell" />{muted ? "Unmute" : "Mute"}</button>
        <button type="button" className="linkish" onClick={() => setLeaving(true)}>Leave</button>
      </div>
      {adding && (
        <form className="cm-newgroup" onSubmit={async (e) => {
          e.preventDefault(); if (!name.trim()) return setError("Give the group a name.");
          const id = await c.createGroup(cm.id, name.trim(), "💬", "Created by " + c.myName);
          if (id) { setAdding(false); setName(""); open(id); }
        }}>
          <Field label="Group name" hint="For example: 2200 block Bay St" error={error}>
            <input autoFocus value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setError(""); }} />
          </Field>
          <button className="btn primary">Create group</button>
        </form>
      )}
      {leaving && <Confirm title={`Leave ${cm.name}?`} body="You'll stop getting its alerts and group messages." yes="Leave" onYes={() => c.leave(cm.id)} onClose={() => setLeaving(false)} />}
    </div>
  );
}
const labelKind = (m) => { const p = { alert: "Alert: ", offer: "Offer: ", request: "Needs: ", poll: "Poll: ", checkin: "Check-in: " }[m.kind] || ""; return p + m.body; };

// Skill & supply swap: what you can offer neighbors. Karl uses this to match help requests.
function MySkills() {
  const c = useCommunity();
  const [edit, setEdit] = useState(false);
  const [sk, setSk] = useState(""); const [su, setSu] = useState(""); const [bl, setBl] = useState("");
  const skills = c.mySkills.join(", "), supplies = c.mySupplies.join(", ");
  useEffect(() => { setSk(skills); setSu(supplies); setBl(c.myBlock || ""); }, [skills, supplies, c.myBlock]);
  const split = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
  const has = c.mySkills.length + c.mySupplies.length > 0;
  return (
    <div className="cm-skills">
      <div className="cm-sub-h"><h3>What I can offer</h3>{has && <button type="button" className="linkish" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? "Close" : "Edit"}</button>}</div>
      {!edit && (has ? <ul className="cm-chips">{c.mySkills.map((x) => <li key={"k" + x}>{x}</li>)}{c.mySupplies.map((x) => <li key={"p" + x} className="su">{x}</li>)}</ul>
        : <><p className="muted small">Add skills and supplies so Karl can match you with neighbors who ask.</p><button type="button" className="btn" onClick={() => setEdit(true)}>Add what I can offer</button></>)}
      {edit && (
        <form onSubmit={async (e) => { e.preventDefault(); if (await c.saveSkills(split(sk), split(su), bl.trim())) { setEdit(false); c.setToast("Saved. Karl will match you to nearby requests."); } }}>
          <Field label="Skills" hint="For example: CPR, Spanish speaker, electrician"><input value={sk} onChange={(e) => setSk(e.target.value)} /></Field>
          <Field label="Supplies" hint="For example: generator, truck, sandbags"><input value={su} onChange={(e) => setSu(e.target.value)} /></Field>
          <Field label="Your block" hint="Cross streets only, never your address. Neighbors can see it."><input value={bl} onChange={(e) => setBl(e.target.value)} /></Field>
          <button className="btn primary">Save</button>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------------------------
function Chat({ g, back, info, showInfo, open }) {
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
  const chatGroup = c.groups.find((x) => x.community_id === g.community_id && x.kind !== "announcements");
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length, c.typing[g.id]]);
  useEffect(() => { if (joined) c.markRead(g.id); }, [msgs.length, joined]); // eslint-disable-line
  async function catchUp() {
    setDigest({ busy: true });
    const r = await api("/api/community/karl", { mode: "digest", group: g.name, neighborhood: cm?.neighborhood, messages: msgs.slice(-60).map(({ author_name, kind, body, meta }) => ({ author_name, kind, body, meta: { status: meta?.status } })) });
    setDigest((d) => (d ? r : d)); // closed while loading: stay closed
  }
  const jump = (id) => document.getElementById("msg-" + id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  const lastPin = pinned[pinned.length - 1];
  return (
    <div className="chat">
      <header className="chat-h">
        <button type="button" className="btn quiet icon-only back" onClick={back} aria-label="Back to groups"><Icon name="back" /></button>
        <h3 className="chat-name">
          <button type="button" className="chat-title" onClick={info} aria-expanded={showInfo}><b>{g.name}</b><span className="muted small"> · {cm?.name}</span><span className="sr">, group details</span></button>
        </h3>
        <button type="button" className="btn catch" onClick={catchUp} disabled={!!digest?.busy} aria-label="Catch me up" title="Karl summarizes the chat and matches requests to offers"><Icon name="clipboard" /><span className="catch-l">Catch me up</span></button>
      </header>
      {showInfo && (
        <div className="chat-info">
          <p>{g.description}</p>
          {g.kind === "announcements" && <p className="muted small">Everyone in the community gets these.</p>}
          {g.kind !== "announcements" && (joined ? <button type="button" className="btn" onClick={() => c.leaveGroup(g.id)}>Leave group</button> : <button type="button" className="btn primary" onClick={() => c.joinGroup(g.id)}>Join group</button>)}
          {role && <p className="muted small">You are {role === "member" ? "a member" : role === "admin" ? "an admin" : "a " + role} of {cm?.name}.{role !== "member" && " You can pin messages, post announcements and remove messages."}</p>}
        </div>
      )}
      {lastPin && (
        <button type="button" className="chat-pin" onClick={() => jump(lastPin.id)}><Icon name="pin" /><span className="sr">Pinned: </span><span className="chat-pin-t">{lastPin.body}</span>{pinned.length > 1 && <span className="small">+{pinned.length - 1}<span className="sr"> more pinned</span></span>}</button>
      )}
      {digest && (
        <div className="chat-digest" role="status">
          <div className="cm-sub-h"><h4>Karl's catch-up</h4><button type="button" className="btn quiet icon-only" onClick={() => setDigest(null)} aria-label="Close catch-up"><Icon name="close" /></button></div>
          {digest.busy ? <Loading label={`Reading the last ${count(Math.min(60, msgs.length), "message")}`} />
            : digest.error ? <ErrorNote onRetry={catchUp}>{digest.error}</ErrorNote> : <>
              <p>{digest.summary}</p>
              {(digest.urgent || []).length > 0 && <><b>Needs help now</b><ul>{digest.urgent.map((u, i) => <li key={i}>{u}</li>)}</ul></>}
              {(digest.matches || []).length > 0 && <><b>Karl's matches</b><ul>{digest.matches.map((m, i) => <li key={i}><b>{m.offer}</b> for {m.request} <span className="muted">({m.why})</span></li>)}</ul></>}
              {digest.nextStep && <p className="muted">Next: {digest.nextStep}</p>}
            </>}
        </div>
      )}
      <div className="chat-list" ref={listRef} role="log" aria-label={`Messages in ${g.name}`} tabIndex={0}>
        {!readable ? <div className="cm-empty"><h4>Join to read this group</h4><p className="muted">Group chats are for members.</p><button type="button" className="btn primary" onClick={() => c.joinGroup(g.id)}>Join {g.name}</button></div>
          : c.groupError[g.id] && msgs.length === 0 ? <ErrorNote onRetry={() => c.loadGroup(g.id)}>Couldn't load these messages. Check your connection.</ErrorNote>
          : msgs.length === 0 ? (
            g.kind === "announcements"
              ? <Empty action={chatGroup && <button type="button" className="btn" onClick={() => open(chatGroup.id)}>Open {chatGroup.name}</button>}>No announcements yet. Official alerts and moderator updates will show here.</Empty>
              : <Empty action={canPost && <button type="button" className="btn" onClick={() => document.getElementById("cm-msg")?.focus()}>Write the first message</button>}>No messages yet.</Empty>
          ) : msgs.map((m, i) => <Msg key={m.id} m={m} prev={msgs[i - 1]} g={g} role={role} setReply={setReply} jump={jump} all={msgs} />)}
        {c.typing[g.id] && <div className="typing"><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /> {c.typing[g.id]} is typing…</div>}
      </div>
      {canPost ? <Composer g={g} reply={reply} setReply={setReply} />
        : <div className="chat-locked">{!joined ? <><span>{g.kind === "announcements" ? "Join to get these alerts and updates." : "Join to chat with this group."}</span><button type="button" className="btn primary" onClick={() => (g.kind === "announcements" ? c.join(g.community_id) : c.joinGroup(g.id))}>Join</button></>
          : <span>Only admins and moderators post here. You can react and answer check-ins.</span>}</div>}
    </div>
  );
}

function Msg({ m, prev, g, role, setReply, jump, all }) {
  const c = useCommunity();
  const mine = m.user_id && m.user_id === c.uid;
  const mod = role === "admin" || role === "moderator";
  const [menu, setMenu] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const replyTo = m.reply_to && all.find((x) => x.id === m.reply_to);
  const grouped = prev && prev.user_id === m.user_id && prev.author_name === m.author_name && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60000 && m.kind === "text" && prev.kind === "text";
  if (m.kind === "system") return <div className="msg-sys">{m.body}</div>;
  const wide = ["alert", "poll", "checkin", "offer", "request"].includes(m.kind);
  const pick = (fn) => () => { setMenu(false); fn(); };
  const reactions = Object.entries(m.reactions || {});
  return (
    <div id={"msg-" + m.id} className={"msg" + (mine ? " mine" : "") + (wide ? " wide" : "") + (grouped ? " grouped" : "")}>
      <div className="msg-row">
        <div className={"bub k-" + m.kind + (m.kind === "alert" ? " sev-" + (m.meta?.severity || "advisory") : "") + (m.author_role === "karl" ? " karl" : "")}>
          {!grouped && !mine && <div className="bub-who">{m.author_name}{ROLE_BADGE[m.author_role] && <span className={"cm-role " + m.author_role}>{ROLE_BADGE[m.author_role]}</span>}</div>}
          {replyTo && <button type="button" className="bub-quote" onClick={() => jump(replyTo.id)}><b>{replyTo.author_name}</b><span>{replyTo.body}</span></button>}
          <Body m={m} g={g} />
          <div className="bub-meta">{m.pinned && "Pinned · "}{t(m.created_at)}</div>
        </div>
        <button type="button" className="btn quiet icon-only bub-more" aria-label={`Actions for message from ${mine ? "you" : m.author_name}`} aria-haspopup="dialog" onClick={() => setMenu(true)}><Icon name="menu" /></button>
      </div>
      {reactions.length > 0 && (
        <div className="reacts">{reactions.map(([e, l]) => <button type="button" key={e} aria-pressed={l.includes(c.uid)} aria-label={`${EMOJI[e] || e}: ${l.length}`} onClick={() => c.act(m.id, "react", e)}><span aria-hidden="true">{e}</span> {l.length}</button>)}</div>
      )}
      {menu && (
        <Dialog title="Message" variant="sheet" onClose={() => setMenu(false)}>
          <div className="cm-emoji" role="group" aria-label="React">{Object.entries(EMOJI).map(([e, label]) => <button type="button" key={e} className="btn" aria-label={label} onClick={pick(() => c.act(m.id, "react", e))}><span aria-hidden="true">{e}</span></button>)}</div>
          <div className="cm-actions">
            <button type="button" className="btn block" onClick={pick(() => setReply(m))}>Reply</button>
            {mod && <button type="button" className="btn block" onClick={pick(() => c.act(m.id, m.pinned ? "unpin" : "pin"))}><Icon name="pin" />{m.pinned ? "Unpin" : "Pin"}</button>}
            {(mine || mod) && <button type="button" className="btn block cm-del" onClick={pick(() => setDeleting(true))}><Icon name="trash" />Delete</button>}
          </div>
        </Dialog>
      )}
      {deleting && <Confirm title="Delete this message?" body="It can't be undone." onYes={() => c.remove(m.id)} onClose={() => setDeleting(false)} />}
    </div>
  );
}

function CheckinButtons({ m, needLabel = "I need help" }) {
  const c = useCommunity();
  const status = m.meta?.answers?.[c.uid]?.status;
  return (
    <div className="ci-btns">
      <button type="button" className="btn ci safe" aria-pressed={status === "safe"} onClick={() => c.act(m.id, "checkin", "safe")}><Icon name="check" />I'm safe</button>
      <button type="button" className="btn ci help" aria-pressed={status === "help"} onClick={() => c.act(m.id, "checkin", "help")}><Icon name="alert" />{needLabel}</button>
    </div>
  );
}

function Body({ m, g }) {
  const c = useCommunity();
  const src = <Src url={m.meta?.source} />;
  const srcs = (m.meta?.sources || []).filter((s) => s?.url).map((s, i) => <Src key={i} url={s.url} label={s.title} />);
  if (m.kind === "alert") return <><div className="k-tag">Official alert · {SEVERITY[m.meta?.severity] || "Be aware"}</div><p>{m.body}</p>{src}</>;
  if (m.kind === "poll") {
    const votes = m.meta?.votes || {}; const total = Object.values(votes).reduce((a, l) => a + l.length, 0) || 0;
    return <><div className="k-tag">Poll</div><p><b>{m.body}</b></p>{(m.meta?.options || []).map((o, i) => { const l = votes[i] || []; const pct = total ? Math.round((l.length / total) * 100) : 0; const on = l.includes(c.uid); return <button type="button" key={i} className="poll-o" aria-pressed={on} onClick={() => c.act(m.id, "vote", i)}><span className="poll-bar" aria-hidden="true" style={{ width: pct + "%" }} /><span className="poll-t">{on && <Icon name="check" />}{o}</span><span className="poll-n">{l.length}<span className="sr"> {l.length === 1 ? "vote" : "votes"}</span></span></button>; })}<div className="muted small">{count(total, "vote")}</div></>;
  }
  if (m.kind === "checkin") {
    const ans = Object.entries(m.meta?.answers || {});
    const safe = ans.filter(([, a]) => a.status === "safe"); const help = ans.filter(([, a]) => a.status === "help");
    return <><div className="k-tag">Safety check-in</div><p><b>{m.body}</b></p>
      <CheckinButtons m={m} />
      <div className="ci-tally" role="status"><span className="ok">{safe.length} safe</span> · <span className="bad">{needs(help.length)}</span></div>
      {help.length > 0 && <div className="ci-help">Needs help: {help.map(([, a]) => a.name).join(", ")}</div>}
      {safe.length > 0 && <div className="muted small">Safe: {safe.map(([, a]) => a.name).join(", ")}</div>}</>;
  }
  if (m.kind === "offer" || m.kind === "request") {
    const done = m.meta?.status === "matched"; const mine = m.user_id === c.uid;
    const pool = c.neighbors.filter((n) => n.community_id === g.community_id);
    const matches = m.kind === "request" && !done ? matchHelpers(m.body + " " + (m.meta?.category || ""), pool, m.user_id) : [];
    return <><div className="k-tag">{m.kind === "offer" ? "Offering" : "Needs help"} · {m.meta?.category || "General"} <span className={"pill st " + (done ? "done" : "open")}>{done ? (m.kind === "offer" ? "Taken" : "Helped") : "Open"}</span></div>
      <p>{m.body}</p>
      {done && <div className="muted small">{m.kind === "offer" ? "Claimed by " : "Helping: "}<b>{m.meta.claimedName}</b></div>}
      {matches.length > 0 && <div className="match"><b>Karl matched nearby neighbors</b>{matches.map((n) => <div key={n.id} className="match-r"><span>{n.name}</span><span className="muted small">{n.hits.join(", ")}{n.block ? " · " + n.block : ""}</span></div>)}</div>}
      {!done && !mine && <button type="button" className="btn primary" onClick={() => c.act(m.id, "claim")}>{m.kind === "offer" ? "I need this" : "I can help"}</button>}
      {srcs.length > 0 && <div className="srcs">{srcs}</div>}</>;
  }
  return <><p>{m.body}</p>{src}{srcs.length > 0 && <div className="srcs">{srcs}</div>}</>;
}

function Composer({ g, reply, setReply }) {
  const c = useCommunity();
  const [text, setText] = useState("");
  const [kind, setKind] = useState("text"); // text | offer | request | poll | checkin
  const [cat, setCat] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const [sheet, setSheet] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pick = (k) => { setKind(k); setSheet(false); setError(""); setCat(CATS[k]?.[0] || ""); if (k === "checkin" && !text) setText("Are you safe? Tap below so neighbors know who needs help."); if (k === "poll") setOpts(["", ""]); };
  async function submit(e) {
    e?.preventDefault();
    const body = text.trim(); if (!body || busy) return;
    const meta = kind === "poll" ? { options: opts.map((o) => o.trim()).filter(Boolean), votes: {} } : kind === "checkin" ? { answers: {} } : kind === "offer" || kind === "request" ? { category: cat, status: "open" } : {};
    if (kind === "poll" && meta.options.length < 2) return setError("Add at least 2 options.");
    setBusy(true);
    const sent = await c.send(g.id, { kind, body, meta, reply_to: reply?.id || null });
    setBusy(false);
    if (sent) { setText(""); setKind("text"); setReply(null); setError(""); }
  }
  const announce = g.kind === "announcements";
  const label = { text: announce ? "Announcement" : "Message", offer: "What can you offer?", request: "What do you need?", poll: "Your question", checkin: "Check-in question" }[kind];
  const ph = { text: announce ? "" : "Type @karl to ask Karl", offer: "For example: I have a generator", request: "For example: a ride at 3 PM", poll: "", checkin: "" }[kind];
  return (
    <form className="composer" onSubmit={submit}>
      {reply && <div className="comp-reply"><span>Replying to <b>{reply.author_name}</b>: {reply.body}</span><button type="button" className="btn quiet icon-only" aria-label="Cancel reply" onClick={() => setReply(null)}><Icon name="close" /></button></div>}
      {kind !== "text" && (
        <div className="comp-kind">
          <div className="cm-sub-h"><b>{KIND_TITLE[kind]}</b><button type="button" className="linkish" onClick={() => { setKind("text"); setError(""); }}>Cancel</button></div>
          {(kind === "offer" || kind === "request") && <Field label="Type of help"><select value={cat} onChange={(e) => setCat(e.target.value)}>{CATS[kind].map((x) => <option key={x}>{x}</option>)}</select></Field>}
          {kind === "poll" && <div className="poll-edit">{opts.map((o, i) => <Field key={i} label={"Option " + (i + 1)}><input value={o} onChange={(e) => { setOpts(opts.map((x, j) => (j === i ? e.target.value : x))); setError(""); }} /></Field>)}{opts.length < 5 && <button type="button" className="linkish" onClick={() => setOpts([...opts, ""])}>Add an option</button>}</div>}
          {error && <span className="field-e" role="alert">{error}</span>}
        </div>
      )}
      <label className="comp-label" htmlFor="cm-msg">{label}</label>
      <div className="comp-row">
        <button type="button" className="btn icon-only" onClick={() => setSheet(true)} aria-haspopup="dialog" aria-label="Add a request, offer, check-in or poll"><Icon name="plus" /></button>
        <input id="cm-msg" value={text} onChange={(e) => setText(e.target.value)} placeholder={ph} autoComplete="off" />
        <button className="btn primary icon-only send" disabled={!text.trim() || busy} aria-label="Send"><Icon name="send" /></button>
      </div>
      {sheet && (
        <Dialog title="Add to the chat" variant="sheet" onClose={() => setSheet(false)}>
          <div className="list">
            {[["request", "Karl matches neighbors who can"], ["offer", "Generator, ride, hands, language"], ["checkin", "Everyone taps safe or need help"], ["poll", "Pick a time, a place, a plan"]].map(([k, hint]) => (
              <button type="button" key={k} className="rowlink" onClick={() => pick(k)}><span><b>{KIND_TITLE[k]}</b><small>{hint}</small></span><Icon name="chevron" /></button>
            ))}
          </div>
        </Dialog>
      )}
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
  const top = forMe.length ? forMe[forMe.length - 1] : reqs[reqs.length - 1];
  const clip = (s, n) => (s.length > n ? s.slice(0, n).trimEnd() + "…" : s);
  return (
    <div className={"pulse" + (checkin && !mine ? " urgent" : "")}>
      <div className="pulse-h">
        <span className="cm-av"><Icon name="people" /></span>
        <div className="pulse-t"><h3>{cm.name}</h3><div className="muted small">{member ? `${unread ? unread + " new · " : ""}${needs(reqs.length)} · ${count(offers.length, "offer")}` : "Your neighborhood community"}</div></div>
        {member ? <button type="button" className="btn" onClick={() => openCommunity(cm.id + "-announcements")}>Open<span className="sr"> {cm.name}</span>{unread > 0 && <span className="cm-badge">{unread}<span className="sr"> unread</span></span>}</button>
          : <button type="button" className="btn primary" onClick={() => c.join(cm.id)}>Join neighbors</button>}
      </div>
      {checkin && (
        <div className="pulse-ci">
          <p>{checkin.body}</p>
          <CheckinButtons m={checkin} />
          <div className="muted small" role="status">{count(ans.filter((a) => a.status === "safe").length, "neighbor")} safe · {needs(ans.filter((a) => a.status === "help").length)}</div>
        </div>
      )}
      {!checkin && alert && <p className="pulse-line"><b>{SEVERITY[alert.meta?.severity] || "Alert"}.</b> {alert.body}</p>}
      {top && <button type="button" className="pulse-link" onClick={() => openCommunity(top.group_id)}>{forMe.length ? <><b>You can help:</b> {top.author_name} needs “{clip(top.body, 80)}”</> : <>{top.author_name}: “{clip(top.body, 90)}”</>}</button>}
    </div>
  );
}
